import { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

export async function recordPayment(tx: Tx, id: string, actorId: string,
  action: "PAGO" | "ESTORNO" | "DESLIGAMENTO" | "RECUSA") {
  const row = await tx.participation.findUniqueOrThrow({
    where: { id },
    include: { user: { select: { name: true } }, paymentReceipt: true },
  });
  if (!row.paymentDone && !row.paymentReceipt) return;
  const receipt = row.paymentReceipt;
  return tx.paymentHistory.create({
    data: {
      eventId: row.eventId, userId: row.userId, name: row.user.name, action, actorId,
      snapshot: row.paymentSnapshot ?? Prisma.DbNull,
      receipt: receipt && action !== "PAGO"
        ? { fileName: receipt.fileName, mimeType: receipt.mimeType, data: receipt.data }
        : Prisma.DbNull,
    },
  });
}

export async function removeMembership(tx: Tx, member: { id: string; eventId: string; userId: string },
  actorId: string, reason: "DESLIGAMENTO" | "RECUSA") {
  const { eventId, userId, id } = member;
  // Aguarda alterações de pagamento antes de arquivar o comprovante.
  await lockMembership(tx, eventId, userId);
  await recordPayment(tx, id, actorId, reason);
  await tx.eventAssistant.deleteMany({ where: { eventId, userId } });
  await tx.eventParticipantInvitation.deleteMany({ where: { eventId, participantId: userId } });
  await tx.participation.delete({ where: { id } });
}

export async function hasFinancialHistory(tx: Tx, eventIds: string[]) {
  const eventId = { in: eventIds };
  return Boolean(await tx.paymentHistory.findFirst({ where: { eventId }, select: { id: true } }) ||
    await tx.participation.findFirst({
      where: { eventId, OR: [{ paymentDone: true }, { paymentReceipt: { isNot: null } }] },
      select: { id: true },
    }));
}

export async function lockMembership(tx: Tx, eventId: string, userId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Participation" WHERE "eventId" = ${eventId} AND "userId" = ${userId} FOR UPDATE
  `;
  return rows[0]?.id;
}

export function removeReceipt(tx: Tx, participationId: string) {
  return tx.paymentReceipt.deleteMany({ where: { participationId } });
}
