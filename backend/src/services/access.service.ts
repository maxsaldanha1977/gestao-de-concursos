import { RecoveryDownloads } from "./recovery-download";
import { whatsappPdf } from "../utils/whatsapp-pdf";
import * as accessRepository from "../repositories/access.repository";
import * as bcrypt from "bcrypt";
import { Db } from "../repositories/database.repository";
import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { LoginDto } from "../models/auth.dto";
import { randomBytes } from "node:crypto";
import { recoveryValidityMs, consumedRecoveryPrefix } from "../config/recovery.config";
import { whatsappRecipient, prepareWhatsAppTextSender } from "./whatsapp-invitations.service";

@Injectable()
export class AccessService {
  constructor(
    private db: Db,
    private jwt: JwtService,
  ) {}
  private readonly downloads = new RecoveryDownloads();
  private readonly recoveryRequests = new Map<string, { count: number; expiresAt: number }>();

  requestCoordinatorRecovery(email: string, ip: string): void {
    const now = Date.now();
    for (const [key, entry] of this.recoveryRequests) {
      if (entry.expiresAt <= now) this.recoveryRequests.delete(key);
    }
    const entry = this.recoveryRequests.get(ip);
    if (entry && entry.count >= 10) return;
    if (!entry && this.recoveryRequests.size >= 10_000) return;
    if (entry) entry.count++;
    else this.recoveryRequests.set(ip, { count: 1, expiresAt: now + recoveryValidityMs });
    void this.sendCoordinatorRecovery(email.trim().toLowerCase()).catch(() => undefined);
  }

  private async sendCoordinatorRecovery(email: string): Promise<void> {
    const user = await accessRepository.findFirstUserForSendCoordinatorRecovery(this.db, email);
    const recipient = whatsappRecipient(user?.phone ?? null);
    if (!user || !recipient || recipient === user.whatsappSenderPhone) return;

    const requestedAt = new Date();
    const reserved = await accessRepository.reserveRecoveryRequest(
      this.db,
      user,
      email,
      requestedAt,
    );
    if (!reserved.count) return;

    const password = randomBytes(18).toString("base64url");
    const hash = await bcrypt.hash(password, 12);
    const published = await accessRepository.storeRecoveryHash(
      this.db,
      user,
      email,
      requestedAt,
      hash,
    );
    if (!published.count) return;
    const code = this.downloads.issue(user.id, hash, password);
    try {
      const send = prepareWhatsAppTextSender({ db: this.db, coordinatorId: null, category: "Senha provisória" });
      await send(
        recipient,
        `Gestão de Concursos\n\nLogin: ${email}\nSenha provisória: ${password}\n\nUse a senha em até 15 minutos. Ao entrar, defina uma nova senha pessoal. Se você não solicitou a recuperação, ignore a mensagem.\n\nPara baixar a senha em PDF, escolha “Baixar PDF da senha” na tela de login e cole este código de uso único antes de entrar. Não compartilhe o código.\n${code}`,
      );
    } catch {
      this.downloads.take(code);
      await accessRepository.cancelRecovery(this.db, user, hash);
    }
  }

  async downloadRecovery(code: string) {
    const entry = this.downloads.take(code);
    const user = entry && await accessRepository.findActiveRecovery(this.db, entry.id, entry.hash);
    if (!entry || !user?.coordinatorRecoveryExpiresAt)
      throw new BadRequestException("Código inválido, expirado ou já utilizado.");
    const expires = user.coordinatorRecoveryExpiresAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
    return whatsappPdf({
      category: "Senha provisória", createdAt: entry.createdAt,
      recipient: "Final " + user.phone?.slice(-4), confirmed: true,
    }, `Login: ${user.email}\nSenha provisória: ${entry.password}\n\nVálida até ${expires} (Brasília) ou até o primeiro uso.\nAo entrar, defina uma nova senha pessoal.`, true);
  }

