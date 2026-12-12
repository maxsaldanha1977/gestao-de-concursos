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
