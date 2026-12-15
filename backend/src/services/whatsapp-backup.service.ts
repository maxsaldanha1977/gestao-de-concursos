import { Logger } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { saveBackup } from "../repositories/whatsapp-backup.repository";
import { whatsappPdf } from "../utils/whatsapp-pdf";

export type BackupContext = {
  db: Prisma.TransactionClient;
  coordinatorId: string;
  category: "Convite" | "Confirmação de presença" | "Treinamento" | "Pagamento" | "Relatório de presença";
};

export async function backupAttempt(context: BackupContext, phone: string, text: string, confirmed: boolean) {
  const { db, coordinatorId, category } = context;
  const recipient = "Final " + phone.slice(-4);
  const receipt = { recipient, createdAt: new Date(), confirmed, category };
  const message = text.replace(/https?:\/\/\S*#(?:convite|presenca)=[^\s]+/gi, "[link individual ocultado]");
  try {
    await saveBackup(db, coordinatorId, receipt, await whatsappPdf(receipt, message));
  } catch {
    // Uma falha de arquivamento não deve provocar reenvio de uma mensagem já aceita.
    Logger.error("Não foi possível arquivar o PDF do envio.", "WhatsAppBackup");
  }
}
