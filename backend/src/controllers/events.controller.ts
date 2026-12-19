import type { AuthenticatedRequest } from "../models/session.model";
import {
  AssignEventParticipantDto,
  UpdateEventParticipantDto,
  ChecklistItemDto,
  CoordinationStepsDto,
  CoordinationPhaseDto,
  CoordinationPhaseParams,
  UpdateCoordinationStepDto,
} from "../models/team.dto";
import { AuthGuard } from "../middlewares/auth.guard";
import { Controller, UseGuards, Req, Body, Param, Query, ParseIntPipe } from "@nestjs/common";
import { EventDto } from "../models/events.dto";
import { EventsService } from "../services/events.service";
import { InviteEventParticipantDto } from "../models/invitation.dto";
import { eventsRoutes } from "../routes/events.routes";

@Controller(eventsRoutes.base)
@UseGuards(AuthGuard)
export class EventsController {
  constructor(private readonly service: EventsService) {}

  @eventsRoutes.organizers
  async organizers(@Req() r: AuthenticatedRequest) {
    return this.service.organizers(r.user);
  }

  @eventsRoutes.list async list(@Req() r: AuthenticatedRequest) {
    return this.service.list(r.user);
  }

  @eventsRoutes.create async create(@Req() r: AuthenticatedRequest, @Body() d: EventDto) {
    return this.service.create(r.user, d);
  }

  @eventsRoutes.update async update(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() d: EventDto,
  ) {
    return this.service.update(r.user, id, d);
  }

  @eventsRoutes.setCoordinatorSpace async setCoordinatorSpace(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    return this.service.setCoordinatorSpace(r.user, id, b);
  }

  @eventsRoutes.remove async remove(@Req() r: AuthenticatedRequest, @Param("id") id: string) {
    return this.service.remove(r.user, id);
  }

  @eventsRoutes.addVenue async addVenue(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    return this.service.addVenue(r.user, id, b);
  }

  @eventsRoutes.updateVenue async updateVenue(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("venueId") venueId: string,
    @Body() b: any,
  ) {
    return this.service.updateVenue(r.user, id, venueId, b);
  }

  @eventsRoutes.deleteVenue async deleteVenue(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("venueId") venueId: string,
  ) {
    return this.service.deleteVenue(r.user, id, venueId);
  }

  @eventsRoutes.addBuilding async addBuilding(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("venueId") venueId: string,
    @Body() b: any,
  ) {
    return this.service.addBuilding(r.user, id, venueId, b);
  }

  @eventsRoutes.updateBuilding async updateBuilding(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("venueId") venueId: string,
    @Param("buildingId") buildingId: string,
    @Body() b: any,
  ) {
    return this.service.updateBuilding(r.user, id, venueId, buildingId, b);
  }

  @eventsRoutes.deleteBuilding async deleteBuilding(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("venueId") venueId: string,
    @Param("buildingId") buildingId: string,
  ) {
    return this.service.deleteBuilding(r.user, id, venueId, buildingId);
  }

  @eventsRoutes.addFloor async addFloor(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("buildingId") buildingId: string,
    @Body() b: any,
  ) {
    return this.service.addFloor(r.user, id, buildingId, b);
  }

  @eventsRoutes.updateFloor async updateFloor(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("buildingId") buildingId: string,
    @Param("floorId") floorId: string,
    @Body() b: any,
  ) {
    return this.service.updateFloor(r.user, id, buildingId, floorId, b);
  }

  @eventsRoutes.deleteFloor async deleteFloor(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("buildingId") buildingId: string,
    @Param("floorId") floorId: string,
  ) {
    return this.service.deleteFloor(r.user, id, buildingId, floorId);
  }

  @eventsRoutes.addSector async addSector(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("floorId") floorId: string,
    @Body() b: any,
  ) {
    return this.service.addSector(r.user, id, floorId, b);
  }

  @eventsRoutes.updateSector async updateSector(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("floorId") floorId: string,
    @Param("sectorId") sectorId: string,
    @Body() b: any,
  ) {
    return this.service.updateSector(r.user, id, floorId, sectorId, b);
  }

