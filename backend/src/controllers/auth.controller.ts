import type { AuthenticatedRequest } from "../models/session.model";
import { AuthGuard } from "../middlewares/auth.guard";
import { AuthService } from "../services/auth.service";
import { Header, StreamableFile, Controller, Body, HttpCode, Req, UseGuards, SetMetadata } from "@nestjs/common";
import {
  LoginDto,
  RecoveryDownloadDto,
  CoordinatorRecoveryDto,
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

  @authRoutes.forgotPassword
  @HttpCode(202)
  forgotPassword(@Req() r: { ip: string }, @Body() d: CoordinatorRecoveryDto) {
    return this.service.forgotPassword(r.ip, d);
  }

  @authRoutes.downloadRecovery
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async downloadRecovery(@Body() body: RecoveryDownloadDto) {
    const pdf = await this.service.downloadRecovery(body.code);
    return new StreamableFile(pdf, { type: "application/pdf", disposition: 'attachment; filename="senha-provisoria.pdf"' });
  }

  @authRoutes.changePassword @UseGuards(AuthGuard) @SetMetadata("boardAccess", true) changePassword(
    @Req() r: AuthenticatedRequest,
    @Body() d: ChangePasswordDto,
  ) {
    return this.service.changePassword(r.user, d);
  }

  @authRoutes.masterSetup @UseGuards(AuthGuard) masterSetup(
    @Req() r: AuthenticatedRequest,
    @Body() d: MasterSetupDto,
  ) {
    return this.service.masterSetup(r.user, d);
  }
}
