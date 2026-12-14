import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { environment } from "../../../../environments/environment";
import { authenticated } from "../../../core/interceptors/auth.interceptor";
import type { BoardAccount, BoardMember, BoardEventReport } from "../models/board-report.model";

@Injectable({ providedIn: "root" })
export class BoardReportService {
  private readonly http = inject(HttpClient);

  loadBoardAccounts() {
    return this.http.get<BoardAccount[]>(`${environment.apiUrl}/banca/board-members`, authenticated());
  }

  createBoardMember(body: unknown) {
    return this.http.post<BoardAccount>(`${environment.apiUrl}/banca/board-members`, body, authenticated());
  }

  updateBoardMember(id: string, data: { name: string; email: string; phone: string }) {
    return this.http.put<BoardAccount>(`${environment.apiUrl}/banca/board-members/${id}`, data, authenticated());
  }

  deleteBoardMember(id: string) {
    return this.http.delete<{ id: string }>(`${environment.apiUrl}/banca/board-members/${id}`, authenticated());
  }

  loadBoardReports() {
    return this.http.get<BoardEventReport[]>(`${environment.apiUrl}/banca/events`, authenticated());
  }

  addBoardMember(eventId: string, body: unknown) {
    return this.http.post<BoardMember>(`${environment.apiUrl}/banca/events/${eventId}/responsaveis`, body, authenticated());
  }

  removeBoardMember(eventId: string, userId: string) {
    return this.http.delete(`${environment.apiUrl}/banca/events/${eventId}/responsaveis/${userId}`, authenticated());
  }
}