  @eventsRoutes.deleteSector async deleteSector(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("floorId") floorId: string,
    @Param("sectorId") sectorId: string,
  ) {
    return this.service.deleteSector(r.user, id, floorId, sectorId);
  }

  @eventsRoutes.addSpace async addSpace(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("floorId") floorId: string,
    @Body() b: any,
  ) {
    return this.service.addSpace(r.user, id, floorId, b);
  }

  @eventsRoutes.updateSpace async updateSpace(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("floorId") floorId: string,
    @Param("spaceId") spaceId: string,
    @Body() b: any,
  ) {
    return this.service.updateSpace(r.user, id, floorId, spaceId, b);
  }

  @eventsRoutes.updateFloorRoomStudentCounts
  async updateFloorRoomStudentCounts(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("floorId") floorId: string,
    @Body() b: any,
  ) {
    return this.service.updateFloorRoomStudentCounts(r.user, id, floorId, b);
  }

  @eventsRoutes.deleteSpace async deleteSpace(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("floorId") floorId: string,
    @Param("spaceId") spaceId: string,
  ) {
    return this.service.deleteSpace(r.user, id, floorId, spaceId);
  }

  @eventsRoutes.functionCatalog async functionCatalog(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
  ) {
    return this.service.functionCatalog(r.user, id);
  }

  @eventsRoutes.addFunction async addFunction(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    return this.service.addFunction(r.user, id, b);
  }

  @eventsRoutes.updateFunction async updateFunction(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("functionId") functionId: string,
    @Body() b: any,
  ) {
    return this.service.updateFunction(r.user, id, functionId, b);
  }

  @eventsRoutes.deleteFunction async deleteFunction(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("functionId") functionId: string,
  ) {
    return this.service.deleteFunction(r.user, id, functionId);
  }

  @eventsRoutes.inviteParticipant async inviteParticipant(
    @Req() r: AuthenticatedRequest,
    @Param("id") eventId: string,
    @Body() dto: InviteEventParticipantDto,
  ) {
    return this.service.inviteParticipant(r.user, eventId, dto);
  }

  @eventsRoutes.addParticipant async addParticipant(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    return this.service.addParticipant(r.user, id, b);
  }

  @eventsRoutes.createParticipant async createParticipant(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() d: AssignEventParticipantDto,
  ) {
    return this.service.createParticipant(r.user, id, d);
  }

  @eventsRoutes.addAssistant async addAssistant(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    return this.service.addAssistant(r.user, id, b);
  }

  @eventsRoutes.setAssistantFloor async setAssistantFloor(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("userId") userId: string,
    @Body() b: any,
  ) {
    return this.service.setAssistantFloor(r.user, id, userId, b);
  }

  @eventsRoutes.removeAssistant async removeAssistant(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("userId") userId: string,
  ) {
    return this.service.removeAssistant(r.user, id, userId);
  }

  @eventsRoutes.retryCredentials async retryCredentials(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("userId") userId: string,
  ) {
    return this.service.retryCredentials(r.user, id, userId);
  }

  @eventsRoutes.updateParticipant async updateParticipant(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("userId") userId: string,
    @Body() d: UpdateEventParticipantDto,
  ) {
    return this.service.updateParticipant(r.user, id, userId, d);
  }

  @eventsRoutes.deleteParticipant async deleteParticipant(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("userId") userId: string,
  ) {
    return this.service.deleteParticipant(r.user, id, userId);
  }

  @eventsRoutes.unassign async unassign(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("userId") userId: string,
  ) {
    return this.service.unassign(r.user, id, userId);
  }

  @eventsRoutes.unassignAssignment async unassignAssignment(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("assignmentId") assignmentId: string,
  ) {
    return this.service.unassignAssignment(r.user, id, assignmentId);
  }

  @eventsRoutes.assign async assign(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    return this.service.assign(r.user, id, b);
  }

  @eventsRoutes.dashboard async dashboard(@Req() r: AuthenticatedRequest, @Param("id") id: string) {
    return this.service.dashboard(r.user, id);
  }

  @eventsRoutes.addItem async addItem(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() b: ChecklistItemDto,
  ) {
    return this.service.addItem(r.user, id, b);
  }

