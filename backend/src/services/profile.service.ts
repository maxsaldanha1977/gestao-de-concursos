import { defaultRegistrationInvite } from "../models/notices.model";
import { participantPixDetails } from "../utils/participant";
import type { SessionUser } from "../models/session.model";
import * as profileRepository from "../repositories/profile.repository";
import { Db } from "../repositories/database.repository";
import {
  Injectable,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import { RpaTemplateDto, ProfileDto } from "../models/profile.dto";
import { whatsappRecipient } from "./whatsapp-invitations.service";

@Injectable()
export class ProfileService {
  constructor(
    private db: Db,
  ) {}

  async read(actor: SessionUser) {
    const select: any = {
      id: true,
      name: true,
      email: true,
      role: true,
      deletionRequestedAt: true,
    };
    if (actor.role !== "MASTER") select.phone = true;
    if (actor.role !== "MASTER" && actor.role !== "COORDENADOR")
      Object.assign(select, { pixKey: true, pixKeyType: true });
    if (actor.role === "COORDENADOR")
      select.registrationInvite = true;
    const profile = await profileRepository.requireUserForRead(this.db, actor.sub, select);
    if (actor.role === "COORDENADOR")
      return { ...profile, registrationInvite: profile.registrationInvite ?? defaultRegistrationInvite };
    return profile;
  }

  async readRpaTemplate(actor: SessionUser) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const profile = await profileRepository.requireUserForReadRpaTemplate(this.db, actor.sub);
    return { rpaTemplate: profile.rpaTemplate };
  }

  async updateRpaTemplate(actor: SessionUser, d: RpaTemplateDto) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const rpaTemplate = {
      title: d.title.trim(),
      firstStatement: d.firstStatement.trim(),
      firstSignature: d.firstSignature.trim(),
      secondStatement: d.secondStatement.trim(),
      secondSignature: d.secondSignature.trim(),
    };
    if (!rpaTemplate.title)
      throw new BadRequestException("Informe um título para o modelo de RPA.");
    if (
      !rpaTemplate.firstStatement ||
      !rpaTemplate.firstSignature ||
      !rpaTemplate.secondStatement ||
      !rpaTemplate.secondSignature
    )
      throw new BadRequestException(
        "Informe os dois parágrafos e as respectivas assinaturas do RPA.",
      );
    const profile = await profileRepository.updateUserForUpdateRpaTemplate(
      this.db,
      actor.sub,
      rpaTemplate,
    );
    return { rpaTemplate: profile.rpaTemplate };
  }

  async update(actor: SessionUser, d: ProfileDto) {
    if ((actor.role === "MASTER" || actor.role === "COORDENADOR") &&
        (d.pixKey !== undefined || d.pixKeyType !== undefined))
      throw new ForbiddenException("Este perfil não utiliza chave Pix.");
    if (!d.name.trim()) throw new BadRequestException("Informe o nome completo.");
    const pix = participantPixDetails(d.pixKey, d.pixKeyType);
    let recoveryDestinationChanged = false;
    if (actor.role === "COORDENADOR" || actor.role === "PARTICIPANTE") {
      const account = await profileRepository.requireUserForUpdate(this.db, actor.sub);
      const recipient = whatsappRecipient(d.phone ?? null);
      if (!recipient) throw new BadRequestException("Informe o WhatsApp para recuperar o acesso.");
      if (account.whatsappSenderPhone && recipient === account.whatsappSenderPhone)
        throw new BadRequestException(
          "O WhatsApp pessoal precisa ser diferente do número de envio.",
        );
      recoveryDestinationChanged = recipient !== whatsappRecipient(account.phone);
    }
    return profileRepository.updateUserForUpdate(
      this.db,
      actor.sub,
      actor.role,
      d,
      pix.pixKey ?? "",
      pix.pixKeyType ?? "",
      recoveryDestinationChanged,
    );
  }
}
