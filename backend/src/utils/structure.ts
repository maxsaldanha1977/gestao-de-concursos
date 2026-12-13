import { BadRequestException } from "@nestjs/common";
import {
  RoomStudentCounts,
  SpaceTypeValue,
  spaceTypeValues,
  CoordinatorFunctionSpaceTypeValue,
  coordinatorFunctionSpaceTypeValues,
} from "../models/structure.model";

export function parseRoomStudentCounts(body: any, current?: RoomStudentCounts): RoomStudentCounts {
  const parseCount = (field: keyof RoomStudentCounts, label: string) => {
    const value = body[field] === undefined ? (current?.[field] ?? 0) : Number(body[field]);
    if (!Number.isSafeInteger(value) || value < 0 || value > 2147483647)
      throw new BadRequestException(`${label} deve ser um inteiro igual ou maior que zero.`);
    return value;
  };
  return {
    studentCapacity: parseCount("studentCapacity", "A capacidade de alunos"),
    studentsPresent: parseCount("studentsPresent", "O número de presentes"),
    studentsAbsent: parseCount("studentsAbsent", "O número de ausentes"),
    studentsIncluded: parseCount("studentsIncluded", "O número de incluídos"),
    studentsTransferred: parseCount("studentsTransferred", "O número de transferidos"),
  };
}

export function roomStudentOccupancy(counts: Omit<RoomStudentCounts, "studentCapacity">) {
  return (
    counts.studentsPresent +
    counts.studentsAbsent +
    counts.studentsIncluded -
    counts.studentsTransferred
  );
}

export function roomCountError(counts: RoomStudentCounts): string | null {
  const classified = counts.studentsPresent + counts.studentsAbsent;
  if (classified !== counts.studentCapacity)
    return `presentes e ausentes somam ${classified}, mas devem somar ${counts.studentCapacity} (total inicial de candidatos).`;
  if (roomStudentOccupancy(counts) < 0)
    return `as transferências não podem superar ${classified + counts.studentsIncluded} candidatos (total inicial mais inclusões).`;
  return null;
}

export function isSpaceType(value: unknown): value is SpaceTypeValue {
  return typeof value === "string" && spaceTypeValues.includes(value as SpaceTypeValue);
}

export function isCoordinatorFunctionSpaceType(
  value: unknown,
): value is CoordinatorFunctionSpaceTypeValue {
  return (
    typeof value === "string" &&
    coordinatorFunctionSpaceTypeValues.includes(value as CoordinatorFunctionSpaceTypeValue)
  );
}

export function defaultFunctionNameForSpace(type: SpaceTypeValue) {
  return (
    {
      SALA: "Fiscal de Sala",
      CORREDOR: "Fiscal Volante",
      BANHEIRO: "Fiscal de Banheiro",
      SALA_COORDENACAO: "",
    } as Record<SpaceTypeValue, string>
  )[type];
}

export function parseFunctionPayAmount(value: any): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0)
    throw new BadRequestException("O valor do pagamento deve ser zero ou maior.");
  return amount;
}

export function parseAdditionalTime(value: unknown): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "boolean")
    throw new BadRequestException("A indicação de tempo adicional deve ser verdadeira ou falsa.");
  return value;
}

export function parseSpaceHasAdditionalTime(
  type: unknown,
  hasAdditionalTimeValue: unknown,
): boolean {
  if (type !== "SALA") return false;
  return parseAdditionalTime(hasAdditionalTimeValue) ?? false;
}

export function parseAssignmentAdditionalPay(
  additionalTimeValue: unknown,
  additionalPayAmountValue: unknown,
) {
  const additionalTime = parseAdditionalTime(additionalTimeValue);
  if (additionalTime === undefined) {
    if (
      additionalPayAmountValue !== undefined &&
      additionalPayAmountValue !== null &&
      additionalPayAmountValue !== ""
    )
      throw new BadRequestException("Marque o tempo adicional antes de informar seu valor.");
    return { additionalTime: undefined, additionalPayAmount: undefined };
  }
  if (!additionalTime) return { additionalTime: false, additionalPayAmount: null };
  const additionalPayAmount = parseFunctionPayAmount(additionalPayAmountValue);
  if (additionalPayAmount === null || additionalPayAmount === undefined)
    throw new BadRequestException("Informe o valor do adicional de tempo para esta sala.");
  return { additionalTime: true, additionalPayAmount };
}
