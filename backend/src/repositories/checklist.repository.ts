import { ChecklistItemDto } from "../models/team.dto";
import { Prisma } from "@prisma/client";

export function createChecklistItemForAddItem(db: Prisma.TransactionClient, id: string, b: any) {
  return db.checklistItem.create({
    data: {
      eventId: id,
      description: String(b.description),
      quantity: Math.max(1, Number(b.quantity) || 1),
    },
  });
}

export function findFirstChecklistItemForUpdateItem(
  db: Prisma.TransactionClient,
  itemId: string,
  id: string,
) {
  return db.checklistItem.findFirst({
    where: { id: itemId, eventId: id },
  });
}

export function updateChecklistItemForUpdateItem(
  db: Prisma.TransactionClient,
  itemId: string,
  d: ChecklistItemDto,
) {
  return db.checklistItem.update({
    where: { id: itemId },
    data: { description: d.description.trim(), quantity: d.quantity },
  });
}

export function findFirstChecklistItemForDeleteItem(
  db: Prisma.TransactionClient,
  itemId: string,
  id: string,
) {
  return db.checklistItem.findFirst({
    where: { id: itemId, eventId: id },
  });
}

export function deleteChecklistItemForDeleteItem(db: Prisma.TransactionClient, itemId: string) {
  return db.checklistItem.delete({ where: { id: itemId } });
}

export function requireFirstChecklistItemForToggle(
  db: Prisma.TransactionClient,
  itemId: string,
  id: string,
) {
  return db.checklistItem.findFirstOrThrow({
    where: { id: itemId, eventId: id },
  });
}

export function updateChecklistItemForToggle(
  db: Prisma.TransactionClient,
  itemId: string,
  i: { checked: boolean },
) {
  return db.checklistItem.update({
    where: { id: itemId },
    data: { checked: !i.checked },
  });
}
