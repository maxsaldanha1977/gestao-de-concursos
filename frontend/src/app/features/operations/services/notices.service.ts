import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { environment } from "../../../../environments/environment";
import { authenticated } from "../../../core/interceptors/auth.interceptor";
import type { ManualNoticeType, NoticeMessages, NoticeResult } from "../models/operations.model";

@Injectable({ providedIn: "root" })
export class NoticesService {
  private readonly http = inject(HttpClient);

  private endpoint(eventId: string) {
    return `${environment.apiUrl}/events/${eventId}/notices`;
  }

  messages(eventId: string) {
    return this.http.get<NoticeMessages>(this.endpoint(eventId) + "/messages", authenticated());
  }

  saveMessages(eventId: string, messages: Omit<NoticeMessages, "registration"> & { registration?: string }) {
    return this.http.put<NoticeMessages>(this.endpoint(eventId) + "/messages", messages, authenticated());
  }

  reminder(eventId: string, rsvpLeadDays: number) {
    return this.http.put<{ rsvpLeadDays: number }>(this.endpoint(eventId) + "/reminder", { rsvpLeadDays }, authenticated());
  }

  send(eventId: string, body: { type: ManualNoticeType; all: boolean; participantIds?: string[] }) {
    return this.http.post<{ results: NoticeResult[] }>(this.endpoint(eventId), body, authenticated());
  }
}
