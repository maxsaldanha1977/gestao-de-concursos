export const eventNoticeTypes = ["payment", "training", "rsvp", "invitation"] as const;

export type EventNoticeType = (typeof eventNoticeTypes)[number];

export const defaultNoticeMessages: Record<EventNoticeType, string> = {
  invitation: "Você recebeu um convite para participar de {{evento}}. Para consultar e confirmar sua participação, abra este link:",
  payment: "Olá, {{nome}}! O pagamento referente ao evento {{evento}} foi efetuado.",
  training: "Olá, {{nome}}! Acesse o treinamento online de {{evento}}.",
  rsvp: "Olá, {{nome}}! Você faz parte da equipe de {{evento}}. Informe se vai comparecer.",
};

export type RsvpToken = { purpose: string; participationId: string; date: string };

export const defaultRegistrationInvite = [
  "Olá! {{coordenador}} convida você a fazer seu pré-cadastro como participante. Preencha este formulário:",
  "{{formulario}}",
  "",
  "Confira seus dados antes de enviar.",
  "Após o envio, sua solicitação será analisada. Se aprovada, as orientações de acesso serão enviadas para o e-mail cadastrado.",
].join("\n");
