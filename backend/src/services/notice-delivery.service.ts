import * as sharedRepository from "../repositories/shared.repository";
import { BadRequestException, ServiceUnavailableException } from "@nestjs/common";
import { Db } from "../repositories/database.repository";
import { Prisma } from "@prisma/client";
import {
  coordinatorInstanceName,
  evolutionInstance,
  evolutionOwnerNumber,
  prepareWhatsAppTextSender,
  whatsappRecipient,
} from "./whatsapp-invitations.service";
import { noticeFields, noticeMessages, renderNotice } from "../utils/notices";

export async function connectedNoticeSender(
  coordinatorId: string,
  phone: string | null,
  db: Prisma.TransactionClient,
  category: "Treinamento" | "Confirmação de presença" | "Pagamento" | "Relatório de presença",
) {
  if (!phone) throw new BadRequestException("Configure o WhatsApp de envio em Meu perfil.");
  const instanceName = coordinatorInstanceName(coordinatorId);
  const instance = await evolutionInstance(instanceName);
  if (instance?.connectionStatus !== "open" || evolutionOwnerNumber(instance.ownerJid) !== phone)
    throw new ServiceUnavailableException("Conecte o número de envio em Meu perfil → WhatsApp.");
  return prepareWhatsAppTextSender({ db, coordinatorId, category }, instanceName);
}

export async function deliverPaymentNotice(
  db: Db,
  payment: {
    paymentSnapshot?: Prisma.JsonValue;
    event: { date: Date | null; teamArrival: string | null; scheduleDetails: Prisma.JsonValue; coordinatorId: string; name: string; noticeMessages: Prisma.JsonValue | null };
    user: { phone: string | null; active: boolean; name: string };
  },
  deliveryId: string,
) {
  try {
    const phone = whatsappRecipient(payment.user.phone);
    if (!phone || !payment.user.active)
      throw new BadRequestException("O membro da equipe não possui um WhatsApp ativo e válido.");
    const coordinator = await sharedRepository.requireUserForDeliverPaymentNotice(db, payment);
    const send = await connectedNoticeSender(
      payment.event.coordinatorId,
      coordinator.whatsappSenderPhone,
      db,
      "Pagamento",
    );
    const snapshot = payment.paymentSnapshot as { name: string | null; payAmount: string | null } | null;
    const job = snapshot && { name: snapshot.name || "A definir",
      payAmount: snapshot.payAmount == null ? null : new Prisma.Decimal(snapshot.payAmount) };
    await send(
      phone,
      renderNotice(noticeMessages(payment.event.noticeMessages).payment, {
        ...noticeFields(payment.event, [], job),
        nome: payment.user.name,
        evento: payment.event.name,
        coordenador: coordinator.name,
      }),
    );
  } catch (error) {
    await sharedRepository.updateNotificationDeliveryForDeliverPaymentNotice(db, deliveryId, error);
    return false;
  }

  await sharedRepository.markPaymentNoticeSent(db, deliveryId);
  return true;
}
