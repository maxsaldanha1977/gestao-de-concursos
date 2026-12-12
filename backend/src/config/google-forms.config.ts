import { createHash } from "node:crypto";
import { jwtSecret } from "./auth.config";

export function getParticipantRegistrationApiBaseUrl() {
  const value = String(process.env.PARTICIPANT_API_PUBLIC_BASE_URL || "").trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    const path = url.pathname.replace(/\/+$/, "");
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !path.endsWith("/api/v1")
    )
      return null;
    return `${url.origin}${path}`;
  } catch {
    return null;
  }
}

export function getGoogleOAuthRedirectUrl() {
  const apiBaseUrl = getParticipantRegistrationApiBaseUrl();
  return apiBaseUrl ? `${apiBaseUrl}/google-forms/oauth/callback` : null;
}

export function googleTokenEncryptionKey() {
  return createHash("sha256").update(`${jwtSecret}:google-forms-refresh-token`).digest();
}
