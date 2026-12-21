// Execute somente contra uma base local descartável já migrada.
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID, createHash } = require("node:crypto");
const { PrismaClient } = require("@prisma/client");
const { AccessService } = require("../dist/services/access.service");
const { EventsService } = require("../dist/services/events.service");
const { AttendanceChangesService } = require("../dist/services/attendance-changes.service");
const { DashboardService } = require("../dist/services/dashboard.service");
const { firstValueFrom, switchMap, timeout } = require("rxjs");
const { EventRsvpService } = require("../dist/services/event-rsvp.service");
const { EventInvitationsService } = require("../dist/services/event-invitations.service");
const { PrivacyService } = require("../dist/services/privacy.service");
const { MasterService } = require("../dist/services/master.service");
const { protectSharedParticipant } = require("../dist/services/shared-participant");
const auth = require("../dist/repositories/auth.repository");
const invitations = require("../dist/repositories/events.repository");

const url = process.env.TEST_DATABASE_URL;
if (!url || !["127.0.0.1", "localhost"].includes(new URL(url).hostname))
  throw Error("Defina TEST_DATABASE_URL apontando para uma base local descartável.");
const db = new PrismaClient({ datasourceUrl: url });
after(() => db.$disconnect());
const access = new AccessService(db, {});
const service = new EventsService(db, access);
const user = role => db.user.create({ data: {
  name: "Teste", email: randomUUID() + "@example.invalid", passwordHash: "teste", role,
  monthlyFee: role === "COORDENADOR" ? 100 : null,
} });
async function fixture() {
  const owner = await user("COORDENADOR");
  const person = await user("PARTICIPANTE");
  const actor = { sub: owner.id, role: owner.role };
  const event = await db.event.create({ data: {
    name: "Evento", coordinatorId: owner.id, date: new Date("2031-05-02"),
  } });
  const member = await db.participation.create({ data: { eventId: event.id, userId: person.id } });
  return { actor, person, id: event.id, member };
}

test("pagamento de assistente preserva valor, estorno e revogação", async () => {
  const { actor, person, id } = await fixture();
  const job = await db.jobFunction.create({ data: {
    name: "Supervisão", event: { connect: { id } }, payAmount: 150,
    coordinatorFunction: { create: { name: "Supervisão", coordinatorId: actor.sub, spaceType: "ANDAR" } },
  } });
  await service.addAssistant(actor, id, { userId: person.id, functionId: job.id, allFloors: true });
  const assistant = { role: person.role, sub: person.id };
  await access.scoped(assistant, id);
  const body = { paymentDone: true };
  const paid = await service.payment(actor, id, person.id, body);
  assert.equal(paid.paymentDone, true);
  await db.jobFunction.update({ where: { id: job.id }, data: { payAmount: 180 } });
  const [event] = await service.list(actor);
  assert.equal(event.participations[0].paymentSnapshot.total, "150");
  const [restricted] = await service.list(assistant);
  assert.equal(restricted.paymentHistory.length, 0);
  assert.equal(restricted.participations[0].paymentSnapshot, undefined);
  const reversed = await service.payment(actor, id, person.id, { paymentDone: false });
  assert.equal(reversed.history.snapshot.total, "150");
  assert.equal(reversed.paymentDone, false);
  await service.payment(actor, id, person.id, body);
  await service.deleteParticipant(actor, id, person.id);
  await assert.rejects(access.scoped(assistant, id), /Acesso negado/);
  assert.equal(await auth.findAssistantAccess(db, person.id), null);
  const [removed] = await service.list(actor);
  assert.equal(removed.paymentHistory[0].snapshot.total, "180");
  await assert.rejects(service.remove(actor, id), /financeiro/);
});

test("recusa registra decisão uma vez e mantém pagamento anterior", async () => {
  const { actor, member, id } = await fixture();
  await db.participation.update({ where: { id: member.id }, data: {
    paymentDone: true,
  } });
  const rsvp = new EventRsvpService(db, { verifyAsync: async () => ({
    purpose: "event-attendance-rsvp", participationId: member.id, date: "2031-05-02",
  }) });
  await rsvp.respond("teste", false);
  await assert.rejects(rsvp.respond("teste", false));
  const [event] = await service.list(actor);
  assert.equal(event.id, id);
  assert.equal(event.rsvpDecisions.length, 1);
  assert.equal(event.participations.length, 1);
  assert.equal(event.participations[0].attendance, "FALTOU");
  assert.equal(event.participations[0].paymentDone, true);
  assert.equal((await rsvp.preview("teste")).declined, true);
  await service.presence(actor, id, { userId: member.userId, attendance: "PRESENTE" });
  assert.equal((await service.list(actor))[0].participations[0].attendance, "PRESENTE");
});

