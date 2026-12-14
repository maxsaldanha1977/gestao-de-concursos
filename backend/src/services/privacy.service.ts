import { recordPayment } from "../repositories/event-history.repository";
import type { SessionUser } from "../models/session.model";
import * as privacyRepository from "../repositories/privacy.repository";
import { Db } from "../repositories/database.repository";
import {
  Injectable,
  ForbiddenException,
  BadRequestException,
  NotFoundException,
} from "@nestjs/common";

@Injectable()
export class PrivacyService {
  constructor(private db: Db) {}

  async subscription(actor: SessionUser) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const u = await privacyRepository.requireUserForSubscription(this.db, actor.sub);
    const invoices = await privacyRepository.listSubscriptionInvoiceForSubscription(
      this.db,
      actor.sub,
    );
    const now = new Date();
    const current = invoices.find(invoice => invoice.paidAt && invoice.paidAt <= now &&
      invoice.periodStart <= now && now < invoice.periodEnd);
    return {
      monthlyFee: u.monthlyFee,
      paidUntil: current?.periodEnd ?? null,
      vipAccess: u.vipAccess,
      vipGrantedAt: u.vipGrantedAt,
      invoices,
    };
  }

  async requestDeletion(actor: SessionUser) {
    if (!["COORDENADOR", "PARTICIPANTE"].includes(actor.role)) throw new ForbiddenException();
    const updated = await privacyRepository.updateUserForRequestDeletion(this.db, actor.sub);
    await privacyRepository.createAuditLogForRequestDeletion(this.db, actor.sub, actor.role);
    return { requestedAt: updated.deletionRequestedAt };
  }

  async deleteParticipant(actor: SessionUser, userId: string) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const events = await privacyRepository.listEventForDeleteParticipant(this.db, actor.sub);
    const eventIds = events.map((e) => e.id);
    const participant = await privacyRepository.findFirstUserForDeleteParticipant(this.db, userId);
    if (!participant)
      throw new BadRequestException("O participante precisa solicitar a exclusão dos dados antes");
    const participation = await privacyRepository.findFirstParticipationForDeleteParticipant(
      this.db,
      userId,
      eventIds,
    );
    const rosterEntry = await privacyRepository.findCoordinatorParticipantForDeleteParticipant(
      this.db,
      actor.sub,
      userId,
    );
    if (!participation && !rosterEntry)
      throw new NotFoundException("Participante não encontrado na sua lista ou nos seus eventos");
    await this.db.$transaction(async (tx) => {
      await privacyRepository.createAuditLogForDeleteParticipant(tx, actor.sub, userId);
      const records = await privacyRepository.paidMemberships(tx, userId, eventIds);
      for (const record of records) await recordPayment(tx, record.id, actor.sub, "DESLIGAMENTO");
      await privacyRepository.deleteManyNotificationDeliveryForDeleteParticipant(
        tx,
        userId,
        eventIds,
      );
      await privacyRepository.removePersonalHistory(tx, userId, eventIds);
      await privacyRepository.deleteManyParticipationForDeleteParticipant(tx, userId, eventIds);
      await privacyRepository.deleteManyCoordinatorParticipantForDeleteParticipant(
        tx,
        actor.sub,
        userId,
      );
      if (
        (await privacyRepository.countParticipationForDeleteParticipant(tx, userId)) === 0 &&
        (await privacyRepository.countCoordinatorParticipantForDeleteParticipant(tx, userId)) === 0
      ) {
        await privacyRepository.deleteParticipantDeliveries(tx, userId);
        await privacyRepository.updateManyAuditLogForDeleteParticipant(tx, userId);
        await privacyRepository.deleteUserForDeleteParticipant(tx, userId);
      }
    });
    return { deleted: true };
  }
}
