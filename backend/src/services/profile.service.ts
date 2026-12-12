import type { SessionUser } from "../models/session.model";
import { environment } from "../config/environment";
import * as profileRepository from "../repositories/profile.repository";
import { Db } from "../repositories/database.repository";
import {
  Injectable,
  ForbiddenException,
  BadRequestException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { RpaTemplateDto, ProfileDto, ParticipantRegistrationLinksDto } from "../models/profile.dto";
import { getGoogleFormEditDetails } from "../utils/google-forms";
import { getGoogleOAuthRedirectUrl } from "../config/google-forms.config";
import { whatsappRecipient } from "./whatsapp-invitations.service";

@Injectable()
export class ProfileService {
  constructor(
    private db: Db,
    private jwt: JwtService,
  ) {}

  async read(actor: SessionUser) {
    const select: any = {
      id: true,
      name: true,
      email: true,
      role: true,
      deletionRequestedAt: true,
    };
    if (actor.role !== "MASTER")
      Object.assign(select, { phone: true, pixKey: true, pixKeyType: true });
    if (actor.role === "COORDENADOR")
      Object.assign(select, {
        participantRegistrationFormUrl: true,
        participantRegistrationSheetUrl: true,
        participantRegistrationFormEditUrl: true,
        participantRegistrationFormId: true,
        participantGoogleRefreshToken: true,
        participantGoogleLastSyncAt: true,
        participantGoogleSyncError: true,
      });
    const profile = await profileRepository.requireUserForRead(this.db, actor.sub, select);
    if (actor.role === "COORDENADOR") {
      const googleFormsConnected = Boolean(profile.participantGoogleRefreshToken);
      delete profile.participantGoogleRefreshToken;
      return {
        ...profile,
        googleFormsConnected,
        googleFormsOAuthAvailable: Boolean(
          environment.GOOGLE_OAUTH_CLIENT_ID &&
          environment.GOOGLE_OAUTH_CLIENT_SECRET &&
          getGoogleOAuthRedirectUrl(),
        ),
      };
    }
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
    if (actor.role === "MASTER" && (d.pixKey !== undefined || d.pixKeyType !== undefined))
      throw new ForbiddenException("O perfil master não utiliza chave Pix");
    const pixKey = String(d.pixKey || "").trim();
    const type = String(d.pixKeyType || "").toUpperCase();
    if (pixKey) {
      const digits = pixKey.replace(/\D/g, "");
      const valid =
        type === "EMAIL"
          ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pixKey)
          : type === "CPF"
            ? digits.length === 11
            : type === "CNPJ"
              ? digits.length === 14
              : type === "TELEFONE"
                ? digits.length >= 10 && digits.length <= 13
                : type === "ALEATORIA"
                  ? /^[a-f0-9-]{32,36}$/i.test(pixKey)
                  : false;
      if (!valid) throw new BadRequestException("Chave Pix inválida para o tipo selecionado");
    } else if (type)
      throw new BadRequestException("Informe a chave Pix ou remova o tipo selecionado");
    let recoveryDestinationChanged = false;
    if (actor.role === "COORDENADOR") {
      const account = await profileRepository.requireUserForUpdate(this.db, actor.sub);
      const recipient = whatsappRecipient(d.phone ?? null);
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
      pixKey,
      type,
      recoveryDestinationChanged,
    );
  }

  async updateParticipantRegistrationLinks(actor: SessionUser, d: ParticipantRegistrationLinksDto) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const formDetails = getGoogleFormEditDetails(d.participantRegistrationFormEditUrl);
    const previous = await profileRepository.requireUserForUpdateParticipantRegistrationLinks(
      this.db,
      actor.sub,
    );
    const formChanged = previous.participantRegistrationFormId !== formDetails.id;
    const links = await profileRepository.updateUserForUpdateParticipantRegistrationLinks(
      this.db,
      actor.sub,
      d,
      formDetails,
      formChanged,
    );
    return {
      ...links,
      googleFormsConnected: formChanged ? false : Boolean(previous.participantGoogleRefreshToken),
    };
  }

  async connectGoogleForms(actor: SessionUser) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const clientId = environment.GOOGLE_OAUTH_CLIENT_ID || "";
    const redirectUrl = getGoogleOAuthRedirectUrl();
    if (!clientId || !environment.GOOGLE_OAUTH_CLIENT_SECRET || !redirectUrl)
      throw new ServiceUnavailableException(
        "A conexão Google ainda não foi configurada pelo administrador.",
      );
    const coordinator = await profileRepository.requireUserForConnectGoogleForms(
      this.db,
      actor.sub,
    );
    if (!coordinator.participantRegistrationFormId)
      throw new BadRequestException("Salve primeiro o link de edição do Google Forms no perfil.");
    const state = await this.jwt.signAsync(
      { sub: actor.sub, purpose: "GOOGLE_FORMS_CONNECT" },
      { expiresIn: "10m" },
    );
    const authorizationUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authorizationUrl.search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUrl,
      response_type: "code",
      scope: [
        "openid",
        "email",
        "https://www.googleapis.com/auth/forms.body.readonly",
        "https://www.googleapis.com/auth/forms.responses.readonly",
      ].join(" "),
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "true",
      state,
    }).toString();
    return { authorizationUrl: authorizationUrl.toString() };
  }
}
