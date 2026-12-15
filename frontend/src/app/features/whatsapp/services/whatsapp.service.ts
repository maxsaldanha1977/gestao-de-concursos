import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { environment } from "../../../../environments/environment";
import { authenticated } from "../../../core/interceptors/auth.interceptor";
import type { WhatsAppBackup, WhatsAppSettings } from "../models/whatsapp.model";

@Injectable({ providedIn: "root" })
export class WhatsappService {
  private readonly http = inject(HttpClient);

  private readonly endpoint = environment.apiUrl + "/whatsapp/settings";

  backups(page: number) {
    return this.http.get<{ items: WhatsAppBackup[]; hasMore: boolean }>(
      this.endpoint + "/backups", { ...authenticated(), params: { page } },
    );
  }

  download(id: string) {
    return this.http.get(this.endpoint + "/backups/" + id, { ...authenticated(), responseType: "blob" });
  }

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
