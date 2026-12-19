import type { CountReport } from "../models/room-counts";
import type { CoordinationPhase, StepSettings } from "../models/coordination";
import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { environment } from "../../../../environments/environment";
import { authenticated } from "../../../core/interceptors/auth.interceptor";

@Injectable({ providedIn: "root" })
export class OperationsService {
  private readonly http = inject(HttpClient);

  checkTeamRsvp(eventId: string) {
    return this.http.get<{ id: string; rsvpSentFor: string | null; rsvpConfirmedFor: string | null }[]>(`${environment.apiUrl}/event-rsvps/${eventId}/team`, authenticated({ background: true }));
  }

  openEvent(eventId: string) {
    return this.http.get<any>(`${environment.apiUrl}/events/${eventId}/dashboard`, authenticated());
  }

  saveParticipant(eventId: string, userId: string, body: unknown) {
    return this.http.put<any>(`${environment.apiUrl}/events/${eventId}/participants/${userId}`, body, authenticated());
  }

  deleteParticipant(eventId: string, userId: string) {
    return this.http.delete(`${environment.apiUrl}/events/${eventId}/participants/${userId}`, authenticated());
  }

  inviteParticipant(eventId: string, body: { participantId: string; functionId: string }) {
    return this.http.post(`${environment.apiUrl}/events/${eventId}/participant-invitations`, body, authenticated());
  }

