import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { environment } from "../../../../environments/environment";
import { authenticated } from "../../../core/interceptors/auth.interceptor";
import type { RpaTemplateConfig } from "../models/payments.model";

@Injectable({ providedIn: "root" })
export class PaymentsService {
  private readonly http = inject(HttpClient);

  loadRpaTemplate() {
    return this.http.get<{ rpaTemplate: Partial<RpaTemplateConfig> | null }>(`${environment.apiUrl}/users/me/rpa-template`, authenticated());
  }

  saveRpaTemplate(body: unknown) {
    return this.http.put<{ rpaTemplate: Partial<RpaTemplateConfig> }>(`${environment.apiUrl}/users/me/rpa-template`, body, authenticated());
  }
}
