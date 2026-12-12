import { environment } from "../config/environment";
import * as participantFormWebhookRepository from "../repositories/participant-form-webhook.repository";
import { Db } from "../repositories/database.repository";
import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { timingSafeEqual } from "node:crypto";

@Injectable()
export class ParticipantFormWebhookGuard implements CanActivate {
  constructor(private db: Db) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const supplied = String(req.headers["x-participant-form-token"] || "");
    if (supplied) {
      const coordinator = await participantFormWebhookRepository.findFirstUserForCanActivate(
        this.db,
        supplied,
      );
      if (coordinator) {
        req.participantFormCoordinatorId = coordinator.id;
        return true;
      }
    }
    const expected = environment.PARTICIPANT_FORM_WEBHOOK_TOKEN || "";
    if (!expected) {
      const configuredCoordinators = await participantFormWebhookRepository.countUserForCanActivate(
        this.db,
      );
      if (configuredCoordinators === 0)
        throw new ServiceUnavailableException(
          "A integração do formulário ainda não está configurada.",
        );
      throw new UnauthorizedException("Token de integração inválido.");
    }
    const expectedBytes = Buffer.from(expected);
    const suppliedBytes = Buffer.from(supplied);
    if (
      expectedBytes.length !== suppliedBytes.length ||
      !timingSafeEqual(expectedBytes, suppliedBytes)
    )
      throw new UnauthorizedException("Token de integração inválido.");
    req.participantFormCoordinatorId = null;
    return true;
  }
}
