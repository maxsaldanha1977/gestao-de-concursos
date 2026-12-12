export const eventNoticeTypes = ["payment", "training", "rsvp"] as const;

export type EventNoticeType = (typeof eventNoticeTypes)[number];

export const defaultNoticeMessages: Record<EventNoticeType, string> = {
  payment: "Olá, {{nome}}! O pagamento referente ao evento {{evento}} foi efetuado.",
  training: "Olá, {{nome}}! Acesse o treinamento online de {{evento}}.",
  rsvp: "Olá, {{nome}}! Você faz parte da equipe de {{evento}}. Informe se vai comparecer.",
};

export type RsvpToken = { purpose: string; participationId: string; date: string };
