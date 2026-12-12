import { organizerCatalog } from "./organizers";
import {
  BadRequestException,
  Body,
  CanActivate,
  Controller,
  Delete,
  ExecutionContext,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  Injectable,
  Module,
  Param,
  Post,
  Put,
  Patch,
  UnauthorizedException,
  UseGuards,
  Req,
  OnModuleInit,
  NotFoundException,
  ConflictException,
  Logger,
  ServiceUnavailableException,
  OnModuleDestroy,
  Query,
  SetMetadata,
  Res,
} from "@nestjs/common";
import { APP_INTERCEPTOR, Reflector } from "@nestjs/core";
import { tap } from "rxjs/operators";
import { JwtModule, JwtService } from "@nestjs/jwt";
import { Prisma, PrismaClient } from "@prisma/client";
import * as bcrypt from "bcrypt";
import * as nodemailer from "nodemailer";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { Type } from "class-transformer";
import {
  coordinatorInstanceName,
  evolutionInstance,
  evolutionOwnerNumber,
  evolutionRequest,
  prepareWhatsAppInvitation,
  prepareWhatsAppTextSender,
  whatsappInvitationUrl,
  whatsappRecipient,
} from "./whatsapp-invitations";
import {
  IsArray,
  IsEmail,
  IsBoolean,
  IsInt,
  IsIn,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  IsUUID,
  Matches,
  isEmail,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";

const jwtSecret = process.env.JWT_SECRET;
if (
  !jwtSecret ||
  jwtSecret.length < 32 ||
  [
    "replace-with-a-long-random-secret",
    "troque-por-uma-chave-aleatoria-longa",
    "local-development-secret-change-me",
  ].includes(jwtSecret)
)
  throw new Error(
    "JWT_SECRET precisa ser uma chave aleatória exclusiva com pelo menos 32 caracteres.",
  );
async function sendEmail(to: string, subject: string, text: string) {
  const host = process.env.SMTP_HOST;
  if (!host) throw new Error("SMTP_HOST não configurado");
  const transporter = nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });
  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    subject,
    text,
  });
}

@Injectable()
class Db extends PrismaClient implements OnModuleInit {
  async onModuleInit() {
    await this.$connect();
    const email = process.env.MASTER_EMAIL?.trim().toLowerCase();
    const password = process.env.MASTER_PASSWORD;
    if (
      !email ||
      !password ||
      (await this.user.findFirst({
        where: { role: "MASTER" },
        select: { id: true },
      }))
    )
      return;
    const name = process.env.MASTER_NAME?.trim() || "Administrador Master";
    const existing = await this.user.findUnique({ where: { email } });
    if (existing)
      throw new Error(
        "MASTER_EMAIL já está cadastrado em outra conta. Configure um e-mail exclusivo para o perfil master.",
      );
    await this.user.create({
      data: {
        email,
        name,
        passwordHash: await bcrypt.hash(password, 12),
        role: "MASTER",
        mustChangePassword: true,
      },
    });
  }
}
const spaceTypeValues = [
  "SALA",
  "CORREDOR",
  "BANHEIRO",
  "SALA_COORDENACAO",
] as const;
type SpaceTypeValue = (typeof spaceTypeValues)[number];
const coordinatorFunctionSpaceTypeValues = [
  ...spaceTypeValues,
  "ANDAR",
] as const;
type CoordinatorFunctionSpaceTypeValue =
  (typeof coordinatorFunctionSpaceTypeValues)[number];
type AssistantFloorSelection = { floorIds: string[]; allFloors: boolean };
type RoomStudentCounts = {
  studentCapacity: number;
  studentsPresent: number;
  studentsAbsent: number;
  studentsIncluded: number;
  studentsTransferred: number;
};
function parseRoomStudentCounts(
  body: any,
  current?: RoomStudentCounts,
): RoomStudentCounts {
  const parseCount = (field: keyof RoomStudentCounts, label: string) => {
    const value =
      body[field] === undefined
        ? (current?.[field] ?? 0)
        : Number(body[field]);
    if (!Number.isSafeInteger(value) || value < 0 || value > 2147483647)
      throw new BadRequestException(
        `${label} deve ser um inteiro igual ou maior que zero.`,
      );
    return value;
  };
  return {
    studentCapacity: parseCount("studentCapacity", "A capacidade de alunos"),
    studentsPresent: parseCount("studentsPresent", "O número de presentes"),
    studentsAbsent: parseCount("studentsAbsent", "O número de ausentes"),
    studentsIncluded: parseCount("studentsIncluded", "O número de incluídos"),
    studentsTransferred: parseCount(
      "studentsTransferred",
      "O número de transferidos",
    ),
  };
}
function roomStudentOccupancy(counts: RoomStudentCounts) {
  return (
    counts.studentsPresent +
    counts.studentsAbsent +
    counts.studentsIncluded -
    counts.studentsTransferred
  );
}
const defaultCoordinatorFunctions: {
  name: string;
  spaceType: CoordinatorFunctionSpaceTypeValue;
}[] = [
  { name: "Fiscal de Sala", spaceType: "SALA" },
  { name: "Chefe de Sala", spaceType: "SALA" },
  { name: "Fiscal de prova", spaceType: "SALA" },
  { name: "Aplicador de prova", spaceType: "SALA" },
  { name: "Fiscal Volante", spaceType: "CORREDOR" },
  { name: "Fiscal de Banheiro", spaceType: "BANHEIRO" },
  { name: "Fiscal ledor", spaceType: "SALA" },
  { name: "Fiscal transcritor", spaceType: "SALA" },
  { name: "Técnico de informática", spaceType: "SALA" },
];
function isSpaceType(value: unknown): value is SpaceTypeValue {
  return (
    typeof value === "string" &&
    spaceTypeValues.includes(value as SpaceTypeValue)
  );
}
function isCoordinatorFunctionSpaceType(
  value: unknown,
): value is CoordinatorFunctionSpaceTypeValue {
  return (
    typeof value === "string" &&
    coordinatorFunctionSpaceTypeValues.includes(
      value as CoordinatorFunctionSpaceTypeValue,
    )
  );
}
async function resolveAssistantFloorSelection(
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
  const floorIds = [
    ...new Set(
      stringFloorIds.map((floorId) => floorId.trim()).filter(Boolean),
    ),
  ];
  if (!floorIds.length)
    throw new BadRequestException(
      "Selecione um ou mais andares ou todos os andares.",
    );

  const floors = await db.floor.findMany({
    where: { id: { in: floorIds }, venue: { eventId } },
    select: { id: true },
  });
  if (floors.length !== floorIds.length)
    throw new BadRequestException(
      "Todos os andares selecionados devem pertencer a este evento.",
    );
  return { floorIds, allFloors: false };
}
async function replaceAssistantFloorAssignments(
  tx: Prisma.TransactionClient,
  eventId: string,
  userId: string,
  floorIds: string[],
) {
  await tx.eventAssistantFloor.deleteMany({ where: { eventId, userId } });
  if (floorIds.length)
    await tx.eventAssistantFloor.createMany({
      data: floorIds.map((floorId) => ({ eventId, userId, floorId })),
    });
}
async function synchronizeCoordinatorFunctionEvents(
  tx: Prisma.TransactionClient,
  coordinatorFunctionId: string,
  active: boolean,
) {
  await tx.jobFunction.updateMany({
    where: { coordinatorFunctionId },
    data: { active },
  });
}
function defaultFunctionNameForSpace(type: SpaceTypeValue) {
  return (
    {
      SALA: "Fiscal de Sala",
      CORREDOR: "Fiscal Volante",
      BANHEIRO: "Fiscal de Banheiro",
      SALA_COORDENACAO: "",
    } as Record<SpaceTypeValue, string>
  )[type];
}
async function getCoordinatorFunctions(db: Db, coordinatorId: string) {
  let functions = await db.coordinatorFunction.findMany({
    where: { coordinatorId },
    orderBy: { name: "asc" },
  });
  if (!functions.length) {
    await db.coordinatorFunction.createMany({
      data: defaultCoordinatorFunctions.map(({ name, spaceType }) => ({
        coordinatorId,
        name,
        spaceType,
      })),
      skipDuplicates: true,
    });
    functions = await db.coordinatorFunction.findMany({
      where: { coordinatorId },
      orderBy: { name: "asc" },
    });
  }
  return functions;
}
function parseFunctionPayAmount(value: any): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0)
    throw new BadRequestException(
      "O valor do pagamento deve ser zero ou maior.",
    );
  return amount;
}
function parseAdditionalTime(value: unknown): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "boolean")
    throw new BadRequestException(
      "A indicação de tempo adicional deve ser verdadeira ou falsa.",
    );
  return value;
}
function parseSpaceHasAdditionalTime(
  type: unknown,
  hasAdditionalTimeValue: unknown,
): boolean {
  if (type !== "SALA") return false;
  return parseAdditionalTime(hasAdditionalTimeValue) ?? false;
}
function parseAssignmentAdditionalPay(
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
      throw new BadRequestException(
        "Marque o tempo adicional antes de informar seu valor.",
      );
    return { additionalTime: undefined, additionalPayAmount: undefined };
  }
  if (!additionalTime)
    return { additionalTime: false, additionalPayAmount: null };
  const additionalPayAmount = parseFunctionPayAmount(
    additionalPayAmountValue,
  );
  if (additionalPayAmount === null || additionalPayAmount === undefined)
    throw new BadRequestException(
      "Informe o valor do adicional de tempo para esta sala.",
    );
  return { additionalTime: true, additionalPayAmount };
}
class CoordinatorRecoveryDto {
  @IsEmail() @MaxLength(254) email!: string;
}

const recoveryValidityMs = 15 * 60 * 1000;
const recoveryCooldownMs = 2 * 60 * 1000;
const consumedRecoveryPrefix = "recovery:";
class LoginDto {
  @IsEmail() email!: string;
  @MinLength(8) password!: string;
}
class ChangePasswordDto {
  @MinLength(8) password!: string;
}
class MasterSetupDto {
  @IsEmail() email!: string;
  @MinLength(12) password!: string;
}
class MasterCredentialUpdateDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsString() @MinLength(8) currentPassword!: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() @MinLength(12) password?: string;
}
class CreateCoordinatorDto {
  @IsEmail() email!: string;
  @IsString() @MaxLength(30) phone!: string;
  @IsString() @MinLength(2) name!: string;
  @Type(() => Number) @IsNumber() @Min(0) monthlyFee!: number;
}
class UpdateCoordinatorDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) monthlyFee?: number;
  @IsOptional() @IsBoolean() vipAccess?: boolean;
}
class CoordinatorParticipantDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(2) name!: string;
  @IsOptional() @IsString() cpf?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() pixKey?: string;
  @IsOptional() @IsString() pixKeyType?: string;
}
class ParticipantFormSubmissionDto {
  @IsEmail() coordinatorEmail!: string;
  @IsString() @MinLength(2) name!: string;
  @IsEmail() email!: string;
  @IsString() cpf!: string;
  @IsString() phone!: string;
  @IsOptional() @IsString() pixKey?: string;
  @IsOptional() @IsString() pixKeyType?: string;
  @IsOptional() @IsString() responseId?: string;
}
class InviteEventParticipantDto {
  @IsUUID()
  participantId!: string;
}
class WhatsAppSenderDto {
  @IsString() @MaxLength(30) phone!: string;
}
class WhatsAppInvitationUrlDto {
  @IsString() @MaxLength(2048) url!: string;
}
class ConfirmEventInvitationDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  code!: string;
}
class AssignEventParticipantDto {
  @IsString() userId!: string;
  @IsString() spaceId!: string;
  @IsOptional() @IsString() functionId?: string;
  @IsOptional() @IsBoolean() additionalTime?: boolean;
  @IsOptional() @IsNumber() @Min(0) additionalPayAmount?: number;
}
class UpdateEventParticipantDto {
  @IsEmail() email!: string;
  @IsString() name!: string;
  @IsOptional() @IsString() cpf?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() pixKey?: string;
  @IsOptional() @IsString() pixKeyType?: string;
  @IsString() spaceId!: string;
  @IsString() functionId!: string;
  @IsOptional() @IsString() floorId?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) floorIds?: string[];
  @IsOptional() @IsBoolean() allFloors?: boolean;
  @IsOptional() @IsString() arrivalTime?: string;
  @IsOptional() @IsBoolean() additionalTime?: boolean;
  @IsOptional() @IsNumber() @Min(0) additionalPayAmount?: number;
}
class ChecklistItemDto {
  @IsString() description!: string;
  @IsInt() @Min(1) quantity!: number;
}
class ExamShiftDto {
  @IsOptional() @IsString() examType?: string;
  @IsOptional() @IsString() coordinatorArrival?: string;
  @IsOptional() @IsString() teamArrival?: string;
  @IsOptional() @IsString() venueCheck?: string;
  @IsOptional() @IsString() gatesOpen?: string;
  @IsOptional() @IsString() gatesClose?: string;
  @IsOptional() @IsString() examStart?: string;
  @IsOptional() @IsString() exitWithoutQuestionBooklet?: string;
  @IsOptional() @IsString() exitWithQuestionBooklet?: string;
  @IsOptional() @IsString() examEndWithoutExtraTime?: string;
  @IsOptional() @IsString() examEndWithExtraTime?: string;
}
class ExamDayDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) date!: string;
  @IsOptional() @ValidateNested() @Type(() => ExamShiftDto) morning?: ExamShiftDto;
  @IsOptional() @ValidateNested() @Type(() => ExamShiftDto) afternoon?: ExamShiftDto;
}
class EventScheduleDetailsDto {
  @IsOptional() @IsString() description?: string;
  @IsOptional() @ValidateNested() @Type(() => ExamShiftDto) morning?: ExamShiftDto;
  @IsOptional() @ValidateNested() @Type(() => ExamShiftDto) afternoon?: ExamShiftDto;
  @IsOptional() @IsArray() @IsObject({ each: true })
  @ValidateNested({ each: true }) @Type(() => ExamDayDto) additionalDays?: ExamDayDto[];
}
class CreateBoardAccountDto {
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsString() @MaxLength(30) phone!: string;
}

const boardAccountFields = { id: true, name: true, email: true, phone: true } satisfies Prisma.UserSelect;

function createBoardAccount(
  db: Prisma.TransactionClient,
  email: string,
  { name, phone }: Pick<EventBoardMemberDto, "name" | "phone">,
) {
  const fullName = name?.trim();
  const recipient = whatsappRecipient(phone ?? null);
  if (!fullName || fullName.length < 2 || !recipient)
    throw new BadRequestException("Para uma nova conta, informe nome completo e WhatsApp válido com DDD.");

  return db.user.create({
    data: {
      email,
      name: fullName,
      phone: `+${recipient}`,
      role: "RESPONSAVEL_BANCA",
      passwordHash: consumedRecoveryPrefix + randomBytes(32).toString("hex"),
      mustChangePassword: true,
    },
    select: { ...boardAccountFields, role: true, active: true },
  });
}

class EventBoardMemberDto {
  @IsEmail() @MaxLength(254) email!: string;
  @IsOptional() @IsString() @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
}
class EventDto {
  @IsString() name!: string;
  @IsOptional() @IsString() organizer?: string;
  @IsOptional() date?: string;
  @IsOptional() @IsInt() @Min(1) @Max(2147483647) rsvpLeadDays?: number;
  @IsOptional() @IsString() entryTime?: string;
  @IsOptional() @IsString() exitNormal?: string;
  @IsOptional() @IsString() exitExtra?: string;
  @IsOptional() @IsString() teamArrival?: string;
  @IsOptional() @IsString() teamDeparture?: string;
  @IsOptional() @IsString() venueContact?: string;
  @IsOptional() @IsString() venueWhatsapp?: string;
  @IsOptional() @IsString() trainingLink?: string;
  @IsOptional() onlineTraining?: boolean;
  @IsOptional() paymentDate?: string;
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => EventScheduleDetailsDto)
  scheduleDetails?: EventScheduleDetailsDto;
}
function normalizeExamSchedule(date: string | undefined, schedule?: EventScheduleDetailsDto) {
  const primary = date ? new Date(date) : null;
  if (primary && !Number.isFinite(primary.getTime()))
    throw new BadRequestException("Informe uma data de prova válida.");
  const additional = schedule?.additionalDays ?? [];
  if (!additional.length) return { date: primary, schedule };
  if (!primary) throw new BadRequestException("Informe a primeira data de prova.");

  const days = [
    { date: primary.toISOString().slice(0, 10), morning: schedule?.morning, afternoon: schedule?.afternoon },
    ...additional,
  ];
  const seen = new Set<string>();
  for (const day of days) {
    const parsed = new Date(`${day.date}T00:00:00.000Z`);
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== day.date)
      throw new BadRequestException("Informe datas de prova válidas.");
    if (seen.has(day.date))
      throw new BadRequestException("Cada data de prova deve ser informada uma única vez.");
    seen.add(day.date);
  }

  days.sort((first, second) => first.date.localeCompare(second.date));
  const [first, ...remaining] = days;
  return {
    date: new Date(first.date),
    schedule: { ...schedule, morning: first.morning, afternoon: first.afternoon, additionalDays: remaining },
  };
}

type ScheduledEvent = {
  date: Date | null;
  scheduleDetails?: unknown;
  teamArrival?: string | null;
  teamDeparture?: string | null;
  entryTime?: string | null;
  exitNormal?: string | null;
  exitExtra?: string | null;
};

function scheduledEventDays(event: ScheduledEvent) {
  if (!event.date) return [];
  const schedule = event.scheduleDetails as EventScheduleDetailsDto | null;
  return [
    { date: event.date, schedule: schedule ?? null },
    ...(schedule?.additionalDays ?? []).map(({ date, morning, afternoon }) => ({
      date: new Date(date), schedule: { morning, afternoon },
    })),
  ];
}

function timeInMinutes(value: unknown): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || ""));
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
}
function eventTimeRanges(event: ScheduledEvent, schedule: EventScheduleDetailsDto | null): Array<[number, number]> {
  const ranges = (["morning", "afternoon"] as const).flatMap((shiftName) => {
    const shift = schedule?.[shiftName];
    if (!shift) return [];
    const start =
      timeInMinutes(shift.teamArrival) ??
      timeInMinutes(shift.coordinatorArrival) ??
      timeInMinutes(shift.venueCheck) ??
      timeInMinutes(shift.gatesOpen) ??
      timeInMinutes(shift.examStart);
    const end =
      timeInMinutes(shift.examEndWithExtraTime) ??
      timeInMinutes(shift.examEndWithoutExtraTime) ??
      timeInMinutes(shift.exitWithQuestionBooklet) ??
      timeInMinutes(shift.exitWithoutQuestionBooklet);
    if (start === null && end === null) return [];
    const normalizedStart = start ?? 0;
    let normalizedEnd = end ?? 24 * 60;
    if (normalizedEnd <= normalizedStart) normalizedEnd += 24 * 60;
    return [[normalizedStart, normalizedEnd] as [number, number]];
  });
  if (ranges.length) return ranges;
  const start =
    timeInMinutes(event.teamArrival) ?? timeInMinutes(event.entryTime);
  const end =
    timeInMinutes(event.teamDeparture) ??
    timeInMinutes(event.exitExtra) ??
    timeInMinutes(event.exitNormal);
  if (start === null && end === null) return [[0, 24 * 60]];
  const normalizedStart = start ?? 0;
  let normalizedEnd = end ?? 24 * 60;
  if (normalizedEnd <= normalizedStart) normalizedEnd += 24 * 60;
  return [[normalizedStart, normalizedEnd]];
}
function eventsOverlap(first: ScheduledEvent, second: ScheduledEvent): boolean {
  const secondDays = new Map(scheduledEventDays(second).map((day) =>
    [day.date.toISOString().slice(0, 10), day.schedule],
  ));
  return scheduledEventDays(first).some(({ date, schedule }) => {
    const secondSchedule = secondDays.get(date.toISOString().slice(0, 10));
    if (secondSchedule === undefined) return false;
    return eventTimeRanges(first, schedule).some(([firstStart, firstEnd]) =>
      eventTimeRanges(second, secondSchedule).some(([secondStart, secondEnd]) =>
        firstStart < secondEnd && secondStart < firstEnd,
      ),
    );
  });
}
function participantPixDetails(keyInput: unknown, typeInput: unknown) {
  const pixKey = String(keyInput || "").trim();
  const pixKeyType = String(typeInput || "").toUpperCase();
  if (pixKey) {
    const digits = pixKey.replace(/\D/g, "");
    const valid =
      pixKeyType === "EMAIL"
        ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pixKey)
        : pixKeyType === "CPF"
          ? digits.length === 11
          : pixKeyType === "CNPJ"
            ? digits.length === 14
            : pixKeyType === "TELEFONE"
              ? digits.length >= 10 && digits.length <= 13
              : pixKeyType === "ALEATORIA"
                ? /^[a-f0-9-]{32,36}$/i.test(pixKey)
                : false;
    if (!valid)
      throw new BadRequestException(
        "Chave Pix inválida para o tipo selecionado",
      );
  } else if (pixKeyType)
    throw new BadRequestException(
      "Informe a chave Pix ou remova o tipo selecionado",
    );
  return {
    pixKey: pixKey || null,
    pixKeyType: pixKey ? pixKeyType : null,
  };
}
function normalizeParticipantCpf(value: unknown): string | null {
  const cpf = String(value || "").replace(/\D/g, "");
  if (!cpf) return null;
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf))
    throw new BadRequestException("Informe um CPF válido.");
  for (let checkIndex = 9; checkIndex <= 10; checkIndex++) {
    let sum = 0;
    for (let index = 0; index < checkIndex; index++)
      sum += Number(cpf[index]) * (checkIndex + 1 - index);
    const remainder = (sum * 10) % 11;
    const checkDigit = remainder === 10 ? 0 : remainder;
    if (Number(cpf[checkIndex]) !== checkDigit)
      throw new BadRequestException("Informe um CPF válido.");
  }
  return cpf;
}
class ProfileDto {
  @IsString() name!: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() pixKey?: string;
  @IsOptional() @IsString() pixKeyType?: string;
}
class RpaTemplateDto {
  @IsString() @MaxLength(120) title!: string;
  @IsString() @MaxLength(2000) firstStatement!: string;
  @IsString() @MaxLength(200) firstSignature!: string;
  @IsString() @MaxLength(2000) secondStatement!: string;
  @IsString() @MaxLength(200) secondSignature!: string;
}
class ParticipantRegistrationLinksDto {
  @IsString() @MinLength(12) participantRegistrationFormUrl!: string;
  @IsString() @MinLength(12) participantRegistrationSheetUrl!: string;
  @IsString() @MinLength(12) participantRegistrationFormEditUrl!: string;
}
function getParticipantRegistrationApiBaseUrl() {
  const value = String(
    process.env.PARTICIPANT_API_PUBLIC_BASE_URL || "",
  ).trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    const path = url.pathname.replace(/\/+$/, "");
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !path.endsWith("/api/v1")
    )
      return null;
    return `${url.origin}${path}`;
  } catch {
    return null;
  }
}
function hashParticipantFormToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
function getGoogleOAuthRedirectUrl() {
  const apiBaseUrl = getParticipantRegistrationApiBaseUrl();
  return apiBaseUrl ? `${apiBaseUrl}/google-forms/oauth/callback` : null;
}
function getGoogleFormEditDetails(value: string) {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new BadRequestException("Informe o link de edição do Google Forms.");
  }
  const match = url.pathname.match(
    /^\/forms\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]+)\/edit\/?$/,
  );
  if (
    url.protocol !== "https:" ||
    url.hostname !== "docs.google.com" ||
    url.username ||
    url.password ||
    !match
  )
    throw new BadRequestException(
      "Use o link de edição do formulário (docs.google.com/forms/d/.../edit).",
    );
  return { url: url.toString(), id: match[1] };
}
function googleTokenEncryptionKey() {
  return createHash("sha256")
    .update(`${jwtSecret}:google-forms-refresh-token`)
    .digest();
}
function encryptGoogleRefreshToken(token: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", googleTokenEncryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final(),
  ]);
  return [
    "v1",
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}
function decryptGoogleRefreshToken(value: string) {
  const [version, encodedIv, encodedTag, encodedCiphertext] = value.split(".");
  if (version !== "v1" || !encodedIv || !encodedTag || !encodedCiphertext)
    throw new Error("Token Google salvo em formato inválido.");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    googleTokenEncryptionKey(),
    Buffer.from(encodedIv, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(encodedTag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(encodedCiphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}
function googleFormQuestionMap(form: any): Record<string, string> {
  const questionMap: Record<string, string> = {};
  for (const item of form.items || []) {
    const questionId = item.questionItem?.question?.questionId;
    const title = String(item.title || "").trim();
    if (questionId && title) questionMap[String(questionId)] = title;
  }
  const requiredTitles = ["Nome completo", "E-mail", "CPF", "WhatsApp"];
  const availableTitles = new Set(Object.values(questionMap));
  const missing = requiredTitles.filter((title) => !availableTitles.has(title));
  if (missing.length)
    throw new BadRequestException(
      `O formulário precisa conter estas perguntas: ${missing.join(", ")}.`,
    );
  return questionMap;
}
function normalizeGoogleFormPixType(value: unknown) {
  const normalized = String(value || "").trim().toLocaleLowerCase("pt-BR");
  const types: Record<string, string> = {
    cpf: "CPF",
    cnpj: "CNPJ",
    telefone: "TELEFONE",
    "e-mail": "EMAIL",
    email: "EMAIL",
    aleatória: "ALEATORIA",
    aleatoria: "ALEATORIA",
  };
  return types[normalized] || String(value || "").trim().toUpperCase();
}
function validateGoogleResourceUrl(value: string, resource: "form" | "sheet") {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new BadRequestException("Informe um link válido do Google.");
  }
  if (url.protocol !== "https:" || url.username || url.password)
    throw new BadRequestException("O link deve usar HTTPS.");
  const validForm =
    resource === "form" &&
    ((url.hostname === "forms.gle" &&
      /^\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)) ||
      (url.hostname === "docs.google.com" &&
        /^\/forms\/(?:u\/\d+\/)?d\/(?:e\/)?[A-Za-z0-9_-]+\/(?:viewform|edit)\/?$/.test(
          url.pathname,
        )));
  const validSheet =
    resource === "sheet" &&
    url.hostname === "docs.google.com" &&
    /^\/spreadsheets\/d\/[A-Za-z0-9_-]+(?:\/(?:edit|view))?\/?$/.test(
      url.pathname,
    );
  if (!validForm && !validSheet)
    throw new BadRequestException(
      resource === "form"
        ? "Informe o link público de um formulário do Google Forms."
        : "Informe o link de uma planilha do Google Sheets.",
    );
  return url.toString();
}
@Injectable()
class AuthGuard implements CanActivate {
  constructor(
    private jwt: JwtService,
    private db: Db,
    private reflector: Reflector,
  ) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/, "");
    try {
      req.user = await this.jwt.verifyAsync(token);
      const account = await this.db.user.findUnique({
        where: { id: req.user.sub },
        select: {
          active: true,
          role: true,
          mustChangePassword: true,
          passwordSessionVersion: true,
          monthlyFee: true,
          subscriptionPaidUntil: true,
          vipAccess: true,
        },
      });
      if (!account?.active || account.role !== req.user.role ||
          (account.passwordSessionVersion && account.passwordSessionVersion !== req.user.passwordSessionVersion))
        throw new UnauthorizedException("Conta inativa ou sessão inválida");
      if (
        account.role === "PARTICIPANTE" &&
        !(await this.db.eventAssistant.findFirst({
          where: { userId: req.user.sub },
          select: { userId: true },
        }))
      )
        throw new UnauthorizedException("Conta sem acesso ao sistema");
      req.user.mustChangePassword = account.mustChangePassword;
      const path = String(req.originalUrl || "");
      const changePath =
        account.role === "MASTER"
          ? path.endsWith("/auth/master-setup")
          : path.endsWith("/auth/change-password");
      if (account.mustChangePassword && !changePath)
        throw new ForbiddenException(
          "Defina o e-mail de acesso e uma nova senha antes de continuar",
        );
      if (
        account.role === "RESPONSAVEL_BANCA" &&
        !this.reflector.get<boolean>("boardAccess", ctx.getHandler())
      ) throw new ForbiddenException("O perfil da banca só pode consultar seus relatórios.");
      const billingExempt = [
        "/privacy/subscription",
        "/users/me",
        "/auth/change-password",
      ].some((route) => path.includes(route));
      if (
        account.role === "COORDENADOR" &&
        !account.vipAccess &&
        (!account.monthlyFee ||
          Number(account.monthlyFee) <= 0 ||
          !account.subscriptionPaidUntil ||
          account.subscriptionPaidUntil.getTime() <= Date.now()) &&
        !billingExempt
      )
        throw new ForbiddenException(
          "Mensalidade pendente. Consulte o pagamento em Meu perfil.",
        );
      return true;
    } catch (e: any) {
      if (e instanceof ForbiddenException) throw e;
      throw new UnauthorizedException();
    }
  }
}
@Injectable()
class ParticipantFormWebhookGuard implements CanActivate {
  constructor(private db: Db) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const supplied = String(req.headers["x-participant-form-token"] || "");
    if (supplied) {
      const coordinator = await this.db.user.findFirst({
        where: {
          participantFormTokenHash: hashParticipantFormToken(supplied),
          role: "COORDENADOR",
          active: true,
        },
        select: { id: true },
      });
      if (coordinator) {
        req.participantFormCoordinatorId = coordinator.id;
        return true;
      }
    }
    const expected = process.env.PARTICIPANT_FORM_WEBHOOK_TOKEN || "";
    if (!expected) {
      const configuredCoordinators = await this.db.user.count({
        where: { participantFormTokenHash: { not: null }, role: "COORDENADOR" },
      });
      if (configuredCoordinators === 0)
        throw new ServiceUnavailableException(
          "A integração do formulário ainda não está configurada.",
        );
      throw new UnauthorizedException("Token de integração inválido.");
    }
    const expectedBytes = Buffer.from(expected);
    const suppliedBytes = Buffer.from(supplied);
    if (
      expectedBytes.length !== suppliedBytes.length ||
      !timingSafeEqual(expectedBytes, suppliedBytes)
    )
      throw new UnauthorizedException("Token de integração inválido.");
    req.participantFormCoordinatorId = null;
    return true;
  }
}
@Injectable()
class Api {
  constructor(
    private db: Db,
    private jwt: JwtService,
  ) {}
  private readonly recoveryRequests = new Map<string, { count: number; expiresAt: number }>();

