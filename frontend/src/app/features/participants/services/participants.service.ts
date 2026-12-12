import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { environment } from "../../../../environments/environment";
import { authenticated } from "../../../core/interceptors/auth.interceptor";
import type { DirectoryParticipant } from "../models/participants.model";

@Injectable({ providedIn: "root" })
export class ParticipantsService {
  private readonly http = inject(HttpClient);

  deleteParticipantData(userId: string) {
    return this.http.delete<any>(`${environment.apiUrl}/privacy/participants/${userId}`, authenticated());
  }

  loadParticipantRoster() {
    return this.http.get<any[]>(`${environment.apiUrl}/participants`, authenticated());
  }

  loadRegistrationRequests() {
    return this.http.get<any[]>(`${environment.apiUrl}/participants/registration-requests`, authenticated());
  }

  approveParticipantRegistration(requestId: string, body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/participants/registration-requests/${requestId}/approve`, body, authenticated());
  }

  rejectParticipantRegistration(requestId: string, body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/participants/registration-requests/${requestId}/reject`, body, authenticated());
  }

  retryRegistrationNotification(requestId: string, body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/participants/registration-requests/${requestId}/retry-notification`, body, authenticated());
  }

  loadParticipantDirectory() {
    return this.http.get<DirectoryParticipant[]>(`${environment.apiUrl}/participants/directory`, authenticated());
  }

  saveRosterParticipant(participantId: string, body: unknown) {
    return this.http.put<any>(`${environment.apiUrl}/participants/${participantId}`, body, authenticated());
  }

  addRosterParticipant(body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/participants`, body, authenticated());
  }

  removeRosterParticipant(participantId: string) {
    return this.http.delete(`${environment.apiUrl}/participants/${participantId}`, authenticated());
  }
}
