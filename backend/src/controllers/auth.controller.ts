import { CoordinatorContactDto, ParticipantSignupDto } from "../models/participants.dto";
import type { AuthenticatedRequest } from "../models/session.model";
import { AuthGuard } from "../middlewares/auth.guard";
import { AuthService } from "../services/auth.service";
import { Controller, Body, HttpCode, Req, UseGuards, SetMetadata } from "@nestjs/common";
import {
  LoginDto,
  CoordinatorRecoveryDto,
  CoordinatorRegistrationDto,
  ChangePasswordDto,
  MasterSetupDto,
} from "../models/auth.dto";
import { authRoutes } from "../routes/auth.routes";

@Controller(authRoutes.base)
export class AuthController {
  constructor(private readonly service: AuthService) {}

  @authRoutes.login login(@Body() d: LoginDto) {
    return this.service.login(d);
  }

  @authRoutes.registerCoordinator
  @HttpCode(202)
  registerCoordinator(@Req() r: { ip: string }, @Body() d: CoordinatorRegistrationDto) {
    return this.service.registerCoordinator(r.ip, d);
  }

  @authRoutes.registerParticipant
  @HttpCode(202)
  registerParticipant(@Req() r: { ip: string }, @Body() d: ParticipantSignupDto) {
    return this.service.registerParticipant(r.ip, d);
  }

  @authRoutes.coordinatorContact
  @HttpCode(200)
  coordinatorContact(@Req() r: { ip: string }, @Body() d: CoordinatorContactDto) {
    return this.service.coordinatorContact(r.ip, d.coordinator);
  }

  @authRoutes.forgotPassword
  @HttpCode(202)
  forgotPassword(@Req() r: { ip: string }, @Body() d: CoordinatorRecoveryDto) {
    return this.service.forgotPassword(r.ip, d);
  }

  @SetMetadata("participantAccess", true)
  @SetMetadata("passwordSetup", "personal")
  @authRoutes.changePassword @UseGuards(AuthGuard) @SetMetadata("boardAccess", true) changePassword(
    @Req() r: AuthenticatedRequest,
    @Body() d: ChangePasswordDto,
  ) {
    return this.service.changePassword(r.user, d);
  }

  @SetMetadata("passwordSetup", "master")
  @authRoutes.masterSetup @UseGuards(AuthGuard) masterSetup(
    @Req() r: AuthenticatedRequest,
    @Body() d: MasterSetupDto,
  ) {
    return this.service.masterSetup(r.user, d);
  }
}
