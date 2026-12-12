import * as sharedRepository from "../repositories/shared.repository";
import { AssistantFloorSelection } from "../models/structure.model";
import { BadRequestException } from "@nestjs/common";
import { Db } from "../repositories/database.repository";
import { PrismaClient, Prisma } from "@prisma/client";

export async function resolveAssistantFloorSelection(
  db: PrismaClient,
  eventId: string,
  body: any,
): Promise<AssistantFloorSelection> {
  if (body.allFloors === true) return { floorIds: [], allFloors: true };
  if (body.floorIds !== undefined && !Array.isArray(body.floorIds))
    throw new BadRequestException("Selecione andares de atuação válidos.");

  const rawFloorIds: unknown[] = Array.isArray(body.floorIds)
    ? body.floorIds
    : body.floorId
      ? [body.floorId]
      : [];
  const stringFloorIds = rawFloorIds.filter(
    (floorId): floorId is string => typeof floorId === "string",
  );
  if (stringFloorIds.length !== rawFloorIds.length)
    throw new BadRequestException("Selecione andares de atuação válidos.");
  const floorIds = [...new Set(stringFloorIds.map((floorId) => floorId.trim()).filter(Boolean))];
  if (!floorIds.length)
    throw new BadRequestException("Selecione um ou mais andares ou todos os andares.");

  const floors = await sharedRepository.listFloorForResolveAssistantFloorSelection(
    db,
    floorIds,
    eventId,
  );
  if (floors.length !== floorIds.length)
    throw new BadRequestException("Todos os andares selecionados devem pertencer a este evento.");
  return { floorIds, allFloors: false };
}

export async function replaceAssistantFloorAssignments(
  tx: Prisma.TransactionClient,
  eventId: string,
  userId: string,
  floorIds: string[],
) {
  await sharedRepository.deleteManyEventAssistantFloorForReplaceAssistantFloorAssignments(
    tx,
    eventId,
    userId,
  );
  if (floorIds.length)
    await sharedRepository.createManyEventAssistantFloorForReplaceAssistantFloorAssignments(
      tx,
      floorIds,
      eventId,
      userId,
    );
}

export async function synchronizeCoordinatorFunctionEvents(
  tx: Prisma.TransactionClient,
  coordinatorFunctionId: string,
  active: boolean,
) {
  await sharedRepository.updateManyJobFunctionForSynchronizeCoordinatorFunctionEvents(
    tx,
    coordinatorFunctionId,
    active,
  );
}

export async function getCoordinatorFunctions(db: Db, coordinatorId: string) {
  let functions = await sharedRepository.listCoordinatorFunctionForGetCoordinatorFunctions(
    db,
    coordinatorId,
  );
  if (!functions.length) {
    await sharedRepository.createManyCoordinatorFunctionForGetCoordinatorFunctions(
      db,
      coordinatorId,
    );
    functions = await sharedRepository.listCoordinatorFunctionForGetCoordinatorFunctions(
      db,
      coordinatorId,
    );
  }
  return functions;
}
