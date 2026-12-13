import { Prisma } from "@prisma/client";
import { CoordinationPhaseDto, CoordinationStepsDto, UpdateCoordinationStepDto } from "../models/team.dto";

function stepData(input: UpdateCoordinationStepDto) {
  const { action, showResult, automatic } = input;
  return {
    description: input.description.trim(),
    ...(action != null ? { action, showResult: !!showResult, automatic: !!automatic } : {}),
  };
}

export function insert(db: Prisma.TransactionClient, eventId: string, steps: CoordinationStepsDto["steps"]) {
  return db.coordinationStep.createMany({
    data: steps.map(step => ({ eventId, key: step.key, ...stepData(step) })),
    skipDuplicates: true,
  });
}

export function edit(db: Prisma.TransactionClient, eventId: string, id: string, input: UpdateCoordinationStepDto) {
  return db.coordinationStep.updateMany({ where: { eventId, id }, data: stepData(input) });
}

export function remove(db: Prisma.TransactionClient, eventId: string, id: string) {
  return db.coordinationStep.deleteMany({ where: { eventId, id } });
}

export function toggle(db: Prisma.TransactionClient, eventId: string, id: string) {
  return db.$queryRaw<{ id: string; checked: boolean }[]>`
    UPDATE "CoordinationStep" SET "checked" = NOT "checked"
    WHERE "eventId" = ${eventId} AND "id" = ${id} AND NOT "automatic"
    RETURNING "id", "checked"
  `;
}

export function savePhase(db: Prisma.TransactionClient, eventId: string, prefix: string, data: CoordinationPhaseDto) {
  return db.coordinationPhase.upsert({
    where: { eventId_prefix: { eventId, prefix } },
    create: { eventId, prefix, ...data },
    update: data,
  });
}

export async function removePhase(db: Prisma.TransactionClient, eventId: string, prefix: string) {
  const steps = await db.coordinationStep.deleteMany({ where: { eventId, key: { startsWith: prefix } } });
  const phase = await db.coordinationPhase.deleteMany({ where: { eventId, prefix } });
  return { steps: steps.count, phases: phase.count };
}
