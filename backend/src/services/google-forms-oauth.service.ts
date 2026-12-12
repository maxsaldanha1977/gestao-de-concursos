import * as googleFormsOauthRepository from "../repositories/google-forms-oauth.repository";
import { Db } from "../repositories/database.repository";
import { Injectable, Logger, BadRequestException, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { decryptGoogleRefreshToken, encryptGoogleRefreshToken } from "./google-tokens.service";
import { googleFormQuestionMap } from "../utils/google-forms";
import { exchangeGoogleAuthorizationCode, googleApiJson } from "./google-api.service";

@Injectable()
export class GoogleFormsOAuthService {
  private readonly logger = new Logger(GoogleFormsOAuthService.name);

  constructor(
    private db: Db,
    private jwt: JwtService,
  ) {}

  async callback(code: string, state: string, authorizationError: string) {
    let success = false;
    let message = "A conexão Google não foi concluída.";
    try {
      if (authorizationError) throw new Error("A autorização Google foi cancelada.");
      if (!code || !state) throw new BadRequestException("Resposta OAuth incompleta.");
      const statePayload = await this.jwt.verifyAsync(state);
      if (statePayload.purpose !== "GOOGLE_FORMS_CONNECT")
        throw new UnauthorizedException("Estado OAuth inválido.");
      const coordinator = await googleFormsOauthRepository.findFirstUserForCallback(
        this.db,
        statePayload,
      );
      if (!coordinator?.participantRegistrationFormId)
        throw new BadRequestException("Salve o link de edição do formulário antes de conectar.");
      const tokens = await exchangeGoogleAuthorizationCode(code);
      const refreshToken =
        String(tokens.refresh_token || "").trim() ||
        (coordinator.participantGoogleRefreshToken
          ? decryptGoogleRefreshToken(coordinator.participantGoogleRefreshToken)
          : "");
      if (!refreshToken)
        throw new Error(
          "O Google não forneceu acesso offline. Remova o acesso do app na conta Google e tente conectar novamente.",
        );
      const form = await googleApiJson(
        `https://forms.googleapis.com/v1/forms/${encodeURIComponent(coordinator.participantRegistrationFormId)}`,
        String(tokens.access_token),
      );
      const questionMap = googleFormQuestionMap(form);
      await googleFormsOauthRepository.updateUserForCallback(
        this.db,
        coordinator,
        encryptGoogleRefreshToken(refreshToken),
        questionMap,
      );
      success = true;
      message = "Conta Google conectada. As respostas serão sincronizadas automaticamente.";
    } catch (error: any) {
      this.logger.error(
        `Falha ao conectar Google Forms: ${String(error?.message || error).slice(0, 500)}`,
      );
      message =
        String(error?.message || "").slice(0, 400) ||
        "Não foi possível conectar. Verifique as permissões e tente novamente.";
    }
    return { success, message };
  }
}