  addParticipant(eventId: string, body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/events/${eventId}/participants`, body, authenticated());
  }

  addVenue(eventId: string, body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/events/${eventId}/venues`, body, authenticated());
  }

  saveVenue(eventId: string, venueId: string, body: unknown) {
    return this.http.put<any>(`${environment.apiUrl}/events/${eventId}/venues/${venueId}`, body, authenticated());
  }

  deleteVenue(eventId: string, venueId: string) {
    return this.http.delete(`${environment.apiUrl}/events/${eventId}/venues/${venueId}`, authenticated());
  }

  addBuilding(eventId: string, venueId: string, body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/events/${eventId}/venues/${venueId}/buildings`, body, authenticated());
  }

  saveBuilding(eventId: string, venueId: string, buildingId: string, body: unknown) {
    return this.http.put<any>(`${environment.apiUrl}/events/${eventId}/venues/${venueId}/buildings/${buildingId}`, body, authenticated());
  }

  deleteBuilding(eventId: string, venueId: string, buildingId: string) {
    return this.http.delete(`${environment.apiUrl}/events/${eventId}/venues/${venueId}/buildings/${buildingId}`, authenticated());
  }

  addFloor(eventId: string, buildingId: string, body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/events/${eventId}/buildings/${buildingId}/floors`, body, authenticated());
  }

  saveFloor(eventId: string, buildingId: string, floorId: string, body: unknown) {
    return this.http.put<any>(`${environment.apiUrl}/events/${eventId}/buildings/${buildingId}/floors/${floorId}`, body, authenticated());
  }

  deleteFloor(eventId: string, buildingId: string, floorId: string) {
    return this.http.delete(`${environment.apiUrl}/events/${eventId}/buildings/${buildingId}/floors/${floorId}`, authenticated());
  }

  addSpace(eventId: string, floorId: string, body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/events/${eventId}/floors/${floorId}/spaces`, body, authenticated());
  }

  selectCoordinatorRoom(eventId: string, body: unknown) {
    return this.http.put<any>(`${environment.apiUrl}/events/${eventId}/coordinator-space`, body, authenticated());
  }

  registerFloorRoomStudentCounts(eventId: string, floorId: string, body: { rooms: unknown[] }) {
    return this.http.put<{ rooms: any[]; report: CountReport }>(
      `${environment.apiUrl}/events/${eventId}/floors/${floorId}/student-counts`,
      { ...body, includeReport: true }, authenticated(),
    );
  }

  saveSpace(eventId: string, floorId: string, spaceId: string, body: unknown) {
    return this.http.put<any>(`${environment.apiUrl}/events/${eventId}/floors/${floorId}/spaces/${spaceId}`, body, authenticated());
  }

  deleteSpace(eventId: string, floorId: string, spaceId: string) {
    return this.http.delete(`${environment.apiUrl}/events/${eventId}/floors/${floorId}/spaces/${spaceId}`, authenticated());
  }

  retryCredentials(eventId: string, userId: string, body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/events/${eventId}/participants/${userId}/credentials/retry`, body, authenticated());
  }

  restartMailbags(eventId: string, stage: "ABERTURA" | "FECHAMENTO", checkIds: string[]) {
    return this.http.post<{ count: number }>(
      `${environment.apiUrl}/events/${eventId}/mailbags/restart/${stage}`, { checkIds }, authenticated(),
    );
  }

  loadMailbags(eventId: string, archived = false) {
    return this.http.get<any[]>(`${environment.apiUrl}/events/${eventId}/mailbags${archived ? "?archived=true" : ""}`, authenticated());
  }

  startEventOperation(eventId: string, body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/events/${eventId}/open`, body, authenticated());
  }

  saveMailbagCheck(eventId: string, bagId: string, checkId: string, body: unknown) {
    return this.http.put<any>(`${environment.apiUrl}/events/${eventId}/mailbags/${bagId}/checks/${checkId}`, body, authenticated());
  }

  registerOpeningBag(eventId: string, body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/events/${eventId}/mailbags`, body, authenticated());
  }

  saveClosingCheck(eventId: string, bagId: string, body: unknown) {
    return this.http.post(`${environment.apiUrl}/events/${eventId}/mailbags/${bagId}/close-check`, body, authenticated());
  }

  finishEventOperation(eventId: string, body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/events/${eventId}/close`, body, authenticated());
  }

  reopenEventOperation(eventId: string, body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/events/${eventId}/reopen`, body, authenticated());
  }

  retryPaymentNotification(eventId: string, userId: string, body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/events/${eventId}/participants/${userId}/payment-notification/retry`, body, authenticated());
  }

  addFunction(eventId: string) {
    return this.http.get<any[]>(`${environment.apiUrl}/events/${eventId}/function-catalog`, authenticated());
  }

  promptAddEventFunction(eventId: string, body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/events/${eventId}/functions`, body, authenticated());
  }

  saveFunction(eventId: string, fnId: string, body: unknown) {
    return this.http.put<any>(`${environment.apiUrl}/events/${eventId}/functions/${fnId}`, body, authenticated());
  }

  deleteEventFunction(eventId: string, fnId: string) {
    return this.http.delete<{ id: string; removedAssignments: number }>(`${environment.apiUrl}/events/${eventId}/functions/${fnId}`, authenticated());
  }

  removeAssistant(eventId: string, userId: string) {
    return this.http.delete(`${environment.apiUrl}/events/${eventId}/assistants/${userId}`, authenticated());
  }

  addAssistant(eventId: string, body: unknown) {
    return this.http.post(`${environment.apiUrl}/events/${eventId}/assistants`, body, authenticated());
  }

  selectAssistantFloor(eventId: string, userId: string, body: unknown) {
    return this.http.put<any>(`${environment.apiUrl}/events/${eventId}/assistants/${userId}/floor`, body, authenticated());
  }

  unassignSpaceAssignment(eventId: string, assignmentId: string) {
    return this.http.delete<any>(`${environment.apiUrl}/events/${eventId}/assignments/${assignmentId}`, authenticated());
  }

  removeParticipantAssignment(eventId: string, userId: string) {
    return this.http.delete<any>(`${environment.apiUrl}/events/${eventId}/participants/${userId}/assignment`, authenticated());
  }

  changeAttendance(eventId: string, body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/events/${eventId}/presence`, body, authenticated());
  }

  savePaymentStatus(eventId: string, userId: string, body: unknown) {
    return this.http.put<any>(`${environment.apiUrl}/events/${eventId}/participants/${userId}/payment`, body, authenticated());
  }

  toggleItem(eventId: string, itemId: string, body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/events/${eventId}/checklist/${itemId}/toggle`, body, authenticated());
  }

  saveChecklistItem(eventId: string, itemId: string, body: unknown) {
    return this.http.put<any>(`${environment.apiUrl}/events/${eventId}/checklist/${itemId}`, body, authenticated());
  }

  deleteChecklistItem(eventId: string, itemId: string) {
    return this.http.delete(`${environment.apiUrl}/events/${eventId}/checklist/${itemId}`, authenticated());
  }

  saveCoordinationPhase(eventId: string, phase: CoordinationPhase) {
    const { prefix, ...body } = phase;
    return this.http.put<CoordinationPhase>(
      `${environment.apiUrl}/events/${eventId}/coordination-phases/${prefix}`, body, authenticated(),
    );
  }

  deleteCoordinationPhase(eventId: string, prefix: string, steps: number) {
    return this.http.delete<{ prefix: string; steps: number }>(
      `${environment.apiUrl}/events/${eventId}/coordination-phases/${prefix}`,
      { ...authenticated(), params: { steps } },
    );
  }

  addCoordinationSteps(eventId: string, steps: ({ key: string; description: string } & Partial<StepSettings>)[]) {
    return this.http.post<{ count: number }>(
      `${environment.apiUrl}/events/${eventId}/coordination-steps`, { steps }, authenticated(),
    );
  }

  editCoordinationStep(eventId: string, id: string, settings: StepSettings) {
    return this.http.put<{ description: string }>(
      `${environment.apiUrl}/events/${eventId}/coordination-steps/${id}`, settings, authenticated(),
    );
  }

  deleteCoordinationStep(eventId: string, id: string) {
    return this.http.delete<{ id: string }>(
      `${environment.apiUrl}/events/${eventId}/coordination-steps/${id}`, authenticated(),
    );
  }

  toggleCoordinationStep(eventId: string, id: string) {
    return this.http.post<{ checked: boolean }>(
      `${environment.apiUrl}/events/${eventId}/coordination-steps/${id}/toggle`, {}, authenticated(),
    );
  }

  addItem(eventId: string, body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/events/${eventId}/checklist`, body, authenticated());
  }
}
