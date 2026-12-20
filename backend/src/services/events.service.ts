import { progress, validateVolume, validateEvidence } from "../utils/mailbag-volumes";
import { normalizeWhatsApp } from "../utils/phone";
import { protectSharedParticipant } from "./shared-participant";
import { paymentSnapshot } from "../utils/payment";
import { hasFinancialHistory, lockMembership, recordPayment, removeMembership, removeReceipt } from "../repositories/event-history.repository";
import { publicForm } from "../utils/google-forms";
import { invitationMessage, noticeFields, noticeMessages } from "../utils/notices";
import { sendCountReport } from "./count-report.service";
import { actionResults, presentStep } from "../utils/coordination-actions";
import * as coordination from "../repositories/coordination.repository";
import type { SessionUser } from "../models/session.model";
import * as bcrypt from "bcrypt";
import * as checklistRepository from "../repositories/checklist.repository";
import * as eventFunctionsRepository from "../repositories/event-functions.repository";
import * as eventsRepository from "../repositories/events.repository";
import * as mailbagsRepository from "../repositories/mailbags.repository";
import * as teamRepository from "../repositories/team.repository";
import * as venuesRepository from "../repositories/venues.repository";
import { AccessService } from "./access.service";
import {
  AssignEventParticipantDto,
  UpdateEventParticipantDto,
  ChecklistItemDto,
  CoordinationStepsDto,
  UpdateCoordinationStepDto,
  CoordinationPhaseDto,
} from "../models/team.dto";
import { Db } from "../repositories/database.repository";
import { EventDto, EventScheduleDetailsDto } from "../models/events.dto";
import {
  Injectable,
  ConflictException,
  ForbiddenException,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { InviteEventParticipantDto } from "../models/invitation.dto";
import { Prisma } from "@prisma/client";
import { deliverPaymentNotice } from "./notice-delivery.service";
import {
  getCoordinatorFunctions,
  resolveAssistantFloorSelection,
  replaceAssistantFloorAssignments,
} from "./structure.service";
import { normalizeParticipantCpf, participantPixDetails } from "../utils/participant";
import { organizerCatalog } from "../utils/organizers";
import {
  parseRoomStudentCounts,
  roomStudentOccupancy,
  roomCountError,
  parseSpaceHasAdditionalTime,
  isSpaceType,
  defaultFunctionNameForSpace,
  parseFunctionPayAmount,
  parseAssignmentAdditionalPay,
  parseAdditionalTime,
} from "../utils/structure";
import { randomBytes, createHash } from "node:crypto";
import type { ScheduledEvent } from "../models/schedule.model";
import { scheduledEventDays, eventsOverlap, normalizeExamSchedule } from "../utils/schedule";
import { sendEmail } from "../config/mail.config";
import {
  whatsappRecipient,
  coordinatorInstanceName,
  evolutionInstance,
  evolutionOwnerNumber,
  prepareWhatsAppInvitation,
} from "./whatsapp-invitations.service";

@Injectable()
export class EventsService {
  constructor(
    private db: Db,
    private api: AccessService,
  ) {}

  private async ensureNoScheduleConflict(event: any, userId: string) {
    if (!event.date) return;
    const dates = scheduledEventDays(event)
      .map(({ date }) => date.toISOString().slice(0, 10))
      .sort();
    const end = new Date(`${dates.at(-1)}T23:59:59.999Z`);
    const existing = await teamRepository.listParticipationForEnsureNoScheduleConflict(
      this.db,
      userId,
      event,
      end,
    );
    const conflict = existing.find((participation) => eventsOverlap(event, participation.event));
    if (conflict)
      throw new ConflictException(
        "Este participante já está alocado em outro evento no mesmo horário.",
      );
  }

  async organizers(actor: SessionUser) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const events = await eventsRepository.listOrganizerNames(this.db, actor.sub);
    return organizerCatalog(events);
  }

  async list(actor: SessionUser) {
    if (actor.role === "MASTER")
      throw new ForbiddenException("O perfil master não tem acesso aos dados dos eventos");
    const rows = await eventsRepository.listVisibleEvents(this.db, actor.sub);
    return rows.map((e) => {
      const isCoordinator = e.coordinatorId === actor.sub;
      const isAssistant = e.assistants.some((a) => a.userId === actor.sub) && e.participations.some(p => p.userId === actor.sub);
      const mine = e.participations.filter((p) => p.userId === actor.sub);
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
          coordinationSteps: [],
          coordinationPhases: [],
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
      const results = actionResults(e);
      const { mailbags, lastNoticeResult, ...event } = e;
      const teamIds = new Set(e.participations.map(member => member.userId));
      return {
        ...event,
        teamArrivalLabel: noticeFields(e).chegadaEquipe,
        coordinationSteps: e.coordinationSteps.map(step => presentStep(step, results)),
        assistants: e.assistants.filter(a => teamIds.has(a.userId)).map((a) => {
          const firstFloor = a.floorAssignments[0]?.floor || a.floor;
          return {
            userId: a.userId,
            function: a.function,
            floorId: a.floorAssignments[0]?.floorId || a.floorId,
            floorIds: a.floorAssignments.map((assignment) => assignment.floorId),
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
            paymentSnapshot: isCoordinator ? p.paymentSnapshot : undefined,
            paymentReceipt: isCoordinator ? paymentReceipt : null,
            user: isCoordinator ? p.user : { id: p.user.id, name: p.user.name },
          };
        }),
      };
    });
  }

  async create(actor: SessionUser, d: EventDto) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const { date, paymentDate, scheduleDetails, rsvpLeadDays, ...rest } = d;
    if (rest.venueWhatsapp) rest.venueWhatsapp = rest.venueWhatsapp.replace(/\D/g, "");
    const exam = normalizeExamSchedule(date, scheduleDetails);
    const coordinatorFunctions = await getCoordinatorFunctions(this.db, actor.sub);
    return eventsRepository.createEvent(
      this.db,
      rest,
      rsvpLeadDays,
      exam,
      paymentDate,
      actor.sub,
      coordinatorFunctions,
    );
  }

  async update(actor: SessionUser, id: string, d: EventDto) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const event = await eventsRepository.findFirstEventForUpdate(this.db, id, actor.sub);
    if (!event) throw new ForbiddenException("Acesso negado ao evento");
    const { date, paymentDate, scheduleDetails, rsvpLeadDays, ...rest } = d;
    if (rest.venueWhatsapp) rest.venueWhatsapp = rest.venueWhatsapp.replace(/\D/g, "");
    const previousSchedule = event.scheduleDetails as EventScheduleDetailsDto | null;
    const exam = normalizeExamSchedule(
      date,
      scheduleDetails
        ? {
            ...scheduleDetails,
            additionalDays: scheduleDetails.additionalDays ?? previousSchedule?.additionalDays,
          }
        : (previousSchedule ?? undefined),
    );
    const next = { ...event, ...rest, date: exam.date, scheduleDetails: exam.schedule ?? null };
    const timing = (value: ScheduledEvent) => JSON.stringify([value.date, value.scheduleDetails, value.teamArrival,
      value.teamDeparture, value.entryTime, value.exitNormal, value.exitExtra]);
    if (exam.date && timing(event) !== timing(next)) {
      const otherEvents = await teamRepository.listOtherSchedules(this.db, id);
      if (otherEvents.some(other => eventsOverlap(next, other)))
        throw new ConflictException("A nova agenda coincide com outra escala da equipe. Revise os horários.");
    }
    return eventsRepository.updateEvent(this.db, id, rest, rsvpLeadDays, exam, paymentDate);
  }

  async setCoordinatorSpace(actor: SessionUser, id: string, b: any) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const event = await eventsRepository.findFirstEventForSetCoordinatorSpace(
      this.db,
      id,
      actor.sub,
    );
    if (!event) throw new ForbiddenException("Acesso negado ao evento");
    const space = await venuesRepository.findFirstSpaceForSetCoordinatorSpace(this.db, b, id);
    if (!space) throw new BadRequestException("Selecione uma sala de coordenação deste evento");
    return eventsRepository.updateEventForSetCoordinatorSpace(this.db, id, space);
  }

  async remove(actor: SessionUser, id: string) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const event = await eventsRepository.findFirstEventForRemove(this.db, id, actor.sub);
    if (!event) throw new ForbiddenException("Acesso negado ao evento");
    if (
      event.operationStatus !== "NAO_INICIADO" ||
      (await mailbagsRepository.countMailbagForRemove(this.db, id)) > 0
    )
      throw new BadRequestException(
        "Eventos iniciados ou com histórico de malotes não podem ser excluídos",
      );
    await this.db.$transaction(async (tx) => {
      if (await hasFinancialHistory(tx, [id]))
        throw new ConflictException("Eventos com histórico financeiro não podem ser excluídos.");
      await teamRepository.deleteManyAssignmentForRemove(tx, id);
      await eventsRepository.deleteEventForRemove(tx, id);
    });
    return { id };
  }

  async addVenue(actor: SessionUser, id: string, b: any) {
    await this.api.scoped(actor, id);
    return venuesRepository.createVenueForAddVenue(this.db, id, b);
  }

  async updateVenue(actor: SessionUser, id: string, venueId: string, b: any) {
    await this.api.scoped(actor, id);
    const venue = await venuesRepository.findFirstVenueForUpdateVenue(this.db, venueId, id);
    if (!venue) throw new ForbiddenException("Local não pertence ao evento");
    if (!String(b.name || "").trim()) throw new BadRequestException("Informe o nome do local");
    return venuesRepository.updateVenueForUpdateVenue(this.db, venueId, b);
  }

  async deleteVenue(actor: SessionUser, id: string, venueId: string) {
    await this.api.scoped(actor, id);
    const venue = await venuesRepository.findFirstVenueForDeleteVenue(this.db, venueId, id);
    if (!venue) throw new ForbiddenException("Local não pertence ao evento");
    await this.db.$transaction(async (tx) => {
      await teamRepository.deleteManyAssignmentForDeleteVenue(tx, venueId);
      await venuesRepository.deleteVenueForDeleteVenue(tx, venueId);
    });
    return { id: venueId };
  }

  async addBuilding(actor: SessionUser, id: string, venueId: string, b: any) {
    await this.api.scoped(actor, id);
    const unit = await venuesRepository.findFirstVenueForAddBuilding(this.db, venueId, id);
    if (!unit) throw new ForbiddenException("Unidade não pertence ao evento");
    const name = String(b.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome do prédio");
    return venuesRepository.createBuildingForAddBuilding(this.db, venueId, name);
  }

  async updateBuilding(
    actor: SessionUser,
    id: string,
    venueId: string,
    buildingId: string,
    b: any,
  ) {
    await this.api.scoped(actor, id);
    const building = await venuesRepository.findFirstBuildingForUpdateBuilding(
      this.db,
      buildingId,
      venueId,
      id,
    );
    if (!building) throw new ForbiddenException("Prédio não pertence à unidade");
    const name = String(b.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome do prédio");
    return venuesRepository.updateBuildingForUpdateBuilding(this.db, buildingId, name);
  }

  async deleteBuilding(actor: SessionUser, id: string, venueId: string, buildingId: string) {
    await this.api.scoped(actor, id);
    const building = await venuesRepository.findFirstBuildingForDeleteBuilding(
      this.db,
      buildingId,
      venueId,
      id,
    );
    if (!building) throw new ForbiddenException("Prédio não pertence à unidade");
    await this.db.$transaction(async (tx) => {
      await teamRepository.deleteManyAssignmentForDeleteBuilding(tx, buildingId);
      await venuesRepository.deleteBuildingForDeleteBuilding(tx, buildingId);
    });
    return { id: buildingId };
  }

  async addFloor(actor: SessionUser, id: string, buildingId: string, b: any) {
    await this.api.scoped(actor, id);
    const building = await venuesRepository.findFirstBuildingForAddFloor(this.db, buildingId, id);
    if (!building) throw new ForbiddenException("Prédio não pertence ao evento");
    const name = String(b.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome do pavimento");
    return venuesRepository.createFloorForAddFloor(this.db, building, buildingId, name, b);
  }

  async updateFloor(actor: SessionUser, id: string, buildingId: string, floorId: string, b: any) {
    await this.api.scoped(actor, id);
    const floor = await venuesRepository.findFirstFloorForUpdateFloor(
      this.db,
      floorId,
      buildingId,
      id,
    );
    if (!floor) throw new ForbiddenException("Pavimento não pertence ao prédio");
    const name = String(b.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome do pavimento");
    return venuesRepository.updateFloorForUpdateFloor(this.db, floorId, name, b);
  }

  async deleteFloor(actor: SessionUser, id: string, buildingId: string, floorId: string) {
    await this.api.scoped(actor, id);
    const floor = await venuesRepository.findFirstFloorForDeleteFloor(
      this.db,
      floorId,
      buildingId,
      id,
    );
    if (!floor) throw new ForbiddenException("Pavimento não pertence ao prédio");
    await this.db.$transaction(async (tx) => {
      await teamRepository.deleteManyAssignmentForDeleteFloor(tx, floorId);
      await venuesRepository.deleteFloorForDeleteFloor(tx, floorId);
    });
    return { id: floorId };
  }

  async addSector(actor: SessionUser, id: string, floorId: string, b: any) {
    await this.api.scoped(actor, id);
    const floor = await venuesRepository.findFirstFloorForAddSector(this.db, floorId, id);
    if (!floor) throw new ForbiddenException("Andar não pertence ao evento");
    const name = String(b.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome do setor ou área");
    return venuesRepository.createSectorForAddSector(this.db, floorId, name, b);
  }

  async updateSector(actor: SessionUser, id: string, floorId: string, sectorId: string, b: any) {
    await this.api.scoped(actor, id);
    const sector = await venuesRepository.findFirstSectorForUpdateSector(
      this.db,
      sectorId,
      floorId,
      id,
    );
    if (!sector) throw new ForbiddenException("Setor não pertence ao andar");
    const name = String(b.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome do setor ou área");
    return venuesRepository.updateSectorForUpdateSector(this.db, sectorId, name, b);
  }

  async deleteSector(actor: SessionUser, id: string, floorId: string, sectorId: string) {
    await this.api.scoped(actor, id);
    const sector = await venuesRepository.findFirstSectorForDeleteSector(
      this.db,
      sectorId,
      floorId,
      id,
    );
    if (!sector) throw new ForbiddenException("Setor não pertence ao andar");
    if (sector._count.spaces)
      throw new BadRequestException("Mova ou exclua os ambientes deste setor antes de excluí-lo");
    await venuesRepository.deleteSectorForDeleteSector(this.db, sectorId);
    return { id: sectorId };
  }

  async addSpace(actor: SessionUser, id: string, floorId: string, b: any) {
    const event = await this.api.scoped(actor, id);
    const floor = await venuesRepository.findFirstFloorForAddSpace(this.db, floorId, id);
    if (!floor) throw new ForbiddenException("Andar não pertence ao evento");
    const studentCounts = parseRoomStudentCounts(b);
    if (b.type === "SALA" && roomStudentOccupancy(studentCounts) < 0)
      throw new BadRequestException(
        "O número de transferidos não pode superar o total de alunos da sala.",
      );
    const requiredStaff = b.type === "SALA_COORDENACAO" ? 0 : Number(b.requiredStaff);
    const hasAdditionalTime = parseSpaceHasAdditionalTime(b.type, b.hasAdditionalTime);
    if (
      !isSpaceType(b.type) ||
      !Number.isInteger(requiredStaff) ||
      requiredStaff < 0 ||
      !String(b.name || "").trim()
    )
      throw new BadRequestException("Tipo de ambiente ou fiscais inválidos");
    if (b.type === "SALA_COORDENACAO" && b.participationId)
      throw new BadRequestException("Salas de coordenação não podem ter participantes alocados.");
    const name = String(b.name).trim();
    return this.db.$transaction(async (tx) => {
      let participation: any = null;
      let jobFunction: any = null;
      if (b.participationId) {
        participation = await teamRepository.findFirstParticipationForAddSpace(tx, b, id);
        if (!participation)
          throw new BadRequestException(
            "O participante selecionado não está cadastrado neste evento",
          );
        const assistant = await teamRepository.findEventAssistantForAddSpace(tx, id, participation);
        if (assistant) {
          await teamRepository.deleteManyAssignmentForAddSpace(tx, participation);
          participation = null;
        } else if (participation.assignments.length)
          throw new BadRequestException(
            "O participante já possui uma alocação. Escolha outro participante ou crie o ambiente sem alocar agora.",
          );
        if (participation) await this.ensureNoScheduleConflict(event, participation.userId);
        if (participation) {
          const compatibleFunctions = await eventFunctionsRepository.listJobFunctionForAddSpace(
            tx,
            id,
            b,
          );
          const preferredName = defaultFunctionNameForSpace(b.type);
          jobFunction =
            compatibleFunctions.find(
              (fn) =>
                fn.name.toLocaleLowerCase("pt-BR") === preferredName.toLocaleLowerCase("pt-BR"),
            ) ||
            compatibleFunctions[0] ||
            null;
          if (!jobFunction)
            throw new BadRequestException(
              "Adicione ao evento uma função compatível com este tipo de ambiente antes de alocar o membro.",
            );
        }
      }
      const space = await venuesRepository.createSpaceForAddSpace(
        tx,
        floorId,
        name,
        b,
        requiredStaff,
        hasAdditionalTime,
        studentCounts,
      );
      if (participation && jobFunction)
        await teamRepository.createAssignmentForAddSpace(tx, participation, space, jobFunction);
      return venuesRepository.requireSpaceForAddSpace(tx, space);
    });
  }

  async updateSpace(actor: SessionUser, id: string, floorId: string, spaceId: string, b: any) {
    const event = await this.api.scoped(actor, id);
    const space = await venuesRepository.findFirstSpaceForUpdateSpace(
      this.db,
      spaceId,
      floorId,
      id,
    );
    if (!space) throw new ForbiddenException("Ambiente não pertence ao andar");
    const studentCounts = parseRoomStudentCounts(b, space);
    if (b.type === "SALA" && roomStudentOccupancy(studentCounts) < 0)
      throw new BadRequestException(
        "O número de transferidos não pode superar o total de alunos da sala.",
      );
    const requiredStaff = b.type === "SALA_COORDENACAO" ? 0 : Number(b.requiredStaff);
    const hasAdditionalTime = parseSpaceHasAdditionalTime(b.type, b.hasAdditionalTime);
    if (
      !isSpaceType(b.type) ||
      !Number.isInteger(requiredStaff) ||
      requiredStaff < 0 ||
      !String(b.name || "").trim()
    )
      throw new BadRequestException("Informe ambiente, tipo e quantidade de fiscais válidos");
    if (b.type === "SALA_COORDENACAO" && b.participationId)
      throw new BadRequestException("Salas de coordenação não podem ter participantes alocados.");
    if (b.type === "SALA_COORDENACAO") {
      const assignmentCount = await teamRepository.countAssignmentForUpdateSpace(this.db, spaceId);
      if (assignmentCount)
        throw new BadRequestException(
          "Desaloque os participantes antes de definir este ambiente como sala de coordenação.",
        );
    }
    if (space.type !== b.type) {
      const currentAssignments = await teamRepository.listAssignmentForUpdateSpace(
        this.db,
        spaceId,
      );
      if (
        currentAssignments.some(
          (assignment) => assignment.function.coordinatorFunction?.spaceType !== b.type,
        )
      )
        throw new BadRequestException(
          "Altere ou remova as alocações incompatíveis antes de mudar o tipo do ambiente.",
        );
    }
    const name = String(b.name).trim();
    return this.db.$transaction(async (tx) => {
      const updated = await venuesRepository.updateSpaceForUpdateSpace(
        tx,
        spaceId,
        name,
        b,
        requiredStaff,
        hasAdditionalTime,
        studentCounts,
        space.type !== b.type || space.studentCapacity !== studentCounts.studentCapacity ||
          space.studentsPresent !== studentCounts.studentsPresent || space.studentsAbsent !== studentCounts.studentsAbsent ||
          space.studentsIncluded !== studentCounts.studentsIncluded || space.studentsTransferred !== studentCounts.studentsTransferred,
      );
      if (!hasAdditionalTime) await teamRepository.updateManyAssignmentForUpdateSpace(tx, spaceId);
      if (b.participationId) {
        const participation = await teamRepository.findFirstParticipationForUpdateSpace(tx, b, id);
        if (!participation)
          throw new BadRequestException(
            "O participante selecionado não está cadastrado neste evento",
          );
        const assistant = await teamRepository.findEventAssistantForUpdateSpace(
          tx,
          id,
          participation,
        );
        if (assistant) {
          await teamRepository.deleteManyAssignmentForUpdateSpace(tx, participation);
          return updated;
        }
        if (participation.assignments.length)
          throw new BadRequestException(
            "O participante já possui uma alocação. Escolha outro participante.",
          );
        await this.ensureNoScheduleConflict(event, participation.userId);
        const compatibleFunctions = await eventFunctionsRepository.listJobFunctionForUpdateSpace(
          tx,
          id,
          updated,
        );
        const preferredName = defaultFunctionNameForSpace(updated.type);
        const jobFunction =
          compatibleFunctions.find(
            (fn) => fn.name.toLocaleLowerCase("pt-BR") === preferredName.toLocaleLowerCase("pt-BR"),
          ) ||
          compatibleFunctions[0] ||
          null;
        if (!jobFunction)
          throw new BadRequestException(
            "Adicione ao evento uma função compatível com este tipo de ambiente antes de alocar o membro.",
          );
        await teamRepository.createAssignmentForUpdateSpace(
          tx,
          participation,
          updated,
          jobFunction,
        );
      }
      return updated;
    });
  }

  async updateFloorRoomStudentCounts(actor: SessionUser, id: string, floorId: string, b: any) {
    await this.api.scoped(actor, id);
    const floor = await venuesRepository.findFirstFloorForUpdateFloorRoomStudentCounts(
      this.db,
      floorId,
      id,
    );
    if (!floor) throw new ForbiddenException("Andar não pertence ao evento");
    if (!Array.isArray(b?.rooms))
      throw new BadRequestException("Informe os quantitativos de cada sala.");
    const rooms = await venuesRepository.listSpaceForUpdateFloorRoomStudentCounts(this.db, floorId);
    if (b.rooms.length !== rooms.length)
      throw new BadRequestException("Envie os quantitativos de todas as salas deste andar.");
    const roomsById = new Map(rooms.map((space) => [space.id, space]));
    const entriesById = new Map<string, any>();
    for (const entry of b.rooms) {
      const spaceId = String(entry?.spaceId || "");
      if (!roomsById.has(spaceId) || entriesById.has(spaceId))
        throw new BadRequestException("A lista contém uma sala inválida ou duplicada.");
      entriesById.set(spaceId, entry);
    }
    const updates = rooms.map((space) => {
      const entry = entriesById.get(space.id);
      if (!entry)
        throw new BadRequestException("Envie os quantitativos de todas as salas deste andar.");
      const counts = parseRoomStudentCounts(
        { ...entry, studentCapacity: space.studentCapacity },
        space,
      );
      const error = roomCountError(counts);
      if (error) throw new BadRequestException(`Em ${space.name}, ${error}`);
      return { spaceId: space.id, counts };
    });
    if (!updates.length) return b.includeReport === true
      ? { rooms: [], report: { status: "pending", registered: 0, rooms: 0 } } : [];
    const saved = await this.db.$transaction(
      updates.map(({ spaceId, counts }) =>
        venuesRepository.updateSpaceForUpdateFloorRoomStudentCounts(this.db, spaceId, counts),
      ),
    );
    // O registro já foi confirmado no banco, mesmo se o WhatsApp falhar.
    const report = await sendCountReport(this.db, id).catch(() => ({ status: "failed" }));
    return b.includeReport === true ? { rooms: saved, report } : saved;
  }

  async deleteSpace(actor: SessionUser, id: string, floorId: string, spaceId: string) {
    await this.api.scoped(actor, id);
    const space = await venuesRepository.findFirstSpaceForDeleteSpace(
      this.db,
      spaceId,
      floorId,
      id,
    );
    if (!space) throw new ForbiddenException("Espaço não pertence ao evento");
    await this.db.$transaction(async (tx) => {
      await teamRepository.deleteManyAssignmentForDeleteSpace(tx, spaceId);
      await venuesRepository.deleteSpaceForDeleteSpace(tx, spaceId);
    });
    return { id: spaceId };
  }

  async functionCatalog(actor: SessionUser, id: string) {
    const event = await this.api.scoped(actor, id);
    return (await getCoordinatorFunctions(this.db, event.coordinatorId)).filter(
      (jobFunction) => jobFunction.active,
    );
  }

  async addFunction(actor: SessionUser, id: string, b: any) {
    const event = await this.api.scoped(actor, id);
    const coordinatorFunctionId = String(b.coordinatorFunctionId || "").trim();
    const coordinatorFunction = await eventsRepository.findFirstCoordinatorFunctionForAddFunction(
      this.db,
      coordinatorFunctionId,
      event,
    );
    if (!coordinatorFunction)
      throw new BadRequestException("Selecione uma função ativa do catálogo do coordenador.");
    if (
      await eventFunctionsRepository.findFirstJobFunctionForAddFunction(
        this.db,
        id,
        coordinatorFunctionId,
      )
    )
      throw new ConflictException("Esta função já foi adicionada a este evento.");
    const payAmount = parseFunctionPayAmount(b.payAmount);
    return eventFunctionsRepository.createJobFunctionForAddFunction(
      this.db,
      id,
      coordinatorFunctionId,
      coordinatorFunction,
      payAmount,
    );
  }

  async updateFunction(actor: SessionUser, id: string, functionId: string, b: any) {
    await this.api.scoped(actor, id);
    const fn = await eventFunctionsRepository.findFirstJobFunctionForUpdateFunction(
      this.db,
      functionId,
      id,
    );
    if (!fn) throw new ForbiddenException("Função não pertence ao evento");
    const payAmount = parseFunctionPayAmount(b.payAmount);
    const active = typeof b.active === "boolean" ? b.active : undefined;
    return eventFunctionsRepository.updateJobFunctionForUpdateFunction(
      this.db,
      functionId,
      payAmount,
      active,
    );
  }

  async deleteFunction(actor: SessionUser, id: string, functionId: string) {
    await this.api.scoped(actor, id);
    const fn = await eventFunctionsRepository.findFirstJobFunctionForDeleteFunction(
      this.db,
      functionId,
      id,
    );
    if (!fn) throw new ForbiddenException("Função não pertence ao evento");
    return this.db.$transaction(async (tx) => {
      if (await teamRepository.countAssistantsForFunction(tx, id, functionId))
        throw new ConflictException("Função vinculada a assistente. Altere a designação antes de excluir.");
      const deletedAssignments = await teamRepository.deleteManyAssignmentForDeleteFunction(
        tx,
        functionId,
      );
      await eventFunctionsRepository.deleteJobFunctionForDeleteFunction(tx, functionId);
      return {
        id: functionId,
        removedAssignments: deletedAssignments.count,
      };
    });
  }

  async inviteParticipant(actor: SessionUser, eventId: string, dto: InviteEventParticipantDto) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const event = await this.api.scoped(actor, eventId);
    if (event.coordinatorId !== actor.sub) throw new ForbiddenException();
    if (event.operationStatus === "ENCERRADO")
      throw new ConflictException("Não é possível convidar para um evento encerrado.");
    if (!dto.functionId) throw new BadRequestException("Selecione uma função ativa deste evento.");
    const job = await eventFunctionsRepository.findFirstJobFunctionForAssign(this.db, dto, eventId);
    if (!job) throw new BadRequestException("Selecione uma função ativa deste evento.");
    const offer = { functionId: job.id, ...noticeFields(event, [{ function: job }]) };
    const participant = await eventsRepository.findFirstUserForInviteParticipant(this.db, dto);
    if (!participant) throw new NotFoundException("Participante não encontrado.");

    const participantId = dto.participantId;
    const key = { eventId, participantId };
    const participation = await teamRepository.findParticipationForInviteParticipant(this.db, eventId, participantId);
    if (participation)
      throw new ConflictException("O participante já faz parte da equipe deste evento.");

    const recipient = whatsappRecipient(participant.phone);
    if (!recipient)
      throw new BadRequestException("O participante não pode receber o convite por WhatsApp.");

    const [account, master] = await Promise.all([
      eventsRepository.requireUserForInviteParticipant(this.db, actor.sub),
      eventsRepository.findMasterInvitationUrl(this.db),
    ]);
    const instanceName = coordinatorInstanceName(actor.sub);
    const sender = account.whatsappSenderPhone;
    const personal = whatsappRecipient(account.phone);
    if (!sender || !personal || sender === personal)
      throw new BadRequestException(
        "Configure um número exclusivo para envio em Meu perfil → WhatsApp.",
      );
    const instance = await evolutionInstance(instanceName);
    if (instance?.connectionStatus !== "open" || evolutionOwnerNumber(instance.ownerJid) !== sender)
      throw new ServiceUnavailableException(
        "Conecte o número de envio em Meu perfil → WhatsApp antes de convidar.",
      );
    const send = prepareWhatsAppInvitation(this.db, actor.sub, master?.whatsappInvitationUrl);
    const code = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(code).digest("hex");
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
    const replaced =
      await eventsRepository.updateManyEventParticipantInvitationForInviteParticipant(
        this.db,
        key,
        now,
        tokenHash,
        expiresAt,
        offer,
      );
    if (!replaced.count) {
      try {
        await eventsRepository.createEventParticipantInvitationForInviteParticipant(
          this.db,
          key,
          tokenHash,
          expiresAt,
          offer,
        );
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
          throw new ConflictException(
            "Já existe um convite válido para esse participante neste evento.",
          );
        throw error;
      }
    }
    try {
      const message = invitationMessage(noticeMessages(event.noticeMessages).invitation, {
        ...offer,
        nome: participant.name,
        evento: event.name,
        coordenador: account.name,
      });
      const form = publicForm(account.participantRegistrationFormUrl);
      const body = form ? `${message}\n\nPré-cadastro no Google Forms\n${form}` : message;
      await send(recipient, body, code);
    } catch (error) {
      await eventsRepository.deleteManyEventParticipantInvitationForInviteParticipant(
        this.db,
        tokenHash,
      );
      throw error;
    }
    return { expiresAt };
  }

  async addParticipant(actor: SessionUser, id: string, b: any) {
    await this.api.scoped(actor, id);
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const user = await eventsRepository.findFirstUserForAddParticipant(this.db, b, actor.sub);
    if (!user)
      throw new ForbiddenException("O participante não está na sua lista de participantes");
    return this.db.$transaction(tx => teamRepository.ensureParticipation(tx, id, user.id));
  }

  async createParticipant(actor: SessionUser, id: string, d: AssignEventParticipantDto) {
    const event = await this.api.scoped(actor, id);
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const user = await eventsRepository.findFirstUserForCreateParticipant(
      this.db,
      d,
      actor.sub,
      id,
    );
    if (!user)
      throw new ForbiddenException(
        "O participante precisa estar na sua lista ou confirmar o convite para este evento",
      );
    const space = await venuesRepository.findFirstSpaceForCreateParticipant(this.db, d, id);
    if (!space) throw new BadRequestException("Selecione um espaço deste evento");
    if (space.type === "SALA_COORDENACAO")
      throw new BadRequestException("Salas de coordenação não aceitam participantes alocados.");
    const additionalPay = parseAssignmentAdditionalPay(d.additionalTime, d.additionalPayAmount);
    if (additionalPay.additionalTime && !space.hasAdditionalTime)
      throw new BadRequestException(
        "O ambiente selecionado não está configurado para tempo adicional.",
      );
    const selectedFunction =
      await eventFunctionsRepository.findFirstJobFunctionForCreateParticipant(
        this.db,
        id,
        d,
        space,
      );
    if (!selectedFunction)
      throw new BadRequestException(
        "Selecione uma função ativa compatível com o tipo do ambiente.",
      );
    const existingParticipation = await teamRepository.findParticipationForCreateParticipant(
      this.db,
      id,
      user,
    );
    if (existingParticipation && await teamRepository.findEventAssistantForCreateParticipant(this.db, id, user))
      throw new BadRequestException("Assistentes da coordenação não podem ser alocados em ambientes.");
    if (existingParticipation?.assignments.length)
      throw new ConflictException("Este participante já está alocado neste evento.");
    await this.ensureNoScheduleConflict(event, user.id);
    const jobFunction = selectedFunction;
    const result = await this.db.$transaction(async (tx) => {
      const participation = await teamRepository.ensureParticipation(tx, id, user.id);
      const assignment = await teamRepository.createAssignmentForCreateParticipant(
        tx,
        participation,
        space,
        jobFunction,
        additionalPay,
      );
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

  async addAssistant(actor: SessionUser, id: string, b: any) {
    const event = await eventsRepository.findFirstEventForAddAssistant(this.db, id, actor.sub);
    if (!event)
      throw new ForbiddenException("Somente o coordenador responsável pode designar assistentes");
    const participation = await teamRepository.findParticipationForAddAssistant(this.db, id, b);
    if (!participation)
      throw new BadRequestException(
        "O assistente precisa estar cadastrado como participante do evento",
      );
    await this.ensureNoScheduleConflict(event, participation.userId);
    const job = b.functionId ? await eventFunctionsRepository.findFirstJobFunctionForAssign(this.db, b, id) : null;
    if (b.functionId && job?.coordinatorFunction?.spaceType !== "ANDAR")
      throw new BadRequestException("Escolha uma função ativa de andar deste evento.");
    const floorSelection = await resolveAssistantFloorSelection(this.db, id, b);
    return this.db.$transaction(async (tx) => {
      if (!await lockMembership(tx, id, participation.userId))
        throw new ConflictException("Este participante já saiu da equipe.");
      await teamRepository.deleteManyAssignmentForAddAssistant(tx, participation);
      await teamRepository.upsertEventAssistantForAddAssistant(
        tx,
        id,
        participation,
        floorSelection,
        job?.id ?? null,
      );
      await replaceAssistantFloorAssignments(tx, id, participation.userId, floorSelection.floorIds);
      return teamRepository.requireEventAssistantForAddAssistant(tx, id, participation);
    });
  }

  async setAssistantFloor(actor: SessionUser, id: string, userId: string, b: any) {
    const event = await eventsRepository.findFirstEventForSetAssistantFloor(this.db, id, actor.sub);
    if (!event)
      throw new ForbiddenException(
        "Somente o coordenador responsável pode alterar o andar dos assistentes",
      );
    const participation = await teamRepository.findParticipationForSetAssistantFloor(
      this.db,
      id,
      userId,
    );
    if (!participation)
      throw new BadRequestException(
        "O assistente precisa estar cadastrado como participante do evento",
      );
    const assistant = await teamRepository.findEventAssistantForSetAssistantFloor(
      this.db,
      id,
      userId,
    );
    if (!assistant)
      throw new BadRequestException("O participante não está designado como assistente");
    const floorSelection = await resolveAssistantFloorSelection(this.db, id, b);
    return this.db.$transaction(async (tx) => {
      await teamRepository.deleteManyAssignmentForSetAssistantFloor(tx, participation);
      await teamRepository.updateEventAssistantForSetAssistantFloor(tx, id, userId, floorSelection);
      await replaceAssistantFloorAssignments(tx, id, userId, floorSelection.floorIds);
      return teamRepository.requireEventAssistantForSetAssistantFloor(tx, id, userId);
    });
  }

  async removeAssistant(actor: SessionUser, id: string, userId: string) {
    const event = await eventsRepository.findFirstEventForRemoveAssistant(this.db, id, actor.sub);
    if (!event)
      throw new ForbiddenException("Somente o coordenador responsável pode remover assistentes");
    await teamRepository.deleteManyEventAssistantForRemoveAssistant(this.db, id, userId);
    return { userId };
  }

  async retryCredentials(actor: SessionUser, id: string, userId: string) {
    await this.api.scoped(actor, id);
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const p = await teamRepository.findParticipationForRetryCredentials(this.db, id, userId);
    if (!p || p.user.role !== "PARTICIPANTE")
      throw new BadRequestException("Participante não está vinculado a este evento");
    const assistant = await teamRepository.findEventAssistantForRetryCredentials(
      this.db,
      id,
      userId,
    );
    if (!assistant)
      throw new ForbiddenException(
        "Somente assistentes da coordenação podem receber credenciais de acesso",
      );
    const password = randomBytes(18).toString("base64url");
    const log = await eventsRepository.createNotificationDeliveryForRetryCredentials(
      this.db,
      id,
      userId,
    );
    try {
      await sendEmail(
        p.user.email,
        "Acesso à Gestão de Concursos",
        `Olá, ${p.user.name}.\n\nSeu login é ${p.user.email} e sua senha provisória é ${password}. No próximo acesso, crie uma nova senha pessoal.`,
      );
      await eventsRepository.updateUserForRetryCredentials(
        this.db,
        await bcrypt.hash(password, 12),
        userId,
      );
      await eventsRepository.updateNotificationDeliveryForRetryCredentials(this.db, log);
      await eventsRepository.createAuditLogForRetryCredentials(this.db, actor.sub, userId, id);
      return { sent: true };
    } catch (e: any) {
      await eventsRepository.markCredentialsFailed(this.db, log, e);
      return {
        sent: false,
        message:
          "Não foi possível enviar a senha provisória. A senha atual continua válida; verifique o serviço de e-mail e tente novamente.",
      };
    }
  }

  async updateParticipant(
    actor: SessionUser,
    id: string,
    userId: string,
    d: UpdateEventParticipantDto,
  ) {
    const event = await this.api.scoped(actor, id);
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const participation = await teamRepository.findParticipationForUpdateParticipant(
      this.db,
      id,
      userId,
    );
    if (!participation)
      throw new ForbiddenException("Participante não está vinculado a este evento");
    const email = d.email.trim().toLowerCase();
    const duplicate = await eventsRepository.findUserForUpdateParticipant(this.db, email);
    if (duplicate && duplicate.id !== userId)
      throw new BadRequestException("Este e-mail já está sendo usado");
    const cpf = d.cpf === undefined ? participation.user.cpf : normalizeParticipantCpf(d.cpf);
    const duplicateCpf = cpf
      ? await eventsRepository.findUserByCpfForUpdateParticipant(this.db, cpf)
      : null;
    if (duplicateCpf && duplicateCpf.id !== userId)
      throw new ConflictException("Este CPF já está cadastrado.");
    const assistant = await teamRepository.findEventAssistantForUpdateParticipant(
      this.db,
      id,
      userId,
    );
    const space = assistant
      ? null
      : await venuesRepository.findFirstSpaceForUpdateParticipant(this.db, d, id);
    const jobFunction = assistant
      ? null
      : await eventFunctionsRepository.findFirstJobFunctionForUpdateParticipant(this.db, d, id);
    if (!assistant && (!space || !jobFunction))
      throw new BadRequestException("Selecione um espaço e uma função ativa deste evento");
    if (!assistant && space?.type === "SALA_COORDENACAO")
      throw new BadRequestException("Salas de coordenação não aceitam participantes alocados.");
    if (!assistant && space && jobFunction?.coordinatorFunction?.spaceType !== space.type)
      throw new BadRequestException(
        "A função selecionada não é compatível com o tipo do ambiente.",
      );
    if (!assistant) await this.ensureNoScheduleConflict(event, userId);
    const pix = participantPixDetails(d.pixKey, d.pixKeyType);
    await protectSharedParticipant(this.db, actor.sub, userId, {
      name: d.name.trim(), email, cpf, phone: normalizeWhatsApp(d.phone), ...pix,
    });
    if (assistant) {
      const floorSelection = await resolveAssistantFloorSelection(this.db, id, d);
      const user = await this.db.$transaction(async (tx) => {
        const account = await eventsRepository.updateParticipantAccount(tx, userId, d, email, cpf, pix);
        await teamRepository.updateEventAssistantForUpdateParticipant(
          tx,
          id,
          userId,
          floorSelection,
        );
        await replaceAssistantFloorAssignments(tx, id, userId, floorSelection.floorIds);
        await teamRepository.deleteManyAssignmentForUpdateParticipant(tx, participation);
        return account;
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
    if (requestedAdditionalPay.additionalTime && !space?.hasAdditionalTime)
      throw new BadRequestException(
        "O ambiente selecionado não está configurado para tempo adicional.",
      );
    const additionalPay = space?.hasAdditionalTime
      ? requestedAdditionalPay
      : { additionalTime: false, additionalPayAmount: null };
    const result = await this.db.$transaction(async (tx) => {
      const user = await eventsRepository.updateParticipantAccount(tx, userId, d, email, cpf, pix);
      let assignment;
      if (participation.assignments[0])
        assignment = await teamRepository.updateAssignmentForUpdateParticipant(
          tx,
          participation,
          space,
          jobFunction,
          d,
          additionalPay,
        );
      else
        assignment = await teamRepository.createAssignmentForUpdateParticipant(
          tx,
          participation,
          space,
          jobFunction,
          d,
          additionalPay,
        );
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

  async deleteParticipant(actor: SessionUser, id: string, userId: string) {
    await this.api.scoped(actor, id);
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const participation = await teamRepository.findParticipationForDeleteParticipant(
      this.db,
      id,
      userId,
    );
    if (!participation)
      throw new ForbiddenException("Participante não está vinculado a este evento");
    await this.db.$transaction(async (tx) => {
      await removeMembership(tx, participation, actor.sub, "DESLIGAMENTO");
    });
    return { userId };
  }

  async unassign(actor: SessionUser, id: string, userId: string) {
    await this.api.scoped(actor, id);
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const participation = await teamRepository.findParticipationForUnassign(this.db, id, userId);
    if (!participation)
      throw new BadRequestException("Participante não está vinculado a este evento");
    await teamRepository.deleteManyAssignmentForUnassign(this.db, participation);
    return { userId, assignments: [] };
  }

  async unassignAssignment(actor: SessionUser, id: string, assignmentId: string) {
    await this.api.scoped(actor, id);
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const assignment = await teamRepository.findFirstAssignmentForUnassignAssignment(
      this.db,
      assignmentId,
      id,
    );
    if (!assignment)
      throw new BadRequestException("A alocação não pertence a este evento ou já foi removida");
    await teamRepository.deleteAssignmentForUnassignAssignment(this.db, assignment);
    return {
      id: assignment.id,
      participationId: assignment.participationId,
      userId: assignment.participation.userId,
    };
  }

  async assign(actor: SessionUser, id: string, b: any) {
    const event = await this.api.scoped(actor, id);
    const participation = await teamRepository.findFirstParticipationForAssign(this.db, b, id);
    const space = await venuesRepository.findFirstSpaceForAssign(this.db, b, id);
    const fn = await eventFunctionsRepository.findFirstJobFunctionForAssign(this.db, b, id);
    if (!participation || !space || !fn)
      throw new ForbiddenException(
        "Atribuição precisa usar participante, espaço e função ativa do mesmo evento",
      );
    if (space.type === "SALA_COORDENACAO")
      throw new BadRequestException("Salas de coordenação não aceitam participantes alocados.");
    if (fn.coordinatorFunction?.spaceType !== space.type)
      throw new BadRequestException(
        "A função selecionada não é compatível com o tipo do ambiente.",
      );
    const assistant = await teamRepository.findEventAssistantForAssign(this.db, id, participation);
    if (assistant) {
      await teamRepository.deleteManyAssignmentForAssign(this.db, participation);
      throw new BadRequestException(
        "Assistente da coordenação atua somente na unidade e no andar, sem alocação em ambiente.",
      );
    }
    if (participation.assignments.length)
      throw new BadRequestException(
        "Cada participante pode ter somente uma alocação por evento. Edite a alocação existente.",
      );
    await this.ensureNoScheduleConflict(event, participation.userId);
    const additionalTime = parseAdditionalTime(b.additionalTime);
    return teamRepository.createAssignmentForAssign(
      this.db,
      participation,
      space,
      fn,
      b,
      additionalTime,
    );
  }

  async dashboard(actor: SessionUser, id: string) {
    await this.api.scoped(actor, id);
    const e = await eventsRepository.requireEventForDashboard(this.db, id);
    const floors = e.venues.flatMap((v) => v.buildings.flatMap((b) => b.floors));
    const spaces = floors.flatMap((f) => f.spaces);
    const staffSpaces = spaces.filter((space) => space.type !== "SALA_COORDENACAO");
    const needed = staffSpaces.reduce((s, x) => s + x.requiredStaff, 0);
    const assigned = new Set(
      staffSpaces.flatMap((x) => x.assignments.map((a) => a.participationId)),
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
          status: count >= x.requiredStaff ? "COMPLETE" : count ? "PARTIAL" : "EMPTY",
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

  async addItem(actor: SessionUser, id: string, b: any) {
    await this.api.scoped(actor, id);
    return checklistRepository.createChecklistItemForAddItem(this.db, id, b);
  }

  async savePhase(actor: SessionUser, id: string, prefix: string, data: CoordinationPhaseDto) {
    await this.api.scoped(actor, id);
    return coordination.savePhase(this.db, id, prefix, {
      title: data.title.trim(), time: data.time.trim(), group: data.group, position: data.position,
    });
  }

  async deletePhase(actor: SessionUser, id: string, prefix: string, expectedSteps: number) {
    await this.api.scoped(actor, id);
    return this.db.$transaction(async tx => {
      const removed = await coordination.removePhase(tx, id, prefix);
      if (removed.steps !== expectedSteps)
        throw new ConflictException("Os passos da etapa mudaram. Atualize o roteiro antes de excluir.");
      if (!removed.steps && !removed.phases) throw new NotFoundException("Etapa não encontrada neste evento.");
      return { prefix, steps: removed.steps };
    });
  }

  private validateStep(input: UpdateCoordinationStepDto) {
    if ((!input.action || input.action === "none") && (input.automatic || input.showResult))
      throw new BadRequestException("Selecione uma ação para exibir o resultado ou concluir automaticamente.");
  }

  async addSteps(actor: SessionUser, id: string, body: CoordinationStepsDto) {
    await this.api.scoped(actor, id);
    body.steps.forEach(step => this.validateStep(step));
    return coordination.insert(this.db, id, body.steps);
  }

  async editStep(actor: SessionUser, id: string, stepId: string, input: UpdateCoordinationStepDto) {
    await this.api.scoped(actor, id);
    this.validateStep(input);
    const result = await coordination.edit(this.db, id, stepId, input);
    if (!result.count) throw new NotFoundException("Passo não encontrado neste evento.");
    return { id: stepId, description: input.description.trim() };
  }

  async deleteStep(actor: SessionUser, id: string, stepId: string) {
    await this.api.scoped(actor, id);
    const result = await coordination.remove(this.db, id, stepId);
    if (!result.count) throw new NotFoundException("Passo não encontrado neste evento.");
    return { id: stepId };
  }

  async toggleStep(actor: SessionUser, id: string, stepId: string) {
    await this.api.scoped(actor, id);
    const [step] = await coordination.toggle(this.db, id, stepId);
    if (!step) throw new NotFoundException("Passo manual não encontrado neste evento.");
    return step;
  }

  async updateItem(actor: SessionUser, id: string, itemId: string, d: ChecklistItemDto) {
    await this.api.scoped(actor, id);
    const item = await checklistRepository.findFirstChecklistItemForUpdateItem(this.db, itemId, id);
    if (!item) throw new ForbiddenException("Item não pertence ao evento");
    return checklistRepository.updateChecklistItemForUpdateItem(this.db, itemId, d);
  }

  async deleteItem(actor: SessionUser, id: string, itemId: string) {
    await this.api.scoped(actor, id);
    const item = await checklistRepository.findFirstChecklistItemForDeleteItem(this.db, itemId, id);
    if (!item) throw new ForbiddenException("Item não pertence ao evento");
    await checklistRepository.deleteChecklistItemForDeleteItem(this.db, itemId);
    return { id: itemId };
  }

  async toggle(actor: SessionUser, id: string, itemId: string) {
    await this.api.scoped(actor, id);
    const i = await checklistRepository.requireFirstChecklistItemForToggle(this.db, itemId, id);
    return checklistRepository.updateChecklistItemForToggle(this.db, itemId, i);
  }

  async presence(actor: SessionUser, id: string, b: any) {
    await this.api.scoped(actor, id);
    if (
      actor.role !== "COORDENADOR" &&
      !(await teamRepository.findEventAssistantForPresence(this.db, id, actor.sub))
    )
      throw new ForbiddenException();
    if (!["PRESENTE", "FALTOU", "NAO_REGISTRADO"].includes(b.attendance))
      throw new BadRequestException("Status inválido");
    return teamRepository.updateParticipationForPresence(this.db, id, b, actor.sub);
  }

  async payment(actor: SessionUser, id: string, userId: string, b: any) {
    await this.api.scoped(actor, id);
    if (
      actor.role !== "COORDENADOR" &&
      !(await teamRepository.findEventAssistantForPayment(this.db, id, actor.sub))
    )
      throw new ForbiddenException();
    if (typeof b.paymentDone !== "boolean")
      throw new BadRequestException("Informe o status do pagamento");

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
      const allowedType = receiptType === "application/pdf" || receiptType.startsWith("image/");
      if (!allowedType || !receiptData.startsWith(`data:${receiptType};base64,`))
        throw new BadRequestException("Anexe um comprovante PDF ou uma imagem válida");
      if (receiptData.length > 8_500_000)
        throw new BadRequestException("O comprovante deve ter no máximo 6 MB");
      if (receiptName.length > 255)
        throw new BadRequestException("O nome do comprovante é muito longo");
    }
    const { updated, deliveryId, before, history } = await this.db.$transaction(async (tx) => {
      await lockMembership(tx, id, userId);
      const before = await teamRepository.findParticipationForPayment(tx, id, userId);
      if (!before) throw new BadRequestException("Participação não encontrada");
      if (before.paymentDone === b.paymentDone)
        throw new ConflictException("O status já foi alterado. Atualize a lista de pagamentos.");
      let history;
      if (!b.paymentDone) {
        history = await recordPayment(tx, before.id, actor.sub, "ESTORNO");
        await removeReceipt(tx, before.id);
      }
      const changed = await teamRepository.updateManyParticipationForPayment(tx, before, {
        paymentDone: b.paymentDone, paymentSnapshot: b.paymentDone ? paymentSnapshot(before, actor.sub) : null,
      });
      if (b.paymentDone && receiptData && receiptName && receiptType) {
        await eventsRepository.upsertPaymentReceiptForPayment(
          tx,
          before,
          receiptName,
          receiptType,
          receiptData,
        );
      }
      const updated = await teamRepository.requireParticipationForPayment(tx, before);
      const delivery =
        changed.count && b.paymentDone
          ? await eventsRepository.createNotificationDeliveryForPayment(tx, id, userId)
          : null;
      if (b.paymentDone) history = await recordPayment(tx, before.id, actor.sub, "PAGO");
      return { updated, deliveryId: delivery?.id, before, history };
    });
    let notificationSent = true;
    if (deliveryId) {
      try {
        notificationSent = await deliverPaymentNotice(this.db, { ...before, paymentSnapshot: updated.paymentSnapshot }, deliveryId);
      } catch {
        notificationSent = false;
      }
    }
    const { paymentReceipt, ...paymentStatus } = updated;
    return {
      ...paymentStatus,
      paymentSnapshot: actor.role === "COORDENADOR" ? paymentStatus.paymentSnapshot : undefined,
      history: actor.role === "COORDENADOR" ? history : undefined,
      paymentReceipt: actor.role === "COORDENADOR" ? paymentReceipt : null,
      notificationSent,
      paymentReceiptAttached: Boolean(paymentReceipt),
    };
  }

  async retryPaymentNotification(actor: SessionUser, id: string, userId: string) {
    await this.api.scoped(actor, id);
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const participation = await teamRepository.findParticipationForRetryPaymentNotification(
      this.db,
      id,
      userId,
    );
    if (!participation?.paymentDone)
      throw new BadRequestException("O pagamento precisa estar marcado como realizado");
    let log = await eventsRepository.findFirstNotificationDeliveryForRetryPaymentNotification(
      this.db,
      id,
      userId,
    );
    if (log)
      log = await eventsRepository.updateNotificationDeliveryForRetryPaymentNotification(
        this.db,
        log,
      );
    else
      log = await eventsRepository.createNotificationDeliveryForRetryPaymentNotification(
        this.db,
        id,
        userId,
      );
    const sent = await deliverPaymentNotice(this.db, participation, log.id);
    return {
      sent,
      ...(sent
        ? {}
        : { message: "O pagamento continua salvo. O WhatsApp ainda não confirmou o envio." }),
    };
  }

  async notificationStatus(actor: SessionUser, id: string) {
    const event = await eventsRepository.findFirstEventForNotificationStatus(
      this.db,
      id,
      actor.sub,
    );
    if (!event) throw new ForbiddenException();
    return eventsRepository.listNotificationDeliveryForNotificationStatus(this.db, id);
  }

  async openEvent(actor: SessionUser, id: string) {
    await this.api.scoped(actor, id);
    const e = await eventsRepository.requireEventForOpenEvent(this.db, id);
    if (e.operationStatus !== "NAO_INICIADO")
      throw new BadRequestException("O evento já foi iniciado ou encerrado");
    return eventsRepository.updateEventForOpenEvent(this.db, id);
  }

  async reopenEvent(actor: SessionUser, id: string) {
    await this.api.scoped(actor, id);
    const e = await eventsRepository.requireEventForReopenEvent(this.db, id);
    if (e.operationStatus !== "ENCERRADO")
      throw new BadRequestException("Somente uma operação encerrada pode voltar ao status inicial");
    return eventsRepository.updateEventForReopenEvent(this.db, id);
  }

  private requireMailbags(event: { mailbagsEnabled: boolean }) {
    if (event.mailbagsEnabled === false)
      throw new ConflictException("O uso de malotes está desativado neste evento.");
  }

  async getMailbags(actor: SessionUser, id: string, archived = false) {
    this.requireMailbags(await this.api.scoped(actor, id));
    const bags = await mailbagsRepository.listMailbagForGetMailbags(this.db, id, archived);
    const ids = new Set(bags.flatMap(bag => bag.checks.map(check => check.userId)));
    const authors = await mailbagsRepository.listCheckAuthors(this.db, ids);
    const names = new Map(authors.map(author => [author.id, author.name]));
    return bags.map(bag => ({
      ...bag, checks: bag.checks.map(check => ({ ...check, authorName: names.get(check.userId) })),
    }));
  }

  async restartMailbags(actor: SessionUser, id: string, stage: string, checkIds: string[]) {
    await this.api.scoped(actor, id);
    if (stage !== "ABERTURA" && stage !== "FECHAMENTO")
      throw new BadRequestException("Etapa de malotes inválida.");
    return this.db.$transaction(async tx => {
      const event = await mailbagsRepository.lockOperation(tx, id);
      this.requireMailbags(event);
      if (event.operationStatus !== "EM_ANDAMENTO")
        throw new BadRequestException("A operação precisa estar em andamento.");
      const checks = event.mailbags.flatMap(bag => bag.checks);
      if (stage === "ABERTURA" && checks.some(c => c.stage === "FECHAMENTO"))
        throw new ConflictException("Reinicie o envio antes de reiniciar o recebimento.");
      const current = checks.filter(c => c.stage === stage);
      const expected = new Set(Array.isArray(checkIds) ? checkIds : []);
      if (!current.length || current.length !== expected.size || current.some(c => !expected.has(c.id)))
        throw new ConflictException("As conferências mudaram. Atualize a página antes de reiniciar.");
      return mailbagsRepository.archiveChecks(tx, id, stage, actor.sub);
    });
  }

  async updateMailbagCheck(actor: SessionUser, id: string, bagId: string, checkId: string, b: any) {
    await this.api.scoped(actor, id);
    const event = await eventsRepository.requireEventForUpdateMailbagCheck(this.db, id);
    const bag = await mailbagsRepository.findFirstMailbagForUpdateMailbagCheck(this.db, bagId, id);
    if (!bag) throw new ForbiddenException("Malote não pertence a este evento");
    const check = await mailbagsRepository.findFirstMailbagCheckForUpdateMailbagCheck(
      this.db,
      checkId,
      bag,
    );
    if (!check) throw new ForbiddenException("Conferência não pertence a este malote");
    const closingCheck = await mailbagsRepository.findClosingCheck(this.db, bag);
    if (event.operationStatus !== "ENCERRADO" && !closingCheck)
      throw new BadRequestException("A edição fica disponível depois do fechamento do malote");
    if (!["INTEGRO", "VIOLADO", "AUSENTE"].includes(b.sealStatus))
      throw new BadRequestException("Informe um estado válido para o lacre");
    const observation = String(b.observation || "").trim();
    const occurrence = check.stage === "FECHAMENTO" ? String(b.occurrence || "").trim() : "";
    const photoData = b.photoData === undefined ? check.photoData : b.photoData;
    const visualConfirmed =
      b.visualConfirmed === undefined ? check.visualConfirmed : b.visualConfirmed === true;
    const sealPhotoData = b.sealPhotoData === undefined ? check.sealPhotoData : b.sealPhotoData;
    if (check.volumeCode || sealPhotoData)
      validateEvidence(photoData, sealPhotoData, visualConfirmed);
    if (photoData && !String(photoData).startsWith("data:image/"))
      throw new BadRequestException("A foto da conferência é inválida");
    if (check.stage === "ABERTURA" && (!photoData || !visualConfirmed))
      throw new BadRequestException(
        "A conferência de abertura precisa manter foto e confirmação visual",
      );
    if (check.stage === "FECHAMENTO" && !occurrence && (!photoData || !visualConfirmed))
      throw new BadRequestException(
        "Informe uma foto com confirmação visual ou registre uma ocorrência",
      );
    if (check.stage === "FECHAMENTO") {
      const opening = await mailbagsRepository.findOpeningCheck(this.db, bag);
      if (
        opening &&
        opening.sealStatus !== b.sealStatus &&
        !observation
      )
        throw new BadRequestException("Descreva a divergência do lacre");
    }
    const reason = String(b.correctionReason || "").trim();
    if (!reason) throw new BadRequestException("Informe a justificativa da correção.");
    return this.db.$transaction(async tx => {
      this.requireMailbags(await mailbagsRepository.lockOperation(tx, id));
      const latest = await mailbagsRepository.lockLatestCheck(tx, bag, check);
      if (latest?.id !== check.id) throw new ConflictException("Conferência já corrigida. Atualize o malote.");
      return mailbagsRepository.updateMailbagCheckForUpdateMailbagCheck(
        tx, check, actor.sub, reason, check.sealId, { ...b, sealPhotoData }, observation, occurrence, photoData, visualConfirmed,
      );
    });
  }

  async addMailbag(actor: SessionUser, id: string, b: any) {
    await this.api.scoped(actor, id);
    return this.recordVolume(id, actor.sub, b);
  }

  async closeMailbagCheck(actor: SessionUser, id: string, bagId: string, b: any) {
    await this.api.scoped(actor, id);
    return this.recordVolume(id, actor.sub, b, bagId);
  }

  private recordVolume(id: string, userId: string, b: any, bagId?: string) {
    if (!["INTEGRO", "VIOLADO", "AUSENTE"].includes(b.sealStatus))
      throw new BadRequestException("Informe um estado válido para o lacre.");
    validateEvidence(b.photoData, b.sealPhotoData, b.visualConfirmed);
    return this.db.$transaction(async tx => {
      const event = await mailbagsRepository.lockOperation(tx, id);
      this.requireMailbags(event);
      if (event.operationStatus !== "EM_ANDAMENTO")
        throw new BadRequestException("O evento não está em andamento");
      validateVolume(event.mailbags, bagId ? "FECHAMENTO" : "ABERTURA", b.labelId);
      if (!bagId) return mailbagsRepository.createMailbagForAddMailbag(tx, id, b, userId);
      const bag = event.mailbags.find(item => item.id === bagId);
      if (!bag) throw new ForbiddenException("Malote não pertence a este evento");
      if (bag.checks.some(c => c.stage === "FECHAMENTO"))
        throw new ConflictException("Este malote já foi enviado.");
      const opening = bag.checks.find(c => c.stage === "ABERTURA")!;
      if (opening.sealStatus !== b.sealStatus
          && !String(b.observation || "").trim())
        throw new BadRequestException("Descreva a divergência do lacre");
      return mailbagsRepository.createMailbagCheckForCloseMailbagCheck(
        tx, bag, b, String(b.occurrence || "").trim(), userId,
      );
    });
  }

  async closeEvent(actor: SessionUser, id: string) {
    await this.api.scoped(actor, id);
    return this.db.$transaction(async tx => {
      const event = await mailbagsRepository.lockOperation(tx, id);
      if (event.operationStatus !== "EM_ANDAMENTO")
        throw new BadRequestException("O evento não está em andamento");
      const bags = event.mailbags;
      if (bags.length && (!progress(bags, "ABERTURA").complete || !progress(bags, "FECHAMENTO").complete))
        throw new BadRequestException(event.mailbagsEnabled === false
          ? "Reative o uso de malotes na edição do evento e conclua as conferências pendentes."
          : "Conclua o recebimento e o envio de todas as sacolas informadas.");
      return eventsRepository.updateEventForCloseEvent(tx, id);
    });
  }
}
