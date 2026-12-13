import { BadRequestException } from "@nestjs/common";

export function participantPixDetails(keyInput: unknown, typeInput: unknown) {
  const pixKey = String(keyInput || "").trim();
  const pixKeyType = String(typeInput || "").toUpperCase();
  if (pixKey) {
    const digits = pixKey.replace(/\D/g, "");
    const valid =
      pixKeyType === "EMAIL"
        ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pixKey)
        : pixKeyType === "CPF"
          ? digits.length === 11
          : pixKeyType === "CNPJ"
            ? digits.length === 14
            : pixKeyType === "TELEFONE"
              ? digits.length >= 10 && digits.length <= 13
              : pixKeyType === "ALEATORIA"
                ? /^[a-f0-9-]{32,36}$/i.test(pixKey)
                : false;
    if (!valid) throw new BadRequestException("Chave Pix inválida para o tipo selecionado");
  } else if (pixKeyType)
    throw new BadRequestException("Informe a chave Pix ou remova o tipo selecionado");
  return {
    pixKey: pixKey && ["CPF", "CNPJ", "TELEFONE"].includes(pixKeyType)
      ? pixKey.replace(/\D/g, "")
      : pixKey || null,
    pixKeyType: pixKey ? pixKeyType : null,
  };
}

export function normalizeParticipantCpf(value: unknown): string | null {
  const cpf = String(value || "").replace(/\D/g, "");
  if (!cpf) return null;
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf))
    throw new BadRequestException("Informe um CPF válido.");
  for (let checkIndex = 9; checkIndex <= 10; checkIndex++) {
    let sum = 0;
    for (let index = 0; index < checkIndex; index++)
      sum += Number(cpf[index]) * (checkIndex + 1 - index);
    const remainder = (sum * 10) % 11;
    const checkDigit = remainder === 10 ? 0 : remainder;
    if (Number(cpf[checkIndex]) !== checkDigit)
      throw new BadRequestException("Informe um CPF válido.");
  }
  return cpf;
}
