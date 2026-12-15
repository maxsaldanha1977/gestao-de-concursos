import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { environment } from "../../../../environments/environment";
import { authenticated } from "../../../core/interceptors/auth.interceptor";
import type { AuthResponse, Credentials } from "../models/auth.model";

@Injectable({ providedIn: "root" })
export class AuthService {
  private readonly http = inject(HttpClient);

  forgotPassword(body: Pick<Credentials, "email">) {
    return this.http.post<{ message: string }>(`${environment.apiUrl}/auth/forgot-password`, body);
  }

  downloadRecovery(code: string) {
    return this.http.post(`${environment.apiUrl}/auth/recovery-pdf`, { code }, { responseType: "blob" });
  }

  login(body: Credentials) {
    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/login`, body);
  }

  changeTemporaryPassword(body: Pick<Credentials, "password">) {
    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/change-password`, body, authenticated());
  }

  completeMasterSetup(body: Credentials) {
    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/master-setup`, body, authenticated());
  }
}
