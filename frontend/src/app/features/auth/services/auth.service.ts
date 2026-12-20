import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { environment } from "../../../../environments/environment";
import { authenticated } from "../../../core/interceptors/auth.interceptor";
import type { AuthResponse, CoordinatorSignup, ParticipantSignup, Credentials } from "../models/auth.model";

@Injectable({ providedIn: "root" })
export class AuthService {
  private readonly http = inject(HttpClient);

  registerCoordinator(body: CoordinatorSignup) {
    return this.http.post<{ message: string }>(`${environment.apiUrl}/auth/coordinator-registrations`, body);
  }

  registerParticipant(body: ParticipantSignup) {
    return this.http.post<{ message: string }>(`${environment.apiUrl}/auth/participant-registrations`, body);
  }

  coordinatorContact(coordinator: string) {
    return this.http.post<{ name: string; email: string }>(
      `${environment.apiUrl}/auth/coordinator-contact`, { coordinator },
    );
  }

  forgotPassword(body: Pick<Credentials, "email">) {
    return this.http.post<{ message: string }>(`${environment.apiUrl}/auth/forgot-password`, body);
  }

  login(body: Credentials) {
    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/login`, body);
  }

  changePassword(body: Pick<Credentials, "password"> & { currentPassword?: string }) {
    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/change-password`, body, authenticated());
  }

  completeMasterSetup(body: Credentials) {
    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/master-setup`, body, authenticated());
  }
}
