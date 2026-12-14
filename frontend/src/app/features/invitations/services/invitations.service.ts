import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { environment } from "../../../../environments/environment";
import type { EventInvitation } from "../models/invitations.model";

@Injectable({ providedIn: "root" })
export class InvitationsService {
  private readonly http = inject(HttpClient);

  preview(code: string, rsvp: boolean) {
    const endpoint = rsvp ? "event-rsvps" : "event-invitations";
    return this.http.post<EventInvitation>(`${environment.apiUrl}/${endpoint}/preview`, { code });
  }

  confirm(code: string, rsvp: boolean, confirmed: boolean) {
    const path = rsvp ? "event-rsvps/respond" : "event-invitations/confirm";
    return this.http.post<{ registrationUrl?: string }>(`${environment.apiUrl}/${path}`, rsvp ? { code, confirmed } : { code });
  }
}
