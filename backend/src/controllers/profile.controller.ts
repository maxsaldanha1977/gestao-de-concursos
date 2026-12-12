import type { AuthenticatedRequest } from "../models/session.model";
import { AuthGuard } from "../middlewares/auth.guard";
import { Controller, UseGuards, Req, Body } from "@nestjs/common";
import { ProfileService } from "../services/profile.service";
import { RpaTemplateDto, ProfileDto, ParticipantRegistrationLinksDto } from "../models/profile.dto";
import { profileRoutes } from "../routes/profile.routes";

@Controller(profileRoutes.base)
@UseGuards(AuthGuard)
export class ProfileController {
  constructor(private readonly service: ProfileService) {}

  @profileRoutes.read async read(@Req() r: AuthenticatedRequest) {
    return this.service.read(r.user);
  }

  @profileRoutes.readRpaTemplate
  async readRpaTemplate(@Req() r: AuthenticatedRequest) {
    return this.service.readRpaTemplate(r.user);
  }

  @profileRoutes.updateRpaTemplate
  async updateRpaTemplate(@Req() r: AuthenticatedRequest, @Body() d: RpaTemplateDto) {
    return this.service.updateRpaTemplate(r.user, d);
  }

  @profileRoutes.update async update(@Req() r: AuthenticatedRequest, @Body() d: ProfileDto) {
    return this.service.update(r.user, d);
  }

  @profileRoutes.updateParticipantRegistrationLinks
  async updateParticipantRegistrationLinks(
    @Req() r: AuthenticatedRequest,
    @Body() d: ParticipantRegistrationLinksDto,
  ) {
    return this.service.updateParticipantRegistrationLinks(r.user, d);
  }

  @profileRoutes.connectGoogleForms
  async connectGoogleForms(@Req() r: AuthenticatedRequest) {
    return this.service.connectGoogleForms(r.user);
  }
}
