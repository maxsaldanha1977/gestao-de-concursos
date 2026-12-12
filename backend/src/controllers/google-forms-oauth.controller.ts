import { environment } from "../config/environment";
import { Controller, Query, Res } from "@nestjs/common";
import { GoogleFormsOAuthService } from "../services/google-forms-oauth.service";
import { googleFormsOAuthRoutes } from "../routes/google-forms-oauth.routes";

@Controller(googleFormsOAuthRoutes.base)
export class GoogleFormsOAuthController {
  constructor(private readonly service: GoogleFormsOAuthService) {}

  @googleFormsOAuthRoutes.callback
  async callback(
    @Query("code") code: string,
    @Query("state") state: string,
    @Query("error") authorizationError: string,
    @Res() response: any,
  ) {
    const { success, message } = await this.service.callback(code, state, authorizationError);
    const origin = JSON.stringify(environment.WEB_ORIGIN || "http://localhost:4200").replace(
      /</g,
      "\\u003c",
    );
    const payload = JSON.stringify({
      type: "google-forms-oauth",
      success,
      message,
    }).replace(/</g, "\\u003c");
    response
      .status(success ? 200 : 400)
      .type("html")
      .send(
        `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Conexão Google</title><body><p>${success ? "Conta Google conectada. Esta janela será fechada." : "Não foi possível conectar a conta Google. Volte ao sistema para ver os detalhes."}</p><script>if (window.opener) window.opener.postMessage(${payload}, ${origin}); window.close();</script></body></html>`,
      );
  }
}