  async login(dto: LoginDto) {
    let user = await accessRepository.findUserForLogin(this.db, dto);
    if (!user?.active) throw new UnauthorizedException("Credenciais inválidas");

    const regularPassword =
      !user.passwordHash.startsWith(consumedRecoveryPrefix) &&
      (await bcrypt.compare(dto.password, user.passwordHash));
    if (!regularPassword) {
      const now = new Date();
      const hash = user.coordinatorRecoveryHash;
      if (
        (user.role !== "COORDENADOR" && user.role !== "RESPONSAVEL_BANCA") ||
        !hash ||
        !user.coordinatorRecoveryExpiresAt ||
        user.coordinatorRecoveryExpiresAt <= now ||
        !(await bcrypt.compare(dto.password, hash))
      ) {
        throw new UnauthorizedException("Credenciais inválidas");
      }
      const claimed = await accessRepository.updateManyUserForLogin(this.db, user, hash);
      if (!claimed.count) throw new UnauthorizedException("Credenciais inválidas");
      user = await accessRepository.requireUserForLogin(this.db, user);
    }
    if (
      user.role === "PARTICIPANTE" &&
      !(await accessRepository.findFirstEventAssistantForLogin(this.db, user))
    )
      throw new UnauthorizedException("Credenciais inválidas");
    return this.loginResponse(user);
  }

  async changePassword(userId: string, password: string, sessionVersion?: string | null) {
    const user = await accessRepository.requireUserForChangePassword(this.db, userId);
    if (
      !user.mustChangePassword ||
      (user.passwordSessionVersion && sessionVersion !== user.passwordSessionVersion)
    )
      throw new ForbiddenException("Entre novamente para trocar a senha.");
    const currentHash = user.passwordHash.startsWith(consumedRecoveryPrefix)
      ? user.passwordHash.slice(consumedRecoveryPrefix.length)
      : user.passwordHash;
    if (await bcrypt.compare(password, currentHash))
      throw new BadRequestException("A nova senha deve ser diferente da senha temporária");
    const updated = await accessRepository.updateManyUserForChangePassword(
      this.db,
      await bcrypt.hash(password, 12),
      userId,
      user,
    );
    if (!updated.count) throw new ForbiddenException("Entre novamente para trocar a senha.");
    return this.loginResponse(await accessRepository.requireUserForChangePassword(this.db, userId));
  }

  private async loginResponse(user: {
    id: string;
    name: string;
    email: string;
    role: string;
    mustChangePassword: boolean;
    passwordSessionVersion: string | null;
  }) {
    return {
      accessToken: await this.jwt.signAsync({
        sub: user.id,
        role: user.role,
        mustChangePassword: user.mustChangePassword,
        passwordSessionVersion: user.passwordSessionVersion,
      }),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        mustChangePassword: user.mustChangePassword,
      },
    };
  }
  async completeMasterSetup(userId: string, email: string, password: string) {
    const user = await accessRepository.requireUserForCompleteMasterSetup(this.db, userId);
    if (user.role !== "MASTER" || !user.mustChangePassword)
      throw new ForbiddenException("A configuração inicial master já foi concluída");
    const normalized = email.trim().toLowerCase();
    if (normalized === user.email)
      throw new BadRequestException("Escolha um e-mail de acesso diferente do e-mail inicial");
    if (await bcrypt.compare(password, user.passwordHash))
      throw new BadRequestException("A nova senha deve ser diferente da senha inicial");
    if (await accessRepository.findUserForCompleteMasterSetup(this.db, normalized))
      throw new BadRequestException("Este e-mail já está sendo usado por outra conta");
    const updated = await accessRepository.updateUserForCompleteMasterSetup(
      this.db,
      await bcrypt.hash(password, 12),
      userId,
      normalized,
    );
    await accessRepository.createAuditLogForCompleteMasterSetup(this.db, updated);
    return {
      accessToken: await this.jwt.signAsync({
        sub: updated.id,
        role: updated.role,
        mustChangePassword: false,
      }),
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        mustChangePassword: false,
      },
    };
  }
  async scoped(user: any, eventId: string) {
    if (user.role === "MASTER")
      throw new ForbiddenException("O perfil master não tem acesso aos dados dos eventos");
    const event = await accessRepository.findFirstEventForScoped(this.db, eventId, user);
    if (!event) throw new ForbiddenException("Acesso negado ao evento");
    return event;
  }
}
