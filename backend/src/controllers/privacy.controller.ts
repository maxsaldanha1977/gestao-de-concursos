import type { AuthenticatedRequest } from "../models/session.model";
import { AuthGuard } from "../middlewares/auth.guard";
import { SetMetadata, Controller, UseGuards, Req, Param } from "@nestjs/common";
import { PrivacyService } from "../services/privacy.service";
import { privacyRoutes } from "../routes/privacy.routes";

@Controller(privacyRoutes.base)
@UseGuards(AuthGuard)
export class PrivacyController {
  constructor(private readonly service: PrivacyService) {}

  @privacyRoutes.subscription async subscription(@Req() r: AuthenticatedRequest) {
    return this.service.subscription(r.user);
  }

  @SetMetadata("participantAccess", true)
  @privacyRoutes.requestDeletion async requestDeletion(@Req() r: AuthenticatedRequest) {
    return this.service.requestDeletion(r.user);
  }

  @privacyRoutes.deleteParticipant async deleteParticipant(
    @Req() r: AuthenticatedRequest,
    @Param("userId") userId: string,
  ) {
    return this.service.deleteParticipant(r.user, userId);
  }
}
