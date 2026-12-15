jest.mock("../dist/services/notice-delivery.service", () => ({ connectedNoticeSender: jest.fn() }));
const { connectedNoticeSender } = require("../dist/services/notice-delivery.service");
const { sendCountReport } = require("../dist/services/count-report.service");

const send = jest.fn();
const header = "*Relatório de presença*\nEvento: Concurso estadual\nData: 29/11/2026\nCoordenador: João Silva\n\n";
const zero = { studentCapacity: 0, studentsPresent: 0, studentsAbsent: 0, studentsIncluded: 0, studentsTransferred: 0 };
function database(lastRoom, phones = ["11912345678"]) {
  const state = { delivered: {} };
  return { countReportState: {
    createMany: jest.fn(),
    updateMany: jest.fn(async ({ data }) => {
      Object.assign(state, data);
      return { count: 1 };
    }),
  }, event: { findUniqueOrThrow: jest.fn().mockResolvedValue({
    countReportState: state,
    name: "Concurso estadual", date: new Date("2026-11-29T00:00:00Z"),
    coordinatorId: "coord", coordinator: { name: "João Silva", whatsappSenderPhone: "5511900000000" },
    boardMembers: phones.map(phone => ({ user: { phone } })),
    venues: [{ floors: [
      { spaces: [{ ...zero, countsRegisteredAt: new Date(), studentCapacity: 23, studentsPresent: 20, studentsAbsent: 3, studentsIncluded: 2, studentsTransferred: 1 }] },
      { spaces: [{ ...zero, countsRegisteredAt: new Date(), studentCapacity: 12, studentsPresent: 10, studentsAbsent: 2 }, lastRoom] },
    ] }],
  }) } };
}
beforeEach(() => {
  jest.resetAllMocks();
  connectedNoticeSender.mockResolvedValue(send);
  send.mockResolvedValue(undefined);
});
const registeredZero = { ...zero, countsRegisteredAt: new Date() };

test("aguarda a última sala antes de conectar ao WhatsApp", async () => {
  expect(await sendCountReport(database(zero), "event")).toEqual({ status: "pending", registered: 2, rooms: 3 });
  expect(connectedNoticeSender).not.toHaveBeenCalled();
});

test("inclui sala registrada com zero e envia somente totais de todos os andares uma vez por telefone", async () => {
  const db = database(registeredZero, ["11912345678", "+55 11 91234-5678"]);
  expect(await sendCountReport(db, "event")).toEqual({ status: "sent", sent: 1, total: 1, pdf: expect.stringMatching(/^JVBER/) });
  expect(connectedNoticeSender).toHaveBeenCalledWith("coord", "5511900000000", db, "Relatório de presença");
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith("5511912345678", header + "Presentes: 30\nAusentes: 5\nTransferências: 1\nInclusões: 2");
});

test("não informa sucesso se faltar destinatário válido", async () => {
  expect(await sendCountReport(database(registeredZero, [null]), "event")).toEqual({ status: "noRecipient", pdf: expect.stringMatching(/^JVBER/) });
  expect(send).not.toHaveBeenCalled();
});

test("distingue envio parcial de sucesso", async () => {
  send.mockRejectedValueOnce(new Error("Sem confirmação"));
  const db = database(registeredZero, ["11912345678", "11912345679"]);
  expect(await sendCountReport(db, "event")).toEqual({ status: "failed", sent: 1, total: 2, pdf: expect.stringMatching(/^JVBER/) });
});

test("valores preenchidos sem registro explícito não liberam o primeiro envio", async () => {
  const db = database({ ...zero, studentCapacity: 5, studentsPresent: 5 });
  expect((await sendCountReport(db, "event")).status).toBe("pending");
  expect(send).not.toHaveBeenCalled();
});

test("só reenvia quando muda uma das quatro somas, mesmo com saldo geral igual", async () => {
  const room = { ...registeredZero, studentCapacity: 1, studentsPresent: 1 };
  const db = database(room);
  expect((await sendCountReport(db, "event")).status).toBe("sent");
  expect((await sendCountReport(db, "event")).status).toBe("unchanged");
  room.studentsPresent = 0;
  room.studentsAbsent = 1;
  expect((await sendCountReport(db, "event")).status).toBe("sent");
  expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.calls[1][1]).toBe(header + "Presentes: 30\nAusentes: 6\nTransferências: 1\nInclusões: 2");
});

test("repete somente os envios pendentes", async () => {
  const db = database(registeredZero, ["11912345678", "11912345679"]);
  send.mockRejectedValueOnce(new Error("falha"));
  await sendCountReport(db, "event");
  expect((await sendCountReport(db, "event")).status).toBe("sent");
  expect(send.mock.calls.map(([phone]) => phone)).toEqual(["5511912345678", "5511912345679", "5511912345678"]);
});

test("gera PDF válido mesmo quando a conexão ao WhatsApp falha", async () => {
  connectedNoticeSender.mockRejectedValueOnce(new Error("offline"));
  const result = await sendCountReport(database(registeredZero), "event");
  expect(result.status).toBe("failed");
  const pdf = await require("pdf-lib").PDFDocument.load(result.pdf);
  expect(pdf.getPageCount()).toBe(1);
  expect(send).not.toHaveBeenCalled();
});

test("registro antigo inconsistente bloqueia o envio do relatório", async () => {
  const db = database({ ...registeredZero, studentCapacity: 10, studentsPresent: 11 });
  expect((await sendCountReport(db, "event")).status).toBe("pending");
  expect(send).not.toHaveBeenCalled();
});

test("exibe data a definir e preserva o controle de reenvio por totais", async () => {
  const db = database(registeredZero);
  const event = await db.event.findUniqueOrThrow();
  event.date = null;
  await sendCountReport(db, "event");
  expect(send.mock.calls[0][1]).toContain("Data: A definir\n");
  event.date = new Date("2026-12-01T00:00:00Z");
  expect((await sendCountReport(db, "event")).status).toBe("unchanged");
  expect(send).toHaveBeenCalledTimes(1);
});
