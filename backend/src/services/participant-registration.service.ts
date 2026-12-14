import { normalizeWhatsApp } from "../utils/phone";
import * as participantRegistrationRepository from "../repositories/participant-registration.repository";
import { Db } from "../repositories/database.repository";
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from "@nestjs/common";
import { ParticipantFormSubmissionDto } from "../models/participants.dto";
import { isEmail } from "class-validator";
import { normalizeParticipantCpf, participantPixDetails } from "../utils/participant";
import { sendEmail } from "../config/mail.config";

@Injectable()
export class ParticipantRegistrationService {
  constructor(private db: Db) {}
  async acceptForCoordinator(coordinatorId: string, d: ParticipantFormSubmissionDto) {
    const coordinator =
      await participantRegistrationRepository.findFirstUserForAcceptForCoordinator(
        this.db,
        coordinatorId,
      );
    if (!coordinator) throw new NotFoundException("O coordenador não está ativo.");
    const email = d.email.trim().toLowerCase();
    if (!isEmail(email)) throw new BadRequestException("Informe um e-mail válido.");
    const name = d.name.trim();
    if (!name) throw new BadRequestException("Informe o nome completo.");
    const cpf = normalizeParticipantCpf(d.cpf);
    if (!cpf) throw new BadRequestException("Informe um CPF válido.");
    const phone = normalizeWhatsApp(d.phone);
    if (!phone)
      throw new BadRequestException("Informe um WhatsApp válido.");
    const pix = participantPixDetails(d.pixKey, d.pixKeyType);
    const sourceResponseId = String(d.responseId || "").trim() || null;
    if (sourceResponseId && sourceResponseId.length > 255)
      throw new BadRequestException("Identificador de resposta inválido.");

    if (sourceResponseId) {
      const previous =
        await participantRegistrationRepository.findParticipantRegistrationRequestForAcceptForCoordinator(
          this.db,
          sourceResponseId,
        );
      if (previous) {
        if (previous.coordinatorId !== coordinator.id)
          throw new ConflictException("A resposta já foi associada a outro coordenador.");
        return {
          accepted: true,
          duplicate: true,
          requestId: previous.id,
          status: previous.status,
        };
      }
    }

    const existing = await participantRegistrationRepository.findUserForAcceptForCoordinator(
      this.db,
      email,
    );
    if (existing && existing.role !== "PARTICIPANTE")
      throw new ConflictException("O e-mail informado pertence a uma conta de coordenador.");
    if (existing?.cpf && existing.cpf !== cpf)
      throw new ConflictException("O CPF enviado não corresponde à conta já existente.");
    const duplicateCpf =
      await participantRegistrationRepository.findUserByCpfForAcceptForCoordinator(this.db, cpf);
    if (duplicateCpf && duplicateCpf.id !== existing?.id)
      throw new ConflictException("Este CPF já está cadastrado.");
    if (existing) {
      const rosterEntry =
        await participantRegistrationRepository.findCoordinatorParticipantForAcceptForCoordinator(
          this.db,
          coordinator,
          existing,
        );
      if (rosterEntry)
        throw new ConflictException("Este participante já está cadastrado com o coordenador.");
    }

    const pending =
      await participantRegistrationRepository.findFirstParticipantRegistrationRequestForAcceptForCoordinator(
        this.db,
        coordinator,
        email,
      );
    if (pending)
      return {
        accepted: true,
        duplicate: true,
        requestId: pending.id,
        status: "PENDING",
      };

    const request =
      await participantRegistrationRepository.createParticipantRegistrationRequestForAcceptForCoordinator(
        this.db,
        coordinator,
        sourceResponseId,
        name,
        email,
        cpf,
        phone,
        pix,
      );
    let coordinatorNotified = true;
    try {
      await sendEmail(
        coordinator.email,
        "Nova solicitação de cadastro de participante",
        `Olá, ${coordinator.name}.\n\n${name} enviou os dados para cadastro na sua equipe. Acesse a plataforma para revisar e aprovar ou rejeitar a solicitação.\n\nO acesso ao sistema é reservado aos coordenadores, assistentes da coordenação e master.`,
      );
    } catch (e: any) {
      await participantRegistrationRepository.updateParticipantRegistrationRequestForAcceptForCoordinator(
        this.db,
        request,
        e,
      );
      coordinatorNotified = false;
    }
    return {
      accepted: true,
      duplicate: false,
      requestId: request.id,
      status: request.status,
      coordinatorNotified,
    };
  }
}
