import { BadRequestException } from "@nestjs/common";
import { createHash } from "node:crypto";

export function hashParticipantFormToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function getGoogleFormEditDetails(value: string) {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new BadRequestException("Informe o link de edição do Google Forms.");
  }
  const match = url.pathname.match(/^\/forms\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]+)\/edit\/?$/);
  if (
    url.protocol !== "https:" ||
    url.hostname !== "docs.google.com" ||
    url.username ||
    url.password ||
    !match
  )
    throw new BadRequestException(
      "Use o link de edição do formulário (docs.google.com/forms/d/.../edit).",
    );
  return { url: url.toString(), id: match[1] };
}

export function googleFormQuestionMap(form: any): Record<string, string> {
  const questionMap: Record<string, string> = {};
  for (const item of form.items || []) {
    const questionId = item.questionItem?.question?.questionId;
    const title = String(item.title || "").trim();
    if (questionId && title) questionMap[String(questionId)] = title;
  }
  const requiredTitles = ["Nome completo", "E-mail", "CPF", "WhatsApp"];
  const availableTitles = new Set(Object.values(questionMap));
  const missing = requiredTitles.filter((title) => !availableTitles.has(title));
  if (missing.length)
    throw new BadRequestException(
      `O formulário precisa conter estas perguntas: ${missing.join(", ")}.`,
    );
  return questionMap;
}

export function normalizeGoogleFormPixType(value: unknown) {
  const normalized = String(value || "")
    .trim()
    .toLocaleLowerCase("pt-BR");
  const types: Record<string, string> = {
    cpf: "CPF",
    cnpj: "CNPJ",
    telefone: "TELEFONE",
    "e-mail": "EMAIL",
    email: "EMAIL",
    aleatória: "ALEATORIA",
    aleatoria: "ALEATORIA",
  };
  return (
    types[normalized] ||
    String(value || "")
      .trim()
      .toUpperCase()
  );
}

export function validateGoogleResourceUrl(value: string, resource: "form" | "sheet") {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new BadRequestException("Informe um link válido do Google.");
  }
  if (url.protocol !== "https:" || url.username || url.password)
    throw new BadRequestException("O link deve usar HTTPS.");
  const validForm =
    resource === "form" &&
    ((url.hostname === "forms.gle" && /^\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)) ||
      (url.hostname === "docs.google.com" &&
        /^\/forms\/(?:u\/\d+\/)?d\/(?:e\/)?[A-Za-z0-9_-]+\/(?:viewform|edit)\/?$/.test(
          url.pathname,
        )));
  const validSheet =
    resource === "sheet" &&
    url.hostname === "docs.google.com" &&
    /^\/spreadsheets\/d\/[A-Za-z0-9_-]+(?:\/(?:edit|view))?\/?$/.test(url.pathname);
  if (!validForm && !validSheet)
    throw new BadRequestException(
      resource === "form"
        ? "Informe o link público de um formulário do Google Forms."
        : "Informe o link de uma planilha do Google Sheets.",
    );
  return url.toString();
}

export function publicForm(value?: string | null) {
  if (!value) return null;
  try {
    const url = new URL(validateGoogleResourceUrl(value, "form"));
    if (url.hostname === "docs.google.com" && !url.pathname.match(/\/viewform\/?$/)) return null;
    return url.href;
  } catch {
    return null;
  }
}
