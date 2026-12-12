import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { environment } from "../../../../environments/environment";
import { authenticated } from "../../../core/interceptors/auth.interceptor";

@Injectable({ providedIn: "root" })
export class EventsService {
  private readonly http = inject(HttpClient);

  loadOrganizers() {
    return this.http.get<string[]>(`${environment.apiUrl}/events/organizers`, authenticated());
  }

  listEvents() {
    return this.http.get<any[]>(`${environment.apiUrl}/events`, authenticated());
  }

  updateEvent(editingEventId: string, body: unknown) {
    return this.http.put<any>(`${environment.apiUrl}/events/${editingEventId}`, body, authenticated());
  }

  createEvent(body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/events`, body, authenticated());
  }

  deleteEvent(eventId: string) {
    return this.http.delete(`${environment.apiUrl}/events/${eventId}`, authenticated());
  }

  loadNotifications(eventId: string) {
    return this.http.get<any[]>(`${environment.apiUrl}/events/${eventId}/notifications`, authenticated());
  }
}
