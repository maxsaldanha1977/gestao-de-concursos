type Counts = Partial<Record<
  "studentsPresent" | "studentsAbsent" | "studentsIncluded" | "studentsTransferred", number
>>;

interface Space extends Counts { id: string; name: string; type: string }
interface Floor { name: string; spaces?: Space[]; sectors?: { spaces: Space[] }[] }
export interface CountVenue {
  name: string;
  buildings?: { name: string; floors: Floor[] }[];
  floors?: Floor[];
}

export function roomOccupancy(room: Counts) {
  return Number(room.studentsPresent || 0) + Number(room.studentsAbsent || 0)
    + Number(room.studentsIncluded || 0) - Number(room.studentsTransferred || 0);
}

export function roomCountError(initial: number, counts: Counts): string | null {
  const classified = Number(counts.studentsPresent ?? 0) + Number(counts.studentsAbsent ?? 0);
  if (classified !== initial)
    return `presentes e ausentes somam ${classified}, mas devem somar ${initial} (total inicial de candidatos).`;
  if (roomOccupancy(counts) < 0)
    return `as transferências não podem superar ${initial + Number(counts.studentsIncluded ?? 0)} candidatos (total inicial mais inclusões).`;
  return null;
}

export function roomReport(venues: CountVenue[]) {
  const rows = [];
  const seen = new Set<string>();
  const totals = { present: 0, absent: 0, included: 0, transferred: 0, total: 0 };
  for (const venue of venues) {
    const buildings = venue.buildings?.length ? venue.buildings : [{ name: "", floors: venue.floors ?? [] }];
    for (const building of buildings) {
      for (const floor of building.floors ?? []) {
        const spaces = floor.spaces?.length ? floor.spaces : (floor.sectors ?? []).flatMap(s => s.spaces);
        for (const space of spaces) {
          if (space.type !== "SALA" || seen.has(space.id)) continue;
          seen.add(space.id);
          const row = {
            id: space.id,
            location: [venue.name, building.name, floor.name].filter(Boolean).join(" · "),
            name: space.name,
            present: Number(space.studentsPresent || 0),
            absent: Number(space.studentsAbsent || 0),
            included: Number(space.studentsIncluded || 0),
            transferred: Number(space.studentsTransferred || 0),
            total: roomOccupancy(space),
          };
          rows.push(row);
          totals.present += row.present;
          totals.absent += row.absent;
          totals.included += row.included;
          totals.transferred += row.transferred;
          totals.total += row.total;
        }
      }
    }
  }
  const order = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });
  rows.sort((a, b) => order.compare(a.location, b.location) || order.compare(a.name, b.name));
  return { rows, totals };
}

export type CountReport = { pdf?: string | null } & (
  | { status: "pending"; registered: number; rooms: number }
  | { status: "unchanged" }
  | { status: "noRecipient" }
  | { status: "sent"; sent: number; total: number }
  | { status: "failed"; sent?: number; total?: number }
);

export function countReportAlert(report: CountReport) {
  if (report.status === "sent") return {
    icon: "success" as const,
    title: "Relatório enviado com sucesso",
    text: "Os quantitativos foram salvos e os totais finais foram enviados à banca pelo WhatsApp.",
  };
  const title = "Quantitativos registrados";
  if (report.status === "unchanged") return {
    icon: "info" as const, title,
    text: "Os totais já enviados à banca permanecem iguais. O relatório não foi reenviado.",
  };
  if (report.status === "pending") return {
    icon: "info" as const, title,
    text: `${report.registered} de ${report.rooms} salas registradas. O relatório será enviado quando todas as salas tiverem registro.`,
  };
  if (report.status === "noRecipient") return {
    icon: "warning" as const, title,
    text: "Relatório não enviado. Vincule ao evento um responsável ativo da banca com WhatsApp válido e salve os quantitativos novamente.",
  };
  return {
    icon: "warning" as const, title,
    text: report.sent
      ? `Envio confirmado para ${report.sent} de ${report.total} destinatários. Confira os telefones da banca. Salve novamente para tentar o envio aos destinatários pendentes.`
      : "O envio do relatório não foi confirmado. Confira a conexão do WhatsApp da coordenação e salve os quantitativos novamente.",
  };
}
