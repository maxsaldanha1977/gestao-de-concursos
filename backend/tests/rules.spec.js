const { organizerCatalog } = require("../dist/utils/organizers");
const { eventsOverlap } = require("../dist/utils/schedule");

test("SO-ORG-01: reaproveita a grafia original ao normalizar acentos e espaços", () => {
  const catalog = organizerCatalog([
    { organizer: "  Fundação   Regional " },
    { organizer: "fundacao regional" },
    { organizer: null },
  ]);
  expect(catalog).toContain("Fundação Regional");
  expect(catalog).not.toContain("fundacao regional");
});

test("eventos consecutivos são permitidos, mas horários sobrepostos geram conflito", () => {
  const date = new Date("2026-09-01T00:00:00Z");
  const first = { date, teamArrival: "07:00", teamDeparture: "12:00" };
  expect(eventsOverlap(first, { date, teamArrival: "12:00", teamDeparture: "16:00" })).toBe(false);
  expect(eventsOverlap(first, { date, teamArrival: "11:59", teamDeparture: "16:00" })).toBe(true);
});

test("confirma o convite e cria a participação na mesma transação", async () => {
  const { EventInvitationsService } = require("../dist/services/event-invitations.service");
  const tx = {
    eventParticipantInvitation: {
      findFirst: jest
        .fn()
        .mockResolvedValue({ eventId: "evento", participantId: "pessoa", acceptedAt: null }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    eventAssistant: { deleteMany: jest.fn() },
    participation: { upsert: jest.fn().mockResolvedValue({}) },
  };
  const service = new EventInvitationsService({ $transaction: (action) => action(tx) });
  await expect(service.confirm({ code: "convite-de-teste" })).resolves.toEqual({ confirmed: true });
  expect(tx.participation.upsert).toHaveBeenCalledWith(
    expect.objectContaining({
      create: { eventId: "evento", userId: "pessoa" },
    }),
  );
});

test.each([
  ["CPF", "012.345.678-90", "01234567890"],
  ["CNPJ", "01.234.567/0001-89", "01234567000189"],
  ["TELEFONE", "+55 (21) 99999-1234", "5521999991234"],
  ["EMAIL", "nome.sobrenome+pix@example.com", "nome.sobrenome+pix@example.com"],
  ["ALEATORIA", "12345678-1234-1234-abcd-123456789abc", "12345678-1234-1234-abcd-123456789abc"],
])("normaliza chave Pix %s antes da gravação", (type, input, expected) => {
  const { participantPixDetails } = require("../dist/utils/participant");
  expect(participantPixDetails(input, type)).toEqual({ pixKey: expected, pixKeyType: type });
});

test("roteiro de coordenação respeita o acesso ao evento e preserva itens existentes", async () => {
  const { EventsService } = require("../dist/services/events.service");
  const createMany = jest.fn().mockResolvedValue({ count: 1 });
  const scoped = jest.fn().mockRejectedValueOnce(new Error("Sem acesso")).mockResolvedValue({});
  const service = new EventsService({ coordinationStep: { createMany } }, { scoped });
  const body = { steps: [{ key: "manha-portao-1", description: "Conferir assinaturas" }] };
  await expect(service.addSteps({}, "A", body)).rejects.toThrow("Sem acesso");
  expect(createMany).not.toHaveBeenCalled();
  await service.addSteps({}, "B", body);
  expect(createMany).toHaveBeenCalledWith({
    data: [{ eventId: "B", key: "manha-portao-1", description: "Conferir assinaturas" }],
    skipDuplicates: true,
  });
});

test("ações do roteiro usam registros do evento, inclusive salas com zero confirmado", () => {
  const { actionResults, presentStep } = require("../dist/utils/coordination-actions");
  const room = { id: "1", type: "SALA", requiredStaff: 1, studentCapacity: 0, studentsPresent: 0, studentsAbsent: 0, studentsIncluded: 0, studentsTransferred: 0 };
  const event = {
    venues: [{ floors: [{ spaces: [room] }] }], participations: [], checklist: [], mailbags: [],
  };
  let results = actionResults(event);
  expect(results.structure.done).toBe(true);
  for (const action of ["counts", "participants", "checklist", "mailbags", "receipt", "dispatch", "notices"])
    expect(results[action].done).toBe(false);
  const step = { key: "d2026-11-29-am-start-1", action: null, checked: false };
  expect(presentStep(step, results)).toMatchObject({ action: "counts", showResult: true, checked: false });
  room.countsRegisteredAt = new Date();
  event.participations.push({ assignments: [{ spaceId: "1" }] });
  event.checklist.push({ checked: true });
  event.mailbags.push({ checks: [{ stage: "ABERTURA" }] });
  event.lastNoticeResult = { sent: 1, total: 2 };
  results = actionResults(event);
  for (const action of ["counts", "participants", "checklist", "receipt"]) expect(results[action].done).toBe(true);
  expect(results.dispatch.done).toBe(false);
  expect(results.notices.done).toBe(false);
  expect(presentStep(step, results).checked).toBe(false);
  expect(presentStep({ ...step, action: "counts", automatic: true, showResult: false }, results)).toMatchObject({ checked: true, result: null });
  expect(presentStep({ ...step, action: "none", showResult: false }, results).action).toBe("none");
  event.mailbags[0].checks.push({ stage: "FECHAMENTO" });
  event.lastNoticeResult.sent = 2;
  event.checklist.push({ checked: false });
  results = actionResults(event);
  expect(results.dispatch.done).toBe(true);
  expect(results.notices.done).toBe(true);
  expect(results.checklist.done).toBe(false);
});

test("confere a lista inicial antes de aplicar inclusões e transferências", () => {
  const { roomCountError, roomStudentOccupancy } = require("../dist/utils/structure");
  const room = { studentCapacity: 30, studentsPresent: 26, studentsAbsent: 4, studentsIncluded: 3, studentsTransferred: 1 };
  expect(roomCountError(room)).toBeNull();
  expect(roomStudentOccupancy(room)).toBe(32);
  expect(roomCountError({ ...room, studentsAbsent: 5, studentsTransferred: 4 })).toMatch(/somam 31/);
  expect(roomCountError({ ...room, studentsAbsent: 3 })).toMatch(/somam 29/);
  expect(roomCountError({ ...room, studentsTransferred: 33 })).toBeNull();
  expect(roomCountError({ ...room, studentsTransferred: 34 })).toMatch(/transferências/);
});

test("o histórico preserva o adicional e distingue valor zero de valor desconhecido", () => {
  const { paymentSnapshot } = require("../dist/utils/payment");
  const member = {
    event: { assistants: [] },
    assignments: [{ function: { name: "Fiscal", payAmount: "100.10" }, additionalTime: true, additionalPayAmount: "20.20" }],
  };
  const paid = paymentSnapshot(member, "coord");
  member.assignments[0].function.payAmount = "180";
  expect(paid).toMatchObject({ total: "120.3", payAmount: "100.10", additionalPayAmount: "20.20" });
  member.event.assistants.push({ function: null });
  expect(paymentSnapshot(member, "coord").total).toBeNull();
  member.event.assistants[0].function = { name: "Apoio", payAmount: "0" };
  expect(paymentSnapshot(member, "coord").total).toBe("0");
});

test("o roteiro distingue público do aviso, envio parcial e operação sem volumes", () => {
  const { actionResults } = require("../dist/utils/coordination-actions");
  const event = { venues: [], participations: [], mailbags: [], checklist: [], operationStatus: "EM_ANDAMENTO",
    lastNoticeResult: { type: "training", sent: 1, total: 2, all: true } };
  expect(actionResults(event).notices.done).toBe(false);
  expect(actionResults(event).notices.text).toContain("toda a equipe");
  expect(actionResults(event).dispatch.done).toBe(false);
  event.operationStatus = "ENCERRADO";
  for (const action of ["mailbags", "receipt", "dispatch"]) expect(actionResults(event)[action].done).toBe(true);
});

test("evento sem malotes bloqueia reinício e permite encerrar sem volumes", async () => {
  const { EventsService } = require("../dist/services/events.service");
  const event = { mailbagsEnabled: false, operationStatus: "EM_ANDAMENTO", mailbags: [] };
  const tx = { $queryRaw: jest.fn(), event: {
    findUniqueOrThrow: jest.fn().mockResolvedValue(event), update: jest.fn(),
  } };
  const service = new EventsService({ $transaction: fn => fn(tx) }, { scoped: async () => event });
  await expect(service.restartMailbags({}, "A", "ABERTURA", [])).rejects.toThrow("desativado");
  await service.closeEvent({}, "A");
  expect(tx.event.update).toHaveBeenCalledTimes(1);
  event.mailbags.push({ checks: [{ stage: "ABERTURA" }] });
  await expect(service.closeEvent({}, "A")).rejects.toThrow("Reative");
  expect(tx.event.update).toHaveBeenCalledTimes(1);
});
