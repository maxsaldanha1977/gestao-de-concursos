import type { Prisma } from "@prisma/client";
import type { Receipt } from "../utils/whatsapp-pdf";

type Db = Prisma.TransactionClient;

export function saveBackup(db: Db, coordinatorId: string | null, receipt: Receipt, pdf: Uint8Array) {
  return db.whatsAppBackup.create({
    data: { coordinatorId, ...receipt, pdf: Buffer.from(pdf) },
    select: { id: true },
  });
}

export function listBackups(db: Db, coordinatorId: string | null, page: number) {
  return db.whatsAppBackup.findMany({
    where: { coordinatorId },
    select: { id: true, createdAt: true, category: true, recipient: true, confirmed: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: page * 10,
    take: 11,
  });
}

export function findBackup(db: Db, coordinatorId: string | null, id: string) {
  return db.whatsAppBackup.findFirst({ where: { id, coordinatorId }, select: { pdf: true } });
}
