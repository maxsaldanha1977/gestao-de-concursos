import { environment } from "../config/environment";
import { ServiceUnavailableException } from "@nestjs/common";

export function whatsappRecipient(phone: string | null): string | null {
  const digits = phone?.replace(/\D/g, "") ?? "";
  if (phone?.trim().startsWith("+")) return /^[1-9]\d{9,14}$/.test(digits) ? digits : null;
  if (/^[1-9]\d{9,10}$/.test(digits)) return `55${digits}`;
  return /^55[1-9]\d{9,10}$/.test(digits) ? digits : null;
}

export function coordinatorInstanceName(userId: string): string {
  return `coordenador-${userId}`;
}

export async function evolutionRequest(path: string, method = "GET", body?: object) {
  const apiUrl = URL.parse(environment.EVOLUTION_API_URL?.trim() ?? "");
  const apiKey = environment.EVOLUTION_API_KEY?.trim();
  if (
    !apiUrl ||
    !["http:", "https:"].includes(apiUrl.protocol) ||
    apiUrl.username ||
    apiUrl.password ||
    !apiKey
  ) {
    throw new ServiceUnavailableException("A Evolution API ainda não foi configurada no servidor.");
  }
  try {
    return await fetch(new URL(path, apiUrl), {
      method,
      headers: { apikey: apiKey, "Content-Type": "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ServiceUnavailableException("Não foi possível acessar a Evolution API.");
  }
}

export async function evolutionInstance(instanceName: string) {
  const response = await evolutionRequest(
    `/instance/fetchInstances?instanceName=${encodeURIComponent(instanceName)}`,
  );
  if (response.status === 404) return null;
  if (!response.ok)
    throw new ServiceUnavailableException("Não foi possível consultar a instância no WhatsApp.");
  const instances = (await response.json()) as {
    name: string;
    connectionStatus: string;
    ownerJid?: string;
  }[];
  return instances.find((instance) => instance.name === instanceName) ?? null;
}

export function evolutionOwnerNumber(ownerJid: string | undefined): string | null {
  return ownerJid?.match(/^([1-9]\d{9,14})(?::\d+)?@s\.whatsapp\.net$/)?.[1] ?? null;
}

export function whatsappInvitationUrl(value?: string | null): URL | null {
  const url = URL.parse(
    value?.trim() ||
      environment.WHATSAPP_INVITATION_PUBLIC_URL?.trim() ||
      environment.WEB_ORIGIN ||
      "",
  );
  if (
    !url ||
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  )
    return null;
  return url;
}

export function prepareWhatsAppTextSender(
  instanceName = environment.EVOLUTION_INSTANCE_NAME?.trim(),
) {
  if (!instanceName)
    throw new ServiceUnavailableException("O envio pelo WhatsApp ainda não foi configurado.");
  const endpoint = `/message/sendText/${encodeURIComponent(instanceName)}`;
  return async (recipient: string, text: string) => {
    const response = await evolutionRequest(endpoint, "POST", {
      number: recipient,
      text,
      linkPreview: false,
    });
    if (response.ok) {
      const result = (await response.json()) as { key?: { id?: string } };
      if (result.key?.id) return;
    }
    throw new ServiceUnavailableException(
      "A Evolution API não confirmou o envio. Verifique se o WhatsApp está conectado e tente novamente.",
    );
  };
}

export function prepareWhatsAppInvitation(instanceName: string, publicUrl?: string | null) {
  const send = prepareWhatsAppTextSender(instanceName);
  const invitationUrl = whatsappInvitationUrl(publicUrl);
  if (!invitationUrl) {
    throw new ServiceUnavailableException(
      "Configure o endereço HTTPS público da interface para enviar convites pelo WhatsApp.",
    );
  }

  return async (recipient: string, eventName: string, invitationCode: string) => {
    const link = new URL(invitationUrl);
    link.hash = new URLSearchParams({ convite: invitationCode }).toString();
    const text = `Você recebeu um convite para participar de ${eventName}. Para consultar e confirmar sua participação, abra este link:\n\n${link.href}`;

    await send(recipient, text);
  };
}
