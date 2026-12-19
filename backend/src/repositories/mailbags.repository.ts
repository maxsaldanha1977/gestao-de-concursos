import { Prisma } from "@prisma/client";

export function countMailbagForRemove(db: Prisma.TransactionClient, id: string) {
  return db.mailbag.count({ where: { eventId: id } });
}

export function listMailbagForGetMailbags(db: Prisma.TransactionClient, id: string) {
  return db.mailbag.findMany({
    where: { eventId: id },
    include: { checks: { orderBy: { createdAt: "desc" } } },
    orderBy: { createdAt: "asc" },
  });
}

export function findFirstMailbagForUpdateMailbagCheck(
  db: Prisma.TransactionClient,
  bagId: string,
  id: string,
) {
  return db.mailbag.findFirst({
    where: { id: bagId, eventId: id },
  });
}

export function findFirstMailbagCheckForUpdateMailbagCheck(
  db: Prisma.TransactionClient,
  checkId: string,
  bag: { id: string },
) {
  return db.mailbagCheck.findFirst({
    where: { id: checkId, mailbagId: bag.id },
  });
}

export function findClosingCheck(db: Prisma.TransactionClient, bag: { id: string }) {
  return db.mailbagCheck.findFirst({
    where: { mailbagId: bag.id, stage: "FECHAMENTO" },
  });
}

export function findOpeningCheck(db: Prisma.TransactionClient, bag: { id: string }) {
  return db.mailbagCheck.findFirst({
    where: { mailbagId: bag.id, stage: "ABERTURA" },
    orderBy: { createdAt: "desc" },
  });
}

export function updateMailbagCheckForUpdateMailbagCheck(
  db: Prisma.TransactionClient,
  check: { id: string; volumeCode: string | null; mailbagId: string; stage: import("@prisma/client").MailbagStage },
  userId: string,
  correctionReason: string,
  sealId: string,
  b: any,
  observation: string,
  occurrence: string,
  photoData: any,
  visualConfirmed: boolean,
) {
  return db.mailbagCheck.create({
    data: {
      mailbagId: check.mailbagId, stage: check.stage, replacesId: check.id, userId, correctionReason,
      sealId,
      sealStatus: b.sealStatus,
      observation: observation || null,
      occurrence: occurrence || null,
      volumeCode: check.volumeCode,
      sealPhotoData: b.sealPhotoData,
      photoData: photoData || null,
      visualConfirmed,
    },
  });
}

export function createMailbagForAddMailbag(
  db: Prisma.TransactionClient,
  id: string,
  b: any,
  actorId: string,
) {
  return db.mailbag.create({
    data: {
      eventId: id,
      labelId: String(b.labelId).trim(),
      checks: {
        create: {
          stage: "ABERTURA",
          volumeCode: b.labelId,
          sealPhotoData: b.sealPhotoData,
          sealId: String(b.sealId).trim(),
          sealStatus: b.sealStatus,
          observation: b.observation ? String(b.observation) : undefined,
          photoData: b.photoData,
          visualConfirmed: true,
          userId: actorId,
        },
      },
    },
    include: { checks: true },
  });
}

export function createMailbagCheckForCloseMailbagCheck(
  db: Prisma.TransactionClient,
  bag: { id: string },
  b: any,
  occurrence: string,
  actorId: string,
) {
  return db.mailbagCheck.create({
    data: {
      mailbagId: bag.id,
      stage: "FECHAMENTO",
      volumeCode: b.labelId,
      sealPhotoData: b.sealPhotoData,
      sealId: String(b.sealId || "").trim(),
      sealStatus: b.sealStatus,
      observation: b.observation ? String(b.observation) : undefined,
      photoData: b.photoData || undefined,
      occurrence: occurrence || undefined,
      visualConfirmed: b.visualConfirmed === true,
      userId: actorId,
    },
  });
}

export async function lockOperation(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${id} FOR UPDATE`;
  return tx.event.findUniqueOrThrow({
    where: { id },
    select: {
      operationStatus: true,
      mailbags: { select: { id: true, checks: { select: {
        stage: true, volumeCode: true, sealId: true, sealStatus: true,
      }, orderBy: { createdAt: "desc" } } } },
    },
  });
}

export function listCheckAuthors(db: Prisma.TransactionClient, ids: Set<string>) {
  return db.user.findMany({
    where: { id: { in: [...ids] } }, select: { id: true, name: true },
  });
}

export async function lockLatestCheck(tx: Prisma.TransactionClient, bag: { id: string }, check: { stage: import("@prisma/client").MailbagStage }) {
  await tx.$queryRaw`SELECT id FROM "Mailbag" WHERE id = ${bag.id} FOR UPDATE`;
  return tx.mailbagCheck.findFirst({
    where: { mailbagId: bag.id, stage: check.stage }, orderBy: { createdAt: "desc" },
  });
}