  requestCoordinatorRecovery(email: string, ip: string): void {
    const now = Date.now();
    for (const [key, entry] of this.recoveryRequests) {
      if (entry.expiresAt <= now) this.recoveryRequests.delete(key);
    }
    const entry = this.recoveryRequests.get(ip);
    if (entry && entry.count >= 10) return;
    if (!entry && this.recoveryRequests.size >= 10_000) return;
    if (entry) entry.count++;
    else this.recoveryRequests.set(ip, { count: 1, expiresAt: now + recoveryValidityMs });
    void this.sendCoordinatorRecovery(email.trim().toLowerCase()).catch(() => undefined);
  }

  private async sendCoordinatorRecovery(email: string): Promise<void> {
    const user = await this.db.user.findFirst({
      where: { email, role: { in: ["COORDENADOR", "RESPONSAVEL_BANCA"] }, active: true },
      select: { id: true, phone: true, whatsappSenderPhone: true },
    });
    const recipient = whatsappRecipient(user?.phone ?? null);
    if (!user || !recipient || recipient === user.whatsappSenderPhone) return;

    const requestedAt = new Date();
    const reserved = await this.db.user.updateMany({
      where: { id: user.id, active: true, email, phone: user.phone, OR: [
        { coordinatorRecoveryRequestedAt: null },
        { coordinatorRecoveryRequestedAt: { lte: new Date(requestedAt.getTime() - recoveryCooldownMs) } },
      ] },
      data: { coordinatorRecoveryRequestedAt: requestedAt },
    });
    if (!reserved.count) return;

    const password = randomBytes(18).toString("base64url");
    const hash = await bcrypt.hash(password, 12);
    const published = await this.db.user.updateMany({
      where: { id: user.id, active: true, email, phone: user.phone, coordinatorRecoveryRequestedAt: requestedAt },
      data: {
        coordinatorRecoveryHash: hash,
        coordinatorRecoveryExpiresAt: new Date(Date.now() + recoveryValidityMs),
      },
    });
    if (!published.count) return;
    try {
      const send = prepareWhatsAppTextSender();
      await send(recipient, `Gestão de Concursos\n\nLogin: ${email}\nSenha provisória: ${password}\n\nUse a senha em até 15 minutos. Ao entrar, defina uma nova senha pessoal. Se você não solicitou a recuperação, ignore a mensagem.`);
    } catch {
      await this.db.user.updateMany({
        where: { id: user.id, coordinatorRecoveryHash: hash },
        data: {
          coordinatorRecoveryHash: null,
          coordinatorRecoveryExpiresAt: null,
        },
      });
    }
  }

  async login(dto: LoginDto) {
    let user = await this.db.user.findUnique({
      where: { email: dto.email.trim().toLowerCase() },
    });
    if (!user?.active) throw new UnauthorizedException("Credenciais inválidas");

    const regularPassword = !user.passwordHash.startsWith(consumedRecoveryPrefix) &&
      await bcrypt.compare(dto.password, user.passwordHash);
    if (!regularPassword) {
      const now = new Date();
      const hash = user.coordinatorRecoveryHash;
      if ((user.role !== "COORDENADOR" && user.role !== "RESPONSAVEL_BANCA") || !hash || !user.coordinatorRecoveryExpiresAt ||
          user.coordinatorRecoveryExpiresAt <= now || !(await bcrypt.compare(dto.password, hash))) {
        throw new UnauthorizedException("Credenciais inválidas");
      }
      const claimed = await this.db.user.updateMany({
        where: { id: user.id, active: true, passwordHash: user.passwordHash,
          coordinatorRecoveryHash: hash, coordinatorRecoveryExpiresAt: { gt: new Date() } },
        data: {
          passwordHash: consumedRecoveryPrefix + hash,
          passwordSessionVersion: randomBytes(16).toString("hex"),
          mustChangePassword: true,
          coordinatorRecoveryHash: null,
          coordinatorRecoveryExpiresAt: null,
        },
      });
      if (!claimed.count) throw new UnauthorizedException("Credenciais inválidas");
      user = await this.db.user.findUniqueOrThrow({ where: { id: user.id } });
    }
    if (
      user.role === "PARTICIPANTE" &&
      !(await this.db.eventAssistant.findFirst({
        where: { userId: user.id },
        select: { userId: true },
      }))
    ) throw new UnauthorizedException("Credenciais inválidas");
    return this.loginResponse(user);
  }

  async changePassword(userId: string, password: string, sessionVersion?: string) {
    const user = await this.db.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.mustChangePassword || (user.passwordSessionVersion && sessionVersion !== user.passwordSessionVersion))
      throw new ForbiddenException("Entre novamente para trocar a senha.");
    const currentHash = user.passwordHash.startsWith(consumedRecoveryPrefix)
      ? user.passwordHash.slice(consumedRecoveryPrefix.length)
      : user.passwordHash;
    if (await bcrypt.compare(password, currentHash))
      throw new BadRequestException("A nova senha deve ser diferente da senha temporária");
    const updated = await this.db.user.updateMany({
      where: { id: userId, passwordHash: user.passwordHash, mustChangePassword: true },
      data: {
        passwordHash: await bcrypt.hash(password, 12),
        mustChangePassword: false,
        ...(user.role === "COORDENADOR" || user.role === "RESPONSAVEL_BANCA" ? {
          passwordSessionVersion: randomBytes(16).toString("hex"),
          coordinatorRecoveryHash: null,
          coordinatorRecoveryExpiresAt: null,
        } : {}),
      },
    });
    if (!updated.count) throw new ForbiddenException("Entre novamente para trocar a senha.");
    return this.loginResponse(await this.db.user.findUniqueOrThrow({ where: { id: userId } }));
  }

  private async loginResponse(user: {
    id: string; name: string; email: string; role: string; mustChangePassword: boolean; passwordSessionVersion: string | null;
  }) {
    return {
      accessToken: await this.jwt.signAsync({
        sub: user.id,
        role: user.role,
        mustChangePassword: user.mustChangePassword,
        passwordSessionVersion: user.passwordSessionVersion,
      }),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        mustChangePassword: user.mustChangePassword,
      },
    };
  }
  async completeMasterSetup(userId: string, email: string, password: string) {
    const user = await this.db.user.findUniqueOrThrow({
      where: { id: userId },
    });
    if (user.role !== "MASTER" || !user.mustChangePassword)
      throw new ForbiddenException(
        "A configuração inicial master já foi concluída",
      );
    const normalized = email.trim().toLowerCase();
    if (normalized === user.email)
      throw new BadRequestException(
        "Escolha um e-mail de acesso diferente do e-mail inicial",
      );
    if (await bcrypt.compare(password, user.passwordHash))
      throw new BadRequestException(
        "A nova senha deve ser diferente da senha inicial",
      );
    if (await this.db.user.findUnique({ where: { email: normalized } }))
      throw new BadRequestException(
        "Este e-mail já está sendo usado por outra conta",
      );
    const updated = await this.db.user.update({
      where: { id: userId },
      data: {
        email: normalized,
        passwordHash: await bcrypt.hash(password, 12),
        mustChangePassword: false,
      },
    });
    await this.db.auditLog.create({
      data: {
        actorId: updated.id,
        action: "MASTER_INITIAL_CREDENTIALS_CHANGED",
        targetType: "USER",
        targetId: updated.id,
      },
    });
    return {
      accessToken: await this.jwt.signAsync({
        sub: updated.id,
        role: updated.role,
        mustChangePassword: false,
      }),
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        mustChangePassword: false,
      },
    };
  }
  async scoped(user: any, eventId: string) {
    if (user.role === "MASTER")
      throw new ForbiddenException(
        "O perfil master não tem acesso aos dados dos eventos",
      );
    const event = await this.db.event.findFirst({
      where: {
        id: eventId,
        OR: [
          { coordinatorId: user.sub },
          { assistants: { some: { userId: user.sub } } },
        ],
      },
    });
    if (!event) throw new ForbiddenException("Acesso negado ao evento");
    return event;
  }
}
@Controller("auth")
class AuthController {
  constructor(private api: Api) {}
  @Post("login") login(@Body() d: LoginDto) {
    return this.api.login(d);
  }
  @Post("forgot-password")
  @HttpCode(202)
  forgotPassword(@Req() r: any, @Body() d: CoordinatorRecoveryDto) {
    this.api.requestCoordinatorRecovery(d.email, r.ip);
    return { message: "Se houver uma conta apta, a senha provisória será enviada ao WhatsApp cadastrado." };
  }
  @Post("change-password") @UseGuards(AuthGuard) @SetMetadata("boardAccess", true) changePassword(
    @Req() r: any,
    @Body() d: ChangePasswordDto,
  ) {
    if (r.user.role === "MASTER" || !r.user.mustChangePassword)
      throw new ForbiddenException(
        "Use a configuração inicial de credenciais master",
      );
    return this.api.changePassword(r.user.sub, d.password, r.user.passwordSessionVersion);
  }
  @Post("master-setup") @UseGuards(AuthGuard) masterSetup(
    @Req() r: any,
    @Body() d: MasterSetupDto,
  ) {
    if (r.user.role !== "MASTER" || !r.user.mustChangePassword)
      throw new ForbiddenException("Nenhuma configuração inicial pendente");
    return this.api.completeMasterSetup(r.user.sub, d.email, d.password);
  }
}
@Controller("banca/events")
@UseGuards(AuthGuard)
class EventBoardController {
  constructor(private db: Db) {}

  @Get()
  @SetMetadata("boardAccess", true)
  async reports(@Req() r: any) {
    if (r.user.role !== "RESPONSAVEL_BANCA") throw new ForbiddenException();
    const events = await this.db.event.findMany({
      where: { boardMembers: { some: { userId: r.user.sub } } },
      orderBy: [{ date: { sort: "desc", nulls: "last" } }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        organizer: true,
        date: true,
        venues: {
          select: { floors: { select: {
            spaces: {
              where: { type: "SALA" },
              select: { studentsPresent: true, studentsAbsent: true },
            },
          } } },
        },
      },
    });
    return events.map(({ venues, ...event }) => ({
      ...event,
      ...venues.flatMap((venue) => venue.floors)
        .flatMap((floor) => floor.spaces)
        .reduce((total, room) => ({
          present: total.present + room.studentsPresent,
          absent: total.absent + room.studentsAbsent,
        }), { present: 0, absent: 0 }),
    }));
  }

  private async ensureOwner(user: any, eventId: string) {
    if (user.role !== "COORDENADOR" || !(await this.db.event.findFirst({
      where: { id: eventId, coordinatorId: user.sub },
      select: { id: true },
    }))) throw new ForbiddenException("Acesso negado ao evento.");
  }

