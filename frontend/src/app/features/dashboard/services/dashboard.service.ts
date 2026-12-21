import { catchError, debounceTime, EMPTY, fromEvent, repeat, startWith, switchMap, timer } from "rxjs";
import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { environment } from "../../../../environments/environment";
import { authenticated } from "../../../core/interceptors/auth.interceptor";

@Injectable({ providedIn: "root" })
export class DashboardService {
  private readonly http = inject(HttpClient);

  liveAttendance(role: "COORDENADOR" | "PARTICIPANTE") {
    return fromEvent(document, "visibilitychange").pipe(
      startWith(null),
      switchMap(() => document.hidden ? EMPTY : this.waitForAttendance().pipe(
        catchError(() => timer(5000)),
        repeat({ delay: 50 }),
        debounceTime(150),
        startWith(null),
        switchMap(() => (role === "COORDENADOR" ? this.absences() : this.personalEvents())
          .pipe(catchError(() => EMPTY))),
      )),
    );
  }

  private waitForAttendance() {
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
