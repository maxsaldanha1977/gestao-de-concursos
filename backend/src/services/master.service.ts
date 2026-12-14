import { hasFinancialHistory } from "../repositories/event-history.repository";
import { storedRecipient } from "../utils/phone";
import type { SessionUser } from "../models/session.model";
import * as bcrypt from "bcrypt";
import * as masterRepository from "../repositories/master.repository";
import { CreateBoardAccountDto } from "../models/board.dto";
import { CreateCoordinatorDto, UpdateCoordinatorDto } from "../models/master.dto";
import { Db } from "../repositories/database.repository";
import {
  Injectable,
  ForbiddenException,
  ConflictException,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { MasterCredentialUpdateDto } from "../models/auth.dto";
import { Prisma } from "@prisma/client";
import { createBoardAccount } from "./board-account.service";
import { randomBytes } from "node:crypto";
import { whatsappRecipient } from "./whatsapp-invitations.service";

@Injectable()
export class MasterService {
  constructor(
    private db: Db,
    private jwt: JwtService,
  ) {}

  private ensure(user: any) {
    if (user.role !== "MASTER") throw new ForbiddenException("Acesso exclusivo ao perfil master");
  }

  listBoardMembers(actor: SessionUser) {
    this.ensure(actor);
    return masterRepository.listUserForListBoardMembers(this.db);
  }

  async createBoardMember(actor: SessionUser, body: CreateBoardAccountDto) {
    this.ensure(actor);
    try {
      const { id, name, email, phone } = await createBoardAccount(
        this.db,
        body.email.trim().toLowerCase(),
        body,
      );
      return { id, name, email, phone };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        throw new ConflictException("Este e-mail já está cadastrado.");
      throw error;
    }
  }

  async updateBoardMember(actor: SessionUser, id: string, body: CreateBoardAccountDto) {
    this.ensure(actor);
    const name = body.name.trim();
    const email = body.email.trim().toLowerCase();
    const recipient = whatsappRecipient(body.phone);
    if (name.length < 2 || !recipient)
      throw new BadRequestException("Informe nome completo e WhatsApp válido com DDD.");
    const phone = storedRecipient(recipient);
    try {
      return await this.db.$transaction(async (tx) => {
        const current = await masterRepository.findBoardAccount(tx, id);
        if (!current) throw new NotFoundException("Responsável da banca não encontrado.");
        const contactChanged = current.email !== email || whatsappRecipient(current.phone) !== recipient;
        const updated = await masterRepository.updateBoardAccount(tx, id, {
          name, email, phone,
          ...(contactChanged && {
            coordinatorRecoveryHash: null,
            coordinatorRecoveryExpiresAt: null,
            passwordSessionVersion: randomBytes(16).toString("hex"),
          }),
        });
        await masterRepository.logBoardAccountChange(tx, actor.sub, id, "BOARD_MEMBER_UPDATED");
        return updated;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        throw new ConflictException("Este e-mail já está cadastrado.");
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025")
        throw new NotFoundException("Responsável da banca não encontrado.");
      throw error;
    }
  }

  async deleteBoardMember(actor: SessionUser, id: string) {
    this.ensure(actor);
    try {
      return await this.db.$transaction(async (tx) => {
        const deleted = await masterRepository.deleteBoardAccount(tx, id);
        await masterRepository.logBoardAccountChange(tx, actor.sub, id, "BOARD_MEMBER_DELETED");
        return deleted;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025")
        throw new NotFoundException("Responsável da banca não encontrado.");
      throw error;
    }
  }

  async updateMasterCredentials(actor: SessionUser, d: MasterCredentialUpdateDto) {
    this.ensure(actor);
    const master = await masterRepository.requireUserForUpdateMasterCredentials(this.db, actor.sub);
    if (!(await bcrypt.compare(d.currentPassword, master.passwordHash)))
      throw new UnauthorizedException("A senha atual está incorreta");
    const name = d.name === undefined ? master.name : d.name.trim();
    const email = d.email === undefined ? master.email : d.email.trim().toLowerCase();
    if (name.length < 2) throw new BadRequestException("Informe seu nome");
    const nameChanged = name !== master.name;
    const emailChanged = email !== master.email;
    const passwordChanged = !!d.password;
    if (!nameChanged && !emailChanged && !passwordChanged)
      throw new BadRequestException("Informe ao menos uma alteração");
    if (passwordChanged && (await bcrypt.compare(d.password!, master.passwordHash)))
      throw new BadRequestException("A nova senha deve ser diferente da senha atual");
    if (emailChanged && (await masterRepository.findUserForUpdateMasterCredentials(this.db, email)))
      throw new ConflictException("Este e-mail já está sendo usado por outra conta");
    const data: any = { name, email };
    if (passwordChanged) data.passwordHash = await bcrypt.hash(d.password!, 12);
    const updated = await masterRepository.updateUserForUpdateMasterCredentials(
      this.db,
      master,
      data,
    );
    await masterRepository.createAuditLogForUpdateMasterCredentials(
      this.db,
      master,
      nameChanged,
      emailChanged,
      passwordChanged,
    );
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

  async createCoordinator(actor: SessionUser, d: CreateCoordinatorDto) {
    this.ensure(actor);
    const email = d.email.trim().toLowerCase();
    const name = d.name.trim();
    const recipient = whatsappRecipient(d.phone);
    if (!recipient)
      throw new BadRequestException("Informe um WhatsApp válido com DDD ou código do país.");
    const fee = Number(d.monthlyFee);
    if (name.length < 2) throw new BadRequestException("Informe o nome completo do coordenador");
    if (
      !Number.isFinite(fee) ||
      fee < 0 ||
      fee > 99999999.99 ||
      Math.abs(fee * 100 - Math.round(fee * 100)) > 1e-7
    )
      throw new BadRequestException(
        "Informe uma mensalidade válida com até duas casas decimais; use 0 para conceder o plano VIP",
      );
    const vipAccess = fee === 0;
    const initialPasswordHash = await bcrypt.hash(randomBytes(32).toString("base64url"), 12);
    let coordinator: any;
    try {
      coordinator = await this.db.$transaction(async (tx) => {
        const user = await masterRepository.createUserForCreateCoordinator(
          tx,
          email,
          name,
          recipient,
          initialPasswordHash,
          vipAccess,
          fee,
        );
        if (!vipAccess) {
          const start = new Date();
          start.setUTCDate(1);
          start.setUTCHours(0, 0, 0, 0);
          const end = new Date(start);
          end.setUTCMonth(end.getUTCMonth() + 1);
          await masterRepository.createSubscriptionInvoiceForCreateCoordinator(
            tx,
            user,
            start,
            end,
            fee,
          );
        }
        return user;
      });
    } catch (e: any) {
      if (e?.code === "P2002") throw new ConflictException("Este e-mail já está cadastrado");
      throw e;
    }
    await masterRepository.createAuditLogForCreateCoordinator(
      this.db,
      actor.sub,
      coordinator,
      vipAccess,
      fee,
    );
    return {
      coordinator: {
        id: coordinator.id,
        name: coordinator.name,
        email: coordinator.email,
        phone: coordinator.phone,
        active: coordinator.active,
        monthlyFee: coordinator.monthlyFee,
        vipAccess: coordinator.vipAccess,
        vipGrantedAt: coordinator.vipGrantedAt,
        createdAt: coordinator.createdAt,
      },
    };
  }

  async coordinators(actor: SessionUser) {
    this.ensure(actor);
    return masterRepository.listUserForCoordinators(this.db);
  }

  async updateCoordinator(actor: SessionUser, id: string, b: UpdateCoordinatorDto) {
    this.ensure(actor);
    const target = await masterRepository.findFirstUserForUpdateCoordinator(this.db, id);
    if (!target) throw new NotFoundException("Coordenador não encontrado");
    const data: Prisma.UserUpdateInput = {};
    if (typeof b.name === "string") {
      const name = b.name.trim();
      if (name.length < 2) throw new BadRequestException("Informe o nome completo do coordenador.");
      data.name = name;
    }
    const email = b.email?.trim().toLowerCase();
    const emailChanged = !!email && email !== target.email;
    if (emailChanged) {
      data.email = email;
      data.passwordSessionVersion = randomBytes(16).toString("hex");
    }

    let phoneChanged = false;
    if (typeof b.phone === "string") {
      const recipient = whatsappRecipient(b.phone);
      if (!recipient)
        throw new BadRequestException("Informe um WhatsApp válido com DDD ou código do país.");
      if (recipient === target.whatsappSenderPhone)
        throw new BadRequestException(
          "O WhatsApp pessoal precisa ser diferente do número de envio.",
        );
      phoneChanged = recipient !== whatsappRecipient(target.phone);
      data.phone = storedRecipient(recipient);
    }
    if (emailChanged || phoneChanged) {
      data.coordinatorRecoveryHash = null;
      data.coordinatorRecoveryExpiresAt = null;
    }

    if (typeof b.active === "boolean") data.active = b.active;
    if (b.monthlyFee !== undefined) {
      const fee = Number(b.monthlyFee);
      if (!Number.isFinite(fee) || fee <= 0)
        throw new BadRequestException(
          "A mensalidade deve ser maior que zero; use o VIP para conceder acesso gratuito",
        );
      data.monthlyFee = fee;
    }
    if (typeof b.vipAccess === "boolean") {
      data.vipAccess = b.vipAccess;
      data.vipGrantedAt = b.vipAccess ? target.vipGrantedAt || new Date() : null;
    }
    let updated;
    try {
      updated = await masterRepository.updateUserForUpdateCoordinator(this.db, id, data);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        throw new ConflictException("Este e-mail já está cadastrado.");
      throw error;
    }
    await masterRepository.createAuditLogForUpdateCoordinator(
      this.db,
      actor.sub,
      id,
      b,
      emailChanged,
      phoneChanged,
    );
    return updated;
  }

  async markInvoicePaid(actor: SessionUser, id: string, invoiceId: string, b: any) {
    this.ensure(actor);
    const invoice = await masterRepository.findFirstSubscriptionInvoiceForMarkInvoicePaid(
      this.db,
      invoiceId,
      id,
    );
    if (!invoice) throw new NotFoundException("Cobrança não encontrada");
    const paidAt = b.paid === false ? null : b.paidAt ? new Date(b.paidAt) : new Date();
    if (paidAt && Number.isNaN(paidAt.getTime()))
      throw new BadRequestException("Data de pagamento inválida");
    return this.db.$transaction(async tx => {
      const updated = await masterRepository.updateSubscriptionInvoiceForMarkInvoicePaid(tx, invoice, paidAt, b);
      const lastPaid = await masterRepository.findLatestPaidInvoice(tx, id);
      await masterRepository.updateUserForMarkInvoicePaid(tx, id, lastPaid);
      await masterRepository.createAuditLogForMarkInvoicePaid(tx, actor.sub, paidAt, invoice);
      return updated;
    });
  }

  async createInvoice(actor: SessionUser, id: string, b: any) {
    this.ensure(actor);
    const coordinator = await masterRepository.findFirstUserForCreateInvoice(this.db, id);
    if (!coordinator) throw new NotFoundException("Coordenador não encontrado");
    if (coordinator.vipAccess)
      throw new BadRequestException("Coordenador com plano VIP não recebe cobrança mensal");
    const start = new Date(String(b.periodStart || ""));
    if (Number.isNaN(start.getTime()))
      throw new BadRequestException("Informe o primeiro dia do mês de referência");
    start.setUTCDate(1);
    start.setUTCHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setUTCMonth(end.getUTCMonth() + 1);
    const amount = Number(b.amount ?? coordinator.monthlyFee);
    if (!Number.isFinite(amount) || amount <= 0)
      throw new BadRequestException("O valor da cobrança deve ser maior que zero");
    const invoice = await this.db.$transaction(async tx => {
      const existing = await masterRepository.invoiceForPeriod(tx, id, start);
      if (existing?.paidAt) throw new ConflictException("Cobrança quitada. Estorne a baixa antes de alterar o valor.");
      const saved = await masterRepository.upsertSubscriptionInvoiceForCreateInvoice(tx, id, start, end, amount, b);
      await masterRepository.createAuditLogForCreateInvoice(tx, actor.sub, saved, amount);
      return saved;
    }, { isolationLevel: "Serializable" });
    return invoice;
  }

  async deleteCoordinator(actor: SessionUser, id: string) {
    this.ensure(actor);
    const target = await masterRepository.findFirstUserForDeleteCoordinator(this.db, id);
    if (!target) throw new NotFoundException("Coordenador não encontrado");
    if (!target.deletionRequestedAt)
      throw new BadRequestException("O coordenador ainda não solicitou a exclusão dos dados");
    const events = await masterRepository.listEventForDeleteCoordinator(this.db, id);
    const eventIds = events.map((e) => e.id);
    await this.db.$transaction(async (tx) => {
      if (await hasFinancialHistory(tx, eventIds) || await masterRepository.hasMailbags(tx, eventIds))
        throw new ConflictException("Há histórico financeiro ou de malotes. Inative a conta para preservar os registros.");
      await masterRepository.createAuditLogForDeleteCoordinator(tx, actor.sub, id, target);
      await masterRepository.deleteManyAssignmentForDeleteCoordinator(tx, eventIds);
      await masterRepository.deleteManyNotificationDeliveryForDeleteCoordinator(tx, eventIds);
      await masterRepository.deleteCoordinatorDeliveries(tx, id);
      await masterRepository.deleteManyEventForDeleteCoordinator(tx, id);
      await masterRepository.updateManyAuditLogForDeleteCoordinator(tx, id);
      await masterRepository.deleteUserForDeleteCoordinator(tx, id);
    });
    return { deleted: true };
  }

  async logs(actor: SessionUser) {
    this.ensure(actor);
    return masterRepository.listAuditLogForLogs(this.db);
  }
}
