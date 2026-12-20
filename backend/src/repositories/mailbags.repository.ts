import { Prisma } from "@prisma/client";

export function countMailbagForRemove(db: Prisma.TransactionClient, id: string) {
  return db.mailbag.count({ where: { eventId: id } });
}

export function listMailbagForGetMailbags(db: Prisma.TransactionClient, id: string, archived = false) {
  const where = { archivedAt: archived ? { not: null } : null };
  return db.mailbag.findMany({
    where: { eventId: id, checks: { some: where } },
    include: { checks: { where, orderBy: { createdAt: "desc" } } },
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
    where: { id: checkId, mailbagId: bag.id, archivedAt: null },
  });
}

export function findClosingCheck(db: Prisma.TransactionClient, bag: { id: string }) {
  return db.mailbagCheck.findFirst({
    where: { mailbagId: bag.id, archivedAt: null, stage: "FECHAMENTO" },
  });
}

export function findOpeningCheck(db: Prisma.TransactionClient, bag: { id: string }) {
  return db.mailbagCheck.findFirst({
    where: { mailbagId: bag.id, archivedAt: null, stage: "ABERTURA" },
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
  const labelId = b.labelId;
  // A mesma etiqueta pode voltar a ser usada após um reinício.
  const checks = { create: {
    stage: "ABERTURA" as const,
    volumeCode: labelId,
    sealPhotoData: b.sealPhotoData,
    sealId: String(b.sealId || "").trim(),
    sealStatus: b.sealStatus,
    observation: b.observation ? String(b.observation) : undefined,
    photoData: b.photoData,
    visualConfirmed: true,
    userId: actorId,
  } };
  return db.mailbag.upsert({
    where: { eventId_labelId: { eventId: id, labelId } },
    create: { eventId: id, labelId, checks },
    update: { checks },
    include: { checks: { where: { archivedAt: null } } },
  });
}

export function archiveChecks(tx: Prisma.TransactionClient, eventId: string,
  stage: "ABERTURA" | "FECHAMENTO", userId: string) {
  return tx.mailbagCheck.updateMany({
    where: { mailbag: { eventId }, stage, archivedAt: null },
    data: { archivedAt: new Date(), archivedBy: userId },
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
  await lockEvent(tx, id);
  return tx.event.findUniqueOrThrow({
    where: { id },
    select: {
      mailbagsEnabled: true,
      operationStatus: true,
      mailbags: { where: { checks: { some: { archivedAt: null } } }, select: { id: true, checks: { where: { archivedAt: null }, select: {
        id: true, stage: true, volumeCode: true, sealStatus: true,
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
    where: { mailbagId: bag.id, archivedAt: null, stage: check.stage }, orderBy: { createdAt: "desc" },
  });
}

export async function lockEvent(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${id} FOR UPDATE`;
}
