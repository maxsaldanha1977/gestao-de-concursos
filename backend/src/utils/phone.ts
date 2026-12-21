import { BadRequestException } from "@nestjs/common";

export function whatsappRecipient(phone: string | null): string | null {
  const digits = phone?.replace(/\D/g, "") ?? "";
  if (phone?.trim().startsWith("+")) return /^[1-9]\d{9,14}$/.test(digits) ? digits : null;
  if (/^[1-9]\d{9,10}$/.test(digits)) return `55${digits}`;
  return /^55[1-9]\d{9,10}$/.test(digits) ? digits : null;
}

// O prefixo internacional distingue números estrangeiros de números locais com DDD.
export function storedRecipient(recipient: string): string {
  return /^55\d{10,11}$/.test(recipient) ? recipient : `+${recipient}`;
}

export function normalizeWhatsApp(phone?: string | null): string | null {
  if (!phone?.trim()) return null;
  const recipient = whatsappRecipient(phone);
  if (!recipient) throw new BadRequestException("Informe um WhatsApp válido com DDD.");
  return storedRecipient(recipient);
}

export function requireWhatsApp(value?: string | null): string {
  const phone = normalizeWhatsApp(value);
  if (!phone) throw new BadRequestException("Informe um WhatsApp válido com DDD.");
  return phone;
}
