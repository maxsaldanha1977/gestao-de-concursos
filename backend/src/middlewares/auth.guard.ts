import * as authRepository from "../repositories/auth.repository";
import { Db } from "../repositories/database.repository";
import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Reflector } from "@nestjs/core";

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private jwt: JwtService,
    private db: Db,
    private reflector: Reflector,
  ) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/, "");
    try {
      req.user = await this.jwt.verifyAsync(token);
      const account = await authRepository.findSessionAccount(this.db, req.user.sub);
      if (
        !account?.active ||
        account.role !== req.user.role ||
        (account.passwordSessionVersion &&
          account.passwordSessionVersion !== req.user.passwordSessionVersion)
      )
        throw new UnauthorizedException("Conta inativa ou sessão inválida");
      if (
        account.role === "PARTICIPANTE" &&
        !(await authRepository.findAssistantAccess(this.db, req.user.sub))
      )
        throw new UnauthorizedException("Conta sem acesso ao sistema");
      req.user.mustChangePassword = account.mustChangePassword;
      const path = String(req.originalUrl || "");
      const changePath =
        account.role === "MASTER"
          ? path.endsWith("/auth/master-setup")
          : path.endsWith("/auth/change-password");
      if (account.mustChangePassword && !changePath)
        throw new ForbiddenException(
          "Defina o e-mail de acesso e uma nova senha antes de continuar",
        );
      if (
        account.role === "RESPONSAVEL_BANCA" &&
        !this.reflector.get<boolean>("boardAccess", ctx.getHandler())
      )
        throw new ForbiddenException("O perfil da banca só pode consultar seus relatórios.");
      const billingExempt = ["/privacy/subscription", "/users/me", "/auth/change-password"].some(
        (route) => path.includes(route),
      );
      if (
        account.role === "COORDENADOR" &&
        !account.vipAccess &&
        (!account.monthlyFee ||
          Number(account.monthlyFee) <= 0 ||
          !account.subscriptionPaidUntil ||
          account.subscriptionPaidUntil.getTime() <= Date.now()) &&
        !billingExempt
      )
        throw new ForbiddenException("Mensalidade pendente. Consulte o pagamento em Meu perfil.");
      return true;
    } catch (e: any) {
      if (e instanceof ForbiddenException) throw e;
      throw new UnauthorizedException();
    }
  }
}