  @Post(":id/responsaveis")
  async add(@Req() r: any, @Param("id") eventId: string, @Body() body: EventBoardMemberDto) {
    await this.ensureOwner(r.user, eventId);
    const email = body.email.trim().toLowerCase();
    try {
      return await this.db.$transaction(async (tx) => {
        const user = await tx.user.findUnique({
          where: { email },
          select: { id: true, name: true, phone: true, role: true, active: true },
        }) ?? await createBoardAccount(tx, email, body);
        if (user.role !== "RESPONSAVEL_BANCA" || !user.active)
          throw new ConflictException("Este e-mail pertence a uma conta inelegível para o perfil de banca.");
        await tx.eventBoardMember.upsert({
          where: { eventId_userId: { eventId, userId: user.id } },
          create: { eventId, userId: user.id },
          update: {},
        });
        return { id: user.id, name: user.name, phone: user.phone };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        throw new ConflictException("O cadastro foi atualizado simultaneamente. Tente vincular o e-mail novamente.");
      throw error;
    }
  }

  @Delete(":id/responsaveis/:userId")
  @HttpCode(204)
  async remove(@Req() r: any, @Param("id") eventId: string, @Param("userId") userId: string) {
    await this.ensureOwner(r.user, eventId);
    await this.db.eventBoardMember.deleteMany({ where: { eventId, userId } });
  }
}

@Controller("events")
@UseGuards(AuthGuard)
class EventsController {
  constructor(
    private db: Db,
    private api: Api,
  ) {}
  private async ensureNoScheduleConflict(
    event: any,
    userId: string,
  ) {
    if (!event.date) return;
    const dates = scheduledEventDays(event).map(({ date }) => date.toISOString().slice(0, 10)).sort();
    const end = new Date(`${dates.at(-1)}T23:59:59.999Z`);
    const existing = await this.db.participation.findMany({
      where: {
        userId,
        eventId: { not: event.id },
        assignments: { some: {} },
        event: {
          date: { lte: end },
        },
      },
      include: {
        event: {
          select: {
            id: true,
            name: true,
            date: true,
            scheduleDetails: true,
            teamArrival: true,
            teamDeparture: true,
            entryTime: true,
            exitNormal: true,
            exitExtra: true,
          },
        },
      },
    });
    const conflict = existing.find((participation) =>
      eventsOverlap(event, participation.event),
    );
    if (conflict)
      throw new ConflictException(
        "Este participante já está alocado em outro evento no mesmo horário.",
      );
  }
  @Get("organizers")
  async organizers(@Req() r: any) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const events = await this.db.event.findMany({
      where: { coordinatorId: r.user.sub, organizer: { not: null } },
      select: { organizer: true },
      distinct: ["organizer"],
    });
    return organizerCatalog(events);
  }

  @Get() async list(@Req() r: any) {
    if (r.user.role === "MASTER")
      throw new ForbiddenException(
        "O perfil master não tem acesso aos dados dos eventos",
      );
    const rows = await this.db.event.findMany({
      where: {
        OR: [
          { coordinatorId: r.user.sub },
          { assistants: { some: { userId: r.user.sub } } },
          { participations: { some: { userId: r.user.sub } } },
        ],
      },
      include: {
        coordinator: { select: { name: true } },
        boardMembers: {
          where: { event: { coordinatorId: r.user.sub } },
          select: { user: { select: { id: true, name: true, phone: true } } },
          orderBy: { user: { name: "asc" } },
        },
        assistants: {
          include: {
            user: { select: { id: true, name: true } },
            floor: { include: { venue: true, building: true } },
            floorAssignments: {
              include: { floor: { include: { venue: true, building: true } } },
            },
          },
        },
        venues: {
          include: {
            floors: {
              include: {
                spaces: true,
                sectors: {
                  include: { spaces: true },
                },
              },
            },
            buildings: {
              include: {
                floors: {
                  include: {
                    spaces: true,
                    sectors: {
                      include: { spaces: true },
                    },
                  },
                },
              },
            },
          },
        },
        participations: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                cpf: true,
                phone: true,
                pixKey: true,
                pixKeyType: true,
                deletionRequestedAt: true,
              },
            },
            paymentReceipt: true,
            assignments: {
              include: {
                space: {
                  include: {
                    sector: true,
                    floor: { include: { venue: true, building: true } },
                  },
                },
                function: true,
              },
            },
          },
        },
        checklist: true,
        functions: {
          include: { coordinatorFunction: true },
        },
      },
      orderBy: { date: "desc" },
    });
    return rows.map((e) => {
      const isCoordinator = e.coordinatorId === r.user.sub;
      const isAssistant = e.assistants.some((a) => a.userId === r.user.sub);
      const mine = e.participations.filter((p) => p.userId === r.user.sub);
      if (!isCoordinator && !isAssistant)
        return {
          id: e.id,
          name: e.name,
          organizer: e.organizer,
          date: e.date,
          scheduleDetails: e.scheduleDetails,
          assistants: [],
          venues: [],
          functions: [],
          checklist: [],
          participations: mine.map((p) => ({
            id: p.id,
            eventId: p.eventId,
            userId: p.userId,
            attendance: p.attendance,
            user: { id: p.user.id, name: p.user.name },
            assignments: p.assignments.map((a) => ({
              id: a.id,
              function: { id: a.function.id, name: a.function.name },
              arrivalTime: a.arrivalTime,
              space: {
                id: a.space.id,
                name: a.space.name,
                type: a.space.type,
                sector: a.space.sector?.name || "Área geral",
                floor: a.space.floor.name,
                floorCode: a.space.floor.code,
                building: a.space.floor.building?.name || "Prédio A",
                venue: a.space.floor.venue.name,
              },
            })),
          })),
        };
      return {
        ...e,
        assistants: e.assistants.map((a) => {
          const firstFloor = a.floorAssignments[0]?.floor || a.floor;
          return {
            userId: a.userId,
            floorId: a.floorAssignments[0]?.floorId || a.floorId,
            floorIds: a.floorAssignments.map(
              (assignment) => assignment.floorId,
            ),
            allFloors: a.allFloors,
            user: a.user,
            floors: a.floorAssignments.map(({ floor }) => ({
              id: floor.id,
              name: floor.name,
              venue: floor.venue.name,
              building: floor.building?.name || "Prédio A",
            })),
            floor: firstFloor
              ? {
                  id: firstFloor.id,
                  name: firstFloor.name,
                  venue: firstFloor.venue.name,
                  building: firstFloor.building?.name || "Prédio A",
                }
              : null,
          };
        }),
        participations: e.participations.map((p: any) => {
          const { paymentReceipt, ...participation } = p;
          return {
            ...participation,
            paymentReceipt: isCoordinator ? paymentReceipt : null,
            user: isCoordinator ? p.user : { id: p.user.id, name: p.user.name },
          };
        }),
      };
    });
  }
  @Post() async create(@Req() r: any, @Body() d: EventDto) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const { date, paymentDate, scheduleDetails, rsvpLeadDays, ...rest } = d;
    const exam = normalizeExamSchedule(date, scheduleDetails);
    const coordinatorFunctions = await getCoordinatorFunctions(
      this.db,
      r.user.sub,
    );
    return this.db.event.create({
      data: {
        ...rest,
        rsvpLeadDays: rsvpLeadDays ?? undefined,
        scheduleDetails: exam.schedule
          ? JSON.parse(JSON.stringify(exam.schedule))
          : undefined,
        date: exam.date ?? undefined,
        paymentDate: paymentDate ? new Date(paymentDate) : undefined,
        coordinatorId: r.user.sub,
        functions: {
          create: coordinatorFunctions
            .filter((jobFunction) => jobFunction.active)
            .map((jobFunction) => ({
              name: jobFunction.name,
              coordinatorFunctionId: jobFunction.id,
            })),
        },
      },
    });
  }
  @Put(":id") async update(
    @Req() r: any,
    @Param("id") id: string,
    @Body() d: EventDto,
  ) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const event = await this.db.event.findFirst({
      where: { id, coordinatorId: r.user.sub },
    });
    if (!event) throw new ForbiddenException("Acesso negado ao evento");
    const { date, paymentDate, scheduleDetails, rsvpLeadDays, ...rest } = d;
    const previousSchedule = event.scheduleDetails as EventScheduleDetailsDto | null;
    const exam = normalizeExamSchedule(date, scheduleDetails
      ? { ...scheduleDetails, additionalDays: scheduleDetails.additionalDays ?? previousSchedule?.additionalDays }
      : previousSchedule ?? undefined);
    return this.db.event.update({
      where: { id },
      data: {
        ...rest,
        rsvpLeadDays: rsvpLeadDays ?? undefined,
        scheduleDetails: exam.schedule
          ? JSON.parse(JSON.stringify(exam.schedule))
          : undefined,
        date: exam.date,
        paymentDate: paymentDate ? new Date(paymentDate) : null,
      },
    });
  }
  @Put(":id/coordinator-space") async setCoordinatorSpace(
    @Req() r: any,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const event = await this.db.event.findFirst({
      where: { id, coordinatorId: r.user.sub },
      select: { id: true },
    });
    if (!event) throw new ForbiddenException("Acesso negado ao evento");
    const space = await this.db.space.findFirst({
      where: {
        id: String(b.spaceId || ""),
        type: "SALA_COORDENACAO",
        floor: { venue: { eventId: id } },
      },
      select: { id: true },
    });
    if (!space)
      throw new BadRequestException(
        "Selecione uma sala de coordenação deste evento",
      );
    return this.db.event.update({
      where: { id },
      data: { coordinatorSpaceId: space.id },
      select: { id: true, coordinatorSpaceId: true },
    });
  }
  @Delete(":id") async remove(@Req() r: any, @Param("id") id: string) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const event = await this.db.event.findFirst({
      where: { id, coordinatorId: r.user.sub },
    });
    if (!event) throw new ForbiddenException("Acesso negado ao evento");
    if (
      event.operationStatus !== "NAO_INICIADO" ||
      (await this.db.mailbag.count({ where: { eventId: id } })) > 0
    )
      throw new BadRequestException(
        "Eventos iniciados ou com histórico de malotes não podem ser excluídos",
      );
    await this.db.$transaction(async (tx) => {
      await tx.assignment.deleteMany({
        where: {
          OR: [
            { participation: { eventId: id } },
            { space: { floor: { venue: { eventId: id } } } },
            { function: { eventId: id } },
          ],
        },
      });
      await tx.event.delete({ where: { id } });
    });
    return { id };
  }
  @Post(":id/venues") async addVenue(
    @Req() r: any,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    return this.db.venue.create({
      data: {
        eventId: id,
        name: String(b.name),
        address: b.address ? String(b.address) : undefined,
        notes: b.notes ? String(b.notes) : undefined,
      },
    });
  }
  @Put(":id/venues/:venueId") async updateVenue(
    @Req() r: any,
    @Param("id") id: string,
    @Param("venueId") venueId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const venue = await this.db.venue.findFirst({
      where: { id: venueId, eventId: id },
    });
    if (!venue) throw new ForbiddenException("Local não pertence ao evento");
    if (!String(b.name || "").trim())
      throw new BadRequestException("Informe o nome do local");
    return this.db.venue.update({
      where: { id: venueId },
      data: {
        name: String(b.name).trim(),
        address: b.address ? String(b.address).trim() : null,
        notes: b.notes ? String(b.notes).trim() : null,
      },
    });
  }
  @Delete(":id/venues/:venueId") async deleteVenue(
    @Req() r: any,
    @Param("id") id: string,
    @Param("venueId") venueId: string,
  ) {
    await this.api.scoped(r.user, id);
    const venue = await this.db.venue.findFirst({
      where: { id: venueId, eventId: id },
    });
    if (!venue) throw new ForbiddenException("Local não pertence ao evento");
    await this.db.$transaction(async (tx) => {
      await tx.assignment.deleteMany({
        where: { space: { floor: { venueId } } },
      });
      await tx.venue.delete({ where: { id: venueId } });
    });
    return { id: venueId };
  }
  @Post(":id/venues/:venueId/buildings") async addBuilding(
    @Req() r: any,
    @Param("id") id: string,
    @Param("venueId") venueId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const unit = await this.db.venue.findFirst({
      where: { id: venueId, eventId: id },
    });
    if (!unit) throw new ForbiddenException("Unidade não pertence ao evento");
    const name = String(b.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome do prédio");
    return this.db.building.create({
      data: { venueId, name },
    });
  }
  @Put(":id/venues/:venueId/buildings/:buildingId") async updateBuilding(
    @Req() r: any,
    @Param("id") id: string,
    @Param("venueId") venueId: string,
    @Param("buildingId") buildingId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const building = await this.db.building.findFirst({
      where: { id: buildingId, venueId, venue: { eventId: id } },
    });
    if (!building)
      throw new ForbiddenException("Prédio não pertence à unidade");
    const name = String(b.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome do prédio");
    return this.db.building.update({
      where: { id: buildingId },
      data: { name },
    });
  }
  @Delete(":id/venues/:venueId/buildings/:buildingId") async deleteBuilding(
    @Req() r: any,
    @Param("id") id: string,
    @Param("venueId") venueId: string,
    @Param("buildingId") buildingId: string,
  ) {
    await this.api.scoped(r.user, id);
    const building = await this.db.building.findFirst({
      where: { id: buildingId, venueId, venue: { eventId: id } },
    });
    if (!building)
      throw new ForbiddenException("Prédio não pertence à unidade");
    await this.db.$transaction(async (tx) => {
      await tx.assignment.deleteMany({
        where: { space: { floor: { buildingId } } },
      });
      await tx.building.delete({ where: { id: buildingId } });
    });
    return { id: buildingId };
  }
  @Post(":id/buildings/:buildingId/floors") async addFloor(
    @Req() r: any,
    @Param("id") id: string,
    @Param("buildingId") buildingId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const building = await this.db.building.findFirst({
      where: { id: buildingId, venue: { eventId: id } },
    });
    if (!building)
      throw new ForbiddenException("Prédio não pertence ao evento");
    const name = String(b.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome do pavimento");
    return this.db.floor.create({
      data: {
        venueId: building.venueId,
        buildingId,
        name,
        code: b.code ? String(b.code).trim() : null,
      },
    });
  }
  @Put(":id/buildings/:buildingId/floors/:floorId") async updateFloor(
    @Req() r: any,
    @Param("id") id: string,
    @Param("buildingId") buildingId: string,
    @Param("floorId") floorId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const floor = await this.db.floor.findFirst({
      where: { id: floorId, buildingId, building: { venue: { eventId: id } } },
    });
    if (!floor)
      throw new ForbiddenException("Pavimento não pertence ao prédio");
    const name = String(b.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome do pavimento");
    return this.db.floor.update({
      where: { id: floorId },
      data: { name, code: b.code ? String(b.code).trim() : null },
    });
  }
  @Delete(":id/buildings/:buildingId/floors/:floorId") async deleteFloor(
    @Req() r: any,
    @Param("id") id: string,
    @Param("buildingId") buildingId: string,
    @Param("floorId") floorId: string,
  ) {
    await this.api.scoped(r.user, id);
    const floor = await this.db.floor.findFirst({
      where: { id: floorId, buildingId, building: { venue: { eventId: id } } },
    });
    if (!floor)
      throw new ForbiddenException("Pavimento não pertence ao prédio");
    await this.db.$transaction(async (tx) => {
      await tx.assignment.deleteMany({ where: { space: { floorId } } });
      await tx.floor.delete({ where: { id: floorId } });
    });
    return { id: floorId };
  }
  @Post(":id/floors/:floorId/sectors") async addSector(
    @Req() r: any,
    @Param("id") id: string,
    @Param("floorId") floorId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const floor = await this.db.floor.findFirst({
      where: { id: floorId, venue: { eventId: id } },
    });
    if (!floor) throw new ForbiddenException("Andar não pertence ao evento");
    const name = String(b.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome do setor ou área");
    return this.db.sector.create({
      data: { floorId, name, code: b.code ? String(b.code).trim() : null },
    });
  }
  @Put(":id/floors/:floorId/sectors/:sectorId") async updateSector(
    @Req() r: any,
    @Param("id") id: string,
    @Param("floorId") floorId: string,
    @Param("sectorId") sectorId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const sector = await this.db.sector.findFirst({
      where: { id: sectorId, floorId, floor: { venue: { eventId: id } } },
    });
    if (!sector) throw new ForbiddenException("Setor não pertence ao andar");
    const name = String(b.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome do setor ou área");
    return this.db.sector.update({
      where: { id: sectorId },
      data: { name, code: b.code ? String(b.code).trim() : null },
    });
  }
  @Delete(":id/floors/:floorId/sectors/:sectorId") async deleteSector(
    @Req() r: any,
    @Param("id") id: string,
    @Param("floorId") floorId: string,
    @Param("sectorId") sectorId: string,
  ) {
    await this.api.scoped(r.user, id);
    const sector = await this.db.sector.findFirst({
      where: { id: sectorId, floorId, floor: { venue: { eventId: id } } },
      include: { _count: { select: { spaces: true } } },
    });
    if (!sector) throw new ForbiddenException("Setor não pertence ao andar");
    if (sector._count.spaces)
      throw new BadRequestException(
        "Mova ou exclua os ambientes deste setor antes de excluí-lo",
      );
    await this.db.sector.delete({ where: { id: sectorId } });
    return { id: sectorId };
  }
  @Post(":id/floors/:floorId/spaces") async addSpace(
    @Req() r: any,
    @Param("id") id: string,
    @Param("floorId") floorId: string,
    @Body() b: any,
  ) {
    const event = await this.api.scoped(r.user, id);
    const floor = await this.db.floor.findFirst({
      where: { id: floorId, venue: { eventId: id } },
    });
    if (!floor) throw new ForbiddenException("Andar não pertence ao evento");
    const studentCounts = parseRoomStudentCounts(b);
    if (b.type === "SALA" && roomStudentOccupancy(studentCounts) < 0)
      throw new BadRequestException(
        "O número de transferidos não pode superar o total de alunos da sala.",
      );
    const requiredStaff =
      b.type === "SALA_COORDENACAO" ? 0 : Number(b.requiredStaff);
    const hasAdditionalTime = parseSpaceHasAdditionalTime(
      b.type,
      b.hasAdditionalTime,
    );
    if (
      !isSpaceType(b.type) ||
      !Number.isInteger(requiredStaff) ||
      requiredStaff < 0 ||
      !String(b.name || "").trim()
    )
      throw new BadRequestException(
        "Tipo de ambiente ou fiscais inválidos",
      );
    if (b.type === "SALA_COORDENACAO" && b.participationId)
      throw new BadRequestException(
        "Salas de coordenação não podem ter participantes alocados.",
      );
    const name = String(b.name).trim();
    return this.db.$transaction(async (tx) => {
      let participation: any = null;
      let jobFunction: any = null;
      if (b.participationId) {
        participation = await tx.participation.findFirst({
          where: { id: String(b.participationId), eventId: id },
          include: { assignments: true },
        });
        if (!participation)
          throw new BadRequestException(
            "O participante selecionado não está cadastrado neste evento",
          );
        const assistant = await tx.eventAssistant.findUnique({
          where: {
            eventId_userId: { eventId: id, userId: participation.userId },
          },
        });
        if (assistant) {
          await tx.assignment.deleteMany({
            where: { participationId: participation.id },
          });
          participation = null;
        } else if (participation.assignments.length)
          throw new BadRequestException(
            "O participante já possui uma alocação. Escolha outro participante ou crie o ambiente sem alocar agora.",
          );
        if (participation)
          await this.ensureNoScheduleConflict(
            event,
            participation.userId,
          );
        if (participation) {
          const compatibleFunctions = await tx.jobFunction.findMany({
            where: {
              eventId: id,
              active: true,
              coordinatorFunction: { spaceType: b.type },
            },
            orderBy: { name: "asc" },
          });
          const preferredName = defaultFunctionNameForSpace(b.type);
          jobFunction =
            compatibleFunctions.find(
              (fn) =>
                fn.name.toLocaleLowerCase("pt-BR") ===
                preferredName.toLocaleLowerCase("pt-BR"),
            ) ||
            compatibleFunctions[0] ||
            null;
          if (!jobFunction)
            throw new BadRequestException(
              "Adicione ao evento uma função compatível com este tipo de ambiente antes de alocar o membro.",
            );
        }
      }
      const space = await tx.space.create({
        data: {
          floorId,
          name,
          type: b.type,
          requiredStaff,
          hasAdditionalTime,
          ...(b.type === "SALA" ? studentCounts : {}),
        },
      });
      if (participation && jobFunction)
        await tx.assignment.create({
          data: {
            participationId: participation.id,
            spaceId: space.id,
            functionId: jobFunction.id,
          },
        });
      return tx.space.findUniqueOrThrow({
        where: { id: space.id },
        include: {
          assignments: {
            include: { function: true },
          },
        },
      });
    });
  }
  @Put(":id/floors/:floorId/spaces/:spaceId") async updateSpace(
    @Req() r: any,
    @Param("id") id: string,
    @Param("floorId") floorId: string,
    @Param("spaceId") spaceId: string,
    @Body() b: any,
  ) {
    const event = await this.api.scoped(r.user, id);
    const space = await this.db.space.findFirst({
      where: { id: spaceId, floorId, floor: { venue: { eventId: id } } },
    });
    if (!space) throw new ForbiddenException("Ambiente não pertence ao andar");
    const studentCounts = parseRoomStudentCounts(b, space);
    if (b.type === "SALA" && roomStudentOccupancy(studentCounts) < 0)
      throw new BadRequestException(
        "O número de transferidos não pode superar o total de alunos da sala.",
      );
    const requiredStaff =
      b.type === "SALA_COORDENACAO" ? 0 : Number(b.requiredStaff);
    const hasAdditionalTime = parseSpaceHasAdditionalTime(
      b.type,
      b.hasAdditionalTime,
    );
    if (
      !isSpaceType(b.type) ||
      !Number.isInteger(requiredStaff) ||
      requiredStaff < 0 ||
      !String(b.name || "").trim()
    )
      throw new BadRequestException(
        "Informe ambiente, tipo e quantidade de fiscais válidos",
      );
    if (b.type === "SALA_COORDENACAO" && b.participationId)
      throw new BadRequestException(
        "Salas de coordenação não podem ter participantes alocados.",
      );
    if (b.type === "SALA_COORDENACAO") {
      const assignmentCount = await this.db.assignment.count({
        where: { spaceId },
      });
      if (assignmentCount)
        throw new BadRequestException(
          "Desaloque os participantes antes de definir este ambiente como sala de coordenação.",
        );
    }
    if (space.type !== b.type) {
      const currentAssignments = await this.db.assignment.findMany({
        where: { spaceId },
        include: { function: { include: { coordinatorFunction: true } } },
      });
      if (
        currentAssignments.some(
          (assignment) =>
            assignment.function.coordinatorFunction?.spaceType !== b.type,
        )
      )
        throw new BadRequestException(
          "Altere ou remova as alocações incompatíveis antes de mudar o tipo do ambiente.",
        );
    }
    const name = String(b.name).trim();
    return this.db.$transaction(async (tx) => {
      const updated = await tx.space.update({
        where: { id: spaceId },
        data: {
          sectorId: null,
          name,
          type: b.type,
          requiredStaff,
          hasAdditionalTime,
          ...studentCounts,
        },
      });
      if (!hasAdditionalTime)
        await tx.assignment.updateMany({
          where: { spaceId },
          data: { additionalTime: false, additionalPayAmount: null },
        });
      if (b.participationId) {
        const participation = await tx.participation.findFirst({
          where: { id: String(b.participationId), eventId: id },
          include: { assignments: true },
        });
        if (!participation)
          throw new BadRequestException(
            "O participante selecionado não está cadastrado neste evento",
          );
        const assistant = await tx.eventAssistant.findUnique({
          where: {
            eventId_userId: { eventId: id, userId: participation.userId },
          },
        });
        if (assistant) {
          await tx.assignment.deleteMany({
            where: { participationId: participation.id },
          });
          return updated;
        }
        if (participation.assignments.length)
          throw new BadRequestException(
            "O participante já possui uma alocação. Escolha outro participante.",
          );
        await this.ensureNoScheduleConflict(
          event,
          participation.userId,
        );
        const compatibleFunctions = await tx.jobFunction.findMany({
          where: {
            eventId: id,
            active: true,
            coordinatorFunction: { spaceType: updated.type },
          },
          orderBy: { name: "asc" },
        });
        const preferredName = defaultFunctionNameForSpace(updated.type);
        const jobFunction =
          compatibleFunctions.find(
            (fn) =>
              fn.name.toLocaleLowerCase("pt-BR") ===
              preferredName.toLocaleLowerCase("pt-BR"),
          ) ||
          compatibleFunctions[0] ||
          null;
        if (!jobFunction)
          throw new BadRequestException(
            "Adicione ao evento uma função compatível com este tipo de ambiente antes de alocar o membro.",
          );
        await tx.assignment.create({
          data: {
            participationId: participation.id,
            spaceId: updated.id,
            functionId: jobFunction.id,
          },
        });
      }
      return updated;
    });
  }
  @Put(":id/floors/:floorId/student-counts")
  async updateFloorRoomStudentCounts(
    @Req() r: any,
    @Param("id") id: string,
    @Param("floorId") floorId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const floor = await this.db.floor.findFirst({
      where: { id: floorId, venue: { eventId: id } },
    });
    if (!floor) throw new ForbiddenException("Andar não pertence ao evento");
    if (!Array.isArray(b?.rooms))
      throw new BadRequestException("Informe os quantitativos de cada sala.");
    const rooms = await this.db.space.findMany({
      where: { floorId, type: "SALA" },
    });
    if (b.rooms.length !== rooms.length)
      throw new BadRequestException(
        "Envie os quantitativos de todas as salas deste andar.",
      );
    const roomsById = new Map(rooms.map((space) => [space.id, space]));
    const entriesById = new Map<string, any>();
    for (const entry of b.rooms) {
      const spaceId = String(entry?.spaceId || "");
      if (!roomsById.has(spaceId) || entriesById.has(spaceId))
        throw new BadRequestException(
          "A lista contém uma sala inválida ou duplicada.",
        );
      entriesById.set(spaceId, entry);
    }
    const updates = rooms.map((space) => {
      const entry = entriesById.get(space.id);
      if (!entry)
        throw new BadRequestException(
          "Envie os quantitativos de todas as salas deste andar.",
        );
      const counts = parseRoomStudentCounts(
        { ...entry, studentCapacity: space.studentCapacity },
        space,
      );
      if (roomStudentOccupancy(counts) < 0)
        throw new BadRequestException(
          `Em ${space.name}, transferidos não pode superar o total de alunos.`,
        );
      return { spaceId: space.id, counts };
    });
    if (!updates.length) return [];
    return this.db.$transaction(
      updates.map(({ spaceId, counts }) =>
        this.db.space.update({
          where: { id: spaceId },
          data: {
            studentsPresent: counts.studentsPresent,
            studentsAbsent: counts.studentsAbsent,
            studentsIncluded: counts.studentsIncluded,
            studentsTransferred: counts.studentsTransferred,
          },
        }),
      ),
    );
  }
  @Delete(":id/floors/:floorId/spaces/:spaceId") async deleteSpace(
    @Req() r: any,
    @Param("id") id: string,
    @Param("floorId") floorId: string,
    @Param("spaceId") spaceId: string,
  ) {
    await this.api.scoped(r.user, id);
    const space = await this.db.space.findFirst({
      where: { id: spaceId, floorId, floor: { venue: { eventId: id } } },
    });
    if (!space) throw new ForbiddenException("Espaço não pertence ao evento");
    await this.db.$transaction(async (tx) => {
      await tx.assignment.deleteMany({ where: { spaceId } });
      await tx.space.delete({ where: { id: spaceId } });
    });
    return { id: spaceId };
  }
  @Get(":id/function-catalog") async functionCatalog(
    @Req() r: any,
    @Param("id") id: string,
  ) {
    const event = await this.api.scoped(r.user, id);
    return (await getCoordinatorFunctions(this.db, event.coordinatorId)).filter(
      (jobFunction) => jobFunction.active,
    );
  }
  @Post(":id/functions") async addFunction(
    @Req() r: any,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    const event = await this.api.scoped(r.user, id);
    const coordinatorFunctionId = String(b.coordinatorFunctionId || "").trim();
    const coordinatorFunction = await this.db.coordinatorFunction.findFirst({
      where: {
        id: coordinatorFunctionId,
        coordinatorId: event.coordinatorId,
        active: true,
      },
    });
    if (!coordinatorFunction)
      throw new BadRequestException(
        "Selecione uma função ativa do catálogo do coordenador.",
      );
    if (
      await this.db.jobFunction.findFirst({
        where: { eventId: id, coordinatorFunctionId },
      })
    )
      throw new ConflictException(
        "Esta função já foi adicionada a este evento.",
      );
    const payAmount = parseFunctionPayAmount(b.payAmount);
    return this.db.jobFunction.create({
      data: {
        eventId: id,
        coordinatorFunctionId,
        name: coordinatorFunction.name,
        payAmount,
      },
      include: { coordinatorFunction: true },
    });
  }
  @Put(":id/functions/:functionId") async updateFunction(
    @Req() r: any,
    @Param("id") id: string,
    @Param("functionId") functionId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const fn = await this.db.jobFunction.findFirst({
      where: { id: functionId, eventId: id },
    });
    if (!fn) throw new ForbiddenException("Função não pertence ao evento");
    const payAmount = parseFunctionPayAmount(b.payAmount);
    const active = typeof b.active === "boolean" ? b.active : undefined;
    return this.db.jobFunction.update({
      where: { id: functionId },
      data: {
        payAmount,
        active,
      },
    });
  }
  @Delete(":id/functions/:functionId") async deleteFunction(
    @Req() r: any,
    @Param("id") id: string,
    @Param("functionId") functionId: string,
  ) {
    await this.api.scoped(r.user, id);
    const fn = await this.db.jobFunction.findFirst({
      where: { id: functionId, eventId: id },
    });
    if (!fn) throw new ForbiddenException("Função não pertence ao evento");
    return this.db.$transaction(async (tx) => {
      const deletedAssignments = await tx.assignment.deleteMany({
        where: { functionId },
      });
      await tx.jobFunction.delete({ where: { id: functionId } });
      return {
        id: functionId,
        removedAssignments: deletedAssignments.count,
      };
    });
  }
  @Post(":id/participant-invitations") async inviteParticipant(
    @Req() r: any,
    @Param("id") eventId: string,
    @Body() dto: InviteEventParticipantDto,
  ) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const event = await this.api.scoped(r.user, eventId);
    const participant = await this.db.user.findFirst({
      where: { id: dto.participantId, role: "PARTICIPANTE", active: true },
      select: { phone: true },
    });
    if (!participant) throw new NotFoundException("Participante não encontrado.");

    const participantId = dto.participantId;
    const key = { eventId, participantId };
    const [roster, participation] = await Promise.all([
      this.db.coordinatorParticipant.findUnique({
        where: { coordinatorId_participantId: { coordinatorId: r.user.sub, participantId } },
        select: { participantId: true },
      }),
      this.db.participation.findUnique({
        where: { eventId_userId: { eventId, userId: participantId } },
        select: { id: true },
      }),
    ]);
    if (roster || participation)
      throw new ConflictException("O participante já está disponível para este evento.");

    const recipient = whatsappRecipient(participant.phone);
    if (!recipient)
      throw new BadRequestException("O participante não pode receber o convite por WhatsApp.");

    const [account, master] = await Promise.all([
      this.db.user.findUniqueOrThrow({
        where: { id: r.user.sub },
        select: { phone: true, whatsappSenderPhone: true },
      }),
      this.db.user.findFirst({
        where: { role: "MASTER" },
        select: { whatsappInvitationUrl: true },
      }),
    ]);
    const instanceName = coordinatorInstanceName(r.user.sub);
    const sender = account.whatsappSenderPhone;
    const personal = whatsappRecipient(account.phone);
    if (!sender || !personal || sender === personal)
      throw new BadRequestException("Configure um número exclusivo para envio em Meu perfil → WhatsApp.");
    const instance = await evolutionInstance(instanceName);
    if (instance?.connectionStatus !== "open" || evolutionOwnerNumber(instance.ownerJid) !== sender)
      throw new ServiceUnavailableException("Conecte o número de envio em Meu perfil → WhatsApp antes de convidar.");
    const send = prepareWhatsAppInvitation(instanceName, master?.whatsappInvitationUrl);
    const code = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(code).digest("hex");
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
    const replaced = await this.db.eventParticipantInvitation.updateMany({
      where: { ...key, expiresAt: { lte: now } },
      data: { tokenHash, expiresAt, acceptedAt: null },
    });
    if (!replaced.count) {
      try {
        await this.db.eventParticipantInvitation.create({ data: { ...key, tokenHash, expiresAt } });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
          throw new ConflictException("Já existe um convite válido para esse participante neste evento.");
        throw error;
      }
    }
    try {
      await send(recipient, event.name, code);
    } catch (error) {
      await this.db.eventParticipantInvitation.deleteMany({ where: { tokenHash, acceptedAt: null } });
      throw error;
    }
    return { expiresAt };
  }
  @Post(":id/participations") async addParticipant(
    @Req() r: any,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const user = await this.db.user.findFirst({
      where: {
        id: String(b.userId),
        role: "PARTICIPANTE",
        participantRosters: { some: { coordinatorId: r.user.sub } },
      },
    });
    if (!user)
      throw new ForbiddenException(
        "O participante não está na sua lista de participantes",
      );
    return this.db.participation.upsert({
      where: { eventId_userId: { eventId: id, userId: user.id } },
      create: { eventId: id, userId: user.id },
      update: {},
    });
  }
  @Post(":id/participants") async createParticipant(
    @Req() r: any,
    @Param("id") id: string,
    @Body() d: AssignEventParticipantDto,
  ) {
    const event = await this.api.scoped(r.user, id);
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const user = await this.db.user.findFirst({
      where: {
        id: d.userId,
        role: "PARTICIPANTE",
        OR: [
          { participantRosters: { some: { coordinatorId: r.user.sub } } },
          { participations: { some: { eventId: id } } },
        ],
      },
      select: {
        id: true,
        name: true,
        email: true,
        cpf: true,
        phone: true,
        pixKey: true,
        pixKeyType: true,
      },
    });
    if (!user)
      throw new ForbiddenException(
        "O participante precisa estar na sua lista ou confirmar o convite para este evento",
      );
    const space = await this.db.space.findFirst({
      where: { id: d.spaceId, floor: { venue: { eventId: id } } },
    });
    if (!space)
      throw new BadRequestException("Selecione um espaço deste evento");
    if (space.type === "SALA_COORDENACAO")
      throw new BadRequestException(
        "Salas de coordenação não aceitam participantes alocados.",
      );
    const additionalPay = parseAssignmentAdditionalPay(
      d.additionalTime,
      d.additionalPayAmount,
    );
    if (additionalPay.additionalTime && !space.hasAdditionalTime)
      throw new BadRequestException(
        "O ambiente selecionado não está configurado para tempo adicional.",
      );
    const selectedFunction = await this.db.jobFunction.findFirst({
      where: {
        eventId: id,
        active: true,
        ...(d.functionId ? { id: d.functionId } : {}),
        coordinatorFunction: { spaceType: space.type },
      },
      include: { coordinatorFunction: true },
    });
    if (!selectedFunction)
      throw new BadRequestException(
        "Selecione uma função ativa compatível com o tipo do ambiente.",
      );
    const assistant = await this.db.eventAssistant.findUnique({
      where: { eventId_userId: { eventId: id, userId: user.id } },
    });
    if (assistant)
      throw new BadRequestException(
        "Assistentes da coordenação não podem ser alocados em ambientes.",
      );
    const existingParticipation = await this.db.participation.findUnique({
      where: { eventId_userId: { eventId: id, userId: user.id } },
      include: { assignments: true },
    });
    if (existingParticipation?.assignments.length)
      throw new ConflictException(
        "Este participante já está alocado neste evento.",
      );
    await this.ensureNoScheduleConflict(event, user.id);
    const jobFunction = selectedFunction;
    const result = await this.db.$transaction(async (tx) => {
      const participation = await tx.participation.upsert({
        where: { eventId_userId: { eventId: id, userId: user.id } },
        create: { eventId: id, userId: user.id },
        update: {},
      });
      const assignment = await tx.assignment.create({
        data: {
          participationId: participation.id,
          spaceId: space.id,
          functionId: jobFunction.id,
          ...additionalPay,
        },
        include: {
          space: {
            include: {
              sector: true,
              floor: { include: { venue: true, building: true } },
            },
          },
          function: true,
        },
      });
      return { participation, assignment };
    });
    return {
      user,
      participation: {
        ...result.participation,
        assignments: [result.assignment],
      },
    };
  }
  @Post(":id/assistants") async addAssistant(
    @Req() r: any,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    const event = await this.db.event.findFirst({
      where: { id, coordinatorId: r.user.sub },
    });
    if (!event)
      throw new ForbiddenException(
        "Somente o coordenador responsável pode designar assistentes",
      );
    const participation = await this.db.participation.findUnique({
      where: { eventId_userId: { eventId: id, userId: String(b.userId) } },
    });
    if (!participation)
      throw new BadRequestException(
        "O assistente precisa estar cadastrado como participante do evento",
      );
    const floorSelection = await resolveAssistantFloorSelection(this.db, id, b);
    return this.db.$transaction(async (tx) => {
      await tx.assignment.deleteMany({
        where: { participationId: participation.id },
      });
      await tx.eventAssistant.upsert({
        where: {
          eventId_userId: { eventId: id, userId: participation.userId },
        },
        create: {
          eventId: id,
          userId: participation.userId,
          floorId: floorSelection.floorIds[0] ?? null,
          allFloors: floorSelection.allFloors,
        },
        update: {
          floorId: floorSelection.floorIds[0] ?? null,
          allFloors: floorSelection.allFloors,
        },
      });
      await replaceAssistantFloorAssignments(
        tx,
        id,
        participation.userId,
        floorSelection.floorIds,
      );
      return tx.eventAssistant.findUniqueOrThrow({
        where: {
          eventId_userId: { eventId: id, userId: participation.userId },
        },
        include: {
          floor: { include: { venue: true, building: true } },
          floorAssignments: {
            include: { floor: { include: { venue: true, building: true } } },
          },
        },
      });
    });
  }
  @Put(":id/assistants/:userId/floor") async setAssistantFloor(
    @Req() r: any,
    @Param("id") id: string,
    @Param("userId") userId: string,
    @Body() b: any,
  ) {
    const event = await this.db.event.findFirst({
      where: { id, coordinatorId: r.user.sub },
    });
    if (!event)
      throw new ForbiddenException(
        "Somente o coordenador responsável pode alterar o andar dos assistentes",
      );
    const participation = await this.db.participation.findUnique({
      where: { eventId_userId: { eventId: id, userId } },
    });
    if (!participation)
      throw new BadRequestException(
        "O assistente precisa estar cadastrado como participante do evento",
      );
    const assistant = await this.db.eventAssistant.findUnique({
      where: { eventId_userId: { eventId: id, userId } },
    });
    if (!assistant)
      throw new BadRequestException(
        "O participante não está designado como assistente",
      );
    const floorSelection = await resolveAssistantFloorSelection(this.db, id, b);
    return this.db.$transaction(async (tx) => {
      await tx.assignment.deleteMany({
        where: { participationId: participation.id },
      });
      await tx.eventAssistant.update({
        where: { eventId_userId: { eventId: id, userId } },
        data: {
          floorId: floorSelection.floorIds[0] ?? null,
          allFloors: floorSelection.allFloors,
        },
      });
      await replaceAssistantFloorAssignments(
        tx,
        id,
        userId,
        floorSelection.floorIds,
      );
      return tx.eventAssistant.findUniqueOrThrow({
        where: { eventId_userId: { eventId: id, userId } },
        include: {
          floor: { include: { venue: true, building: true } },
          floorAssignments: {
            include: { floor: { include: { venue: true, building: true } } },
          },
        },
      });
    });
  }
  @Delete(":id/assistants/:userId") async removeAssistant(
    @Req() r: any,
    @Param("id") id: string,
    @Param("userId") userId: string,
  ) {
    const event = await this.db.event.findFirst({
      where: { id, coordinatorId: r.user.sub },
    });
    if (!event)
      throw new ForbiddenException(
        "Somente o coordenador responsável pode remover assistentes",
      );
    await this.db.eventAssistant.deleteMany({ where: { eventId: id, userId } });
    return { userId };
  }
  @Post(":id/participants/:userId/credentials/retry") async retryCredentials(
    @Req() r: any,
    @Param("id") id: string,
    @Param("userId") userId: string,
  ) {
    await this.api.scoped(r.user, id);
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const p = await this.db.participation.findUnique({
      where: { eventId_userId: { eventId: id, userId } },
      include: { user: true },
    });
    if (!p || p.user.role !== "PARTICIPANTE")
      throw new BadRequestException(
        "Participante não está vinculado a este evento",
      );
    const assistant = await this.db.eventAssistant.findUnique({
      where: { eventId_userId: { eventId: id, userId } },
      select: { userId: true },
    });
    if (!assistant)
      throw new ForbiddenException(
        "Somente assistentes da coordenação podem receber credenciais de acesso",
      );
    const password = randomBytes(18).toString("base64url");
    const log = await this.db.notificationDelivery.create({
      data: { eventId: id, userId, type: "CREDENTIALS", status: "PENDING" },
    });
    try {
      await sendEmail(
        p.user.email,
        "Acesso à Gestão de Concursos",
        `Olá, ${p.user.name}.\n\nSeu login é ${p.user.email} e sua senha provisória é ${password}. No próximo acesso, crie uma nova senha pessoal.`,
      );
      await this.db.user.update({
        where: { id: userId },
        data: {
          passwordHash: await bcrypt.hash(password, 12),
          mustChangePassword: true,
        },
      });
      await this.db.notificationDelivery.update({
        where: { id: log.id },
        data: { status: "SENT", attempts: 1, sentAt: new Date() },
      });
      await this.db.auditLog.create({
        data: {
          actorId: r.user.sub,
          action: "PARTICIPANT_PASSWORD_RESET",
          targetType: "USER",
          targetId: userId,
          details: { eventId: id },
        },
      });
      return { sent: true };
    } catch (e: any) {
      await this.db.notificationDelivery.update({
        where: { id: log.id },
        data: {
          status: "FAILED",
          attempts: 1,
          lastError: String(e?.message || e).slice(0, 500),
        },
      });
      return {
        sent: false,
        message:
          "Não foi possível enviar a senha provisória. A senha atual continua válida; verifique o serviço de e-mail e tente novamente.",
      };
    }
  }
  @Put(":id/participants/:userId") async updateParticipant(
    @Req() r: any,
    @Param("id") id: string,
    @Param("userId") userId: string,
    @Body() d: UpdateEventParticipantDto,
  ) {
    const event = await this.api.scoped(r.user, id);
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const participation = await this.db.participation.findUnique({
      where: { eventId_userId: { eventId: id, userId } },
      include: { assignments: true, user: { select: { cpf: true } } },
    });
    if (!participation)
      throw new ForbiddenException(
        "Participante não está vinculado a este evento",
      );
    const email = d.email.trim().toLowerCase();
    const duplicate = await this.db.user.findUnique({ where: { email } });
    if (duplicate && duplicate.id !== userId)
      throw new BadRequestException("Este e-mail já está sendo usado");
    const cpf =
      d.cpf === undefined
        ? participation.user.cpf
        : normalizeParticipantCpf(d.cpf);
    const duplicateCpf = cpf
      ? await this.db.user.findUnique({ where: { cpf } })
      : null;
    if (duplicateCpf && duplicateCpf.id !== userId)
      throw new ConflictException("Este CPF já está cadastrado.");
    const assistant = await this.db.eventAssistant.findUnique({
      where: { eventId_userId: { eventId: id, userId } },
    });
    const space = assistant
      ? null
      : await this.db.space.findFirst({
          where: { id: d.spaceId, floor: { venue: { eventId: id } } },
        });
    const jobFunction = assistant
      ? null
      : await this.db.jobFunction.findFirst({
          where: { id: d.functionId, eventId: id, active: true },
          include: { coordinatorFunction: true },
        });
    if (!assistant && (!space || !jobFunction))
      throw new BadRequestException(
        "Selecione um espaço e uma função ativa deste evento",
      );
    if (!assistant && space?.type === "SALA_COORDENACAO")
      throw new BadRequestException(
        "Salas de coordenação não aceitam participantes alocados.",
      );
    if (
      !assistant &&
      space &&
      jobFunction?.coordinatorFunction?.spaceType !== space.type
    )
      throw new BadRequestException(
        "A função selecionada não é compatível com o tipo do ambiente.",
      );
    if (!assistant)
      await this.ensureNoScheduleConflict(event, userId);
    const pix = participantPixDetails(d.pixKey, d.pixKeyType);
    if (assistant) {
      const floorSelection = await resolveAssistantFloorSelection(
        this.db,
        id,
        d,
      );
      const user = await this.db.user.update({
        where: { id: userId },
        data: {
          name: d.name.trim(),
          email,
          cpf,
          phone: String(d.phone || "").replace(/\D/g, "") || null,
          ...pix,
        },
      });
      await this.db.$transaction(async (tx) => {
        await tx.eventAssistant.update({
          where: { eventId_userId: { eventId: id, userId } },
          data: {
            floorId: floorSelection.floorIds[0] ?? null,
            allFloors: floorSelection.allFloors,
          },
        });
        await replaceAssistantFloorAssignments(
          tx,
          id,
          userId,
          floorSelection.floorIds,
        );
        await tx.assignment.deleteMany({
          where: { participationId: participation.id },
        });
      });
      return {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          cpf: user.cpf,
          phone: user.phone,
          pixKey: user.pixKey,
          pixKeyType: user.pixKeyType,
        },
        participation: { ...participation, assignments: [] },
      };
    }
    const requestedAdditionalPay = parseAssignmentAdditionalPay(
      d.additionalTime,
      d.additionalPayAmount,
    );
    if (
      requestedAdditionalPay.additionalTime &&
      !space?.hasAdditionalTime
    )
      throw new BadRequestException(
        "O ambiente selecionado não está configurado para tempo adicional.",
      );
    const additionalPay = space?.hasAdditionalTime
      ? requestedAdditionalPay
      : { additionalTime: false, additionalPayAmount: null };
    const result = await this.db.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: userId },
        data: {
          name: d.name.trim(),
          email,
          cpf,
          phone: String(d.phone || "").replace(/\D/g, "") || null,
          ...pix,
        },
      });
      let assignment;
      if (participation.assignments[0])
        assignment = await tx.assignment.update({
          where: { id: participation.assignments[0].id },
          data: {
            spaceId: space!.id,
            functionId: jobFunction!.id,
            arrivalTime: d.arrivalTime || null,
            ...additionalPay,
          },
          include: {
            space: {
              include: {
                sector: true,
                floor: { include: { venue: true, building: true } },
              },
            },
            function: true,
          },
        });
      else
        assignment = await tx.assignment.create({
          data: {
            participationId: participation.id,
            spaceId: space!.id,
            functionId: jobFunction!.id,
            arrivalTime: d.arrivalTime || undefined,
            ...additionalPay,
          },
          include: {
            space: {
              include: {
                sector: true,
                floor: { include: { venue: true, building: true } },
              },
            },
            function: true,
          },
        });
      return { user, assignment };
    });
    const assignments = participation.assignments.length
      ? [result.assignment, ...participation.assignments.slice(1)]
      : [result.assignment];
    return {
      user: {
        id: result.user.id,
        name: result.user.name,
        email: result.user.email,
        phone: result.user.phone,
        pixKey: result.user.pixKey,
        pixKeyType: result.user.pixKeyType,
      },
      participation: { ...participation, assignments },
    };
  }
  @Delete(":id/participants/:userId") async deleteParticipant(
    @Req() r: any,
    @Param("id") id: string,
    @Param("userId") userId: string,
  ) {
    await this.api.scoped(r.user, id);
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const participation = await this.db.participation.findUnique({
      where: { eventId_userId: { eventId: id, userId } },
    });
    if (!participation)
      throw new ForbiddenException(
        "Participante não está vinculado a este evento",
      );
    await this.db.$transaction(async (tx) => {
      await tx.assignment.deleteMany({
        where: { participationId: participation.id },
      });
      await tx.participation.delete({ where: { id: participation.id } });
    });
    return { userId };
  }
  @Delete(":id/participants/:userId/assignment") async unassign(
    @Req() r: any,
    @Param("id") id: string,
    @Param("userId") userId: string,
  ) {
    await this.api.scoped(r.user, id);
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const participation = await this.db.participation.findUnique({
      where: { eventId_userId: { eventId: id, userId } },
    });
    if (!participation)
      throw new BadRequestException(
        "Participante não está vinculado a este evento",
      );
    await this.db.assignment.deleteMany({
      where: { participationId: participation.id },
    });
    return { userId, assignments: [] };
  }
  @Delete(":id/assignments/:assignmentId") async unassignAssignment(
    @Req() r: any,
    @Param("id") id: string,
    @Param("assignmentId") assignmentId: string,
  ) {
    await this.api.scoped(r.user, id);
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const assignment = await this.db.assignment.findFirst({
      where: { id: assignmentId, participation: { eventId: id } },
      select: {
        id: true,
        participationId: true,
        participation: { select: { userId: true } },
      },
    });
    if (!assignment)
      throw new BadRequestException(
        "A alocação não pertence a este evento ou já foi removida",
      );
    await this.db.assignment.delete({ where: { id: assignment.id } });
    return {
      id: assignment.id,
      participationId: assignment.participationId,
      userId: assignment.participation.userId,
    };
  }
  @Post(":id/assignments") async assign(
    @Req() r: any,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    const event = await this.api.scoped(r.user, id);
    const participation = await this.db.participation.findFirst({
      where: { id: String(b.participationId), eventId: id },
      include: { assignments: true },
    });
    const space = await this.db.space.findFirst({
      where: { id: String(b.spaceId), floor: { venue: { eventId: id } } },
    });
    const fn = await this.db.jobFunction.findFirst({
      where: { id: String(b.functionId), eventId: id, active: true },
      include: { coordinatorFunction: true },
    });
    if (!participation || !space || !fn)
      throw new ForbiddenException(
        "Atribuição precisa usar participante, espaço e função ativa do mesmo evento",
      );
    if (space.type === "SALA_COORDENACAO")
      throw new BadRequestException(
        "Salas de coordenação não aceitam participantes alocados.",
      );
    if (fn.coordinatorFunction?.spaceType !== space.type)
      throw new BadRequestException(
        "A função selecionada não é compatível com o tipo do ambiente.",
      );
    const assistant = await this.db.eventAssistant.findUnique({
      where: { eventId_userId: { eventId: id, userId: participation.userId } },
    });
    if (assistant) {
      await this.db.assignment.deleteMany({
        where: { participationId: participation.id },
      });
      throw new BadRequestException(
        "Assistente da coordenação atua somente na unidade e no andar, sem alocação em ambiente.",
      );
    }
    if (participation.assignments.length)
      throw new BadRequestException(
        "Cada participante pode ter somente uma alocação por evento. Edite a alocação existente.",
      );
    await this.ensureNoScheduleConflict(
      event,
      participation.userId,
    );
    const additionalTime = parseAdditionalTime(b.additionalTime);
    return this.db.assignment.create({
      data: {
        participationId: participation.id,
        spaceId: space.id,
        functionId: fn.id,
        arrivalTime: b.arrivalTime ? String(b.arrivalTime) : undefined,
        additionalTime,
      },
    });
  }
  @Get(":id/dashboard") async dashboard(
    @Req() r: any,
    @Param("id") id: string,
  ) {
    await this.api.scoped(r.user, id);
    const e = await this.db.event.findUniqueOrThrow({
      where: { id },
      include: {
        venues: {
          include: {
            buildings: {
              include: {
                floors: {
                  include: {
                    spaces: {
                      include: {
                        assignments: true,
                        sector: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
        checklist: true,
        participations: {
          include: {
            user: true,
            assignments: {
              include: {
                space: {
                  include: {
                    sector: true,
                    floor: { include: { venue: true, building: true } },
                  },
                },
                function: true,
              },
            },
          },
        },
      },
    });
    const floors = e.venues.flatMap((v) =>
      v.buildings.flatMap((b) => b.floors),
    );
    const spaces = floors.flatMap((f) => f.spaces);
    const staffSpaces = spaces.filter(
      (space) => space.type !== "SALA_COORDENACAO",
    );
    const needed = staffSpaces.reduce((s, x) => s + x.requiredStaff, 0);
    const assigned = new Set(
      staffSpaces.flatMap((x) =>
        x.assignments.map((a) => a.participationId),
      ),
    ).size;
    return {
      event: e.name,
      participantsNeeded: needed,
      participantsAssigned: assigned,
      spaces: staffSpaces.map((x) => {
        const count = new Set(x.assignments.map((a) => a.participationId)).size;
        return {
          id: x.id,
          name: x.name,
          type: x.type,
          sector: x.sector?.name || "Área geral",
          needed: x.requiredStaff,
          assigned: count,
          status:
            count >= x.requiredStaff ? "COMPLETE" : count ? "PARTIAL" : "EMPTY",
        };
      }),
      checklist: {
        total: e.checklist.length,
        checked: e.checklist.filter((x) => x.checked).length,
        pending: e.checklist.filter((x) => !x.checked).length,
      },
      absent: e.participations
        .filter((p) => p.attendance === "FALTOU")
        .map((p) => ({
          participant: p.user.name,
          event: e.name,
          date: e.date,
          assignments: p.assignments.map((a) => ({
            function: a.function.name,
            arrivalTime: a.arrivalTime,
            space: `${a.space.floor.venue.name} · ${a.space.floor.building?.name || "Prédio A"} · ${a.space.floor.name} · ${a.space.sector?.name || "Área geral"} · ${a.space.name}`,
          })),
        })),
    };
  }
  @Post(":id/checklist") async addItem(
    @Req() r: any,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    return this.db.checklistItem.create({
      data: {
        eventId: id,
        description: String(b.description),
        quantity: Math.max(1, Number(b.quantity) || 1),
      },
    });
  }
  @Put(":id/checklist/:itemId") async updateItem(
    @Req() r: any,
    @Param("id") id: string,
    @Param("itemId") itemId: string,
    @Body() d: ChecklistItemDto,
  ) {
    await this.api.scoped(r.user, id);
    const item = await this.db.checklistItem.findFirst({
      where: { id: itemId, eventId: id },
    });
    if (!item) throw new ForbiddenException("Item não pertence ao evento");
    return this.db.checklistItem.update({
      where: { id: itemId },
      data: { description: d.description.trim(), quantity: d.quantity },
    });
  }
  @Delete(":id/checklist/:itemId") async deleteItem(
    @Req() r: any,
    @Param("id") id: string,
    @Param("itemId") itemId: string,
  ) {
    await this.api.scoped(r.user, id);
    const item = await this.db.checklistItem.findFirst({
      where: { id: itemId, eventId: id },
    });
    if (!item) throw new ForbiddenException("Item não pertence ao evento");
    await this.db.checklistItem.delete({ where: { id: itemId } });
    return { id: itemId };
  }
  @Post(":id/checklist/:itemId/toggle") async toggle(
    @Req() r: any,
    @Param("id") id: string,
    @Param("itemId") itemId: string,
  ) {
    await this.api.scoped(r.user, id);
    const i = await this.db.checklistItem.findFirstOrThrow({
      where: { id: itemId, eventId: id },
    });
    return this.db.checklistItem.update({
      where: { id: itemId },
      data: { checked: !i.checked },
    });
  }
  @Post(":id/presence") async presence(
    @Req() r: any,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    if (
      r.user.role !== "COORDENADOR" &&
      !(await this.db.eventAssistant.findUnique({
        where: { eventId_userId: { eventId: id, userId: r.user.sub } },
      }))
    )
      throw new ForbiddenException();
    if (!["PRESENTE", "FALTOU", "NAO_REGISTRADO"].includes(b.attendance))
      throw new BadRequestException("Status inválido");
    return this.db.participation.update({
      where: { eventId_userId: { eventId: id, userId: b.userId } },
      data: {
        attendance: b.attendance,
        attendanceUpdatedAt: new Date(),
        attendanceUpdatedBy: r.user.sub,
      },
    });
  }
  @Put(":id/participants/:userId/payment")
  async payment(
    @Req() r: any,
    @Param("id") id: string,
    @Param("userId") userId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    if (
      r.user.role !== "COORDENADOR" &&
      !(await this.db.eventAssistant.findUnique({
        where: { eventId_userId: { eventId: id, userId: r.user.sub } },
      }))
    )
      throw new ForbiddenException();
    if (typeof b.paymentDone !== "boolean")
      throw new BadRequestException("Informe o status do pagamento");
    const before = await this.db.participation.findUnique({
      where: { eventId_userId: { eventId: id, userId } },
      include: { user: true, event: true },
    });
    if (!before) throw new BadRequestException("Participação não encontrada");
    let receiptData: string | undefined;
    let receiptName: string | undefined;
    let receiptType: string | undefined;
    if (
      b.paymentReceiptData !== undefined &&
      b.paymentReceiptData !== null &&
      b.paymentReceiptData !== ""
    ) {
      receiptData = String(b.paymentReceiptData);
      receiptName = String(b.paymentReceiptName || "comprovante");
      receiptType = String(b.paymentReceiptType || "");
      const allowedType =
        receiptType === "application/pdf" || receiptType.startsWith("image/");
      if (
        !allowedType ||
        !receiptData.startsWith(`data:${receiptType};base64,`)
      )
        throw new BadRequestException(
          "Anexe um comprovante PDF ou uma imagem válida",
        );
      if (receiptData.length > 8_500_000)
        throw new BadRequestException("O comprovante deve ter no máximo 6 MB");
      if (receiptName.length > 255)
        throw new BadRequestException("O nome do comprovante é muito longo");
    }
    const { updated, deliveryId } = await this.db.$transaction(async (tx) => {
      const changed = await tx.participation.updateMany({
        where: { id: before.id, paymentDone: !b.paymentDone },
        data: { paymentDone: b.paymentDone },
      });
      if (receiptData && receiptName && receiptType) {
        await tx.paymentReceipt.upsert({
          where: { participationId: before.id },
          create: {
            participationId: before.id,
            fileName: receiptName,
            mimeType: receiptType,
            data: receiptData,
          },
          update: {
            fileName: receiptName,
            mimeType: receiptType,
            data: receiptData,
            createdAt: new Date(),
          },
        });
      }
      const updated = await tx.participation.findUniqueOrThrow({
        where: { id: before.id },
        include: { paymentReceipt: true },
      });
      const delivery = changed.count && b.paymentDone
        ? await tx.notificationDelivery.create({
            data: { eventId: id, userId, type: "PAYMENT", status: "PENDING" },
            select: { id: true },
          })
        : null;
      return { updated, deliveryId: delivery?.id };
    });
    let notificationSent = true;
    if (deliveryId) {
      try {
        notificationSent = await deliverPaymentNotice(this.db, before, deliveryId);
      } catch {
        notificationSent = false;
      }
    }
    const { paymentReceipt, ...paymentStatus } = updated;
    return {
      ...paymentStatus,
      paymentReceipt: r.user.role === "COORDENADOR" ? paymentReceipt : null,
      notificationSent,
      paymentReceiptAttached: Boolean(paymentReceipt),
    };
  }
  @Post(":id/participants/:userId/payment-notification/retry")
  async retryPaymentNotification(
    @Req() r: any,
    @Param("id") id: string,
    @Param("userId") userId: string,
  ) {
    await this.api.scoped(r.user, id);
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const participation = await this.db.participation.findUnique({
      where: { eventId_userId: { eventId: id, userId } },
      include: { user: true, event: true },
    });
    if (!participation?.paymentDone)
      throw new BadRequestException(
        "O pagamento precisa estar marcado como realizado",
      );
    let log = await this.db.notificationDelivery.findFirst({
      where: { eventId: id, userId, type: "PAYMENT" },
      orderBy: { createdAt: "desc" },
    });
    if (log)
      log = await this.db.notificationDelivery.update({
        where: { id: log.id },
        data: { status: "PENDING", lastError: null },
      });
    else
      log = await this.db.notificationDelivery.create({
        data: { eventId: id, userId, type: "PAYMENT", status: "PENDING" },
      });
    const sent = await deliverPaymentNotice(this.db, participation, log.id);
    return {
      sent,
      ...(sent ? {} : { message: "O pagamento continua salvo. O WhatsApp ainda não confirmou o envio." }),
    };
  }
  @Get(":id/notifications") async notificationStatus(
    @Req() r: any,
    @Param("id") id: string,
  ) {
    const event = await this.db.event.findFirst({
      where: { id, coordinatorId: r.user.sub },
    });
    if (!event) throw new ForbiddenException();
    return this.db.notificationDelivery.findMany({
      where: { eventId: id },
      select: {
        id: true,
        userId: true,
        type: true,
        status: true,
        attempts: true,
        lastError: true,
        createdAt: true,
        sentAt: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }
  @Post(":id/open") async openEvent(@Req() r: any, @Param("id") id: string) {
    await this.api.scoped(r.user, id);
    const e = await this.db.event.findUniqueOrThrow({ where: { id } });
    if (e.operationStatus !== "NAO_INICIADO")
      throw new BadRequestException("O evento já foi iniciado ou encerrado");
    return this.db.event.update({
      where: { id },
      data: { operationStatus: "EM_ANDAMENTO", openedAt: new Date() },
    });
  }
  @Post(":id/reopen") async reopenEvent(
    @Req() r: any,
    @Param("id") id: string,
  ) {
    await this.api.scoped(r.user, id);
    const e = await this.db.event.findUniqueOrThrow({ where: { id } });
    if (e.operationStatus !== "ENCERRADO")
      throw new BadRequestException(
        "Somente uma operação encerrada pode voltar ao status inicial",
      );
    return this.db.event.update({
      where: { id },
      data: { operationStatus: "NAO_INICIADO", openedAt: null, closedAt: null },
    });
  }
  @Get(":id/mailbags") async getMailbags(
    @Req() r: any,
    @Param("id") id: string,
  ) {
    await this.api.scoped(r.user, id);
    return this.db.mailbag.findMany({
      where: { eventId: id },
      include: { checks: { orderBy: { createdAt: "asc" } } },
      orderBy: { createdAt: "asc" },
    });
  }
  @Put(":id/mailbags/:bagId/checks/:checkId") async updateMailbagCheck(
    @Req() r: any,
    @Param("id") id: string,
    @Param("bagId") bagId: string,
    @Param("checkId") checkId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const event = await this.db.event.findUniqueOrThrow({ where: { id } });
    const bag = await this.db.mailbag.findFirst({
      where: { id: bagId, eventId: id },
    });
    if (!bag) throw new ForbiddenException("Malote não pertence a este evento");
    const check = await this.db.mailbagCheck.findFirst({
      where: { id: checkId, mailbagId: bag.id },
    });
    if (!check)
      throw new ForbiddenException("Conferência não pertence a este malote");
    const closingCheck = await this.db.mailbagCheck.findFirst({
      where: { mailbagId: bag.id, stage: "FECHAMENTO" },
    });
    if (event.operationStatus !== "ENCERRADO" && !closingCheck)
      throw new BadRequestException(
        "A edição fica disponível depois do fechamento do malote",
      );
    const sealId = String(b.sealId || "").trim();
    if (!sealId || !["INTEGRO", "VIOLADO", "AUSENTE"].includes(b.sealStatus))
      throw new BadRequestException("Informe o lacre e um estado válido");
    const observation = String(b.observation || "").trim();
    const occurrence =
      check.stage === "FECHAMENTO" ? String(b.occurrence || "").trim() : "";
    const photoData = b.photoData === undefined ? check.photoData : b.photoData;
    const visualConfirmed =
      b.visualConfirmed === undefined
        ? check.visualConfirmed
        : b.visualConfirmed === true;
    if (photoData && !String(photoData).startsWith("data:image/"))
      throw new BadRequestException("A foto da conferência é inválida");
    if (check.stage === "ABERTURA" && (!photoData || !visualConfirmed))
      throw new BadRequestException(
        "A conferência de abertura precisa manter foto e confirmação visual",
      );
    if (
      check.stage === "FECHAMENTO" &&
      !occurrence &&
      (!photoData || !visualConfirmed)
    )
      throw new BadRequestException(
        "Informe uma foto com confirmação visual ou registre uma ocorrência",
      );
    if (check.stage === "FECHAMENTO") {
      const opening = await this.db.mailbagCheck.findFirst({
        where: { mailbagId: bag.id, stage: "ABERTURA" },
        orderBy: { createdAt: "asc" },
      });
      if (
        opening &&
        (opening.sealId !== sealId || opening.sealStatus !== b.sealStatus) &&
        !observation
      )
        throw new BadRequestException("Descreva a divergência do lacre");
    }
    return this.db.mailbagCheck.update({
      where: { id: check.id },
      data: {
        sealId,
        sealStatus: b.sealStatus,
        observation: observation || null,
        occurrence: occurrence || null,
        photoData: photoData || null,
        visualConfirmed,
        updatedAt: new Date(),
      },
    });
  }
  @Post(":id/mailbags") async addMailbag(
    @Req() r: any,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const e = await this.db.event.findUniqueOrThrow({ where: { id } });
    if (e.operationStatus !== "EM_ANDAMENTO")
      throw new BadRequestException(
        "Inicie o evento antes de registrar malotes",
      );
    if (
      !String(b.labelId || "").trim() ||
      !String(b.sealId || "").trim() ||
      !["INTEGRO", "VIOLADO", "AUSENTE"].includes(b.sealStatus)
    )
      throw new BadRequestException(
        "Informe etiqueta, lacre e estado do lacre",
      );
    if (!String(b.photoData || "").startsWith("data:image/"))
      throw new BadRequestException("Anexe uma foto do malote");
    if (b.visualConfirmed !== true)
      throw new BadRequestException(
        "Confirme a conferência visual da etiqueta e do lacre",
      );
    return this.db.mailbag.create({
      data: {
        eventId: id,
        labelId: String(b.labelId).trim(),
        checks: {
          create: {
            stage: "ABERTURA",
            sealId: String(b.sealId).trim(),
            sealStatus: b.sealStatus,
            observation: b.observation ? String(b.observation) : undefined,
            photoData: b.photoData,
            visualConfirmed: true,
            userId: r.user.sub,
          },
        },
      },
      include: { checks: true },
    });
  }
  @Post(":id/mailbags/:bagId/close-check") async closeMailbagCheck(
    @Req() r: any,
    @Param("id") id: string,
    @Param("bagId") bagId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const e = await this.db.event.findUniqueOrThrow({ where: { id } });
    if (e.operationStatus !== "EM_ANDAMENTO")
      throw new BadRequestException("O evento não está em andamento");
    const bag = await this.db.mailbag.findFirst({
      where: { id: bagId, eventId: id },
      include: {
        checks: {
          where: { stage: "ABERTURA" },
          orderBy: { createdAt: "asc" },
          take: 1,
        },
      },
    });
    if (!bag) throw new ForbiddenException("Malote não pertence a este evento");
    const opening = bag.checks[0];
    const occurrence = String(b.occurrence || "").trim();
    const mismatch =
      opening.sealId !== String(b.sealId || "").trim() ||
      opening.sealStatus !== b.sealStatus;
    if (mismatch && !String(b.observation || "").trim())
      throw new BadRequestException("Descreva a divergência do lacre");
    if (
      !occurrence &&
      (!String(b.photoData || "").startsWith("data:image/") ||
        b.visualConfirmed !== true)
    )
      throw new BadRequestException(
        "Anexe uma foto e confirme a conferência visual",
      );
    if (!["INTEGRO", "VIOLADO", "AUSENTE"].includes(b.sealStatus))
      throw new BadRequestException("Estado do lacre inválido");
    return this.db.mailbagCheck.create({
      data: {
        mailbagId: bag.id,
        stage: "FECHAMENTO",
        sealId: String(b.sealId || "").trim(),
        sealStatus: b.sealStatus,
        observation: b.observation ? String(b.observation) : undefined,
        photoData: b.photoData || undefined,
        occurrence: occurrence || undefined,
        visualConfirmed: b.visualConfirmed === true,
        userId: r.user.sub,
      },
    });
  }
  @Post(":id/close") async closeEvent(@Req() r: any, @Param("id") id: string) {
    await this.api.scoped(r.user, id);
    const e = await this.db.event.findUniqueOrThrow({ where: { id } });
    if (e.operationStatus !== "EM_ANDAMENTO")
      throw new BadRequestException("O evento não está em andamento");
    const bags = await this.db.mailbag.findMany({
      where: { eventId: id },
      include: {
        checks: {
          where: { stage: "FECHAMENTO" },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });
    if (
      bags.some(
        (b) =>
          !b.checks[0] || (!b.checks[0].photoData && !b.checks[0].occurrence),
      )
    )
      throw new BadRequestException(
        "Registre a conferência ou ocorrência de todos os malotes antes de encerrar",
      );
    return this.db.event.update({
      where: { id },
      data: { operationStatus: "ENCERRADO", closedAt: new Date() },
    });
  }
}
@Controller("whatsapp/settings")
@UseGuards(AuthGuard)
class WhatsAppSettingsController {
  constructor(private db: Db) {}

  private async account(user: { sub: string; role: string }) {
    if (user.role !== "COORDENADOR" && user.role !== "MASTER") throw new ForbiddenException();
    return this.db.user.findUniqueOrThrow({
      where: { id: user.sub },
      select: { id: true, role: true, phone: true, whatsappSenderPhone: true, whatsappInvitationUrl: true },
    });
  }

  private instanceName(account: { id: string; role: string }) {
    if (account.role === "COORDENADOR") return coordinatorInstanceName(account.id);
    const name = process.env.EVOLUTION_INSTANCE_NAME?.trim();
    if (!name) throw new ServiceUnavailableException("A instância administrativa do WhatsApp ainda não foi configurada.");
    return name;
  }

  @Get()
  @Header("Cache-Control", "no-store")
  async status(@Req() r: any) {
    const account = await this.account(r.user);
    const instance = account.whatsappSenderPhone || account.role === "MASTER"
      ? await evolutionInstance(this.instanceName(account))
      : null;
    const owner = evolutionOwnerNumber(instance?.ownerJid);
    const personal = whatsappRecipient(account.phone);
    const master = account.role === "MASTER" ? account : await this.db.user.findFirst({
      where: { role: "MASTER" },
      select: { whatsappInvitationUrl: true },
    });
    const publicUrl = whatsappInvitationUrl(master?.whatsappInvitationUrl);
    const connected = instance?.connectionStatus === "open";
    const sender = account.whatsappSenderPhone ?? (account.role === "MASTER" && connected ? owner : null);
    return {
      personalPhone: account.phone,
      senderPhone: sender ? `+${sender}` : null,
      connection: connected
        ? owner && owner === sender && owner !== personal ? "connected" : "mismatch"
        : instance?.connectionStatus === "connecting" ? "pairing" : "disconnected",
      publicUrlReady: !!publicUrl,
      ...(account.role === "MASTER" ? { publicUrl: publicUrl?.href ?? "" } : {}),
    };
  }

  @Post("pair")
  @Header("Cache-Control", "no-store")
  async pair(@Req() r: any, @Body() dto: WhatsAppSenderDto) {
    const account = await this.account(r.user);
    const sender = whatsappRecipient(dto.phone);
    const personal = whatsappRecipient(account.phone);
    if (!sender) throw new BadRequestException("Informe um número de envio válido, com DDD ou código do país.");
    if (!personal && account.role === "COORDENADOR")
      throw new BadRequestException("Salve primeiro seu WhatsApp pessoal em Meu perfil.");
    if (sender === personal)
      throw new BadRequestException("O número de envio precisa ser diferente do seu WhatsApp pessoal.");

    const name = this.instanceName(account);
    const adminName = process.env.EVOLUTION_INSTANCE_NAME?.trim();
    const [instance, adminInstance] = await Promise.all([
      evolutionInstance(name),
      account.role === "COORDENADOR" && adminName ? evolutionInstance(adminName) : null,
    ]);
    if (adminInstance?.connectionStatus === "open" && evolutionOwnerNumber(adminInstance.ownerJid) === sender)
      throw new ConflictException("Esse número já é usado pela instância administrativa.");
    if (instance?.connectionStatus === "open" && evolutionOwnerNumber(instance.ownerJid) !== sender)
      throw new ConflictException("Desconecte o número vinculado antes de parear outro.");
    if (instance?.connectionStatus === "connecting" && account.whatsappSenderPhone !== sender)
      throw new ConflictException("Desconecte o pareamento em andamento antes de mudar o número.");
    try {
      await this.db.user.update({ where: { id: account.id }, data: { whatsappSenderPhone: sender } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        throw new ConflictException("Esse número de envio já está reservado para outra conta.");
      throw error;
    }

    if (instance?.connectionStatus === "open") return { qrCode: null };
    if (!instance) {
      const created = await evolutionRequest("/instance/create", "POST", {
        instanceName: name, integration: "WHATSAPP-BAILEYS", qrcode: false,
        groupsIgnore: true, readMessages: false, readStatus: false, syncFullHistory: false,
      });
      if (!created.ok && !(await evolutionInstance(name)))
        throw new ServiceUnavailableException("A Evolution API não conseguiu criar a instância.");
    }
    const response = await evolutionRequest(`/instance/connect/${encodeURIComponent(name)}`);
    if (!response.ok) throw new ServiceUnavailableException("Não foi possível gerar o QR Code do WhatsApp.");
    const result = await response.json() as { base64?: string };
    const qrCode = result.base64 && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(result.base64)
      ? result.base64 : null;
    return { qrCode };
  }

  @Delete("connection")
  async disconnect(@Req() r: any) {
    const account = await this.account(r.user);
    const name = this.instanceName(account);
    const instance = await evolutionInstance(name);
    if (instance && instance.connectionStatus !== "close") {
      const response = await evolutionRequest(`/instance/logout/${encodeURIComponent(name)}`, "DELETE");
      if (!response.ok) throw new ServiceUnavailableException("Não foi possível desconectar o WhatsApp.");
    }
    return { disconnected: true };
  }

  @Put("invitation-url")
  async saveUrl(@Req() r: any, @Body() dto: WhatsAppInvitationUrlDto) {
    if (r.user.role !== "MASTER") throw new ForbiddenException();
    const url = dto.url.trim() ? whatsappInvitationUrl(dto.url) : null;
    if (dto.url.trim() && !url) throw new BadRequestException("Informe um endereço HTTPS acessível pelos participantes.");
    if (url) url.hash = "";
    await this.db.user.update({
      where: { id: r.user.sub },
      data: { whatsappInvitationUrl: url?.href ?? null },
    });
    return { publicUrl: whatsappInvitationUrl(url?.href)?.href ?? "" };
  }
}

const rsvpPurpose = "event-attendance-rsvp";
const rsvpRetryMs = 15 * 60_000;
const rsvpCalendar = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

class RsvpTokenDto {
  @IsString() @MaxLength(1024) code!: string;
}

class RsvpResponseDto extends RsvpTokenDto {
  @IsBoolean() confirmed!: boolean;
}

const eventNoticeTypes = ["payment", "training", "rsvp"] as const;
type EventNoticeType = (typeof eventNoticeTypes)[number];

const defaultNoticeMessages: Record<EventNoticeType, string> = {
  payment: "Olá, {{nome}}! O pagamento referente ao evento {{evento}} foi efetuado.",
  training: "Olá, {{nome}}! Acesse o treinamento online de {{evento}}.",
  rsvp: "Olá, {{nome}}! Você faz parte da equipe de {{evento}}. Informe se vai comparecer.",
};

function noticeMessages(value: Prisma.JsonValue | null): Record<EventNoticeType, string> {
  const overrides = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return {
    payment: typeof overrides.payment === "string" ? overrides.payment : defaultNoticeMessages.payment,
    training: typeof overrides.training === "string" ? overrides.training : defaultNoticeMessages.training,
    rsvp: typeof overrides.rsvp === "string" ? overrides.rsvp : defaultNoticeMessages.rsvp,
  };
}

function renderNotice(message: string, values: Record<"nome" | "evento" | "coordenador", string>) {
  return message.replace(/{{(nome|evento|coordenador)}}/g, (_, field: keyof typeof values) => values[field]);
}

async function connectedNoticeSender(coordinatorId: string, phone: string | null) {
  if (!phone) throw new BadRequestException("Configure o WhatsApp de envio em Meu perfil.");
  const instanceName = coordinatorInstanceName(coordinatorId);
  const instance = await evolutionInstance(instanceName);
  if (instance?.connectionStatus !== "open" || evolutionOwnerNumber(instance.ownerJid) !== phone)
    throw new ServiceUnavailableException("Conecte o número de envio em Meu perfil → WhatsApp.");
  return prepareWhatsAppTextSender(instanceName);
}

async function deliverPaymentNotice(
  db: Db,
  payment: { event: { coordinatorId: string; name: string; noticeMessages: Prisma.JsonValue | null }; user: { phone: string | null; active: boolean; name: string } },
  deliveryId: string,
) {
  try {
    const phone = whatsappRecipient(payment.user.phone);
    if (!phone || !payment.user.active)
      throw new BadRequestException("O membro da equipe não possui um WhatsApp ativo e válido.");
    const coordinator = await db.user.findUniqueOrThrow({
      where: { id: payment.event.coordinatorId },
      select: { name: true, whatsappSenderPhone: true },
    });
    const send = await connectedNoticeSender(payment.event.coordinatorId, coordinator.whatsappSenderPhone);
    await send(phone, renderNotice(noticeMessages(payment.event.noticeMessages).payment, {
      nome: payment.user.name, evento: payment.event.name, coordenador: coordinator.name,
    }));
  } catch (error) {
    await db.notificationDelivery.update({
      where: { id: deliveryId },
      data: { status: "FAILED", attempts: { increment: 1 }, lastError: String((error as Error)?.message || error).slice(0, 500) },
    });
    return false;
  }

  await db.notificationDelivery.update({
    where: { id: deliveryId },
    data: { status: "SENT", attempts: { increment: 1 }, lastError: null, sentAt: new Date() },
  });
  return true;
}

class NoticeMessagesDto {
  @IsString() @MinLength(1) @MaxLength(2000) payment!: string;
  @IsString() @MinLength(1) @MaxLength(2000) training!: string;
  @IsString() @MinLength(1) @MaxLength(2000) rsvp!: string;
}

class EventNoticeDto {
  @IsIn(["training", "rsvp"]) type!: Exclude<EventNoticeType, "payment">;
  @IsBoolean() all!: boolean;
  @IsOptional() @IsArray() @IsUUID("all", { each: true }) participantIds?: string[];
}

class EventReminderSettingsDto {
  @IsInt() @Min(1) @Max(2147483647) rsvpLeadDays!: number;
}

type RsvpToken = { purpose: string; participationId: string; date: string };

@Injectable()
class EventRsvpService implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running = false;
  private readonly logger = new Logger(EventRsvpService.name);

  constructor(private db: Db, private jwt: JwtService) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.sendDueReminders(), 60_000);
    this.timer.unref();
    void this.sendDueReminders();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private async sendDueReminders() {
    if (this.running) return;
    this.running = true;
    try {
      const now = new Date();
      const today = rsvpCalendar.format(now);
      const windows = await this.db.$queryRaw<{ day: Date; leadDays: number }[]>`
        SELECT DISTINCT date_trunc('day', "date") AS day, "rsvpLeadDays" AS "leadDays"
        FROM "Event"
        WHERE "operationStatus" = 'NAO_INICIADO'
          AND "date"::date - ${today}::date = "rsvpLeadDays"
      `;
      if (!windows.length) return;

      const retry = [{ rsvpAttemptedAt: null }, { rsvpAttemptedAt: { lte: new Date(now.getTime() - rsvpRetryMs) } }];
      const candidates = await this.db.participation.findMany({
        where: {
          event: {
            operationStatus: "NAO_INICIADO",
            coordinator: { active: true, whatsappSenderPhone: { not: null } },
          },
          user: { active: true, role: "PARTICIPANTE", phone: { not: null } },
          AND: [{ OR: retry }, { OR: windows.map(({ day, leadDays }) => ({
            event: {
              date: { gte: day, lt: new Date(day.getTime() + 86_400_000) },
              rsvpLeadDays: leadDays,
            },
            AND: [{ OR: this.unsentFor(day) }, { OR: this.unconfirmedFor(day) }],
          })) }],
        },
        select: {
          id: true,
          user: { select: { phone: true, name: true } },
          event: { select: {
            name: true, date: true, coordinatorId: true, rsvpLeadDays: true, noticeMessages: true,
            coordinator: { select: { name: true, whatsappSenderPhone: true } },
          } },
        },
        orderBy: [{ rsvpAttemptedAt: { sort: "asc", nulls: "first" } }, { id: "asc" }],
        take: 100,
      });
      if (!candidates.length) return;
      const master = await this.db.user.findFirst({
        where: { role: "MASTER" },
        select: { whatsappInvitationUrl: true },
      });
      const publicUrl = whatsappInvitationUrl(master?.whatsappInvitationUrl);
      if (!publicUrl) return;

      const connected = new Map<string, Promise<boolean>>();
      for (let offset = 0; offset < candidates.length; offset += 8) {
        await Promise.all(candidates.slice(offset, offset + 8).map(async ({ id, event, user }) => {
          const recipient = whatsappRecipient(user.phone);
          if (!event.date) return;
          const day = event.date.toISOString().slice(0, 10);
          const eventDate = new Date(`${day}T00:00:00.000Z`);
          const instanceName = coordinatorInstanceName(event.coordinatorId);
          try {
            const claim = await this.db.participation.updateMany({
              where: {
                id,
                event: { date: event.date, rsvpLeadDays: event.rsvpLeadDays, operationStatus: "NAO_INICIADO" },
                user: { active: true, phone: user.phone },
                AND: [{ OR: this.unsentFor(eventDate) }, { OR: this.unconfirmedFor(eventDate) }, { OR: retry }],
              },
              data: { rsvpAttemptedAt: now },
            });
            if (!claim.count || !recipient) return;
            if (!connected.has(instanceName)) {
              connected.set(instanceName, evolutionInstance(instanceName).then((instance) =>
                instance?.connectionStatus === "open" &&
                evolutionOwnerNumber(instance.ownerJid) === event.coordinator.whatsappSenderPhone,
              ));
            }
            if (!await connected.get(instanceName)) return;
            await prepareWhatsAppTextSender(instanceName)(
              recipient, await this.reminderMessage(publicUrl, id, day, renderNotice(noticeMessages(event.noticeMessages).rsvp, {
                nome: user.name, evento: event.name, coordenador: event.coordinator.name,
              })),
            );
            await this.db.participation.updateMany({
              where: { id, rsvpAttemptedAt: now, event: { date: event.date } },
              data: { rsvpSentFor: eventDate },
            });
          } catch {
            this.logger.warn("Falha ao enviar um lembrete de presença. O envio será tentado novamente na janela programada.");
          }
        }));
      }
    } catch {
      this.logger.error("Não foi possível processar a fila de confirmações de presença.");
    } finally {
      this.running = false;
    }
  }

  async reminderMessage(publicUrl: URL, participationId: string, day: string, message: string) {
    const expiresAt = new Date(`${day}T00:00:00-03:00`);
    expiresAt.setUTCDate(expiresAt.getUTCDate() + 1);
    const code = await this.jwt.signAsync(
      { purpose: rsvpPurpose, participationId, date: day } satisfies RsvpToken,
      { expiresIn: Math.floor((expiresAt.getTime() - Date.now()) / 1000) },
    );
    const link = new URL(publicUrl);
    link.hash = new URLSearchParams({ presenca: code }).toString();
    return `${message}\n\nData da prova: ${day.split("-").reverse().join("/")}\nResponder: ${link.href}`;
  }

  private unsentFor(day: Date): Prisma.ParticipationWhereInput[] {
    return [{ rsvpSentFor: null }, { rsvpSentFor: { not: day } }];
  }

  private unconfirmedFor(day: Date): Prisma.ParticipationWhereInput[] {
    return [{ rsvpConfirmedFor: null }, { rsvpConfirmedFor: { not: day } }];
  }

  private async readCode(code: string) {
    let payload: RsvpToken;
    try {
      payload = await this.jwt.verifyAsync<RsvpToken>(code);
    } catch {
      throw new NotFoundException("Solicitação inválida ou expirada.");
    }
    if (payload.purpose !== rsvpPurpose) throw new NotFoundException("Solicitação inválida ou expirada.");
    const day = new Date(`${payload.date}T00:00:00.000Z`);
    const end = new Date(day);
    end.setUTCDate(end.getUTCDate() + 1);
    return {
      day,
      where: {
        id: payload.participationId,
        event: { date: { gte: day, lt: end }, operationStatus: "NAO_INICIADO" },
        user: { active: true, role: "PARTICIPANTE" },
      } satisfies Prisma.ParticipationWhereInput,
    };
  }

  async preview(code: string) {
    const { day, where } = await this.readCode(code);
    const participation = await this.db.participation.findFirst({
      where,
      select: { event: { select: { name: true, date: true } }, rsvpConfirmedFor: true },
    });
    if (!participation) throw new NotFoundException("Solicitação inválida ou expirada.");
    return { event: participation.event, confirmed: participation.rsvpConfirmedFor?.getTime() === day.getTime() };
  }

  async respond(code: string, confirmed: boolean) {
    const { day, where } = await this.readCode(code);
    await this.db.$transaction(async (tx) => {
      const participation = await tx.participation.findFirst({
        where, select: { id: true, userId: true, eventId: true },
      });
      if (!participation) throw new NotFoundException("Solicitação inválida ou expirada.");
      const result = await tx.participation.updateMany({
        where: {
          ...where,
          OR: [{ rsvpConfirmedFor: null }, { rsvpConfirmedFor: { not: day } }],
        },
        data: { rsvpConfirmedFor: day },
      });
      if (!result.count) {
        if (confirmed && await tx.participation.findFirst({ where: { ...where, rsvpConfirmedFor: day } })) return;
        throw new ConflictException("A solicitação já foi respondida ou não está mais disponível.");
      }
      if (!confirmed) {
        await tx.eventAssistant.deleteMany({ where: { eventId: participation.eventId, userId: participation.userId } });
        await tx.participation.delete({ where: { id: participation.id } });
      }
    });
    return { confirmed };
  }
}

@Controller("events/:eventId/notices")
@UseGuards(AuthGuard)
class EventNoticesController {
  constructor(private db: Db, private reminders: EventRsvpService) {}

  private async ownedEvent(user: { role: string; sub: string }, eventId: string) {
    if (user.role !== "COORDENADOR") throw new ForbiddenException();
    const event = await this.db.event.findFirst({
      where: { id: eventId, coordinatorId: user.sub },
      select: {
        id: true, name: true, date: true, operationStatus: true, onlineTraining: true, trainingLink: true, noticeMessages: true,
        coordinator: { select: { name: true, whatsappSenderPhone: true } },
      },
    });
    if (!event) throw new ForbiddenException("Acesso negado ao evento.");
    return event;
  }

  @Get("messages")
  async getMessages(@Req() r: any, @Param("eventId") eventId: string) {
    const event = await this.ownedEvent(r.user, eventId);
    return noticeMessages(event.noticeMessages);
  }

  @Put("messages")
  async saveMessages(@Req() r: any, @Param("eventId") eventId: string, @Body() dto: NoticeMessagesDto) {
    await this.ownedEvent(r.user, eventId);
    const messages = { payment: dto.payment.trim(), training: dto.training.trim(), rsvp: dto.rsvp.trim() };
    if (Object.values(messages).some((message) => !message))
      throw new BadRequestException("Preencha o texto dos três avisos.");
    await this.db.event.update({ where: { id: eventId }, data: { noticeMessages: messages } });
    return messages;
  }

  @Put("reminder")
  async updateReminder(@Req() r: any, @Param("eventId") eventId: string, @Body() dto: EventReminderSettingsDto) {
    await this.ownedEvent(r.user, eventId);
    return this.db.event.update({
      where: { id: eventId },
      data: { rsvpLeadDays: dto.rsvpLeadDays },
      select: { rsvpLeadDays: true },
    });
  }

  @Post()
  async send(@Req() r: any, @Param("eventId") eventId: string, @Body() dto: EventNoticeDto) {
    const event = await this.ownedEvent(r.user, eventId);
    const ids = [...new Set(dto.participantIds ?? [])];
    if (!dto.all && !ids.length) throw new BadRequestException("Selecione pelo menos um membro da equipe.");
    if (dto.all && ids.length) throw new BadRequestException("Informe todos ou uma seleção de destinatários.");

    const trainingUrl = URL.parse(event.trainingLink?.trim() ?? "");
    if (dto.type === "training" && (!event.onlineTraining || !trainingUrl ||
        !["http:", "https:"].includes(trainingUrl.protocol) || trainingUrl.username || trainingUrl.password))
      throw new BadRequestException("Ative o treinamento online e informe um link válido nos dados do evento.");

    const day = event.date?.toISOString().slice(0, 10);
    let publicUrl: URL | null = null;
    if (dto.type === "rsvp") {
      if (!day || day < rsvpCalendar.format(new Date()) || event.operationStatus !== "NAO_INICIADO")
        throw new BadRequestException("O evento precisa ter data válida e ainda não ter começado.");
      const master = await this.db.user.findFirst({ where: { role: "MASTER" }, select: { whatsappInvitationUrl: true } });
      publicUrl = whatsappInvitationUrl(master?.whatsappInvitationUrl);
      if (!publicUrl) throw new BadRequestException("Configure o endereço HTTPS público no painel master.");
    }

    const members = await this.db.participation.findMany({
      where: { eventId, ...(!dto.all ? { userId: { in: ids } } : {}) },
      select: { id: true, userId: true, rsvpConfirmedFor: true,
        user: { select: { name: true, phone: true, active: true } } },
    });
    if (!dto.all && members.length !== ids.length)
      throw new BadRequestException("Um ou mais destinatários não fazem parte da equipe.");
    if (!members.length) throw new BadRequestException("Este evento ainda não tem equipe.");

    const sendText = await connectedNoticeSender(r.user.sub, event.coordinator.whatsappSenderPhone);
    const messages = noticeMessages(event.noticeMessages);
    const results: { userId: string; name: string; sent: boolean; reason?: string }[] = [];
    for (let offset = 0; offset < members.length; offset += 8) {
      results.push(...await Promise.all(members.slice(offset, offset + 8).map(async (member) => {
        const result = { userId: member.userId, name: member.user.name, sent: false };
        const phone = whatsappRecipient(member.user.phone);
        if (!member.user.active || !phone) return { ...result, reason: "Conta inativa ou WhatsApp inválido." };
        if (dto.type === "rsvp" && member.rsvpConfirmedFor?.toISOString().slice(0, 10) === day)
          return { ...result, reason: "Presença já confirmada." };
        try {
          const text = renderNotice(messages[dto.type], {
            nome: member.user.name, evento: event.name, coordenador: event.coordinator.name,
          });
          const message = dto.type === "training"
            ? `${text}\n\nLink do treinamento: ${trainingUrl!.href}`
            : await this.reminders.reminderMessage(publicUrl!, member.id, day!, text);
          await sendText(phone, message);
        } catch {
          return { ...result, reason: "O WhatsApp não confirmou o envio." };
        }
        if (dto.type === "rsvp") {
          await this.db.participation.updateMany({
            where: { id: member.id, event: { date: event.date, operationStatus: "NAO_INICIADO" } },
            data: { rsvpSentFor: new Date(day!) },
          });
        }
        return { ...result, sent: true };
      })));
    }
    return { results };
  }
}

@Controller("event-rsvps")
class EventRsvpController {
  constructor(private reminders: EventRsvpService, private api: Api, private db: Db) {}

  @Get(":eventId/team")
  @UseGuards(AuthGuard)
  async team(@Req() r: any, @Param("eventId") eventId: string) {
    await this.api.scoped(r.user, eventId);
    return this.db.participation.findMany({
      where: { eventId },
      select: { id: true, rsvpSentFor: true, rsvpConfirmedFor: true },
    });
  }

  @Post("preview")
  @HttpCode(200)
  preview(@Body() dto: RsvpTokenDto) {
    return this.reminders.preview(dto.code);
  }

  @Post("respond")
  @HttpCode(200)
  respond(@Body() dto: RsvpResponseDto) {
    return this.reminders.respond(dto.code, dto.confirmed);
  }
}

@Controller("event-invitations")
class EventInvitationsController {
  constructor(private db: Db) {}

  @Post("preview")
  async preview(@Body() dto: ConfirmEventInvitationDto) {
    const invitation = await this.db.eventParticipantInvitation.findUnique({
      where: { tokenHash: createHash("sha256").update(dto.code).digest("hex") },
      select: { acceptedAt: true, expiresAt: true, event: { select: { name: true, date: true } },
        participant: { select: { active: true, role: true } } },
    });
    if (!invitation || !invitation.participant.active || invitation.participant.role !== "PARTICIPANTE" ||
        invitation.expiresAt.getTime() <= Date.now())
      throw new NotFoundException("Convite inválido ou expirado.");
    return { event: invitation.event, confirmed: !!invitation.acceptedAt };
  }

  @Post("confirm")
  async confirm(@Body() dto: ConfirmEventInvitationDto) {
    const tokenHash = createHash("sha256").update(dto.code).digest("hex");
    return this.db.$transaction(async (tx) => {
      const acceptedAt = new Date();
      const invitation = await tx.eventParticipantInvitation.findFirst({
        where: { tokenHash, expiresAt: { gt: acceptedAt },
          participant: { active: true, role: "PARTICIPANTE" } },
        select: { eventId: true, participantId: true, acceptedAt: true },
      });
      if (!invitation) throw new NotFoundException("Convite inválido ou expirado.");
      if (!invitation.acceptedAt) {
        const claimed = await tx.eventParticipantInvitation.updateMany({
          where: { tokenHash, acceptedAt: null, expiresAt: { gt: acceptedAt } },
          data: { acceptedAt },
        });
        if (claimed.count) {
          const { eventId, participantId: userId } = invitation;
          await tx.participation.upsert({
            where: { eventId_userId: { eventId, userId } },
            create: { eventId, userId },
            update: {},
          });
        } else {
          const alreadyConfirmed = await tx.eventParticipantInvitation.findFirst({
            where: { tokenHash, acceptedAt: { not: null } },
            select: { eventId: true },
          });
          if (!alreadyConfirmed) throw new NotFoundException("Convite inválido ou expirado.");
        }
      }
      return { confirmed: true };
    });
  }
}

const contestHistorySelect = {
  name: true,
  date: true,
  coordinator: { select: { name: true } },
} satisfies Prisma.EventSelect;

@Controller("participants")
@UseGuards(AuthGuard)
class ParticipantsController {
  constructor(private db: Db) {}
  @Get() async list(@Req() r: any) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const roster = await this.db.coordinatorParticipant.findMany({
      where: { coordinatorId: r.user.sub },
      include: {
        participant: {
          select: {
            id: true,
            name: true,
            email: true,
            cpf: true,
            phone: true,
            pixKey: true,
            pixKeyType: true,
            participations: {
              where: { event: { coordinatorId: r.user.sub } },
              select: {
                paymentDone: true,
                attendance: true,
                event: {
                  select: { id: true, ...contestHistorySelect },
                },
              },
              orderBy: { event: { date: "desc" } },
            },
          },
        },
      },
      orderBy: { participant: { name: "asc" } },
    });
    return roster.map(({ participant: { participations, ...participant } }) => ({
      ...participant,
      workedWithCoordinator: participations.some(({ attendance }) => attendance === "PRESENTE"),
      participations: participations.map(({ attendance, ...participation }) => participation),
    }));
  }
  @Get("directory") async directory(@Req() r: any) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const rows = await this.db.user.findMany({
      where: { role: "PARTICIPANTE", active: true },
      select: {
        id: true,
        name: true,
        participations: {
          where: { attendance: "PRESENTE" },
          select: { event: { select: { coordinatorId: true, ...contestHistorySelect } } },
          orderBy: { event: { date: "desc" } },
        },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    return rows.map(({ participations, ...person }) => ({
      ...person,
      workedWithCoordinator: participations.some(({ event }) => event.coordinatorId === r.user.sub),
      contests: participations.map(({ event: { coordinatorId, ...contest } }) => contest),
    }));
  }
  @Get("registration-requests") async registrationRequests(@Req() r: any) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const requests = await this.db.participantRegistrationRequest.findMany({
      where: {
        coordinatorId: r.user.sub,
        OR: [
          { status: "PENDING" },
          {
            status: "APPROVED",
            createdAccount: true,
            credentialEmailError: { not: null },
          },
        ],
      },
      select: {
        id: true,
        name: true,
        email: true,
        cpf: true,
        phone: true,
        status: true,
        createdAccount: true,
        coordinatorNotificationError: true,
        credentialEmailError: true,
        createdAt: true,
        participant: {
          select: { name: true, email: true, cpf: true, phone: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    return requests.map(({ participant, ...request }) => ({
      ...request,
      name: request.name || participant?.name || "Participante",
      email: request.email || participant?.email || "",
      cpf: request.cpf || participant?.cpf || "",
      phone: request.phone || participant?.phone || null,
    }));
  }
  @Post() async create(
    @Req() r: any,
    @Body() d: CoordinatorParticipantDto,
  ) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const email = d.email.trim().toLowerCase();
    const name = d.name.trim();
    if (!name) throw new BadRequestException("Informe o nome do participante");
    const cpf = normalizeParticipantCpf(d.cpf);
    const phone = String(d.phone || "").replace(/\D/g, "") || null;
    const pix = participantPixDetails(d.pixKey, d.pixKeyType);
    const existing = await this.db.user.findUnique({ where: { email } });
    if (existing && existing.role !== "PARTICIPANTE")
      throw new ConflictException("Este e-mail pertence a um coordenador");
    if (existing && !(await this.db.coordinatorParticipant.findUnique({
      where: { coordinatorId_participantId: { coordinatorId: r.user.sub, participantId: existing.id } },
      select: { participantId: true },
    }))) {
      throw new ConflictException("Já existe um cadastro. Selecione o participante pelo catálogo e envie um convite pelo evento.");
    }
    const duplicateCpf = cpf
      ? await this.db.user.findUnique({ where: { cpf } })
      : null;
    if (duplicateCpf && duplicateCpf.id !== existing?.id)
      throw new ConflictException("Este CPF já está cadastrado.");
    const temporaryPassword = existing
      ? undefined
      : randomBytes(18).toString("base64url");
    const passwordHash = temporaryPassword
      ? await bcrypt.hash(temporaryPassword, 12)
      : undefined;
    const participant = await this.db.$transaction(async (tx) => {
      const user = existing
        ? await tx.user.update({
            where: { id: existing.id },
            data: { name, cpf: cpf || existing.cpf, phone, ...pix },
          })
        : await tx.user.create({
            data: {
              email,
              name,
              cpf,
              phone,
              ...pix,
              passwordHash: passwordHash!,
              role: "PARTICIPANTE",
              mustChangePassword: true,
            },
          });
      await tx.coordinatorParticipant.upsert({
        where: {
          coordinatorId_participantId: {
            coordinatorId: r.user.sub,
            participantId: user.id,
          },
        },
        create: { coordinatorId: r.user.sub, participantId: user.id },
        update: {},
      });
      return user;
    });
    return {
      participant: {
        id: participant.id,
        name: participant.name,
        email: participant.email,
        cpf: participant.cpf,
        phone: participant.phone,
        pixKey: participant.pixKey,
        pixKeyType: participant.pixKeyType,
      },
      createdAccount: !existing,
    };
  }
  @Put(":participantId") async update(
    @Req() r: any,
    @Param("participantId") participantId: string,
    @Body() d: CoordinatorParticipantDto,
  ) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const rosterEntry = await this.db.coordinatorParticipant.findUnique({
      where: {
        coordinatorId_participantId: {
          coordinatorId: r.user.sub,
          participantId,
        },
      },
    });
    if (!rosterEntry)
      throw new NotFoundException("Participante não está na sua lista");
    const currentParticipant = await this.db.user.findUniqueOrThrow({
      where: { id: participantId },
      select: { cpf: true },
    });
    const email = d.email.trim().toLowerCase();
    const name = d.name.trim();
    if (!name) throw new BadRequestException("Informe o nome do participante");
    const cpf =
      d.cpf === undefined
        ? currentParticipant.cpf
        : normalizeParticipantCpf(d.cpf);
    const duplicate = await this.db.user.findUnique({ where: { email } });
    if (duplicate && duplicate.id !== participantId)
      throw new ConflictException("Este e-mail já está sendo usado");
    const duplicateCpf = cpf
      ? await this.db.user.findUnique({ where: { cpf } })
      : null;
    if (duplicateCpf && duplicateCpf.id !== participantId)
      throw new ConflictException("Este CPF já está cadastrado.");
    const phone = String(d.phone || "").replace(/\D/g, "") || null;
    const pix = participantPixDetails(d.pixKey, d.pixKeyType);
    const participant = await this.db.user.update({
      where: { id: participantId },
      data: { name, email, cpf, phone, ...pix },
      select: {
        id: true,
        name: true,
        email: true,
        cpf: true,
        phone: true,
        pixKey: true,
        pixKeyType: true,
      },
    });
    return participant;
  }
  @Delete(":participantId") async remove(
    @Req() r: any,
    @Param("participantId") participantId: string,
  ) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const result = await this.db.coordinatorParticipant.deleteMany({
      where: { coordinatorId: r.user.sub, participantId },
    });
    if (!result.count)
      throw new NotFoundException("Participante não está na sua lista");
    return { participantId };
  }
  @Post("registration-requests/:requestId/approve")
  async approveRegistrationRequest(
    @Req() r: any,
    @Param("requestId") requestId: string,
  ) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const approval = await this.db.$transaction(async (tx) => {
      const claimed = await tx.participantRegistrationRequest.updateMany({
        where: {
          id: requestId,
          coordinatorId: r.user.sub,
          status: "PENDING",
        },
        data: { status: "APPROVED", reviewedAt: new Date() },
      });
      if (!claimed.count)
        throw new NotFoundException("A solicitação não está mais pendente.");
      const request =
        await tx.participantRegistrationRequest.findUniqueOrThrow({
          where: { id: requestId },
        });
      if (!request.name || !request.email || !request.cpf)
        throw new BadRequestException(
          "Os dados da solicitação não estão disponíveis para aprovação.",
        );
      const { name, email, cpf } = request;
      const existing = await tx.user.findUnique({
        where: { email },
      });
      if (existing && existing.role !== "PARTICIPANTE")
        throw new ConflictException(
          "O e-mail informado pertence a uma conta de coordenador.",
        );
      if (existing?.cpf && existing.cpf !== cpf)
        throw new ConflictException(
          "O CPF enviado não corresponde à conta já existente.",
        );
      const duplicateCpf = await tx.user.findUnique({
        where: { cpf },
      });
      if (duplicateCpf && duplicateCpf.id !== existing?.id)
        throw new ConflictException("Este CPF já está cadastrado.");
      const createdAccount = !existing;
      const temporaryPassword = createdAccount
        ? randomBytes(18).toString("base64url")
        : null;
      const pix = participantPixDetails(
        request.pixKey,
        request.pixKeyType,
      );
      const user = existing
        ? await tx.user.update({
            where: { id: existing.id },
            data: {
              name,
              cpf,
              phone: request.phone,
              ...pix,
            },
          })
        : await tx.user.create({
            data: {
              name,
              email,
              cpf,
              phone: request.phone,
              ...pix,
              passwordHash: await bcrypt.hash(temporaryPassword!, 12),
              role: "PARTICIPANTE",
              mustChangePassword: true,
            },
          });
      await tx.coordinatorParticipant.upsert({
        where: {
          coordinatorId_participantId: {
            coordinatorId: r.user.sub,
            participantId: user.id,
          },
        },
        create: {
          coordinatorId: r.user.sub,
          participantId: user.id,
        },
        update: {},
      });
      await tx.participantRegistrationRequest.update({
        where: { id: request.id },
        data: {
          participantId: user.id,
          createdAccount,
          name: null,
          email: null,
          cpf: null,
          phone: null,
          pixKey: null,
          pixKeyType: null,
          coordinatorNotificationError: null,
        },
      });
      return { user, createdAccount };
    });

    await this.db.participantRegistrationRequest.update({
      where: { id: requestId },
      data: { credentialEmailError: null },
    });
    await this.db.auditLog.create({
      data: {
        actorId: r.user.sub,
        action: "PARTICIPANT_REGISTRATION_APPROVED",
        targetType: "PARTICIPANT_REGISTRATION_REQUEST",
        targetId: requestId,
        details: { participantId: approval.user.id },
      },
    });
    return {
      requestId,
      participantId: approval.user.id,
      createdAccount: approval.createdAccount,
    };
  }
  @Post("registration-requests/:requestId/reject")
  async rejectRegistrationRequest(
    @Req() r: any,
    @Param("requestId") requestId: string,
  ) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const result = await this.db.participantRegistrationRequest.updateMany({
      where: {
        id: requestId,
        coordinatorId: r.user.sub,
        status: "PENDING",
      },
      data: {
        status: "REJECTED",
        reviewedAt: new Date(),
        name: null,
        email: null,
        cpf: null,
        phone: null,
        pixKey: null,
        pixKeyType: null,
        coordinatorNotificationError: null,
      },
    });
    if (!result.count)
      throw new NotFoundException("A solicitação não está mais pendente.");
    await this.db.auditLog.create({
      data: {
        actorId: r.user.sub,
        action: "PARTICIPANT_REGISTRATION_REJECTED",
        targetType: "PARTICIPANT_REGISTRATION_REQUEST",
        targetId: requestId,
      },
    });
    return { requestId, status: "REJECTED" };
  }
  @Post("registration-requests/:requestId/retry-notification")
  async retryRegistrationNotification(
    @Req() r: any,
    @Param("requestId") requestId: string,
  ) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const request =
      await this.db.participantRegistrationRequest.findFirst({
        where: {
          id: requestId,
          coordinatorId: r.user.sub,
          status: "PENDING",
        },
        include: {
          coordinator: { select: { name: true, email: true } },
        },
      });
    if (!request)
      throw new NotFoundException("Solicitação pendente não encontrada.");
    try {
      await sendEmail(
        request.coordinator.email,
        "Nova solicitação de cadastro de participante",
        `Olá, ${request.coordinator.name}.\n\n${request.name || "Um participante"} enviou os dados para cadastro na sua equipe. Acesse a plataforma para revisar e aprovar ou rejeitar a solicitação.\n\nO acesso ao sistema é reservado aos coordenadores, assistentes da coordenação e master.`,
      );
      await this.db.participantRegistrationRequest.update({
        where: { id: requestId },
        data: { coordinatorNotificationError: null },
      });
      return { sent: true };
    } catch (e: any) {
      await this.db.participantRegistrationRequest.update({
        where: { id: requestId },
        data: {
          coordinatorNotificationError: String(e?.message || e).slice(0, 500),
        },
      });
      return {
        sent: false,
        message:
          "Não foi possível enviar o aviso. A solicitação continua disponível na plataforma.",
      };
    }
  }
  @Post("registration-requests/:requestId/retry-credentials")
  async retryRegistrationCredentials(
    @Req() r: any,
    @Param("requestId") requestId: string,
  ) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const request =
      await this.db.participantRegistrationRequest.findFirst({
        where: {
          id: requestId,
          coordinatorId: r.user.sub,
          status: "APPROVED",
          createdAccount: true,
          participantId: { not: null },
        },
        include: {
          participant: { select: { id: true, name: true, email: true } },
        },
      });
    if (!request?.participant)
      throw new NotFoundException(
        "Não há credenciais pendentes de reenvio para esta solicitação.",
      );
    const assistant = await this.db.eventAssistant.findFirst({
      where: { userId: request.participant.id },
      select: { userId: true },
    });
    if (!assistant)
      throw new ForbiddenException(
        "Somente assistentes da coordenação podem receber credenciais de acesso",
      );
    const password = randomBytes(18).toString("base64url");
    try {
      await sendEmail(
        request.participant.email,
        "Acesso à Gestão de Concursos",
        `Olá, ${request.participant.name}.\n\nSeu login é ${request.participant.email} e sua nova senha provisória é ${password}. No próximo acesso, crie uma nova senha pessoal.`,
      );
      await this.db.user.update({
        where: { id: request.participant.id },
        data: {
          passwordHash: await bcrypt.hash(password, 12),
          mustChangePassword: true,
        },
      });
      await this.db.participantRegistrationRequest.update({
        where: { id: requestId },
        data: { credentialEmailError: null },
      });
      await this.db.auditLog.create({
        data: {
          actorId: r.user.sub,
          action: "PARTICIPANT_REGISTRATION_CREDENTIALS_RETRIED",
          targetType: "PARTICIPANT_REGISTRATION_REQUEST",
          targetId: requestId,
        },
      });
      return { sent: true };
    } catch (e: any) {
      await this.db.participantRegistrationRequest.update({
        where: { id: requestId },
        data: {
          credentialEmailError: String(e?.message || e).slice(0, 500),
        },
      });
      return {
        sent: false,
        message:
          "Não foi possível enviar a senha provisória. A senha atual continua válida; verifique o serviço de e-mail e tente novamente.",
      };
    }
  }
}
@Injectable()
class ParticipantRegistrationService {
  constructor(private db: Db) {}
  async acceptForCoordinator(
    coordinatorId: string,
    d: ParticipantFormSubmissionDto,
  ) {
    const coordinator = await this.db.user.findFirst({
      where: { id: coordinatorId, role: "COORDENADOR", active: true },
      select: { id: true, name: true, email: true },
    });
    if (!coordinator)
      throw new NotFoundException("O coordenador não está ativo.");
    const email = d.email.trim().toLowerCase();
    if (!isEmail(email))
      throw new BadRequestException("Informe um e-mail válido.");
    const name = d.name.trim();
    if (!name) throw new BadRequestException("Informe o nome completo.");
    const cpf = normalizeParticipantCpf(d.cpf);
    if (!cpf) throw new BadRequestException("Informe um CPF válido.");
    const phone = String(d.phone || "").replace(/\D/g, "");
    if (phone.length < 10 || phone.length > 13)
      throw new BadRequestException("Informe um WhatsApp válido.");
    const pix = participantPixDetails(d.pixKey, d.pixKeyType);
    const sourceResponseId = String(d.responseId || "").trim() || null;
    if (sourceResponseId && sourceResponseId.length > 255)
      throw new BadRequestException("Identificador de resposta inválido.");

    if (sourceResponseId) {
      const previous =
        await this.db.participantRegistrationRequest.findUnique({
          where: { sourceResponseId },
          select: { id: true, coordinatorId: true, status: true },
        });
      if (previous) {
        if (previous.coordinatorId !== coordinator.id)
          throw new ConflictException(
            "A resposta já foi associada a outro coordenador.",
          );
        return {
          accepted: true,
          duplicate: true,
          requestId: previous.id,
          status: previous.status,
        };
      }
    }

    const existing = await this.db.user.findUnique({ where: { email } });
    if (existing && existing.role !== "PARTICIPANTE")
      throw new ConflictException(
        "O e-mail informado pertence a uma conta de coordenador.",
      );
    if (existing?.cpf && existing.cpf !== cpf)
      throw new ConflictException(
        "O CPF enviado não corresponde à conta já existente.",
      );
    const duplicateCpf = await this.db.user.findUnique({ where: { cpf } });
    if (duplicateCpf && duplicateCpf.id !== existing?.id)
      throw new ConflictException("Este CPF já está cadastrado.");
    if (existing) {
      const rosterEntry = await this.db.coordinatorParticipant.findUnique({
        where: {
          coordinatorId_participantId: {
            coordinatorId: coordinator.id,
            participantId: existing.id,
          },
        },
        select: { participantId: true },
      });
      if (rosterEntry)
        throw new ConflictException(
          "Este participante já está cadastrado com o coordenador.",
        );
    }

    const pending =
      await this.db.participantRegistrationRequest.findFirst({
        where: {
          coordinatorId: coordinator.id,
          email,
          status: "PENDING",
        },
        select: { id: true },
      });
    if (pending)
      return {
        accepted: true,
        duplicate: true,
        requestId: pending.id,
        status: "PENDING",
      };

    const request = await this.db.participantRegistrationRequest.create({
      data: {
        coordinatorId: coordinator.id,
        sourceResponseId,
        name,
        email,
        cpf,
        phone,
        ...pix,
      },
    });
    let coordinatorNotified = true;
    try {
      await sendEmail(
        coordinator.email,
        "Nova solicitação de cadastro de participante",
        `Olá, ${coordinator.name}.\n\n${name} enviou os dados para cadastro na sua equipe. Acesse a plataforma para revisar e aprovar ou rejeitar a solicitação.\n\nO acesso ao sistema é reservado aos coordenadores, assistentes da coordenação e master.`,
      );
    } catch (e: any) {
      await this.db.participantRegistrationRequest.update({
        where: { id: request.id },
        data: {
          coordinatorNotificationError: String(e?.message || e).slice(0, 500),
        },
      });
      coordinatorNotified = false;
    }
    return {
      accepted: true,
      duplicate: false,
      requestId: request.id,
      status: request.status,
      coordinatorNotified,
    };
  }
}
@Controller("participants/google-form")
class ParticipantRegistrationWebhookController {
  constructor(
    private db: Db,
    private registrations: ParticipantRegistrationService,
  ) {}
  @Post("submissions")
  @UseGuards(ParticipantFormWebhookGuard)
  async submit(@Req() r: any, @Body() d: ParticipantFormSubmissionDto) {
    const coordinatorEmail = d.coordinatorEmail.trim().toLowerCase();
    const coordinator = await this.db.user.findFirst({
      where: {
        ...(r.participantFormCoordinatorId
          ? { id: r.participantFormCoordinatorId }
          : {}),
        email: coordinatorEmail,
        role: "COORDENADOR",
        active: true,
      },
      select: { id: true },
    });
    if (!coordinator)
      throw new NotFoundException(
        "Não foi encontrado um coordenador ativo com esse e-mail.",
      );
    return this.registrations.acceptForCoordinator(coordinator.id, d);
  }
}
async function googleApiJson(url: string, accessToken: string) {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const text = await response.text();
  let result: any = {};
  if (text) {
    try {
      result = JSON.parse(text);
    } catch {
      throw new Error("O Google retornou uma resposta inválida.");
    }
  }
  if (!response.ok)
    throw new Error(
      `Google Forms API (${response.status}): ${result.error?.message || "Não foi possível acessar o formulário."}`,
    );
  return result;
}
async function exchangeGoogleAuthorizationCode(code: string) {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID || "";
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET || "";
  const redirectUri = getGoogleOAuthRedirectUrl();
  if (!clientId || !clientSecret || !redirectUri)
    throw new ServiceUnavailableException(
      "A conexão Google não está configurada pelo administrador.",
    );
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const result: any = await response.json();
  if (!response.ok || !result.access_token)
    throw new Error(
      `O Google não concluiu a autorização: ${result.error_description || result.error || "tente novamente."}`,
    );
  return result;
}
@Controller("google-forms/oauth")
class GoogleFormsOAuthController {
  private readonly logger = new Logger(GoogleFormsOAuthController.name);
  constructor(
    private db: Db,
    private jwt: JwtService,
  ) {}
  @Get("callback")
  async callback(
    @Query("code") code: string,
    @Query("state") state: string,
    @Query("error") authorizationError: string,
    @Res() response: any,
  ) {
    let success = false;
    let message = "A conexão Google não foi concluída.";
    try {
      if (authorizationError)
        throw new Error("A autorização Google foi cancelada.");
      if (!code || !state)
        throw new BadRequestException("Resposta OAuth incompleta.");
      const statePayload = await this.jwt.verifyAsync(state);
      if (statePayload.purpose !== "GOOGLE_FORMS_CONNECT")
        throw new UnauthorizedException("Estado OAuth inválido.");
      const coordinator = await this.db.user.findFirst({
        where: {
          id: statePayload.sub,
          role: "COORDENADOR",
          active: true,
        },
        select: {
          id: true,
          participantRegistrationFormId: true,
          participantGoogleRefreshToken: true,
        },
      });
      if (!coordinator?.participantRegistrationFormId)
        throw new BadRequestException(
          "Salve o link de edição do formulário antes de conectar.",
        );
      const tokens = await exchangeGoogleAuthorizationCode(code);
      const refreshToken =
        String(tokens.refresh_token || "").trim() ||
        (coordinator.participantGoogleRefreshToken
          ? decryptGoogleRefreshToken(
              coordinator.participantGoogleRefreshToken,
            )
          : "");
      if (!refreshToken)
        throw new Error(
          "O Google não forneceu acesso offline. Remova o acesso do app na conta Google e tente conectar novamente.",
        );
      const form = await googleApiJson(
        `https://forms.googleapis.com/v1/forms/${encodeURIComponent(coordinator.participantRegistrationFormId)}`,
        String(tokens.access_token),
      );
      const questionMap = googleFormQuestionMap(form);
      await this.db.user.update({
        where: { id: coordinator.id },
        data: {
          participantGoogleRefreshToken:
            encryptGoogleRefreshToken(refreshToken),
          participantGoogleQuestionMap: questionMap,
          participantGoogleLastSyncAt: new Date(),
          participantGoogleSyncError: null,
        },
      });
      success = true;
      message = "Conta Google conectada. As respostas serão sincronizadas automaticamente.";
    } catch (error: any) {
      this.logger.error(
        `Falha ao conectar Google Forms: ${String(error?.message || error).slice(0, 500)}`,
      );
      message =
        String(error?.message || "").slice(0, 400) ||
        "Não foi possível conectar. Verifique as permissões e tente novamente.";
    }
    const origin = JSON.stringify(
      process.env.WEB_ORIGIN || "http://localhost:4200",
    ).replace(/</g, "\\u003c");
    const payload = JSON.stringify({
      type: "google-forms-oauth",
      success,
      message,
    }).replace(/</g, "\\u003c");
    response
      .status(success ? 200 : 400)
      .type("html")
      .send(
        `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Conexão Google</title><body><p>${success ? "Conta Google conectada. Esta janela será fechada." : "Não foi possível conectar a conta Google. Volte ao sistema para ver os detalhes."}</p><script>if (window.opener) window.opener.postMessage(${payload}, ${origin}); window.close();</script></body></html>`,
      );
  }
}
@Injectable()
class GoogleFormsSyncService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GoogleFormsSyncService.name);
  private timer: NodeJS.Timeout | null = null;
  private syncing = false;
  constructor(
    private db: Db,
    private registrations: ParticipantRegistrationService,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => {
      void this.syncConnectedForms();
    }, 60_000);
    this.timer.unref();
    void this.syncConnectedForms();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
  private async refreshAccessToken(encryptedRefreshToken: string) {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_OAUTH_CLIENT_ID || "",
        client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET || "",
        refresh_token: decryptGoogleRefreshToken(encryptedRefreshToken),
        grant_type: "refresh_token",
      }),
    });
    const result: any = await response.json();
    if (!response.ok || !result.access_token)
      throw new Error(
        `A renovação do acesso Google falhou: ${result.error_description || result.error || "reconecte a conta."}`,
      );
    return String(result.access_token);
  }
  private async syncCoordinator(coordinator: any) {
    const questionMap = coordinator.participantGoogleQuestionMap as
      | Record<string, string>
      | null;
    if (!questionMap || !coordinator.participantGoogleLastSyncAt)
      throw new Error("Reconecte a conta Google para atualizar a configuração.");
    const accessToken = await this.refreshAccessToken(
      coordinator.participantGoogleRefreshToken,
    );
    const syncStartedAt = new Date();
    const cursor = new Date(
      coordinator.participantGoogleLastSyncAt.getTime() - 60_000,
    ).toISOString();
    let pageToken = "";
    let responseSyncError: string | null = null;
    do {
      const url = new URL(
        `https://forms.googleapis.com/v1/forms/${encodeURIComponent(coordinator.participantRegistrationFormId)}/responses`,
      );
      url.searchParams.set("filter", `timestamp >= ${cursor}`);
      url.searchParams.set("pageSize", "500");
      if (pageToken) url.searchParams.set("pageToken", pageToken);
      const page = await googleApiJson(url.toString(), accessToken);
      for (const response of page.responses || []) {
        try {
          if (!response.responseId)
            throw new Error(
              "Uma resposta do formulário não possui identificador.",
            );
          const answers: Record<string, string> = {};
          for (const [questionId, answer] of Object.entries(
            response.answers || {},
          )) {
            const title = questionMap[questionId];
            const values = (answer as any).textAnswers?.answers || [];
            if (title)
              answers[title] = values
                .map((item: any) => String(item.value || "").trim())
                .filter(Boolean)
                .join(", ");
          }
          await this.registrations.acceptForCoordinator(coordinator.id, {
            coordinatorEmail: coordinator.email,
            name: answers["Nome completo"] || "",
            email: answers["E-mail"] || "",
            cpf: answers["CPF"] || "",
            phone: answers["WhatsApp"] || "",
            pixKey: answers["Chave PIX"] || "",
            pixKeyType: normalizeGoogleFormPixType(
              answers["Tipo de chave"],
            ),
            responseId: `${coordinator.participantRegistrationFormId}:${response.responseId}`,
          });
        } catch (error: any) {
          responseSyncError ||= String(error?.message || error).slice(0, 500);
        }
      }
      pageToken = String(page.nextPageToken || "");
    } while (pageToken);
    await this.db.user.update({
      where: { id: coordinator.id },
      data: {
        ...(responseSyncError
          ? { participantGoogleSyncError: responseSyncError }
          : {
              participantGoogleLastSyncAt: syncStartedAt,
              participantGoogleSyncError: null,
            }),
      },
    });
  }
  async syncConnectedForms() {
    if (this.syncing) return;
    this.syncing = true;
    try {
      const coordinators = await this.db.user.findMany({
        where: {
          role: "COORDENADOR",
          active: true,
          participantGoogleRefreshToken: { not: null },
          participantRegistrationFormId: { not: null },
        },
        select: {
          id: true,
          email: true,
          participantRegistrationFormId: true,
          participantGoogleRefreshToken: true,
          participantGoogleQuestionMap: true,
          participantGoogleLastSyncAt: true,
        },
      });
      for (const coordinator of coordinators) {
        try {
          await this.syncCoordinator(coordinator);
        } catch (error: any) {
          const message = String(error?.message || error).slice(0, 500);
          await this.db.user.update({
            where: { id: coordinator.id },
            data: { participantGoogleSyncError: message },
          });
          this.logger.error(
            `Falha na sincronização do coordenador ${coordinator.id}: ${message}`,
          );
        }
      }
    } catch (error: any) {
      this.logger.error(
        `Falha ao consultar formulários conectados: ${String(error?.message || error).slice(0, 500)}`,
      );
    } finally {
      this.syncing = false;
    }
  }
}
@Controller("functions")
@UseGuards(AuthGuard)
class CoordinatorFunctionsController {
  constructor(private db: Db) {}
  @Get() async list(@Req() r: any) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    return getCoordinatorFunctions(this.db, r.user.sub);
  }
  @Post() async create(@Req() r: any, @Body() b: any) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const name = String(b.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome da função.");
    if (!isCoordinatorFunctionSpaceType(b.spaceType))
      throw new BadRequestException(
        "Selecione um tipo de ambiente ou escopo válido.",
      );
    const duplicate = await this.db.coordinatorFunction.findFirst({
      where: {
        coordinatorId: r.user.sub,
        name: { equals: name, mode: "insensitive" },
      },
    });
    if (duplicate)
      throw new ConflictException("Esta função já existe no catálogo.");
    return this.db.coordinatorFunction.create({
      data: { coordinatorId: r.user.sub, name, spaceType: b.spaceType },
    });
  }
  @Put(":functionId") async update(
    @Req() r: any,
    @Param("functionId") functionId: string,
    @Body() b: any,
  ) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const fn = await this.db.coordinatorFunction.findFirst({
      where: { id: functionId, coordinatorId: r.user.sub },
    });
    if (!fn) throw new NotFoundException("Função não encontrada no catálogo.");
    const name =
      b.name === undefined ? fn.name : String(b.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome da função.");
    const duplicate = await this.db.coordinatorFunction.findFirst({
      where: {
        coordinatorId: r.user.sub,
        id: { not: functionId },
        name: { equals: name, mode: "insensitive" },
      },
    });
    if (duplicate)
      throw new ConflictException("Esta função já existe no catálogo.");
    if (
      b.spaceType !== undefined &&
      !isCoordinatorFunctionSpaceType(b.spaceType)
    )
      throw new BadRequestException(
        "Selecione um tipo de ambiente ou escopo válido.",
      );
    if (
      isCoordinatorFunctionSpaceType(b.spaceType) &&
      b.spaceType !== fn.spaceType
    ) {
      const eventFunctions = await this.db.jobFunction.findMany({
        where: { coordinatorFunctionId: functionId },
        select: { id: true },
      });
      const functionIds = eventFunctions.map((entry) => entry.id);
      const assigned =
        functionIds.length === 0
          ? null
          : b.spaceType === "ANDAR"
            ? await this.db.assignment.findFirst({
                where: { functionId: { in: functionIds } },
                select: { id: true },
              })
            : await this.db.assignment.findFirst({
                where: {
                  functionId: { in: functionIds },
                  space: { type: { not: b.spaceType } },
                },
                select: { id: true },
              });
      if (assigned)
        throw new BadRequestException(
          "Não é possível alterar o tipo enquanto houver membros alocados em ambientes incompatíveis.",
        );
    }
    const active = typeof b.active === "boolean" ? b.active : undefined;
    return this.db.$transaction(async (tx) => {
      const updated = await tx.coordinatorFunction.update({
        where: { id: functionId },
        data: {
          name,
          spaceType: isCoordinatorFunctionSpaceType(b.spaceType)
            ? b.spaceType
            : undefined,
          active,
        },
      });
      if (active !== undefined)
        await synchronizeCoordinatorFunctionEvents(tx, functionId, active);
      return updated;
    });
  }
  @Delete(":functionId") async remove(
    @Req() r: any,
    @Param("functionId") functionId: string,
  ) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    return this.db.$transaction(async (tx) => {
      const result = await tx.coordinatorFunction.updateMany({
        where: { id: functionId, coordinatorId: r.user.sub },
        data: { active: false },
      });
      if (!result.count)
        throw new NotFoundException("Função não encontrada no catálogo.");
      await synchronizeCoordinatorFunctionEvents(tx, functionId, false);
      return { id: functionId, active: false };
    });
  }
}
@Controller("dashboard")
@UseGuards(AuthGuard)
class DashboardController {
  constructor(private db: Db) {}
  @Get("absences") async absences(@Req() r: any) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const rows = await this.db.participation.findMany({
      where: { attendance: "FALTOU", event: { coordinatorId: r.user.sub } },
      include: {
        user: { select: { name: true } },
        event: { select: { id: true, name: true, date: true } },
        assignments: {
          include: {
            function: true,
            space: {
              include: {
                sector: true,
                floor: { include: { venue: true, building: true } },
              },
            },
          },
        },
      },
      orderBy: { event: { date: "desc" } },
    });
    return rows.map((p: any) => ({
      eventId: p.event.id,
      event: p.event.name,
      date: p.event.date,
      participant: p.user.name,
      assignments: p.assignments.map((a: any) => ({
        function: a.function.name,
        arrivalTime: a.arrivalTime,
        space: `${a.space.floor.venue.name} · ${a.space.floor.building?.name || "Prédio A"} · ${a.space.floor.name} · ${a.space.sector?.name || "Área geral"} · ${a.space.name}`,
      })),
    }));
  }
  @Get("me") async me(@Req() r: any) {
    if (r.user.role === "MASTER")
      throw new ForbiddenException(
        "O perfil master não tem acesso aos dados dos eventos",
      );
    const ps = await this.db.participation.findMany({
      where: { userId: r.user.sub },
      include: {
        event: true,
        assignments: {
          include: {
            space: {
              include: {
                sector: true,
                floor: { include: { venue: true, building: true } },
              },
            },
            function: true,
          },
        },
      },
    });
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const today = `${parts.find((p) => p.type === "year")?.value}-${parts.find((p) => p.type === "month")?.value}-${parts.find((p) => p.type === "day")?.value}`;
    const day = (date: Date | null) => date?.toISOString().slice(0, 10);
    const events = ps
      .map((p) => ({
        id: p.eventId,
        name: p.event.name,
        date: p.event.date,
        attendance: p.attendance,
        assignments: p.assignments.map((a) => ({
          function: a.function.name,
          arrivalTime: a.arrivalTime,
          space: {
            name: a.space.name,
            type: a.space.type,
            floor: a.space.floor.name,
            venue: a.space.floor.venue.name,
            sector: a.space.sector?.name || "Área geral",
            building: a.space.floor.building?.name || "Prédio A",
          },
        })),
      }))
      .sort((a, b) => {
        if (!a.date) return 1;
        if (!b.date) return -1;
        return b.date.getTime() - a.date.getTime();
      });
    return {
      realizados: ps.filter(
        (p) =>
          p.event.date &&
          day(p.event.date)! < today &&
          p.attendance === "PRESENTE",
      ).length,
      futuros: ps.filter((p) => p.event.date && day(p.event.date)! > today)
        .length,
      faltas: ps.filter(
        (p) =>
          p.event.date &&
          day(p.event.date)! < today &&
          p.attendance === "FALTOU",
      ).length,
      events,
    };
  }
}
@Controller("users/me")
@UseGuards(AuthGuard)
class ProfileController {
  constructor(
    private db: Db,
    private jwt: JwtService,
  ) {}
  @Get() async read(@Req() r: any) {
    const select: any = {
      id: true,
      name: true,
      email: true,
      role: true,
      deletionRequestedAt: true,
    };
    if (r.user.role !== "MASTER")
      Object.assign(select, { phone: true, pixKey: true, pixKeyType: true });
    if (r.user.role === "COORDENADOR")
      Object.assign(select, {
        participantRegistrationFormUrl: true,
        participantRegistrationSheetUrl: true,
        participantRegistrationFormEditUrl: true,
        participantRegistrationFormId: true,
        participantGoogleRefreshToken: true,
        participantGoogleLastSyncAt: true,
        participantGoogleSyncError: true,
      });
    const profile = await this.db.user.findUniqueOrThrow({
      where: { id: r.user.sub },
      select,
    });
    if (r.user.role === "COORDENADOR") {
      const googleFormsConnected = Boolean(
        profile.participantGoogleRefreshToken,
      );
      delete profile.participantGoogleRefreshToken;
      return {
        ...profile,
        googleFormsConnected,
        googleFormsOAuthAvailable: Boolean(
          process.env.GOOGLE_OAUTH_CLIENT_ID &&
            process.env.GOOGLE_OAUTH_CLIENT_SECRET &&
            getGoogleOAuthRedirectUrl(),
        ),
      };
    }
    return profile;
  }
  @Get("rpa-template")
  async readRpaTemplate(@Req() r: any) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const profile = await this.db.user.findUniqueOrThrow({
      where: { id: r.user.sub },
      select: { rpaTemplate: true },
    });
    return { rpaTemplate: profile.rpaTemplate };
  }
  @Put("rpa-template")
  async updateRpaTemplate(@Req() r: any, @Body() d: RpaTemplateDto) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const rpaTemplate = {
      title: d.title.trim(),
      firstStatement: d.firstStatement.trim(),
      firstSignature: d.firstSignature.trim(),
      secondStatement: d.secondStatement.trim(),
      secondSignature: d.secondSignature.trim(),
    };
    if (!rpaTemplate.title)
      throw new BadRequestException("Informe um título para o modelo de RPA.");
    if (
      !rpaTemplate.firstStatement ||
      !rpaTemplate.firstSignature ||
      !rpaTemplate.secondStatement ||
      !rpaTemplate.secondSignature
    )
      throw new BadRequestException(
        "Informe os dois parágrafos e as respectivas assinaturas do RPA.",
      );
    const profile = await this.db.user.update({
      where: { id: r.user.sub },
      data: { rpaTemplate },
      select: { rpaTemplate: true },
    });
    return { rpaTemplate: profile.rpaTemplate };
  }
  @Patch() async update(@Req() r: any, @Body() d: ProfileDto) {
    if (
      r.user.role === "MASTER" &&
      (d.pixKey !== undefined || d.pixKeyType !== undefined)
    )
      throw new ForbiddenException("O perfil master não utiliza chave Pix");
    const pixKey = String(d.pixKey || "").trim();
    const type = String(d.pixKeyType || "").toUpperCase();
    if (pixKey) {
      const digits = pixKey.replace(/\D/g, "");
      const valid =
        type === "EMAIL"
          ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pixKey)
          : type === "CPF"
            ? digits.length === 11
            : type === "CNPJ"
              ? digits.length === 14
              : type === "TELEFONE"
                ? digits.length >= 10 && digits.length <= 13
                : type === "ALEATORIA"
                  ? /^[a-f0-9-]{32,36}$/i.test(pixKey)
                  : false;
      if (!valid)
        throw new BadRequestException(
          "Chave Pix inválida para o tipo selecionado",
        );
    } else if (type)
      throw new BadRequestException(
        "Informe a chave Pix ou remova o tipo selecionado",
      );
    let recoveryDestinationChanged = false;
    if (r.user.role === "COORDENADOR") {
      const account = await this.db.user.findUniqueOrThrow({
        where: { id: r.user.sub },
        select: { phone: true, whatsappSenderPhone: true },
      });
      const recipient = whatsappRecipient(d.phone ?? null);
      if (account.whatsappSenderPhone && recipient === account.whatsappSenderPhone)
        throw new BadRequestException("O WhatsApp pessoal precisa ser diferente do número de envio.");
      recoveryDestinationChanged = recipient !== whatsappRecipient(account.phone);
    }
    return this.db.user.update({
      where: { id: r.user.sub },
      data: {
        name: d.name.trim(),
        phone: String(d.phone || "").replace(/\D/g, "") || null,
        pixKey: pixKey || null,
        pixKeyType: pixKey ? type : null,
        ...(recoveryDestinationChanged ? { coordinatorRecoveryHash: null, coordinatorRecoveryExpiresAt: null } : {}),
      },
      select:
        r.user.role === "MASTER"
          ? {
              id: true,
              name: true,
              email: true,
              role: true,
              deletionRequestedAt: true,
            }
          : {
              id: true,
              name: true,
              email: true,
              phone: true,
              pixKey: true,
              pixKeyType: true,
              role: true,
              deletionRequestedAt: true,
            },
    });
  }
  @Put("participant-registration-links")
  async updateParticipantRegistrationLinks(
    @Req() r: any,
    @Body() d: ParticipantRegistrationLinksDto,
  ) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const formDetails = getGoogleFormEditDetails(
      d.participantRegistrationFormEditUrl,
    );
    const previous = await this.db.user.findUniqueOrThrow({
      where: { id: r.user.sub },
      select: {
        participantRegistrationFormId: true,
        participantGoogleRefreshToken: true,
      },
    });
    const formChanged =
      previous.participantRegistrationFormId !== formDetails.id;
    const links = await this.db.user.update({
      where: { id: r.user.sub },
      data: {
        participantRegistrationFormUrl: validateGoogleResourceUrl(
          d.participantRegistrationFormUrl,
          "form",
        ),
        participantRegistrationSheetUrl: validateGoogleResourceUrl(
          d.participantRegistrationSheetUrl,
          "sheet",
        ),
        participantRegistrationFormEditUrl: formDetails.url,
        participantRegistrationFormId: formDetails.id,
        ...(formChanged
          ? {
              participantGoogleRefreshToken: null,
              participantGoogleLastSyncAt: null,
              participantGoogleSyncError: null,
            }
          : {}),
      },
      select: {
        participantRegistrationFormUrl: true,
        participantRegistrationSheetUrl: true,
        participantRegistrationFormEditUrl: true,
      },
    });
    return {
      ...links,
      googleFormsConnected: formChanged
        ? false
        : Boolean(previous.participantGoogleRefreshToken),
    };
  }
  @Post("google-forms/connect")
  async connectGoogleForms(@Req() r: any) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID || "";
    const redirectUrl = getGoogleOAuthRedirectUrl();
    if (!clientId || !process.env.GOOGLE_OAUTH_CLIENT_SECRET || !redirectUrl)
      throw new ServiceUnavailableException(
        "A conexão Google ainda não foi configurada pelo administrador.",
      );
    const coordinator = await this.db.user.findUniqueOrThrow({
      where: { id: r.user.sub },
      select: { participantRegistrationFormId: true },
    });
    if (!coordinator.participantRegistrationFormId)
      throw new BadRequestException(
        "Salve primeiro o link de edição do Google Forms no perfil.",
      );
    const state = await this.jwt.signAsync(
      { sub: r.user.sub, purpose: "GOOGLE_FORMS_CONNECT" },
      { expiresIn: "10m" },
    );
    const authorizationUrl = new URL(
      "https://accounts.google.com/o/oauth2/v2/auth",
    );
    authorizationUrl.search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUrl,
      response_type: "code",
      scope: [
        "openid",
        "email",
        "https://www.googleapis.com/auth/forms.body.readonly",
        "https://www.googleapis.com/auth/forms.responses.readonly",
      ].join(" "),
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "true",
      state,
    }).toString();
    return { authorizationUrl: authorizationUrl.toString() };
  }
}
@Controller("privacy")
@UseGuards(AuthGuard)
class PrivacyController {
  constructor(private db: Db) {}
  @Get("subscription") async subscription(@Req() r: any) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const u = await this.db.user.findUniqueOrThrow({
      where: { id: r.user.sub },
      select: {
        monthlyFee: true,
        subscriptionPaidUntil: true,
        vipAccess: true,
        vipGrantedAt: true,
      },
    });
    const invoices = await this.db.subscriptionInvoice.findMany({
      where: { coordinatorId: r.user.sub },
      orderBy: { periodStart: "desc" },
    });
    return {
      monthlyFee: u.monthlyFee,
      paidUntil: u.subscriptionPaidUntil,
      vipAccess: u.vipAccess,
      vipGrantedAt: u.vipGrantedAt,
      invoices,
    };
  }
  @Post("deletion-request") async requestDeletion(@Req() r: any) {
    if (!["COORDENADOR", "PARTICIPANTE"].includes(r.user.role))
      throw new ForbiddenException();
    const updated = await this.db.user.update({
      where: { id: r.user.sub },
      data: { deletionRequestedAt: new Date() },
    });
    await this.db.auditLog.create({
      data: {
        actorId: r.user.sub,
        action: `${r.user.role}_DELETION_REQUESTED`,
        targetType: "USER",
        targetId: r.user.sub,
      },
    });
    return { requestedAt: updated.deletionRequestedAt };
  }
  @Delete("participants/:userId") async deleteParticipant(
    @Req() r: any,
    @Param("userId") userId: string,
  ) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const events = await this.db.event.findMany({
      where: { coordinatorId: r.user.sub },
      select: { id: true },
    });
    const eventIds = events.map((e) => e.id);
    const participant = await this.db.user.findFirst({
      where: {
        id: userId,
        role: "PARTICIPANTE",
        deletionRequestedAt: { not: null },
      },
    });
    if (!participant)
      throw new BadRequestException(
        "O participante precisa solicitar a exclusão dos dados antes",
      );
    const participation = await this.db.participation.findFirst({
      where: { userId, eventId: { in: eventIds } },
    });
    const rosterEntry = await this.db.coordinatorParticipant.findUnique({
      where: {
        coordinatorId_participantId: {
          coordinatorId: r.user.sub,
          participantId: userId,
        },
      },
    });
    if (!participation && !rosterEntry)
      throw new NotFoundException(
        "Participante não encontrado na sua lista ou nos seus eventos",
      );
    await this.db.auditLog.create({
      data: {
        actorId: r.user.sub,
        action: "PARTICIPANT_DATA_DELETION",
        targetType: "USER",
        targetId: userId,
        details: { scope: "coordinator-events" },
      },
    });
    await this.db.$transaction(async (tx) => {
      await tx.notificationDelivery.deleteMany({
        where: { userId, eventId: { in: eventIds } },
      });
      await tx.participation.deleteMany({
        where: { userId, eventId: { in: eventIds } },
      });
      await tx.coordinatorParticipant.deleteMany({
        where: { coordinatorId: r.user.sub, participantId: userId },
      });
      if (
        (await tx.participation.count({ where: { userId } })) === 0 &&
        (await tx.coordinatorParticipant.count({
          where: { participantId: userId },
        })) === 0
      ) {
        await tx.notificationDelivery.deleteMany({ where: { userId } });
        await tx.auditLog.updateMany({
          where: { OR: [{ actorId: userId }, { targetId: userId }] },
          data: { actorId: null, targetId: null },
        });
        await tx.user.delete({ where: { id: userId } });
      }
    });
    return { deleted: true };
  }
}