  @eventsRoutes.addCoordinationChecklist
  async addCoordinationChecklist(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() body: CoordinationStepsDto,
  ) {
    return this.service.addSteps(r.user, id, body);
  }

  @eventsRoutes.savePhase
  async savePhase(
    @Req() r: AuthenticatedRequest,
    @Param() params: CoordinationPhaseParams,
    @Body() data: CoordinationPhaseDto,
  ) {
    return this.service.savePhase(r.user, params.id, params.prefix, data);
  }

  @eventsRoutes.deletePhase
  async deletePhase(
    @Req() r: AuthenticatedRequest,
    @Param() params: CoordinationPhaseParams,
    @Query("steps", ParseIntPipe) steps: number,
  ) {
    return this.service.deletePhase(r.user, params.id, params.prefix, steps);
  }

  @eventsRoutes.addSteps
  async addSteps(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() body: CoordinationStepsDto,
  ) {
    return this.service.addSteps(r.user, id, body);
  }

  @eventsRoutes.editStep
  async editStep(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("stepId") stepId: string,
    @Body() body: UpdateCoordinationStepDto,
  ) {
    return this.service.editStep(r.user, id, stepId, body);
  }

  @eventsRoutes.deleteStep
  async deleteStep(@Req() r: AuthenticatedRequest, @Param("id") id: string, @Param("stepId") stepId: string) {
    return this.service.deleteStep(r.user, id, stepId);
  }

  @eventsRoutes.toggleStep
  async toggleStep(@Req() r: AuthenticatedRequest, @Param("id") id: string, @Param("stepId") stepId: string) {
    return this.service.toggleStep(r.user, id, stepId);
  }

  @eventsRoutes.updateItem async updateItem(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("itemId") itemId: string,
    @Body() d: ChecklistItemDto,
  ) {
    return this.service.updateItem(r.user, id, itemId, d);
  }

  @eventsRoutes.deleteItem async deleteItem(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("itemId") itemId: string,
  ) {
    return this.service.deleteItem(r.user, id, itemId);
  }

  @eventsRoutes.toggle async toggle(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("itemId") itemId: string,
  ) {
    return this.service.toggle(r.user, id, itemId);
  }

  @eventsRoutes.presence async presence(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    return this.service.presence(r.user, id, b);
  }

  @eventsRoutes.payment
  async payment(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("userId") userId: string,
    @Body() b: any,
  ) {
    return this.service.payment(r.user, id, userId, b);
  }

  @eventsRoutes.retryPaymentNotification
  async retryPaymentNotification(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("userId") userId: string,
  ) {
    return this.service.retryPaymentNotification(r.user, id, userId);
  }

  @eventsRoutes.notificationStatus async notificationStatus(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
  ) {
    return this.service.notificationStatus(r.user, id);
  }

  @eventsRoutes.openEvent async openEvent(@Req() r: AuthenticatedRequest, @Param("id") id: string) {
    return this.service.openEvent(r.user, id);
  }

  @eventsRoutes.reopenEvent async reopenEvent(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
  ) {
    return this.service.reopenEvent(r.user, id);
  }

  @eventsRoutes.getMailbags async getMailbags(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Query("archived") archived?: string,
  ) {
    return this.service.getMailbags(r.user, id, archived === "true");
  }

  @eventsRoutes.restartMailbags async restartMailbags(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("stage") stage: string,
    @Body("checkIds") checkIds: string[],
  ) {
    return this.service.restartMailbags(r.user, id, stage, checkIds);
  }

  @eventsRoutes.updateMailbagCheck async updateMailbagCheck(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("bagId") bagId: string,
    @Param("checkId") checkId: string,
    @Body() b: any,
  ) {
    return this.service.updateMailbagCheck(r.user, id, bagId, checkId, b);
  }

  @eventsRoutes.addMailbag async addMailbag(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    return this.service.addMailbag(r.user, id, b);
  }

  @eventsRoutes.closeMailbagCheck async closeMailbagCheck(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("bagId") bagId: string,
    @Body() b: any,
  ) {
    return this.service.closeMailbagCheck(r.user, id, bagId, b);
  }

  @eventsRoutes.closeEvent async closeEvent(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
  ) {
    return this.service.closeEvent(r.user, id);
  }
}
