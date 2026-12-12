import { AssignEventParticipantDto, UpdateEventParticipantDto } from "../models/team.dto";
import { Prisma, $Enums } from "@prisma/client";

export function listJobFunctionForAddSpace(db: Prisma.TransactionClient, id: string, b: any) {
  return db.jobFunction.findMany({
    where: {
      eventId: id,
      active: true,
      coordinatorFunction: { spaceType: b.type },
    },
    orderBy: { name: "asc" },
  });
}

export function listJobFunctionForUpdateSpace(
  db: Prisma.TransactionClient,
  id: string,
  updated: { type: $Enums.SpaceType },
) {
  return db.jobFunction.findMany({
    where: {
      eventId: id,
      active: true,
      coordinatorFunction: { spaceType: updated.type },
    },
    orderBy: { name: "asc" },
  });
}

export function findFirstJobFunctionForAddFunction(
  db: Prisma.TransactionClient,
  id: string,
  coordinatorFunctionId: string,
) {
  return db.jobFunction.findFirst({
    where: { eventId: id, coordinatorFunctionId },
  });
}

export function createJobFunctionForAddFunction(
  db: Prisma.TransactionClient,
  id: string,
  coordinatorFunctionId: string,
  coordinatorFunction: {
    id: string;
    name: string;
    active: boolean;
    coordinatorId: string;
    spaceType: $Enums.CoordinatorFunctionSpaceType;
  },
  payAmount: number | null | undefined,
) {
  return db.jobFunction.create({
    data: {
      eventId: id,
      coordinatorFunctionId,
      name: coordinatorFunction.name,
      payAmount,
    },
    include: { coordinatorFunction: true },
  });
}

export function findFirstJobFunctionForUpdateFunction(
  db: Prisma.TransactionClient,
  functionId: string,
  id: string,
) {
  return db.jobFunction.findFirst({
    where: { id: functionId, eventId: id },
  });
}

export function updateJobFunctionForUpdateFunction(
  db: Prisma.TransactionClient,
  functionId: string,
  payAmount: number | null | undefined,
  active: any,
) {
  return db.jobFunction.update({
    where: { id: functionId },
    data: {
      payAmount,
      active,
    },
  });
}

export function findFirstJobFunctionForDeleteFunction(
  db: Prisma.TransactionClient,
  functionId: string,
  id: string,
) {
  return db.jobFunction.findFirst({
    where: { id: functionId, eventId: id },
  });
}

export function deleteJobFunctionForDeleteFunction(
  db: Prisma.TransactionClient,
  functionId: string,
) {
  return db.jobFunction.delete({ where: { id: functionId } });
}

export function findFirstJobFunctionForCreateParticipant(
  db: Prisma.TransactionClient,
  id: string,
  d: AssignEventParticipantDto,
  space: { type: $Enums.SpaceType },
) {
  return db.jobFunction.findFirst({
    where: {
      eventId: id,
      active: true,
      ...(d.functionId ? { id: d.functionId } : {}),
      coordinatorFunction: { spaceType: space.type },
    },
    include: { coordinatorFunction: true },
  });
}

export function findFirstJobFunctionForUpdateParticipant(
  db: Prisma.TransactionClient,
  d: UpdateEventParticipantDto,
  id: string,
) {
  return db.jobFunction.findFirst({
    where: { id: d.functionId, eventId: id, active: true },
    include: { coordinatorFunction: true },
  });
}

export function findFirstJobFunctionForAssign(db: Prisma.TransactionClient, b: any, id: string) {
  return db.jobFunction.findFirst({
    where: { id: String(b.functionId), eventId: id, active: true },
    include: { coordinatorFunction: true },
  });
}
