import type { SessionUser } from "../models/session.model";
import { AccessService } from "./access.service";
import { Injectable, ForbiddenException } from "@nestjs/common";
import {
  LoginDto,
  CoordinatorRecoveryDto,
  ChangePasswordDto,
  MasterSetupDto,
} from "../models/auth.dto";

@Injectable()
export class AuthService {
  constructor(private api: AccessService) {}

  login(d: LoginDto) {
    return this.api.login(d);
  }

  forgotPassword(ip: string, d: CoordinatorRecoveryDto) {
    this.api.requestCoordinatorRecovery(d.email, ip);
    return {
      message: "Se houver uma conta apta, a senha provisória será enviada ao WhatsApp cadastrado.",
    };
  }

  downloadRecovery(code: string) {
    return this.api.downloadRecovery(code);
  }

  changePassword(actor: SessionUser, d: ChangePasswordDto) {
    if (actor.role === "MASTER" || !actor.mustChangePassword)
      throw new ForbiddenException("Use a configuração inicial de credenciais master");
    return this.api.changePassword(actor.sub, d.password, actor.passwordSessionVersion);
  }

  masterSetup(actor: SessionUser, d: MasterSetupDto) {
    if (actor.role !== "MASTER" || !actor.mustChangePassword)
      throw new ForbiddenException("Nenhuma configuração inicial pendente");
    return this.api.completeMasterSetup(actor.sub, d.email, d.password);
  }
}
