import { environment } from "../config/environment";
import * as googleFormsSyncRepository from "../repositories/google-forms-sync.repository";
import { Db } from "../repositories/database.repository";
import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from "@nestjs/common";
import { ParticipantRegistrationService } from "./participant-registration.service";
import { decryptGoogleRefreshToken } from "./google-tokens.service";
import { normalizeGoogleFormPixType } from "../utils/google-forms";
import { googleApiJson } from "./google-api.service";

@Injectable()
export class GoogleFormsSyncService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GoogleFormsSyncService.name);
  private timer: NodeJS.Timeout | null = null;
  private syncing = false;
  constructor(
    private db: Db,
    private registrations: ParticipantRegistrationService,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => {
      void this.syncConnectedForms();
    }, 60_000);
    this.timer.unref();
    void this.syncConnectedForms();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
  private async refreshAccessToken(encryptedRefreshToken: string) {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: environment.GOOGLE_OAUTH_CLIENT_ID || "",
        client_secret: environment.GOOGLE_OAUTH_CLIENT_SECRET || "",
        refresh_token: decryptGoogleRefreshToken(encryptedRefreshToken),
        grant_type: "refresh_token",
      }),
    });
    const result: any = await response.json();
    if (!response.ok || !result.access_token)
      throw new Error(
        `A renovação do acesso Google falhou: ${result.error_description || result.error || "reconecte a conta."}`,
      );
    return String(result.access_token);
  }
  private async syncCoordinator(coordinator: any) {
    const questionMap = coordinator.participantGoogleQuestionMap as Record<string, string> | null;
    if (!questionMap || !coordinator.participantGoogleLastSyncAt)
      throw new Error("Reconecte a conta Google para atualizar a configuração.");
    const accessToken = await this.refreshAccessToken(coordinator.participantGoogleRefreshToken);
    const syncStartedAt = new Date();
    const cursor = new Date(
      coordinator.participantGoogleLastSyncAt.getTime() - 60_000,
    ).toISOString();
    let pageToken = "";
    let responseSyncError: string | null = null;
    do {
      const url = new URL(
        `https://forms.googleapis.com/v1/forms/${encodeURIComponent(coordinator.participantRegistrationFormId)}/responses`,
      );
      url.searchParams.set("filter", `timestamp >= ${cursor}`);
      url.searchParams.set("pageSize", "500");
      if (pageToken) url.searchParams.set("pageToken", pageToken);
      const page = await googleApiJson(url.toString(), accessToken);
      for (const response of page.responses || []) {
        try {
          if (!response.responseId)
            throw new Error("Uma resposta do formulário não possui identificador.");
          const answers: Record<string, string> = {};
          for (const [questionId, answer] of Object.entries(response.answers || {})) {
            const title = questionMap[questionId];
            const values = (answer as any).textAnswers?.answers || [];
            if (title)
              answers[title] = values
                .map((item: any) => String(item.value || "").trim())
                .filter(Boolean)
                .join(", ");
          }
          await this.registrations.acceptForCoordinator(coordinator.id, {
            coordinatorEmail: coordinator.email,
            name: answers["Nome completo"] || "",
            email: answers["E-mail"] || "",
            cpf: answers["CPF"] || "",
            phone: answers["WhatsApp"] || "",
            pixKey: answers["Chave PIX"] || "",
            pixKeyType: normalizeGoogleFormPixType(answers["Tipo de chave"]),
            responseId: `${coordinator.participantRegistrationFormId}:${response.responseId}`,
          });
        } catch (error: any) {
          responseSyncError ||= String(error?.message || error).slice(0, 500);
        }
      }
      pageToken = String(page.nextPageToken || "");
    } while (pageToken);
    await googleFormsSyncRepository.updateUserForSyncCoordinator(
      this.db,
      coordinator,
      responseSyncError,
      syncStartedAt,
    );
  }
  async syncConnectedForms() {
    if (this.syncing) return;
    this.syncing = true;
    try {
      const coordinators = await googleFormsSyncRepository.listUserForSyncConnectedForms(this.db);
      for (const coordinator of coordinators) {
        try {
          await this.syncCoordinator(coordinator);
        } catch (error: any) {
          const message = String(error?.message || error).slice(0, 500);
          await googleFormsSyncRepository.updateUserForSyncConnectedForms(
            this.db,
            coordinator,
            message,
          );
          this.logger.error(`Falha na sincronização do coordenador ${coordinator.id}: ${message}`);
        }
      }
    } catch (error: any) {
      this.logger.error(
        `Falha ao consultar formulários conectados: ${String(error?.message || error).slice(0, 500)}`,
      );
    } finally {
      this.syncing = false;
    }
  }
}
