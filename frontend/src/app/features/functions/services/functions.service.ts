import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { environment } from "../../../../environments/environment";
import { authenticated } from "../../../core/interceptors/auth.interceptor";

@Injectable({ providedIn: "root" })
export class FunctionsService {
  private readonly http = inject(HttpClient);

  loadCoordinatorFunctions() {
    return this.http.get<any[]>(`${environment.apiUrl}/functions`, authenticated());
  }

  createCoordinatorFunction(body: unknown) {
    return this.http.post<any>(`${environment.apiUrl}/functions`, body, authenticated());
  }

  saveCoordinatorFunction(fnId: string, body: unknown) {
    return this.http.put<any>(`${environment.apiUrl}/functions/${fnId}`, body, authenticated());
  }

  deleteCoordinatorFunction(fnId: string) {
    return this.http.delete<any>(`${environment.apiUrl}/functions/${fnId}`, authenticated());
  }
}