@Controller("master")
@UseGuards(AuthGuard)
class MasterController {
  constructor(
    private db: Db,
    private jwt: JwtService,
  ) {}
  private ensure(user: any) {
    if (user.role !== "MASTER")
      throw new ForbiddenException("Acesso exclusivo ao perfil master");
  }
  @Get("board-members")
  listBoardMembers(@Req() r: any) {
    this.ensure(r.user);
    return this.db.user.findMany({
      where: { role: "RESPONSAVEL_BANCA" },
      select: boardAccountFields,
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
  }

  @Post("board-members")
  async createBoardMember(@Req() r: any, @Body() body: CreateBoardAccountDto) {
    this.ensure(r.user);
    try {
      const { id, name, email, phone } = await createBoardAccount(this.db, body.email.trim().toLowerCase(), body);
      return { id, name, email, phone };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        throw new ConflictException("Este e-mail já está cadastrado.");
      throw error;
    }
  }

  @Patch("credentials") async updateMasterCredentials(
    @Req() r: any,
    @Body() d: MasterCredentialUpdateDto,
  ) {
    this.ensure(r.user);
    const master = await this.db.user.findUniqueOrThrow({
      where: { id: r.user.sub },
    });
    if (!(await bcrypt.compare(d.currentPassword, master.passwordHash)))
      throw new UnauthorizedException("A senha atual está incorreta");
    const name = d.name === undefined ? master.name : d.name.trim();
    const email =
      d.email === undefined ? master.email : d.email.trim().toLowerCase();
    if (name.length < 2) throw new BadRequestException("Informe seu nome");
    const nameChanged = name !== master.name;
    const emailChanged = email !== master.email;
    const passwordChanged = !!d.password;
    if (!nameChanged && !emailChanged && !passwordChanged)
      throw new BadRequestException("Informe ao menos uma alteração");
    if (
      passwordChanged &&
      (await bcrypt.compare(d.password!, master.passwordHash))
    )
      throw new BadRequestException(
        "A nova senha deve ser diferente da senha atual",
      );
    if (emailChanged && (await this.db.user.findUnique({ where: { email } })))
      throw new ConflictException(
        "Este e-mail já está sendo usado por outra conta",
      );
    const data: any = { name, email };
    if (passwordChanged) data.passwordHash = await bcrypt.hash(d.password!, 12);
    const updated = await this.db.user.update({
      where: { id: master.id },
      data,
    });
    await this.db.auditLog.create({
      data: {
        actorId: master.id,
        action: "MASTER_CREDENTIALS_CHANGED",
        targetType: "USER",
        targetId: master.id,
        details: { nameChanged, emailChanged, passwordChanged },
      },
    });
    return {
      accessToken: await this.jwt.signAsync({
        sub: updated.id,
        role: updated.role,
        mustChangePassword: false,
      }),
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        mustChangePassword: false,
      },
    };
  }
  @Post("coordinators") async createCoordinator(
    @Req() r: any,
    @Body() d: CreateCoordinatorDto,
  ) {
    this.ensure(r.user);
    const email = d.email.trim().toLowerCase();
    const name = d.name.trim();
    const recipient = whatsappRecipient(d.phone);
    if (!recipient) throw new BadRequestException("Informe um WhatsApp válido com DDD ou código do país.");
    const fee = Number(d.monthlyFee);
    if (name.length < 2)
      throw new BadRequestException("Informe o nome completo do coordenador");
    if (
      !Number.isFinite(fee) ||
      fee < 0 ||
      fee > 99999999.99 ||
      Math.abs(fee * 100 - Math.round(fee * 100)) > 1e-7
    )
      throw new BadRequestException(
        "Informe uma mensalidade válida com até duas casas decimais; use 0 para conceder o plano VIP",
      );
    const vipAccess = fee === 0;
    const initialPasswordHash = await bcrypt.hash(randomBytes(32).toString("base64url"), 12);
    let coordinator: any;
    try {
      coordinator = await this.db.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email,
            name,
            phone: `+${recipient}`,
            passwordHash: initialPasswordHash,
            role: "COORDENADOR",
            mustChangePassword: true,
            monthlyFee: vipAccess ? null : fee,
            vipAccess,
            vipGrantedAt: vipAccess ? new Date() : null,
          },
        });
        if (!vipAccess) {
          const start = new Date();
          start.setUTCDate(1);
          start.setUTCHours(0, 0, 0, 0);
          const end = new Date(start);
          end.setUTCMonth(end.getUTCMonth() + 1);
          await tx.subscriptionInvoice.create({
            data: {
              coordinatorId: user.id,
              periodStart: start,
              periodEnd: end,
              amount: fee,
              note: "Cobrança inicial",
            },
          });
        }
        return user;
      });
    } catch (e: any) {
      if (e?.code === "P2002")
        throw new ConflictException("Este e-mail já está cadastrado");
      throw e;
    }
    await this.db.auditLog.create({
      data: {
        actorId: r.user.sub,
        action: "COORDINATOR_CREATED",
        targetType: "USER",
        targetId: coordinator.id,
        details: { vipAccess, monthlyFee: vipAccess ? null : fee },
      },
    });
    return {
      coordinator: {
        id: coordinator.id,
        name: coordinator.name,
        email: coordinator.email,
        phone: coordinator.phone,
        active: coordinator.active,
        monthlyFee: coordinator.monthlyFee,
        vipAccess: coordinator.vipAccess,
        vipGrantedAt: coordinator.vipGrantedAt,
        createdAt: coordinator.createdAt,
      },
    };
  }
  @Get("coordinators") async coordinators(@Req() r: any) {
    this.ensure(r.user);
    return this.db.user.findMany({
      where: { role: "COORDENADOR" },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        active: true,
        monthlyFee: true,
        subscriptionPaidUntil: true,
        vipAccess: true,
        vipGrantedAt: true,
        deletionRequestedAt: true,
        createdAt: true,
        subscriptionInvoices: { orderBy: { periodStart: "desc" }, take: 12 },
      },
      orderBy: { createdAt: "desc" },
    });
  }
  @Patch("coordinators/:id") async updateCoordinator(
    @Req() r: any,
    @Param("id") id: string,
    @Body() b: UpdateCoordinatorDto,
  ) {
    this.ensure(r.user);
    const target = await this.db.user.findFirst({
      where: { id, role: "COORDENADOR" },
    });
    if (!target) throw new NotFoundException("Coordenador não encontrado");
    const data: Prisma.UserUpdateInput = {};
    if (typeof b.name === "string") {
      const name = b.name.trim();
      if (name.length < 2) throw new BadRequestException("Informe o nome completo do coordenador.");
      data.name = name;
    }
    const email = b.email?.trim().toLowerCase();
    const emailChanged = !!email && email !== target.email;
    if (emailChanged) {
      data.email = email;
      data.passwordSessionVersion = randomBytes(16).toString("hex");
    }

    let phoneChanged = false;
    if (typeof b.phone === "string") {
      const recipient = whatsappRecipient(b.phone);
      if (!recipient) throw new BadRequestException("Informe um WhatsApp válido com DDD ou código do país.");
      if (recipient === target.whatsappSenderPhone)
        throw new BadRequestException("O WhatsApp pessoal precisa ser diferente do número de envio.");
      phoneChanged = recipient !== whatsappRecipient(target.phone);
      data.phone = `+${recipient}`;
    }
    if (emailChanged || phoneChanged) {
      data.coordinatorRecoveryHash = null;
      data.coordinatorRecoveryExpiresAt = null;
    }

    if (typeof b.active === "boolean") data.active = b.active;
    if (b.monthlyFee !== undefined) {
      const fee = Number(b.monthlyFee);
      if (!Number.isFinite(fee) || fee <= 0)
        throw new BadRequestException(
          "A mensalidade deve ser maior que zero; use o VIP para conceder acesso gratuito",
        );
      data.monthlyFee = fee;
    }
    if (typeof b.vipAccess === "boolean") {
      data.vipAccess = b.vipAccess;
      data.vipGrantedAt = b.vipAccess
        ? target.vipGrantedAt || new Date()
        : null;
    }
    let updated;
    try {
      updated = await this.db.user.update({
        where: { id },
        data,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          active: true,
          monthlyFee: true,
          subscriptionPaidUntil: true,
          vipAccess: true,
          vipGrantedAt: true,
          deletionRequestedAt: true,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        throw new ConflictException("Este e-mail já está cadastrado.");
      throw error;
    }
    await this.db.auditLog.create({
      data: {
        actorId: r.user.sub,
        action: "COORDINATOR_UPDATED",
        targetType: "USER",
        targetId: id,
        details: {
          active: b.active,
          monthlyFee: b.monthlyFee,
          vipAccess: b.vipAccess,
          emailChanged,
          phoneChanged,
        },
      },
    });
    return updated;
  }
  @Post("coordinators/:id/invoices/:invoiceId/paid") async markInvoicePaid(
    @Req() r: any,
    @Param("id") id: string,
    @Param("invoiceId") invoiceId: string,
    @Body() b: any,
  ) {
    this.ensure(r.user);
    const invoice = await this.db.subscriptionInvoice.findFirst({
      where: { id: invoiceId, coordinatorId: id },
    });
    if (!invoice) throw new NotFoundException("Cobrança não encontrada");
    const paidAt =
      b.paid === false ? null : b.paidAt ? new Date(b.paidAt) : new Date();
    if (paidAt && Number.isNaN(paidAt.getTime()))
      throw new BadRequestException("Data de pagamento inválida");
    const updated = await this.db.subscriptionInvoice.update({
      where: { id: invoice.id },
      data: { paidAt, note: String(b.note || "").trim() || null },
    });
    const lastPaid = await this.db.subscriptionInvoice.findFirst({
      where: { coordinatorId: id, paidAt: { not: null } },
      orderBy: { periodEnd: "desc" },
    });
    await this.db.user.update({
      where: { id },
      data: { subscriptionPaidUntil: lastPaid?.periodEnd || null },
    });
    await this.db.auditLog.create({
      data: {
        actorId: r.user.sub,
        action: paidAt
          ? "SUBSCRIPTION_INVOICE_PAID"
          : "SUBSCRIPTION_PAYMENT_REVERTED",
        targetType: "SUBSCRIPTION_INVOICE",
        targetId: invoice.id,
      },
    });
    return updated;
  }
  @Post("coordinators/:id/invoices") async createInvoice(
    @Req() r: any,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    this.ensure(r.user);
    const coordinator = await this.db.user.findFirst({
      where: { id, role: "COORDENADOR" },
    });
    if (!coordinator) throw new NotFoundException("Coordenador não encontrado");
    if (coordinator.vipAccess)
      throw new BadRequestException(
        "Coordenador com plano VIP não recebe cobrança mensal",
      );
    const start = new Date(String(b.periodStart || ""));
    if (Number.isNaN(start.getTime()))
      throw new BadRequestException(
        "Informe o primeiro dia do mês de referência",
      );
    start.setUTCDate(1);
    start.setUTCHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setUTCMonth(end.getUTCMonth() + 1);
    const amount = Number(b.amount ?? coordinator.monthlyFee);
    if (!Number.isFinite(amount) || amount <= 0)
      throw new BadRequestException(
        "O valor da cobrança deve ser maior que zero",
      );
    const invoice = await this.db.subscriptionInvoice.upsert({
      where: {
        coordinatorId_periodStart: { coordinatorId: id, periodStart: start },
      },
      create: {
        coordinatorId: id,
        periodStart: start,
        periodEnd: end,
        amount,
        note: String(b.note || "").trim() || null,
      },
      update: { amount, note: String(b.note || "").trim() || null },
    });
    await this.db.auditLog.create({
      data: {
        actorId: r.user.sub,
        action: "SUBSCRIPTION_INVOICE_CREATED",
        targetType: "SUBSCRIPTION_INVOICE",
        targetId: invoice.id,
        details: { amount },
      },
    });
    return invoice;
  }
  @Delete("coordinators/:id") async deleteCoordinator(
    @Req() r: any,
    @Param("id") id: string,
  ) {
    this.ensure(r.user);
    const target = await this.db.user.findFirst({
      where: { id, role: "COORDENADOR" },
    });
    if (!target) throw new NotFoundException("Coordenador não encontrado");
    if (!target.deletionRequestedAt)
      throw new BadRequestException(
        "O coordenador ainda não solicitou a exclusão dos dados",
      );
    await this.db.auditLog.create({
      data: {
        actorId: r.user.sub,
        action: "COORDINATOR_DATA_DELETED",
        targetType: "USER",
        targetId: id,
        details: {
          requestedAt: target.deletionRequestedAt?.toISOString() || null,
        },
      },
    });
    const events = await this.db.event.findMany({
      where: { coordinatorId: id },
      select: { id: true },
    });
    const eventIds = events.map((e) => e.id);
    await this.db.$transaction(async (tx) => {
      await tx.assignment.deleteMany({
        where: {
          OR: [
            { function: { eventId: { in: eventIds } } },
            { participation: { eventId: { in: eventIds } } },
          ],
        },
      });
      await tx.notificationDelivery.deleteMany({
        where: { eventId: { in: eventIds } },
      });
      await tx.notificationDelivery.deleteMany({ where: { userId: id } });
      await tx.event.deleteMany({ where: { coordinatorId: id } });
      await tx.auditLog.updateMany({
        where: { OR: [{ actorId: id }, { targetId: id }] },
        data: { actorId: null, targetId: null },
      });
      await tx.user.delete({ where: { id } });
    });
    return { deleted: true };
  }
  @Get("logs") async logs(@Req() r: any) {
    this.ensure(r.user);
    return this.db.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 500,
    });
  }
}

