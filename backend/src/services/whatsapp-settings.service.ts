import { findBackup, listBackups } from "../repositories/whatsapp-backup.repository";
import type { SessionUser } from "../models/session.model";
import { environment } from "../config/environment";
import * as whatsappSettingsRepository from "../repositories/whatsapp-settings.repository";
import { Db } from "../repositories/database.repository";
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ServiceUnavailableException,
  BadRequestException,
  ConflictException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { WhatsAppSenderDto, WhatsAppInvitationUrlDto } from "../models/whatsapp.dto";
import {
  coordinatorInstanceName,
  evolutionInstance,
  evolutionOwnerNumber,
  whatsappRecipient,
  whatsappInvitationUrl,
  evolutionRequest,
} from "./whatsapp-invitations.service";

@Injectable()
export class WhatsAppSettingsService {
  constructor(private db: Db) {}

  private async account(user: { sub: string; role: string }) {
    if (user.role !== "COORDENADOR" && user.role !== "MASTER") throw new ForbiddenException();
    return whatsappSettingsRepository.requireUserForAccount(this.db, user);
  }

  private instanceName(account: { id: string; role: string }) {
    if (account.role === "COORDENADOR") return coordinatorInstanceName(account.id);
    const name = environment.EVOLUTION_INSTANCE_NAME?.trim();
    if (!name)
      throw new ServiceUnavailableException(
        "A instância administrativa do WhatsApp ainda não foi configurada.",
      );
    return name;
  }

  private backupOwner(actor: SessionUser) {
    if (actor.role === "MASTER") return null;
    if (actor.role === "COORDENADOR") return actor.sub;
    throw new ForbiddenException();
  }

  async backups(actor: SessionUser, page: number) {
    if (!Number.isInteger(page) || page < 0 || page > 1000000) throw new BadRequestException();
    const rows = await listBackups(this.db, this.backupOwner(actor), page);
    return { items: rows.slice(0, 10), hasMore: rows.length > 10 };
  }

  async download(actor: SessionUser, id: string) {
    const receipt = await findBackup(this.db, this.backupOwner(actor), id);
    if (!receipt) throw new NotFoundException("Comprovante não encontrado.");
    return receipt.pdf;
  }

  async status(actor: SessionUser) {
    const account = await this.account(actor);
    const instance =
      account.whatsappSenderPhone || account.role === "MASTER"
        ? await evolutionInstance(this.instanceName(account))
        : null;
    const owner = evolutionOwnerNumber(instance?.ownerJid);
    const personal = whatsappRecipient(account.phone);
    const master =
      account.role === "MASTER"
        ? account
        : await whatsappSettingsRepository.findFirstUserForStatus(this.db);
    const publicUrl = whatsappInvitationUrl(master?.whatsappInvitationUrl);
    const connected = instance?.connectionStatus === "open";
    const sender =
      account.whatsappSenderPhone ?? (account.role === "MASTER" && connected ? owner : null);
    return {
      personalPhone: account.phone,
      senderPhone: sender ? `+${sender}` : null,
      connection: connected
        ? owner && owner === sender && owner !== personal
          ? "connected"
          : "mismatch"
        : instance?.connectionStatus === "connecting"
          ? "pairing"
          : "disconnected",
      publicUrlReady: !!publicUrl,
      ...(account.role === "MASTER" ? { publicUrl: publicUrl?.href ?? "" } : {}),
    };
  }

  async pair(actor: SessionUser, dto: WhatsAppSenderDto) {
    const account = await this.account(actor);
    const sender = whatsappRecipient(dto.phone);
    const personal = whatsappRecipient(account.phone);
    if (!sender)
      throw new BadRequestException(
        "Informe um número de envio válido, com DDD ou código do país.",
      );
    if (!personal && account.role === "COORDENADOR")
      throw new BadRequestException("Salve primeiro seu WhatsApp pessoal em Meu perfil.");
    if (sender === personal)
      throw new BadRequestException(
        "O número de envio precisa ser diferente do seu WhatsApp pessoal.",
      );

    const name = this.instanceName(account);
    const adminName = environment.EVOLUTION_INSTANCE_NAME?.trim();
    const [instance, adminInstance] = await Promise.all([
      evolutionInstance(name),
      account.role === "COORDENADOR" && adminName ? evolutionInstance(adminName) : null,
    ]);
    if (
      adminInstance?.connectionStatus === "open" &&
      evolutionOwnerNumber(adminInstance.ownerJid) === sender
    )
      throw new ConflictException("Esse número já é usado pela instância administrativa.");
    if (instance?.connectionStatus === "open" && evolutionOwnerNumber(instance.ownerJid) !== sender)
      throw new ConflictException("Desconecte o número vinculado antes de parear outro.");
    if (instance?.connectionStatus === "connecting" && account.whatsappSenderPhone !== sender)
      throw new ConflictException("Desconecte o pareamento em andamento antes de mudar o número.");
    try {
      await whatsappSettingsRepository.updateUserForPair(this.db, account, sender);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        throw new ConflictException("Esse número de envio já está reservado para outra conta.");
      throw error;
    }

    if (instance?.connectionStatus === "open") return { qrCode: null };
    if (!instance) {
      const created = await evolutionRequest("/instance/create", "POST", {
        instanceName: name,
        integration: "WHATSAPP-BAILEYS",
        qrcode: false,
        groupsIgnore: true,
        readMessages: false,
        readStatus: false,
        syncFullHistory: false,
      });
      if (!created.ok && !(await evolutionInstance(name)))
        throw new ServiceUnavailableException("A Evolution API não conseguiu criar a instância.");
    }
    const response = await evolutionRequest(`/instance/connect/${encodeURIComponent(name)}`);
    if (!response.ok)
      throw new ServiceUnavailableException("Não foi possível gerar o QR Code do WhatsApp.");
    const result = (await response.json()) as { base64?: string };
    const qrCode =
      result.base64 && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(result.base64)
        ? result.base64
        : null;
    return { qrCode };
  }

  async disconnect(actor: SessionUser) {
    const account = await this.account(actor);
    const name = this.instanceName(account);
    const instance = await evolutionInstance(name);
    if (instance && instance.connectionStatus !== "close") {
      const response = await evolutionRequest(
        `/instance/logout/${encodeURIComponent(name)}`,
        "DELETE",
      );
      if (!response.ok)
        throw new ServiceUnavailableException("Não foi possível desconectar o WhatsApp.");
    }
    return { disconnected: true };
  }

  async saveUrl(actor: SessionUser, dto: WhatsAppInvitationUrlDto) {
    if (actor.role !== "MASTER") throw new ForbiddenException();
    const url = dto.url.trim() ? whatsappInvitationUrl(dto.url) : null;
    if (dto.url.trim() && !url)
      throw new BadRequestException("Informe um endereço HTTPS acessível pelos participantes.");
    if (url) url.hash = "";
    await whatsappSettingsRepository.updateUserForSaveUrl(this.db, actor.sub, url);
    return { publicUrl: whatsappInvitationUrl(url?.href)?.href ?? "" };
  }
}