test("malote preserva original e exige justificativa e versão vigente", async () => {
  const { actor, id } = await fixture();
  await service.openEvent(actor, id);
  const body = { labelId: "001/001", sealPhotoData: "data:image/png;base64,Qg==", sealStatus: "INTEGRO", photoData: "data:image/png;base64,QQ==", visualConfirmed: true };
  const bag = await service.addMailbag(actor, id, body);
  await service.closeMailbagCheck(actor, id, bag.id, body);
  await service.closeEvent(actor, id);
  const correct = data => service.updateMailbagCheck(actor, id, bag.id, bag.checks[0].id, data);
  await assert.rejects(correct(body), /justificativa/);
  const revision = { ...body, observation: "corrigido", correctionReason: "Legibilidade" };
  await correct(revision);
  await assert.rejects(correct(revision), /já corrigida/);
  const [result] = await service.getMailbags(actor, id);
  assert.equal(result.checks.length, 3);
  assert.equal(result.checks[0].replacesId, bag.checks[0].id);
  assert.equal(result.checks[2].observation, null);
});

test("convite idêntico não renova o prazo, oferta alterada substitui o código e encerramento bloqueia aceite", async () => {
  const { actor, id, person, member } = await fixture();
  await db.participation.delete({ where: { id: member.id } });
  const key = { eventId: id, participantId: person.id };
  const hash = value => createHash("sha256").update(value).digest("hex");
  const code = randomUUID();
  const expires = new Date(Date.now() + 360000);
  await invitations.createEventParticipantInvitationForInviteParticipant(db, key, hash(randomUUID()), expires, { valor: 1 });
  const replace = valor => invitations.updateManyEventParticipantInvitationForInviteParticipant(db, key, new Date(), hash(code), expires, { valor });
  assert.equal((await replace(1)).count, 0);
  assert.equal((await replace(2)).count, 1);
  await service.openEvent(actor, id);
  await service.closeEvent(actor, id);
  const api = new EventInvitationsService(db);
  await assert.rejects(api.confirm({ code }), /inválido/);
  await assert.rejects(api.preview({ code }), /inválido/);
  await assert.rejects(service.inviteParticipant(actor, id, key), /encerrado/);
});

test("mudar a agenda respeita a escala dos assistentes e o cadastro compartilhado", async () => {
  const { actor, id, person } = await fixture();
  const other = await user("COORDENADOR");
  await service.addAssistant(actor, id, { userId: person.id, allFloors: true });
  const second = await db.event.create({ data: {
    name: "B", date: new Date("2031-05-03"), coordinatorId: other.id,
    participations: { create: { userId: person.id } }, assistants: { create: { userId: person.id } },
  } });
  await assert.rejects(service.update(actor, id, { date: "2031-05-03" }), /coincide/);
  await assert.rejects(protectSharedParticipant(db, actor.sub, person.id, { ...person, pixKey: "alterado" }), /compartilhado/);
  await protectSharedParticipant(db, actor.sub, person.id, person);
  await service.deleteParticipant(actor, id, person.id);
  await access.scoped({ sub: person.id, role: person.role }, second.id);
});

test("competência futura não libera a atual e uma fatura quitada não pode ser reemitida", async () => {
  const { actor } = await fixture();
  const master = new MasterService(db, {});
  const admin = { role: "MASTER", sub: (await user("MASTER")).id };
  const privacy = new PrivacyService(db);
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCMonth(start.getUTCMonth() + 2);
  const body = { periodStart: start.toISOString(), amount: 100 };
  const invoice = await master.createInvoice(admin, actor.sub, body);
  await master.markInvoicePaid(admin, actor.sub, invoice.id, {});
  await assert.rejects(master.createInvoice(admin, actor.sub, body), /quitada/);
  assert.equal((await privacy.subscription(actor)).paidUntil, null);
  assert.equal((await auth.findSessionAccount(db, actor.sub)).subscriptionInvoices.length, 0);
  const now = await master.createInvoice(admin, actor.sub, { ...body, periodStart: new Date().toISOString() });
  await master.markInvoicePaid(admin, actor.sub, now.id, {});
  assert.ok((await privacy.subscription(actor)).paidUntil);
  assert.equal((await auth.findSessionAccount(db, actor.sub)).subscriptionInvoices.length, 1);
});

