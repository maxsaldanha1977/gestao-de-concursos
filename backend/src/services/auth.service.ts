import type { SessionUser } from "../models/session.model";
import { AccessService } from "./access.service";
import { Injectable, ForbiddenException } from "@nestjs/common";
import {
  LoginDto,
  CoordinatorRecoveryDto,
  CoordinatorRegistrationDto,
  ChangePasswordDto,
  MasterSetupDto,
} from "../models/auth.dto";

@Injectable()
export class AuthService {
  constructor(private api: AccessService) {}

  login(d: LoginDto) {
    return this.api.login(d);
  }

  registerCoordinator(ip: string, d: CoordinatorRegistrationDto) {
    return this.api.registerCoordinator(ip, d);
  }

  forgotPassword(ip: string, d: CoordinatorRecoveryDto) {
    this.api.requestCoordinatorRecovery(d.email, ip);
    return {
      message: "Se houver uma conta apta, a senha provisória será enviada ao WhatsApp cadastrado.",
    };
  }

  changePassword(actor: SessionUser, d: ChangePasswordDto) {
    if (actor.role === "MASTER" || (!actor.mustChangePassword && actor.role !== "COORDENADOR"))
      throw new ForbiddenException("Use a configuração inicial de credenciais master");
    return this.api.changePassword(actor.sub, d.password, actor.passwordSessionVersion, d.currentPassword);
  }

  masterSetup(actor: SessionUser, d: MasterSetupDto) {
    if (actor.role !== "MASTER" || !actor.mustChangePassword)
      throw new ForbiddenException("Nenhuma configuração inicial pendente");
    return this.api.completeMasterSetup(actor.sub, d.email, d.password);
  }
}
