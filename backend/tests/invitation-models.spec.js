const { noticeMessages, renderNotice } = require("../dist/utils/notices");
const { EventNoticesService } = require("../dist/services/event-notices.service");

const actor = { role: "COORDENADOR", sub: "owner" };
const legacy = { payment: "Pago", training: "Treinar", rsvp: "Confirmar" };
function fixture() {
  const event = {
    noticeMessages: { ...legacy, invitation: "Olá, {{nome}}!" },
    coordinator: { registrationInvite: "Cadastro de {{coordenador}}" },
  };
  const db = { event: { findFirst: jest.fn().mockResolvedValue(event), update: jest.fn() } };
  return { api: new EventNoticesService(db, {}), update: db.event.update };
}

test("um evento antigo recebe o convite padrão e preserva os avisos existentes", () => {
  const messages = noticeMessages(legacy);
  expect(messages).toMatchObject(legacy);
  expect(renderNotice(messages.invitation, { evento: "Prova" })).toContain("participar de Prova");
});

test("os convites são salvos no evento e no perfil em uma única atualização", async () => {
  const { api, update } = fixture();
  const result = await api.saveMessages(actor, "event", {
    ...legacy, invitation: " {{nome}}, venha para {{evento}}! ", registration: " Cadastro ",
  });
  expect(update.mock.calls[0][0].data).toEqual({
    noticeMessages: { ...legacy, invitation: "{{nome}}, venha para {{evento}}!" },
    coordinator: { update: { registrationInvite: "Cadastro" } },
  });
  expect(renderNotice(result.invitation, { nome: "Ana", evento: "Prova" })).toBe("Ana, venha para Prova!");
});

test("salvar pelo contrato anterior mantém os dois convites", async () => {
  const { api, update } = fixture();
  const result = await api.saveMessages(actor, "event", legacy);
  expect(result.registration).toBe("Cadastro de {{coordenador}}");
  expect(update.mock.calls[0][0].data).toEqual({ noticeMessages: { ...legacy, invitation: "Olá, {{nome}}!" } });
});

test("não grava convites em branco", async () => {
  const { api, update } = fixture();
  for (const key of ["registration", "invitation"]) {
    await expect(api.saveMessages(actor, "event", { ...legacy, [key]: "  " })).rejects.toThrow("Preencha");
  }
  expect(update).not.toHaveBeenCalled();
});

test("personaliza a função, o valor em reais e a chegada da equipe por turno", () => {
  const { noticeFields } = require("../dist/utils/notices");
  const event = {
    date: new Date("2026-12-20"),
    scheduleDetails: { morning: { teamArrival: "06:15" }, afternoon: { teamArrival: "12:30" } },
  };
  const fields = noticeFields(event, [{ function: { name: "Fiscal", payAmount: "150.25" } }]);
  expect(renderNotice("{{funcao}} | {{valorFuncao}} | {{chegadaEquipe}}", fields).replaceAll("\u00a0", " "))
    .toBe("Fiscal | R$ 150,25 | Manhã: 06:15 / Tarde: 12:30");
});

test("preserva o horário antigo e distingue valor zero de valor ausente", () => {
  const { noticeFields } = require("../dist/utils/notices");
  const event = { date: null, teamArrival: "07:15" };
  expect(noticeFields(event)).toEqual({ funcao: "A definir", valorFuncao: "A definir", chegadaEquipe: "07:15" });
  expect(noticeFields(event, [{ function: { name: "Apoio", payAmount: 0 } }]).valorFuncao).toContain("0,00");
});

test("identifica as datas de chegada em eventos de vários dias", () => {
  const { noticeFields } = require("../dist/utils/notices");
  const event = {
    date: new Date("2026-12-20"),
    scheduleDetails: {
      morning: { teamArrival: "06:00" },
      additionalDays: [{ date: "2026-12-21", afternoon: { teamArrival: "13:00" } }],
    },
  };
  expect(noticeFields(event).chegadaEquipe).toBe("20/12/2026 — 06:00 · 21/12/2026 — 13:00");
});

const { EventInvitationsService } = require("../dist/services/event-invitations.service");
const { EventsService } = require("../dist/services/events.service");
const { invitationMessage, noticeFields } = require("../dist/utils/notices");
const job = { id: "cargo", name: "Fiscal", payAmount: "150" };
const offer = { functionId: job.id, ...noticeFields({ date: null, teamArrival: "06:30" }, [{ function: job }]) };

function confirmation(currentJob) {
  const tx = {
    jobFunction: { findFirst: jest.fn().mockResolvedValue(currentJob) },
    eventParticipantInvitation: {
      findFirst: jest.fn().mockResolvedValue({ eventId: "event", participantId: "person", offer }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    eventAssistant: { deleteMany: jest.fn() },
    participation: { upsert: jest.fn() },
  };
  return { tx, service: new EventInvitationsService({ $transaction: fn => fn(tx) }) };
}

test("o aceite vincula a função ao participante sem inventar um ambiente", async () => {
  const { service, tx } = confirmation(job);
  await service.confirm({ code: "exemplo" });
  expect(tx.jobFunction.findFirst).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: "cargo", eventId: "event", active: true },
  }));
  expect(tx.participation.upsert.mock.calls[0][0].create).toEqual({
    eventId: "event", userId: "person", invitedFunctionId: "cargo",
  });
  expect(noticeFields({ date: null }, [], job).funcao).toBe("Fiscal");
});

