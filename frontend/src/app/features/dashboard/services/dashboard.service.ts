import { catchError, debounceTime, EMPTY, fromEvent, map, repeat, startWith, switchMap, timer } from "rxjs";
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
      switchMap(() => document.hidden ? EMPTY : this.attendanceChanges().pipe(
        startWith(null),
        switchMap(() => (role === "COORDENADOR" ? this.absences() : this.personalEvents())
          .pipe(catchError(() => EMPTY))),
      )),
    );
  }

  attendanceChanges() {
    return this.waitForAttendance().pipe(
      map(result => result?.changed === true),
      catchError(() => timer(5000).pipe(map(() => false))),
      repeat({ delay: 50 }),
      debounceTime(150),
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