test("reingresso sem designação não reativa um assistente órfão", async () => {
  const { actor, person, id, member } = await fixture();
  await db.coordinatorParticipant.create({ data: { coordinatorId: actor.sub, participantId: person.id } });
  await db.eventAssistant.create({ data: { eventId: id, userId: person.id, allFloors: true } });
  await db.participation.delete({ where: { id: member.id } });
  assert.equal(await auth.findAssistantAccess(db, person.id), null);
  await service.addParticipant(actor, id, { userId: person.id });
  assert.equal(await auth.findAssistantAccess(db, person.id), null);
  assert.equal((await service.list(actor))[0].participations.length, 1);
});

test("confirmação repetida preserva o instante da primeira resposta", async () => {
  const { id, member } = await fixture();
  const rsvp = new EventRsvpService(db, { verifyAsync: async () => ({
    purpose: "event-attendance-rsvp", participationId: member.id, date: "2031-05-02",
  }) });
  await rsvp.respond("teste", true);
  await rsvp.respond("teste", true);
  const rows = await db.rsvpDecision.findMany({ where: { eventId: id } });
  assert.equal(rows.length, 1);
  assert.ok(rows[0].confirmed);
  assert.ok(rows[0].respondedAt instanceof Date);
});

test("exclusão de dados preserva totais e remove vínculos só do coordenador solicitante", async () => {
  const { actor, id, person } = await fixture();
  const other = await user("COORDENADOR");
  await db.coordinatorParticipant.create({ data: { coordinatorId: other.id, participantId: person.id } });
  await db.user.update({ where: { id: person.id }, data: { deletionRequestedAt: new Date() } });
  await service.addAssistant(actor, id, { userId: person.id, allFloors: true });
  await service.payment(actor, id, person.id, { paymentDone: true });
  await new PrivacyService(db).deleteParticipant(actor, person.id);
  const [event] = await service.list(actor);
  assert.equal(event.paymentHistory[0].name, "Cadastro removido");
  assert.equal(event.paymentHistory[0].userId, "");
  assert.equal(await auth.findAssistantAccess(db, person.id), null);
  assert.ok(await db.user.findUnique({ where: { id: person.id } }));
});

test("cadastro de coordenador fica pendente até aprovação e usa a senha original", async () => {
  const { JwtService } = require("@nestjs/jwt");
  const signup = new AccessService(db, new JwtService({ secret: randomUUID() }));
  const master = new MasterService(db, {});
  const admin = { role: "MASTER", sub: (await user("MASTER")).id };
  const coordinator = { role: "COORDENADOR", sub: (await user("COORDENADOR")).id };
  const dto = { name: "Ana Teste", email: randomUUID() + "@example.invalid", phone: "21999998888", password: randomUUID() };
  await signup.registerCoordinator("local", dto);
  await assert.rejects(signup.login(dto), /Credenciais/);
  await assert.rejects(signup.registerCoordinator("local", { ...dto, email: dto.email.toUpperCase() }), /Já existe/);
  assert.throws(() => master.registrations(coordinator), /master/);
  const pending = (await master.registrations(admin)).find(row => row.email === dto.email);
  assert.ok(pending);
  assert.equal("passwordHash" in pending, false);
  const approval = { registrationId: pending.id, monthlyFee: 45.50 };
  await assert.rejects(master.createCoordinator(coordinator, approval), /master/);
  const decisions = await Promise.allSettled([master.createCoordinator(admin, approval), master.createCoordinator(admin, approval)]);
  assert.equal(decisions.filter(result => result.status === "fulfilled").length, 1);
  const approved = decisions.find(result => result.status === "fulfilled").value.coordinator;
  assert.equal("passwordHash" in approved, false);
  assert.equal(approved.vipAccess, false);
  assert.equal(await db.subscriptionInvoice.count({ where: { coordinatorId: approved.id, paidAt: null } }), 1);
  assert.equal(await db.coordinatorRegistration.count({ where: { email: dto.email } }), 0);
  const session = await signup.login(dto);
  assert.equal(session.user.mustChangePassword, false);
  assert.equal(session.user.role, "COORDENADOR");
  await assert.rejects(signup.registerCoordinator("local", dto), /Já existe/);
});

