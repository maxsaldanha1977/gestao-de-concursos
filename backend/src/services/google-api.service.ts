import { environment } from "../config/environment";
import { ServiceUnavailableException } from "@nestjs/common";
import { getGoogleOAuthRedirectUrl } from "../config/google-forms.config";

export async function googleApiJson(url: string, accessToken: string) {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const text = await response.text();
  let result: any = {};
  if (text) {
    try {
      result = JSON.parse(text);
    } catch {
      throw new Error("O Google retornou uma resposta inválida.");
    }
  }
  if (!response.ok)
    throw new Error(
      `Google Forms API (${response.status}): ${result.error?.message || "Não foi possível acessar o formulário."}`,
    );
  return result;
}

export async function exchangeGoogleAuthorizationCode(code: string) {
  const clientId = environment.GOOGLE_OAUTH_CLIENT_ID || "";
  const clientSecret = environment.GOOGLE_OAUTH_CLIENT_SECRET || "";
  const redirectUri = getGoogleOAuthRedirectUrl();
  if (!clientId || !clientSecret || !redirectUri)
    throw new ServiceUnavailableException(
      "A conexão Google não está configurada pelo administrador.",
    );
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const result: any = await response.json();
  if (!response.ok || !result.access_token)
    throw new Error(
      `O Google não concluiu a autorização: ${result.error_description || result.error || "tente novamente."}`,
    );
  return result;
}
