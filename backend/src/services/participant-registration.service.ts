import * as bcrypt from "bcrypt";
import { normalizeWhatsApp } from "../utils/phone";
import * as participantRegistrationRepository from "../repositories/participant-registration.repository";
import { Db } from "../repositories/database.repository";
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from "@nestjs/common";
import { ParticipantSignupDto } from "../models/participants.dto";
import { isEmail } from "class-validator";
import { normalizeParticipantCpf } from "../utils/participant";
import { sendEmail } from "../config/mail.config";

@Injectable()
export class ParticipantRegistrationService {
  constructor(private db: Db) {}

  async resolveCoordinator(reference: string) {
    const coordinator =
      await participantRegistrationRepository.findFirstUserForAcceptForCoordinator(
        this.db,
        reference.trim().toLowerCase(),
      );
    if (!coordinator) throw new NotFoundException("O coordenador não está ativo.");
    return coordinator;
  }

  async submit(d: ParticipantSignupDto) {
    const coordinator = await this.resolveCoordinator(d.coordinator);
    const email = d.email.trim().toLowerCase();
    if (!isEmail(email)) throw new BadRequestException("Informe um e-mail válido.");
    const name = d.name.trim();
    if (name.length < 2) throw new BadRequestException("Informe o nome completo.");
    const cpf = normalizeParticipantCpf(d.cpf);
    if (!cpf) throw new BadRequestException("Informe um CPF válido.");
    const phone = normalizeWhatsApp(d.phone);
    if (!phone)
      throw new BadRequestException("Informe um WhatsApp válido.");
    const existing = await participantRegistrationRepository.findUserForAcceptForCoordinator(
      this.db,
      email,
    );
    if (existing && existing.role !== "PARTICIPANTE")
      throw new ConflictException("O e-mail informado pertence a uma conta de coordenador.");
    if (existing && (!existing.active || existing.mustChangePassword))
      throw new ConflictException("Entre na conta e conclua o primeiro acesso. Se necessário, use Esqueci minha senha.");
    if (!d.password?.trim() || Buffer.byteLength(d.password) > 72)
      throw new BadRequestException("Informe uma senha válida com até 72 bytes.");
    if (existing && !(await bcrypt.compare(d.password, existing.passwordHash)))
      throw new ConflictException("Para vincular uma conta existente, use a senha atual. Se necessário, use Esqueci minha senha.");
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
    if (pending) {
      if (existing && !pending.participantId) {
        await participantRegistrationRepository.confirmPendingAccount(this.db, pending.id, existing.id);
      }
      return;
    }

    const request =
      await participantRegistrationRepository.createParticipantRegistrationRequestForAcceptForCoordinator(
        this.db,
        coordinator,
        name,
        email,
        cpf,
        phone,
        existing?.id,
        existing ? null : await bcrypt.hash(d.password, 12),
      );
    try {
      await sendEmail(
        coordinator.email,
        "Nova solicitação de cadastro de participante",
        `Olá, ${coordinator.name}.\n\n${name} enviou os dados para cadastro na sua equipe. Acesse a plataforma para revisar e aprovar ou rejeitar a solicitação.`,
      );
    } catch (e: any) {
      await participantRegistrationRepository.updateParticipantRegistrationRequestForAcceptForCoordinator(
        this.db,
        request,
        e,
      );
    }
  }
}