test("recusa libera novo pedido e aprovação VIP não cria cobrança", async () => {
  const master = new MasterService(db, {});
  const admin = { role: "MASTER", sub: (await user("MASTER")).id };
  const dto = { name: "João Teste", email: randomUUID() + "@example.invalid", phone: "21999998888", password: randomUUID() };
  const pending = async () => (await master.registrations(admin)).find(row => row.email === dto.email);
  await access.registerCoordinator("local", dto);
  await master.rejectRegistration(admin, (await pending()).id);
  assert.equal(await pending(), undefined);
  assert.equal(await db.user.findUnique({ where: { email: dto.email } }), null);
  await access.registerCoordinator("local", dto);
  const result = await master.createCoordinator(admin, { registrationId: (await pending()).id, monthlyFee: 0 });
  assert.equal(result.coordinator.vipAccess, true);
  assert.equal(await db.subscriptionInvoice.count({ where: { coordinatorId: result.coordinator.id } }), 0);
});

test("malotes: recebe três e devolve dois, com fotos e numeração por etapa", async () => {
  const { actor, id } = await fixture();
  await service.openEvent(actor, id);
  const body = { sealStatus: "INTEGRO", visualConfirmed: true,
    photoData: "data:image/png;base64,QQ==", sealPhotoData: "data:image/png;base64,Qg==" };
  const receive = labelId => service.addMailbag(actor, id, { ...body, labelId });
  const send = (bag, labelId, extra) => service.closeMailbagCheck(actor, id, bag.id, { ...body, labelId, ...extra });
  const first = await receive("001/003");
  await assert.rejects(send(first, "001/002"), /recebimento/);
  await assert.rejects(receive("002/002"), /quantidade/);
  await assert.rejects(receive("004/003"), /fora/);
  const attempts = await Promise.allSettled([receive("002/003"), receive("002/003")]);
  assert.equal(attempts.filter(r => r.status === "fulfilled").length, 1);
  const last = await receive("003/003");
  await assert.rejects(send(last, "001/002", { sealPhotoData: null, occurrence: "teste" }), /fotos/);
  await assert.rejects(send(last, "001/002", { sealPhotoData: body.photoData }), /fotos/);
  await assert.rejects(send(last, "001/002", { sealStatus: "VIOLADO" }), /divergência/);
  await send(last, "001/002");
  await assert.rejects(send(first, "001/002"), /registrada/);
  await assert.rejects(service.closeEvent(actor, id), /Conclua/);
  await send(first, "002/002");
  await service.closeEvent(actor, id);
  const bags = await service.getMailbags(actor, id);
  const check = bags.find(b => b.id === last.id).checks[0];
  assert.equal(check.volumeCode, "001/002");
  assert.equal(check.sealPhotoData, body.sealPhotoData);
  assert.equal(bags[1].checks.length, 1);
});

test("reinícios separados preservam as evidências e permitem reutilizar etiquetas", async () => {
  const { actor, id } = await fixture();
  await service.openEvent(actor, id);
  const body = { labelId: "001/001", sealStatus: "INTEGRO", visualConfirmed: true,
    photoData: "data:image/png;base64,QQ==", sealPhotoData: "data:image/png;base64,Qg==" };
  const receive = () => service.addMailbag(actor, id, body);
  const restart = (stage, check) => service.restartMailbags(actor, id, stage, [check.id]);
  const bag = await receive();
  const opening = bag.checks[0];
  const sent = await service.closeMailbagCheck(actor, id, bag.id, body);
  await assert.rejects(restart("ABERTURA", opening), /Reinicie o envio/);
  await assert.rejects(restart("FECHAMENTO", opening), /mudaram/);
  await restart("FECHAMENTO", sent);
  const [active] = await service.getMailbags(actor, id);
  assert.deepEqual(active.checks.map(c => c.id), [opening.id]);
  await assert.rejects(service.closeEvent(actor, id), /Conclua/);
  await restart("ABERTURA", opening);
  assert.deepEqual(await service.getMailbags(actor, id), []);
  const again = await receive();
  assert.equal(again.checks.length, 1);
  assert.notEqual(again.checks[0].id, opening.id);
  const [history] = await service.getMailbags(actor, id, true);
  assert.equal(history.checks.length, 2);
  assert.ok(history.checks.every(c => c.archivedBy === actor.sub && c.archivedAt && c.sealPhotoData === body.sealPhotoData));
  const resent = await service.closeMailbagCheck(actor, id, again.id, body);
  await assert.rejects(restart("FECHAMENTO", sent), /mudaram/);
  await service.closeEvent(actor, id);
  await assert.rejects(restart("FECHAMENTO", resent), /andamento/);
});

