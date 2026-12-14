import { scheduledEventDays } from "./schedule";
import type { ScheduledEvent } from "../models/schedule.model";
import { EventNoticeType, defaultNoticeMessages } from "../models/notices.model";
import { Prisma } from "@prisma/client";

export function noticeMessages(value: Prisma.JsonValue | null): Record<EventNoticeType, string> {
  const overrides = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return {
    invitation: typeof overrides.invitation === "string" ? overrides.invitation : defaultNoticeMessages.invitation,
    payment:
      typeof overrides.payment === "string" ? overrides.payment : defaultNoticeMessages.payment,
    training:
      typeof overrides.training === "string" ? overrides.training : defaultNoticeMessages.training,
    rsvp: typeof overrides.rsvp === "string" ? overrides.rsvp : defaultNoticeMessages.rsvp,
  };
}

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function noticeFields(
  event: ScheduledEvent,
  assignments: { function: { name: string; payAmount: Prisma.Decimal | null } }[] = [],
  invitedFunction?: { name: string; payAmount: Prisma.Decimal | null } | null,
) {
  const job = assignments[0]?.function ?? invitedFunction;
  const days = scheduledEventDays(event);
  const arrivals = days.flatMap(({ date, schedule }) => {
    const morning = schedule?.morning?.teamArrival;
    const afternoon = schedule?.afternoon?.teamArrival;
    const time = morning && afternoon && morning !== afternoon
      ? `Manhã: ${morning} / Tarde: ${afternoon}`
      : morning || afternoon;
    if (!time) return [];
    return days.length > 1 ? [`${date.toLocaleDateString("pt-BR", { timeZone: "UTC" })} — ${time}`] : [time];
  });
  return {
    funcao: job?.name || "A definir",
    valorFuncao: job?.payAmount == null ? "A definir" : currency.format(Number(job.payAmount)),
    chegadaEquipe: arrivals.join(" · ") || event.teamArrival || "A definir",
  };
}

export function renderNotice(
  message: string,
  values: Record<"nome" | "evento" | "coordenador", string> & ReturnType<typeof noticeFields>,
) {
  return message.replace(
    /{{(nome|evento|coordenador|funcao|valorFuncao|chegadaEquipe)}}/g,
    (_, field: keyof typeof values) => values[field],
  );
}

export function invitationMessage(
  template: string,
  values: Parameters<typeof renderNotice>[1],
) {
  const extra = [
    !template.includes("{{funcao}}") && `Função: ${values.funcao}`,
    !template.includes("{{valorFuncao}}") && `Valor: ${values.valorFuncao}`,
    !template.includes("{{chegadaEquipe}}") && `Chegada da equipe: ${values.chegadaEquipe}`,
  ].filter(Boolean).join("\n");
  return [renderNotice(template, values), extra].filter(Boolean).join("\n\n");
}
