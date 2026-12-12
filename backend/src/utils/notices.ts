import { EventNoticeType, defaultNoticeMessages } from "../models/notices.model";
import { Prisma } from "@prisma/client";

export function noticeMessages(value: Prisma.JsonValue | null): Record<EventNoticeType, string> {
  const overrides = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return {
    payment:
      typeof overrides.payment === "string" ? overrides.payment : defaultNoticeMessages.payment,
    training:
      typeof overrides.training === "string" ? overrides.training : defaultNoticeMessages.training,
    rsvp: typeof overrides.rsvp === "string" ? overrides.rsvp : defaultNoticeMessages.rsvp,
  };
}

export function renderNotice(
  message: string,
  values: Record<"nome" | "evento" | "coordenador", string>,
) {
  return message.replace(
    /{{(nome|evento|coordenador)}}/g,
    (_, field: keyof typeof values) => values[field],
  );
}
