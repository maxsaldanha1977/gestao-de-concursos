import { APP_INTERCEPTOR, NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { ValidationPipe } from "@nestjs/common";
import { webOrigin } from "./config/environment";
import { AccessService } from "./services/access.service";
import { AuditInterceptor } from "./middlewares/audit.interceptor";
import { AuthController } from "./controllers/auth.controller";
import { AuthGuard } from "./middlewares/auth.guard";
import { AuthService } from "./services/auth.service";
import { CoordinatorFunctionsController } from "./controllers/coordinator-functions.controller";
import { CoordinatorFunctionsService } from "./services/coordinator-functions.service";
import { DashboardController } from "./controllers/dashboard.controller";
import { DashboardService } from "./services/dashboard.service";
import { Db } from "./repositories/database.repository";
import { EventBoardController } from "./controllers/event-board.controller";
import { EventBoardService } from "./services/event-board.service";
import { EventInvitationsController } from "./controllers/event-invitations.controller";
import { EventInvitationsService } from "./services/event-invitations.service";
import { EventNoticesController } from "./controllers/event-notices.controller";
import { EventNoticesService } from "./services/event-notices.service";
import { EventRsvpController } from "./controllers/event-rsvp.controller";
import { RsvpResponseService } from "./services/rsvp-response.service";
import { EventRsvpService } from "./services/event-rsvp.service";
import { EventsController } from "./controllers/events.controller";
import { EventsService } from "./services/events.service";
import { GoogleFormsOAuthController } from "./controllers/google-forms-oauth.controller";
import { GoogleFormsOAuthService } from "./services/google-forms-oauth.service";
import { GoogleFormsSyncService } from "./services/google-forms-sync.service";
import { JwtModule } from "@nestjs/jwt";
import { MasterController } from "./controllers/master.controller";
import { MasterService } from "./services/master.service";
import { Module } from "@nestjs/common";
import { ParticipantFormWebhookGuard } from "./middlewares/participant-form-webhook.guard";
import { ParticipantRegistrationService } from "./services/participant-registration.service";
import { ParticipantRegistrationWebhookController } from "./controllers/participant-registration-webhook.controller";
import { ParticipantRegistrationWebhookService } from "./services/participant-registration-webhook.service";
import { ParticipantsController } from "./controllers/participants.controller";
import { ParticipantsService } from "./services/participants.service";
import { PrivacyController } from "./controllers/privacy.controller";
import { PrivacyService } from "./services/privacy.service";
import { ProfileController } from "./controllers/profile.controller";
import { ProfileService } from "./services/profile.service";
import { WhatsAppSettingsController } from "./controllers/whatsapp-settings.controller";
import { WhatsAppSettingsService } from "./services/whatsapp-settings.service";
import { jwtSecret } from "./config/auth.config";

@Module({
  imports: [JwtModule.register({ secret: jwtSecret, signOptions: { expiresIn: "8h" } })],
  controllers: [
    AuthController,
    EventsController,
    EventBoardController,
    ParticipantsController,
    EventInvitationsController,
    EventRsvpController,
    EventNoticesController,
    WhatsAppSettingsController,
    ParticipantRegistrationWebhookController,
    GoogleFormsOAuthController,
    CoordinatorFunctionsController,
    DashboardController,
    ProfileController,
    PrivacyController,
    MasterController,
  ],
  providers: [
    AuthService,
    EventBoardService,
    EventsService,
    WhatsAppSettingsService,
    EventNoticesService,
    RsvpResponseService,
    EventInvitationsService,
    ParticipantsService,
    ParticipantRegistrationWebhookService,
    GoogleFormsOAuthService,
    CoordinatorFunctionsService,
    DashboardService,
    ProfileService,
    PrivacyService,
    MasterService,
    Db,
    AccessService,
    AuthGuard,
    ParticipantFormWebhookGuard,
    ParticipantRegistrationService,
    GoogleFormsSyncService,
    EventRsvpService,
    AuditInterceptor,
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
})
export class AppModule {}

export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.useBodyParser("json", { limit: "10mb" });
  app.setGlobalPrefix("api/v1");
  app
    .getHttpAdapter()
    .getInstance()
    .get(
      "/",
      (
        _request: unknown,
        response: {
          status: (code: number) => {
            type: (contentType: string) => { send: (body: string) => void };
          };
        },
      ) => {
        response
          .status(200)
          .type("html")
          .send(
            `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Gestão de Concursos API</title><body><h1>API Gestão de Concursos</h1><p>Interface: <a href="${webOrigin}">${webOrigin}</a></p><p>API: <a href="/api/v1">/api/v1</a></p></body></html>`,
          );
      },
    );
  app.enableCors({ origin: webOrigin });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  return app;
}
