import { countReportPdf } from "../utils/count-report-pdf";
import type { Prisma } from "@prisma/client";
import { claimReport, releaseReport, findCountReportData } from "../repositories/event-board.repository";
import { hasRoomCounts } from "../utils/coordination-actions";
import { createHash } from "node:crypto";
import { connectedNoticeSender } from "./notice-delivery.service";
import { whatsappRecipient } from "./whatsapp-invitations.service";

export async function sendCountReport(db: Prisma.TransactionClient, eventId: string) {
  const lockedAt = await claimReport(db, eventId);
  let delivered: Record<string, string> | undefined;
  try {
    const event = await findCountReportData(db, eventId);
    delivered = { ...(event.countReportState?.delivered as Record<string, string>) };
    return await deliver(db, event, delivered);
  } finally {
    await releaseReport(db, eventId, lockedAt, delivered);
  }
}

async function deliver(db: Prisma.TransactionClient, event: Awaited<ReturnType<typeof findCountReportData>>, delivered: Record<string, string>) {
  const rooms = event.venues.flatMap(v => v.floors.flatMap(f => f.spaces));
  const registered = rooms.filter(hasRoomCounts).length;
  if (!rooms.length || registered < rooms.length)
    return { status: "pending", registered, rooms: rooms.length };

  const phones = new Set<string>();
  let invalid = 0;
  for (const { user } of event.boardMembers) {
    const phone = whatsappRecipient(user.phone);
    if (phone) phones.add(phone);
    else invalid++;
  }

  const totals = { studentsPresent: 0, studentsAbsent: 0, studentsIncluded: 0, studentsTransferred: 0 };
  for (const room of rooms) {
    totals.studentsPresent += room.studentsPresent;
    totals.studentsAbsent += room.studentsAbsent;
    totals.studentsIncluded += room.studentsIncluded;
    totals.studentsTransferred += room.studentsTransferred;
  }
  const rows: [string, number][] = [
    ["Presentes", totals.studentsPresent],
    ["Ausentes", totals.studentsAbsent],
    ["Transferências", totals.studentsTransferred],
    ["Inclusões", totals.studentsIncluded],
  ];
  const summary = rows.map(([label, value]) => `${label}: ${value}`).join("\n");
  const hash = (value: string) => createHash("sha256").update(value).digest("hex");
  // Só mudanças nos totais justificam um reenvio.
  const fingerprint = hash(summary);
  const pending = [...phones].filter(phone => delivered[hash(phone)] !== fingerprint);
  const total = phones.size + invalid;
  if (phones.size && !pending.length && !invalid) return { status: "unchanged" };
  const pdf = await countReportPdf(rows).catch(() => null);
  if (!phones.size) return { status: "noRecipient", pdf };
  if (pending.length) {
    const date = event.date?.toLocaleDateString("pt-BR", { timeZone: "UTC" }) ?? "A definir";
    const message = [
      "*Relatório de presença*",
      `Evento: ${event.name}`,
      `Data: ${date}`,
      `Coordenador: ${event.coordinator.name}`,
      "",
      summary,
    ].join("\n");
    const send = await connectedNoticeSender(event.coordinatorId, event.coordinator.whatsappSenderPhone, db, "Relatório de presença").catch(() => null);
    if (send) {
      await Promise.allSettled(pending.map(async phone => {
        await send(phone, message);
        delivered[hash(phone)] = fingerprint;
      }));
    }
  }
  const sent = [...phones].filter(phone => delivered[hash(phone)] === fingerprint).length;
  return { status: sent === total ? "sent" : "failed", sent, total, pdf };
}
