import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { environment } from "../../../../environments/environment";
import { authenticated } from "../../../core/interceptors/auth.interceptor";
import type { WhatsAppSettings } from "../models/whatsapp.model";

@Injectable({ providedIn: "root" })
export class WhatsappService {
  private readonly http = inject(HttpClient);

  private readonly endpoint = environment.apiUrl + "/whatsapp/settings";

  status(background = false) {
    return this.http.get<WhatsAppSettings>(this.endpoint, authenticated({ background }));
  }

  disconnect() {
    return this.http.delete(this.endpoint + "/connection", authenticated());
  }

  saveUrl(url: string) {
    return this.http.put<{ publicUrl: string }>(this.endpoint + "/invitation-url", { url }, authenticated());
  }

  pair(phone: string) {
    return this.http.post<{ qrCode: string | null }>(this.endpoint + "/pair", { phone }, authenticated());
  }
}