test("a Visão Geral recebe a recusa do WhatsApp já gravada e a correção da coordenação", async () => {
  const { actor, member, person, id } = await fixture();
  const changes = new AttendanceChangesService();
  const dashboard = new DashboardService(db);
  const events = new EventsService(db, access, changes);
  const rsvp = new EventRsvpService(db, { verifyAsync: async () => ({
    purpose: "event-attendance-rsvp", participationId: member.id, date: "2031-05-02",
  }) }, changes);
  const nextAbsences = () => firstValueFrom(changes.wait(actor.sub).pipe(
    switchMap(() => dashboard.absences(actor)), timeout(3000),
  ));
  const declined = nextAbsences();
  await rsvp.respond("teste", false);
  assert.deepEqual((await declined).map(a => a.eventId), [id]);
  const restored = nextAbsences();
  await events.presence(actor, id, { userId: person.id, attendance: "PRESENTE" });
  assert.deepEqual(await restored, []);
});

test("ausência bloqueia pagamento e aviso, mas permite estorno e correção", async () => {
  const { actor, id, member, person } = await fixture();
  const mark = attendance => service.presence(actor, id, { userId: person.id, attendance });
  const pay = () => service.payment(actor, id, person.id, { paymentDone: true });
  await assert.rejects(service.payment(actor, id, person.id, {
    paymentDone: true, extra: true,
  }), /apenas o status/);
  await mark("FALTOU");
  await assert.rejects(pay(), /Pagamento bloqueado/);
  const untouched = await db.participation.findUniqueOrThrow({
    where: { id: member.id },
  });
  assert.equal(untouched.paymentDone, false);
  assert.equal(untouched.paymentSnapshot, null);
  assert.equal(await db.paymentHistory.count({ where: { eventId: id } }), 0);
  assert.equal(await db.notificationDelivery.count({ where: { eventId: id } }), 0);
  await mark("PRESENTE");
  assert.equal((await pay()).paymentDone, true);
  await mark("FALTOU");
  const result = await service.payment(actor, id, person.id, { paymentDone: false });
  assert.equal(result.paymentDone, false);
  assert.equal(result.history.action, "ESTORNO");
  await assert.rejects(pay(), /Pagamento bloqueado/);
});

for (const source of ["coordenação", "WhatsApp"]) {
  test(`ausência via ${source} libera o ambiente, mantém o membro e impede realocação até corrigir`, async () => {
    const { actor, person, member, id } = await fixture();
    const venue = await db.venue.create({ data: { eventId: id, name: "Unidade" } });
    const floor = await db.floor.create({ data: { venueId: venue.id, name: "Térreo" } });
    const space = await db.space.create({ data: { floorId: floor.id, name: "01", type: "SALA", requiredStaff: 1 } });
    const job = await db.jobFunction.create({ data: {
      name: "Fiscal", event: { connect: { id } },
      coordinatorFunction: { create: { name: "Fiscal", coordinatorId: actor.sub, spaceType: "SALA" } },
    } });
    const assign = () => service.assign(actor, id, { participationId: member.id, spaceId: space.id, functionId: job.id });
    await assign();
    if (source === "WhatsApp") {
      const rsvp = new EventRsvpService(db, { verifyAsync: async () => ({
        purpose: "event-attendance-rsvp", participationId: member.id, date: "2031-05-02",
      }) });
      await rsvp.respond("teste", false);
    } else {
      await service.presence(actor, id, { userId: person.id, attendance: "FALTOU" });
    }
    const row = await db.participation.findUniqueOrThrow({ where: { id: member.id }, include: { assignments: true } });
    assert.equal(row.attendance, "FALTOU");
    assert.equal(row.assignments.length, 0);
    await assert.rejects(assign(), /Confirme a presença/);
    await service.presence(actor, id, { userId: person.id, attendance: "PRESENTE" });
    assert.equal(await db.assignment.count({ where: { participationId: member.id } }), 0);
    await assign();
  });
}

test("a ausência do assistente libera os andares sem revogar a função", async () => {
  const { actor, person, id } = await fixture();
  const venue = await db.venue.create({ data: { eventId: id, name: "Unidade" } });
  const floor = await db.floor.create({ data: { venueId: venue.id, name: "Térreo" } });
  await service.addAssistant(actor, id, { userId: person.id, floorIds: [floor.id] });
  await service.presence(actor, id, { userId: person.id, attendance: "FALTOU" });
  const assistant = await db.eventAssistant.findUniqueOrThrow({
    where: { eventId_userId: { eventId: id, userId: person.id } }, include: { floorAssignments: true },
  });
  assert.equal(assistant.floorId, null);
  assert.equal(assistant.allFloors, false);
  assert.equal(assistant.floorAssignments.length, 0);
  await assert.rejects(service.setAssistantFloor(actor, id, person.id, { allFloors: true }), /Confirme a presença/);
});
