import { Prisma } from "@prisma/client";
import { isCoordinatorFunctionSpaceType } from "../utils/structure";

export function findFirstCoordinatorFunctionForCreate(
  db: Prisma.TransactionClient,
  actorId: string,
  name: string,
) {
  return db.coordinatorFunction.findFirst({
    where: {
      coordinatorId: actorId,
      name: { equals: name, mode: "insensitive" },
    },
  });
}

export function createCoordinatorFunctionForCreate(
  db: Prisma.TransactionClient,
  actorId: string,
  name: string,
  b: any,
) {
  return db.coordinatorFunction.create({
    data: { coordinatorId: actorId, name, spaceType: b.spaceType },
  });
}

export function findFirstCoordinatorFunctionForUpdate(
  db: Prisma.TransactionClient,
  functionId: string,
  actorId: string,
) {
  return db.coordinatorFunction.findFirst({
    where: { id: functionId, coordinatorId: actorId },
  });
}

export function findConflictingFunction(
  db: Prisma.TransactionClient,
  actorId: string,
  functionId: string,
  name: string,
) {
  return db.coordinatorFunction.findFirst({
    where: {
      coordinatorId: actorId,
      id: { not: functionId },
      name: { equals: name, mode: "insensitive" },
    },
  });
}

export function listJobFunctionForUpdate(db: Prisma.TransactionClient, functionId: string) {
  return db.jobFunction.findMany({
    where: { coordinatorFunctionId: functionId },
    select: { id: true },
  });
}

export function findFirstAssignmentForUpdate(db: Prisma.TransactionClient, functionIds: string[]) {
  return db.assignment.findFirst({
    where: { functionId: { in: functionIds } },
    select: { id: true },
  });
}

export function findIncompatibleAssignment(
  db: Prisma.TransactionClient,
  functionIds: string[],
  b: any,
) {
  return db.assignment.findFirst({
    where: {
      functionId: { in: functionIds },
      space: { type: { not: b.spaceType } },
    },
    select: { id: true },
  });
}

export function updateCoordinatorFunctionForUpdate(
  db: Prisma.TransactionClient,
  functionId: string,
  name: string,
  b: any,
  active: any,
) {
  return db.coordinatorFunction.update({
    where: { id: functionId },
    data: {
      name,
      spaceType: isCoordinatorFunctionSpaceType(b.spaceType) ? b.spaceType : undefined,
      active,
    },
  });
}

export function updateManyCoordinatorFunctionForRemove(
  db: Prisma.TransactionClient,
  functionId: string,
  actorId: string,
) {
  return db.coordinatorFunction.updateMany({
    where: { id: functionId, coordinatorId: actorId },
    data: { active: false },
  });
}
