import type { AuthenticatedRequest } from "../models/session.model";
import { AuthGuard } from "../middlewares/auth.guard";
import { Controller, UseGuards, Header, Req, Body, Query, Param, StreamableFile } from "@nestjs/common";
import { WhatsAppSenderDto, WhatsAppInvitationUrlDto } from "../models/whatsapp.dto";
import { WhatsAppSettingsService } from "../services/whatsapp-settings.service";
import { whatsAppSettingsRoutes } from "../routes/whatsapp-settings.routes";

@Controller(whatsAppSettingsRoutes.base)
@UseGuards(AuthGuard)
export class WhatsAppSettingsController {
  constructor(private readonly service: WhatsAppSettingsService) {}

  @whatsAppSettingsRoutes.status
  @Header("Cache-Control", "no-store")
  async status(@Req() r: AuthenticatedRequest) {
    return this.service.status(r.user);
  }

  @whatsAppSettingsRoutes.backups
  @Header("Cache-Control", "no-store")
  backups(@Req() r: AuthenticatedRequest, @Query("page") page = "0") {
    return this.service.backups(r.user, Number(page));
  }

  @whatsAppSettingsRoutes.download
  @Header("Cache-Control", "no-store")
  async download(@Req() r: AuthenticatedRequest, @Param("id") id: string) {
    const pdf = await this.service.download(r.user, id);
    return new StreamableFile(pdf, { type: "application/pdf", disposition: 'attachment; filename="whatsapp.pdf"' });
  }

  @whatsAppSettingsRoutes.pair
  @Header("Cache-Control", "no-store")
  async pair(@Req() r: AuthenticatedRequest, @Body() dto: WhatsAppSenderDto) {
    return this.service.pair(r.user, dto);
  }

  @whatsAppSettingsRoutes.disconnect
  async disconnect(@Req() r: AuthenticatedRequest) {
    return this.service.disconnect(r.user);
  }

  @whatsAppSettingsRoutes.saveUrl
  async saveUrl(@Req() r: AuthenticatedRequest, @Body() dto: WhatsAppInvitationUrlDto) {
    return this.service.saveUrl(r.user, dto);
  }
}
