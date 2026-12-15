import type { CoordinatorRegistration } from "../models/coordinator-registration";
import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { environment } from "../../../../environments/environment";
import { authenticated } from "../../../core/interceptors/auth.interceptor";

@Injectable({ providedIn: "root" })
export class AdministrationService {
  private readonly http = inject(HttpClient);

  loadMasterCoordinators() {
    return this.http.get<any[]>(`${environment.apiUrl}/master/coordinators`, authenticated());
  }

  loadMasterLogs() {
    return this.http.get<any[]>(`${environment.apiUrl}/master/logs`, authenticated());
  }

  pendingCoordinators() {
    return this.http.get<CoordinatorRegistration[]>(`${environment.apiUrl}/master/coordinator-registrations`, authenticated());
  }

  approveCoordinator(registrationId: string, monthlyFee: number) {
    return this.http.post(`${environment.apiUrl}/master/coordinators`, { registrationId, monthlyFee }, authenticated());
  }

  rejectCoordinator(id: string) {
    return this.http.delete(`${environment.apiUrl}/master/coordinator-registrations/${id}`, authenticated());
  }

  editCoordinator(coordinatorId: string, body: unknown) {
    return this.http.patch<any>(`${environment.apiUrl}/master/coordinators/${coordinatorId}`, body, authenticated());
  }

  createCoordinatorInvoice(coordinatorId: string, body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/master/coordinators/${coordinatorId}/invoices`, body, authenticated());
  }

  setInvoicePaid(coordinatorId: string, invoiceId: string, body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/master/coordinators/${coordinatorId}/invoices/${invoiceId}/paid`, body, authenticated());
  }

  deleteCoordinator(coordinatorId: string) {
    return this.http.delete<any>(`${environment.apiUrl}/master/coordinators/${coordinatorId}`, authenticated());
  }

  updateMasterCredentials(body: unknown) {
    return this.http.patch<any>(`${environment.apiUrl}/master/credentials`, body, authenticated());
  }
}
