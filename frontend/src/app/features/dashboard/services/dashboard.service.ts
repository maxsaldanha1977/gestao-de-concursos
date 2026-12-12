import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { environment } from "../../../../environments/environment";
import { authenticated } from "../../../core/interceptors/auth.interceptor";

@Injectable({ providedIn: "root" })
export class DashboardService {
  private readonly http = inject(HttpClient);

  absences() {
    return this.http.get<any[]>(`${environment.apiUrl}/dashboard/absences`, authenticated());
  }

  personalEvents() {
    return this.http.get<any>(`${environment.apiUrl}/dashboard/me`, authenticated());
  }
}
