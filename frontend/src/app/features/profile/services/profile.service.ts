import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { environment } from "../../../../environments/environment";
import { authenticated } from "../../../core/interceptors/auth.interceptor";

@Injectable({ providedIn: "root" })
export class ProfileService {
  private readonly http = inject(HttpClient);

  loadCoordinatorSubscription() {
    return this.http.get<any>(`${environment.apiUrl}/privacy/subscription`, authenticated());
  }

  loadOwnProfile() {
    return this.http.get<any>(`${environment.apiUrl}/users/me`, authenticated());
  }

  requestCoordinatorDeletion(body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/privacy/deletion-request`, body, authenticated());
  }

  saveProfile(body: unknown) {
    return this.http.patch<any>(`${environment.apiUrl}/users/me`, body, authenticated());
  }

  saveParticipantRegistrationLinks(body: unknown) {
    return this.http.put<any>(`${environment.apiUrl}/users/me/participant-registration-links`, body, authenticated());
  }

  connectGoogleForms(body: unknown) {
    return this.http.post<{ authorizationUrl: string }>(`${environment.apiUrl}/users/me/google-forms/connect`, body, authenticated());
  }
}