@Injectable()
class AuditInterceptor {
  constructor(private db: Db) {}
  intercept(context: any, next: any) {
    const req = context.switchToHttp().getRequest();
    return next.handle().pipe(
      tap({
        next: () => {
          if (!String(req.originalUrl || "").includes("/auth/"))
            void this.db.auditLog
              .create({
                data: {
                  actorId: req.user?.sub || null,
                  action: `${req.method} ${String(req.baseUrl || "")}${String(req.route?.path || "/unmatched")}`,
                  targetType: "HTTP_REQUEST",
                  details: { status: req.res?.statusCode || 200 },
                },
              })
              .catch(() => undefined);
        },
      }),
    );
  }
}
@Module({
  imports: [
    JwtModule.register({ secret: jwtSecret, signOptions: { expiresIn: "8h" } }),
  ],
  controllers: [
    AuthController,
    EventsController,
    EventBoardController,
    ParticipantsController,
    EventInvitationsController,
    EventRsvpController,
    EventNoticesController,
    WhatsAppSettingsController,
    ParticipantRegistrationWebhookController,
    GoogleFormsOAuthController,
    CoordinatorFunctionsController,
    DashboardController,
    ProfileController,
    PrivacyController,
    MasterController,
  ],
  providers: [
    Db,
    Api,
    AuthGuard,
    ParticipantFormWebhookGuard,
    ParticipantRegistrationService,
    GoogleFormsSyncService,
    EventRsvpService,
    AuditInterceptor,
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
})
export class AppModule {}
