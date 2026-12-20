import * as accessRepository from "../repositories/access.repository";
import * as bcrypt from "bcrypt";
import { Db } from "../repositories/database.repository";
import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  HttpException, HttpStatus,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as registrations from "../repositories/coordinator-registration.repository";
import { storedRecipient } from "../utils/phone";
import { CoordinatorRegistrationDto, LoginDto } from "../models/auth.dto";
import { randomBytes } from "node:crypto";
import { recoveryValidityMs, consumedRecoveryPrefix } from "../config/recovery.config";
import { whatsappRecipient, prepareWhatsAppTextSender } from "./whatsapp-invitations.service";

@Injectable()
export class AccessService {
  constructor(
    private db: Db,
    private jwt: JwtService,
  ) {}
  private readonly registrationAttempts = new Map<string, { count: number; until: number }>();

  limitRegistrations(ip: string) {
    const now = Date.now();
    for (const [key, entry] of this.registrationAttempts)
      if (entry.until <= now) this.registrationAttempts.delete(key);
    const entry = this.registrationAttempts.get(ip);
    if ((entry && entry.count >= 10) || (!entry && this.registrationAttempts.size >= 10000))
      throw new HttpException("Muitas solicitações. Tente novamente em alguns minutos.", HttpStatus.TOO_MANY_REQUESTS);
    if (entry) entry.count++;
    else this.registrationAttempts.set(ip, { count: 1, until: now + 15 * 60_000 });
  }

  async registerCoordinator(ip: string, d: CoordinatorRegistrationDto) {
    const name = d.name.trim();
    const email = d.email.trim().toLowerCase();
    const phone = whatsappRecipient(d.phone);
    if (name.length < 2 || !phone)
      throw new BadRequestException("Informe o nome completo e um WhatsApp válido com DDD.");
    if (!d.password.trim() || Buffer.byteLength(d.password) > 72)
      throw new BadRequestException("Use uma senha de pelo menos 8 caracteres e até 72 bytes.");
    this.limitRegistrations(ip);

    const duplicate = "Já existe uma conta ou solicitação para este e-mail.";
    if (await registrations.existingAccount(this.db, email)) throw new ConflictException(duplicate);
    try {
      await registrations.submit(this.db, {
        name, email, phone: storedRecipient(phone), passwordHash: await bcrypt.hash(d.password, 12),
      });
    } catch (error: any) {
      if (error?.code === "P2002") throw new ConflictException(duplicate);
      throw error;
    }
    return { message: "Seu cadastro aguarda aprovação do administrador master. Após a aprovação, entre com o e-mail e a senha que você definiu." };
  }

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
    if (!user) return;
    if (!recipient || recipient === user.whatsappSenderPhone) return;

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
    try {
      const send = prepareWhatsAppTextSender(null);
      await send(
        recipient,
        `Gestão de Concursos\n\nLogin: ${email}\nSenha provisória: ${password}\n\nUse a senha em até 15 minutos. Ao entrar, defina uma nova senha pessoal. Se você não solicitou a recuperação, ignore a mensagem.`,
      );
    } catch {
      await accessRepository.cancelRecovery(this.db, user, hash);
    }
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
        !["COORDENADOR", "RESPONSAVEL_BANCA", "PARTICIPANTE"].includes(user.role) ||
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
    return this.loginResponse(user);
  }

  async changePassword(userId: string, password: string, sessionVersion?: string | null, currentPassword?: string) {
    const user = await accessRepository.requireUserForChangePassword(this.db, userId);
    if (
      (!user.mustChangePassword && !["COORDENADOR", "PARTICIPANTE"].includes(user.role)) ||
      (user.passwordSessionVersion && sessionVersion !== user.passwordSessionVersion)
    )
      throw new ForbiddenException("Entre novamente para trocar a senha.");
    if (!user.mustChangePassword && (!currentPassword || !(await bcrypt.compare(currentPassword, user.passwordHash))))
      throw new BadRequestException("Senha atual incorreta.");
    if (!password.trim() || Buffer.byteLength(password) > 72)
      throw new BadRequestException("Informe uma senha válida de até 72 bytes.");
    const currentHash = user.passwordHash.startsWith(consumedRecoveryPrefix)
      ? user.passwordHash.slice(consumedRecoveryPrefix.length)
      : user.passwordHash;
    if (await bcrypt.compare(password, currentHash))
      throw new BadRequestException(user.mustChangePassword
        ? "A nova senha deve ser diferente da senha temporária"
        : "A nova senha deve ser diferente da atual.");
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
    const profileOnly = user.role === "PARTICIPANTE" &&
      !(await accessRepository.findFirstEventAssistantForLogin(this.db, user));
    return {
      accessToken: await this.jwt.signAsync({
        sub: user.id,
        role: user.role,
        mustChangePassword: user.mustChangePassword,
        passwordSessionVersion: user.passwordSessionVersion,
      }),
      user: {
        ...(profileOnly ? { profileOnly: true } : {}),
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