test.each([null, { ...job, payAmount: "175" }])("recusa função indisponível ou alterada", async current => {
  const { service, tx } = confirmation(current);
  await expect(service.confirm({ code: "exemplo" })).rejects.toThrow("mudou");
  expect(tx.participation.upsert).not.toHaveBeenCalled();
});

test("o convite não permite função de outro evento", async () => {
  const db = { jobFunction: { findFirst: jest.fn().mockResolvedValue(null) } };
  const service = new EventsService(db, { scoped: async () => ({ coordinatorId: actor.sub }) });
  await expect(service.inviteParticipant(actor, "event", { functionId: "other", participantId: "person" }))
    .rejects.toThrow("função ativa deste evento");
  expect(db.jobFunction.findFirst.mock.calls[0][0].where).toEqual({ id: "other", eventId: "event", active: true });
});

test("completa modelos sem repetir a função e preserva o nome individual", () => {
  const text = invitationMessage("Olá, {{nome}}! Cargo: {{funcao}}", { ...offer, nome: "Ana" });
  expect(text).toBe("Olá, Ana! Cargo: Fiscal\n\nValor: " + offer.valorFuncao + "\nChegada da equipe: 06:30");
});

test("cada destinatário recebe seu próprio código e a oferta é salva junto com o convite", async () => {
  const whatsapp = require("../dist/services/whatsapp-invitations.service");
  const send = jest.fn().mockResolvedValue(undefined);
  jest.spyOn(whatsapp, "prepareWhatsAppInvitation").mockReturnValue(send);
  jest.spyOn(whatsapp, "evolutionInstance").mockResolvedValue({ connectionStatus: "open" });
  jest.spyOn(whatsapp, "evolutionOwnerNumber").mockReturnValue("5521999991111");
  const db = {
    user: {
      findFirst: jest.fn().mockImplementation(({ where }) => where.role === "MASTER" ?
        { whatsappInvitationUrl: "https://example.org" } : { name: where.id, phone: "21999992222" }),
      findUniqueOrThrow: jest.fn().mockResolvedValue({ name: "Coordenação", phone: "21999993333", whatsappSenderPhone: "5521999991111", participantRegistrationFormUrl: "https://forms.gle/abc" }),
    },
    coordinatorParticipant: { findUnique: jest.fn().mockResolvedValue({ participantId: "Ana" }) },
    participation: { findUnique: jest.fn().mockResolvedValue(null) },
    jobFunction: { findFirst: jest.fn().mockResolvedValue(job) },
    eventParticipantInvitation: {
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      create: jest.fn().mockResolvedValue({}),
    },
  };
  const event = { coordinatorId: actor.sub, name: "Prova", date: null, teamArrival: "06:30", noticeMessages: { invitation: "Olá, {{nome}}!" } };
  const service = new EventsService(db, { scoped: async () => event });
  try {
    for (const participantId of ["Ana", "João"]) {
      await service.inviteParticipant(actor, "event", { participantId, functionId: job.id });
    }
    db.participation.findUnique.mockResolvedValueOnce({ userId: "Maria" });
    await expect(service.inviteParticipant(actor, "event", { participantId: "Maria", functionId: job.id }))
      .rejects.toThrow("já faz parte da equipe");
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0][2]).not.toEqual(send.mock.calls[1][2]);
    for (const [index, name] of ["Ana", "João"].entries()) {
      const [, text, code] = send.mock.calls[index];
      expect(text).toContain("Olá, " + name + "!");
      expect(text).toContain(offer.valorFuncao);
      expect(text).toContain("Pré-cadastro no Google Forms\nhttps://forms.gle/abc");
      const { data } = db.eventParticipantInvitation.create.mock.calls[index][0];
      expect(data.offer).toEqual(offer);
      expect(data.tokenHash).toBe(require("node:crypto").createHash("sha256").update(code).digest("hex"));
    }
  } finally {
    jest.restoreAllMocks();
  }
});

test.each([
  ["https://forms.gle/abc", true],
  ["https://docs.google.com/forms/d/e/abc/viewform", true],
  ["https://docs.google.com/forms/d/abc/edit", false],
  ["https://example.org/form", false],
  [null, false],
])("o link público de pré-cadastro é liberado após o aceite (%s)", async (url, allowed) => {
  const event = { name: "Prova", date: null, coordinator: { participantRegistrationFormUrl: url } };
  const invitation = {
    event, expiresAt: new Date(Date.now() + 60000), participant: { active: true, role: "PARTICIPANTE" },
    eventId: "e", participantId: "p", acceptedAt: null,
  };
  const db = {
    eventParticipantInvitation: {
      findUnique: async () => invitation,
      findFirst: async () => invitation,
      updateMany: async () => ({ count: 1 }),
    },
    eventAssistant: { deleteMany: jest.fn() },
    participation: { upsert: jest.fn() },
    $transaction: fn => fn(db),
  };
  const api = new EventInvitationsService(db);
  const dto = { code: "exemplo" };
  const before = await api.preview(dto);
  expect(before.event).toEqual({ name: "Prova", date: null });
  expect(before.hasRegistrationForm).toBe(allowed);
  expect(before.registrationUrl).toBeUndefined();
  const result = await api.confirm(dto);
  expect(result.confirmed).toBe(true);
  expect(result.registrationUrl).toBe(allowed ? url : undefined);
  invitation.acceptedAt = new Date();
  expect((await api.preview(dto)).registrationUrl).toBe(result.registrationUrl);
});
