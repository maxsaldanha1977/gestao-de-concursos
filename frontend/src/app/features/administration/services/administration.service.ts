import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { environment } from "../../../../environments/environment";
import { authenticated } from "../../../core/interceptors/auth.interceptor";
import type { BoardAccount } from "../../board-report/models/board-report.model";

@Injectable({ providedIn: "root" })
export class AdministrationService {
  private readonly http = inject(HttpClient);

  loadMasterBoardAccounts() {
    return this.http.get<BoardAccount[]>(`${environment.apiUrl}/master/board-members`, authenticated());
  }

  createMasterBoardMember(body: unknown) {
    return this.http.post<BoardAccount>(`${environment.apiUrl}/master/board-members`, body, authenticated());
  }

  updateBoardMember(id: string, data: { name: string; email: string; phone: string }) {
    return this.http.put<BoardAccount>(`${environment.apiUrl}/master/board-members/${id}`, data, authenticated());
  }

  deleteBoardMember(id: string) {
    return this.http.delete<{ id: string }>(`${environment.apiUrl}/master/board-members/${id}`, authenticated());
  }

  loadMasterCoordinators() {
    return this.http.get<any[]>(`${environment.apiUrl}/master/coordinators`, authenticated());
  }

  loadMasterLogs() {
    return this.http.get<any[]>(`${environment.apiUrl}/master/logs`, authenticated());
  }

  createCoordinator(body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/master/coordinators`, body, authenticated());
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
