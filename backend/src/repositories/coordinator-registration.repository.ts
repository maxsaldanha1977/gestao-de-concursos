import { Prisma } from "@prisma/client";

type Db = Prisma.TransactionClient;
const publicFields = { id: true, name: true, email: true, phone: true, createdAt: true } as const;

export function existingAccount(db: Db, email: string) {
  return db.user.findUnique({ where: { email }, select: { id: true } });
}

export function submit(db: Db, data: Prisma.CoordinatorRegistrationCreateInput) {
  return db.coordinatorRegistration.create({ data, select: { id: true } });
}

export function pending(db: Db) {
  return db.coordinatorRegistration.findMany({
    select: publicFields, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
}

// A exclusão faz parte da transação de decisão. Uma falha devolve o pedido à fila.
export function claim(tx: Db, id: string) {
  return tx.coordinatorRegistration.delete({ where: { id } });
}

export function logRejection(tx: Db, actorId: string, targetId: string) {
  return tx.auditLog.create({
    data: { actorId, targetId, action: "COORDINATOR_REGISTRATION_REJECTED", targetType: "COORDINATOR_REGISTRATION" },
  });
}
