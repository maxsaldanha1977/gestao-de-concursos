import { normalizeWhatsApp } from "../utils/phone";
import { protectSharedParticipant } from "./shared-participant";
import type { SessionUser } from "../models/session.model";
import * as bcrypt from "bcrypt";
import * as participantsRepository from "../repositories/participants.repository";
import { CoordinatorParticipantDto } from "../models/participants.dto";
import { Db } from "../repositories/database.repository";
import {
  Injectable,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { normalizeParticipantCpf, participantPixDetails } from "../utils/participant";
import { randomBytes } from "node:crypto";
import { sendEmail } from "../config/mail.config";

@Injectable()
export class ParticipantsService {
  constructor(private db: Db) {}

  async list(actor: SessionUser) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const roster = await participantsRepository.listCoordinatorParticipantForList(
      this.db,
      actor.sub,
    );
    return roster.map(({ participant: { participations, ...participant } }) => ({
      ...participant,
      hasEventWithCoordinator: participations.length > 0,
      workedWithCoordinator: participations.some(({ attendance }) => attendance === "PRESENTE"),
      participations: participations.map(({ attendance, ...participation }) => participation),
    }));
  }

  async directory(actor: SessionUser) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const rows = await participantsRepository.listUserForDirectory(this.db, actor.sub);
    return rows.map(({ participations, _count, ...person }) => ({
      ...person,
      hasEventWithCoordinator: _count.participations > 0,
      workedWithCoordinator: participations.some(({ event }) => event.coordinatorId === actor.sub),
      contests: participations.map(({ event: { coordinatorId, ...contest } }) => contest),
    }));
  }

  async registrationRequests(actor: SessionUser) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const requests =
      await participantsRepository.listParticipantRegistrationRequestForRegistrationRequests(
        this.db,
        actor.sub,
      );
    return requests.map(({ participant, ...request }) => ({
      ...request,
      name: request.name || participant?.name || "Participante",
      email: request.email || participant?.email || "",
      cpf: request.cpf || participant?.cpf || "",
      phone: request.phone || participant?.phone || null,
    }));
  }

  async create(actor: SessionUser, d: CoordinatorParticipantDto) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const email = d.email.trim().toLowerCase();
    const name = d.name.trim();
    if (!name) throw new BadRequestException("Informe o nome do participante");
    const cpf = normalizeParticipantCpf(d.cpf);
    const phone = normalizeWhatsApp(d.phone);
    const pix = participantPixDetails(d.pixKey, d.pixKeyType);
    const existing = await participantsRepository.findUserForCreate(this.db, email);
    if (existing && existing.role !== "PARTICIPANTE")
      throw new ConflictException("Este e-mail pertence a um coordenador");
    if (
      existing &&
      !(await participantsRepository.findCoordinatorParticipantForCreate(
        this.db,
        actor.sub,
        existing,
      ))
    ) {
      throw new ConflictException(
        "Já existe um cadastro. Selecione o participante pelo catálogo e envie um convite pelo evento.",
      );
    }
    const duplicateCpf = cpf
      ? await participantsRepository.findUserByCpfForCreate(this.db, cpf)
      : null;
    if (duplicateCpf && duplicateCpf.id !== existing?.id)
      throw new ConflictException("Este CPF já está cadastrado.");
    const temporaryPassword = existing ? undefined : randomBytes(18).toString("base64url");
    const passwordHash = temporaryPassword ? await bcrypt.hash(temporaryPassword, 12) : undefined;
    const participant = await this.db.$transaction(async (tx) => {
      if (existing) await protectSharedParticipant(tx, actor.sub, existing.id,
        { name, email, cpf: cpf || existing.cpf, phone, ...pix });
      const user = existing
        ? await participantsRepository.updateUserForCreate(tx, existing, name, cpf, phone, pix)
        : await participantsRepository.createUserForCreate(
            tx,
            email,
            name,
            cpf,
            phone,
            pix,
            passwordHash,
          );
      await participantsRepository.upsertCoordinatorParticipantForCreate(tx, actor.sub, user);
      return user;
    });
    return {
      participant: {
        id: participant.id,
        name: participant.name,
        email: participant.email,
        cpf: participant.cpf,
        phone: participant.phone,
        pixKey: participant.pixKey,
        pixKeyType: participant.pixKeyType,
      },
      createdAccount: !existing,
    };
  }

  async update(actor: SessionUser, participantId: string, d: CoordinatorParticipantDto) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const rosterEntry = await participantsRepository.findCoordinatorParticipantForUpdate(
      this.db,
      actor.sub,
      participantId,
    );
    if (!rosterEntry) throw new NotFoundException("Participante não está na sua lista");
    const currentParticipant = await participantsRepository.requireUserForUpdate(
      this.db,
      participantId,
    );
    const email = d.email.trim().toLowerCase();
    const name = d.name.trim();
    if (!name) throw new BadRequestException("Informe o nome do participante");
    const cpf = d.cpf === undefined ? currentParticipant.cpf : normalizeParticipantCpf(d.cpf);
    const duplicate = await participantsRepository.findUserForUpdate(this.db, email);
    if (duplicate && duplicate.id !== participantId)
      throw new ConflictException("Este e-mail já está sendo usado");
    const duplicateCpf = cpf
      ? await participantsRepository.findUserByCpfForUpdate(this.db, cpf)
      : null;
    if (duplicateCpf && duplicateCpf.id !== participantId)
      throw new ConflictException("Este CPF já está cadastrado.");
    const phone = normalizeWhatsApp(d.phone);
    const pix = participantPixDetails(d.pixKey, d.pixKeyType);
    await protectSharedParticipant(this.db, actor.sub, participantId, { name, email, cpf, phone, ...pix });
    const participant = await participantsRepository.updateUserForUpdate(
      this.db,
      participantId,
      name,
      email,
      cpf,
      phone,
      pix,
    );
    return participant;
  }

  async remove(actor: SessionUser, participantId: string) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const result = await participantsRepository.deleteManyCoordinatorParticipantForRemove(
      this.db,
      actor.sub,
      participantId,
    );
    if (!result.count) throw new NotFoundException("Participante não está na sua lista");
    return { participantId };
  }

  async approveRegistrationRequest(actor: SessionUser, requestId: string) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const approval = await this.db.$transaction(async (tx) => {
      const claimed =
        await participantsRepository.updateManyParticipantRegistrationRequestForApproveRegistrationRequest(
          tx,
          requestId,
          actor.sub,
        );
      if (!claimed.count) throw new NotFoundException("A solicitação não está mais pendente.");
      const request =
        await participantsRepository.requireParticipantRegistrationRequestForApproveRegistrationRequest(
          tx,
          requestId,
        );
      if (!request.name || !request.email || !request.cpf)
        throw new BadRequestException(
          "Os dados da solicitação não estão disponíveis para aprovação.",
        );
      request.phone = normalizeWhatsApp(request.phone);
      const { name, email, cpf } = request;
      const existing = await participantsRepository.findUserForApproveRegistrationRequest(
        tx,
        email,
      );
      if (existing && existing.role !== "PARTICIPANTE")
        throw new ConflictException("O e-mail informado pertence a uma conta de coordenador.");
      if (existing?.cpf && existing.cpf !== cpf)
        throw new ConflictException("O CPF enviado não corresponde à conta já existente.");
      const duplicateCpf = await participantsRepository.findUserByCpfForApproveRegistrationRequest(
        tx,
        cpf,
      );
      if (duplicateCpf && duplicateCpf.id !== existing?.id)
        throw new ConflictException("Este CPF já está cadastrado.");
      const createdAccount = !existing;
      const temporaryPassword = createdAccount ? randomBytes(18).toString("base64url") : null;
      const pix = participantPixDetails(request.pixKey, request.pixKeyType);
      if (existing) await protectSharedParticipant(tx, actor.sub, existing.id,
        { name, email, cpf, phone: request.phone, ...pix });
      const user = existing
        ? await participantsRepository.updateUserForApproveRegistrationRequest(
            tx,
            existing,
            name,
            cpf,
            request,
            pix,
          )
        : await participantsRepository.createUserForApproveRegistrationRequest(
            tx,
            await bcrypt.hash(temporaryPassword!, 12),
            name,
            email,
            cpf,
            request,
            pix,
          );
      await participantsRepository.upsertCoordinatorParticipantForApproveRegistrationRequest(
        tx,
        actor.sub,
        user,
      );
      await participantsRepository.updateParticipantRegistrationRequestForApproveRegistrationRequest(
        tx,
        request,
        user,
        createdAccount,
      );
      return { user, createdAccount };
    });

    await participantsRepository.updateApprovalDelivery(this.db, requestId);
    await participantsRepository.createAuditLogForApproveRegistrationRequest(
      this.db,
      actor.sub,
      requestId,
      approval,
    );
    return {
      requestId,
      participantId: approval.user.id,
      createdAccount: approval.createdAccount,
    };
  }

  async rejectRegistrationRequest(actor: SessionUser, requestId: string) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const result =
      await participantsRepository.updateManyParticipantRegistrationRequestForRejectRegistrationRequest(
        this.db,
        requestId,
        actor.sub,
      );
    if (!result.count) throw new NotFoundException("A solicitação não está mais pendente.");
    await participantsRepository.createAuditLogForRejectRegistrationRequest(
      this.db,
      actor.sub,
      requestId,
    );
    return { requestId, status: "REJECTED" };
  }

  async retryRegistrationNotification(actor: SessionUser, requestId: string) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const request =
      await participantsRepository.findFirstParticipantRegistrationRequestForRetryRegistrationNotification(
        this.db,
        requestId,
        actor.sub,
      );
    if (!request) throw new NotFoundException("Solicitação pendente não encontrada.");
    try {
      await sendEmail(
        request.coordinator.email,
        "Nova solicitação de cadastro de participante",
        `Olá, ${request.coordinator.name}.\n\n${request.name || "Um participante"} enviou os dados para cadastro na sua equipe. Acesse a plataforma para revisar e aprovar ou rejeitar a solicitação.\n\nO acesso ao sistema é reservado aos coordenadores, assistentes da coordenação e master.`,
      );
      await participantsRepository.updateParticipantRegistrationRequestForRetryRegistrationNotification(
        this.db,
        requestId,
      );
      return { sent: true };
    } catch (e: any) {
      await participantsRepository.markNotificationRetryFailed(this.db, requestId, e);
      return {
        sent: false,
        message:
          "Não foi possível enviar o aviso. A solicitação continua disponível na plataforma.",
      };
    }
  }

  async retryRegistrationCredentials(actor: SessionUser, requestId: string) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const request =
      await participantsRepository.findFirstParticipantRegistrationRequestForRetryRegistrationCredentials(
        this.db,
        requestId,
        actor.sub,
      );
    if (!request?.participant)
      throw new NotFoundException("Não há credenciais pendentes de reenvio para esta solicitação.");
    const assistant =
      await participantsRepository.findFirstEventAssistantForRetryRegistrationCredentials(
        this.db,
        request.participant.id,
      );
    if (!assistant)
      throw new ForbiddenException(
        "Somente assistentes da coordenação podem receber credenciais de acesso",
      );
    const password = randomBytes(18).toString("base64url");
    try {
      await sendEmail(
        request.participant.email,
        "Acesso à Gestão de Concursos",
        `Olá, ${request.participant.name}.\n\nSeu login é ${request.participant.email} e sua nova senha provisória é ${password}. No próximo acesso, crie uma nova senha pessoal.`,
      );
      await participantsRepository.updateUserForRetryRegistrationCredentials(
        this.db,
        await bcrypt.hash(password, 12),
        request.participant.id,
      );
      await participantsRepository.updateParticipantRegistrationRequestForRetryRegistrationCredentials(
        this.db,
        requestId,
      );
      await participantsRepository.createAuditLogForRetryRegistrationCredentials(
        this.db,
        actor.sub,
        requestId,
      );
      return { sent: true };
    } catch (e: any) {
      await participantsRepository.markCredentialsRetryFailed(this.db, requestId, e);
      return {
        sent: false,
        message:
          "Não foi possível enviar a senha provisória. A senha atual continua válida; verifique o serviço de e-mail e tente novamente.",
      };
    }
  }
}
