import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { environment } from "../../../../environments/environment";
import { authenticated } from "../../../core/interceptors/auth.interceptor";

@Injectable({ providedIn: "root" })
export class DashboardService {
  private readonly http = inject(HttpClient);

  waitForAttendance() {
    return this.http.get<{ changed: boolean }>(
      `${environment.apiUrl}/dashboard/attendance-changes`, authenticated({ background: true }),
    );
  }

  absences() {
    return this.http.get<any[]>(`${environment.apiUrl}/dashboard/absences`, authenticated({ background: true }));
  }

  personalEvents() {
    return this.http.get<any>(`${environment.apiUrl}/dashboard/me`, authenticated({ background: true }));
  }
}
