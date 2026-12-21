import type { SpaceType } from "@prisma/client";
import type { SessionUser } from "../models/session.model";
import * as dashboardRepository from "../repositories/dashboard.repository";
import { Db } from "../repositories/database.repository";
import { Injectable, ForbiddenException } from "@nestjs/common";

const spaceLabels: Record<SpaceType, string> = {
  SALA: "Sala",
  CORREDOR: "Corredor",
  BANHEIRO: "Banheiro",
  SALA_COORDENACAO: "Sala de coordenação",
};

@Injectable()
export class DashboardService {
  constructor(private db: Db) {}

  async absences(actor: SessionUser) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException();
    const rows = await dashboardRepository.listParticipationForAbsences(this.db, actor.sub);
    return rows.map((p) => ({
      participationId: p.id,
      eventId: p.event.id,
      event: p.event.name,
      date: p.event.date,
      participant: p.user.name,
      assignments: p.assignments.map((a) => ({
        function: a.function.name,
        arrivalTime: a.arrivalTime,
        space: `${a.space.floor.venue.name} · ${a.space.floor.building?.name || "Prédio A"} · ${a.space.floor.name} · ${spaceLabels[a.space.type]} - ${a.space.name}`,
      })),
    }));
  }

  async me(actor: SessionUser) {
    if (actor.role === "MASTER")
      throw new ForbiddenException("O perfil master não tem acesso aos dados dos eventos");
    const ps = await dashboardRepository.listParticipationForMe(this.db, actor.sub);
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const today = `${parts.find((p) => p.type === "year")?.value}-${parts.find((p) => p.type === "month")?.value}-${parts.find((p) => p.type === "day")?.value}`;
    const day = (date: Date | null) => date?.toISOString().slice(0, 10);
    const events = ps
      .map((p) => ({
        id: p.eventId,
        name: p.event.name,
        date: p.event.date,
        attendance: p.attendance === "FALTOU" ? "FALTOU" : "PRESENTE",
        assignments: p.assignments.map((a) => ({
          function: a.function.name,
          arrivalTime: a.arrivalTime,
          space: {
            name: a.space.name,
            type: a.space.type,
            floor: a.space.floor.name,
            venue: a.space.floor.venue.name,
            sector: a.space.sector?.name || "Área geral",
            building: a.space.floor.building?.name || "Prédio A",
          },
        })),
      }))
      .sort((a, b) => {
        if (!a.date) return 1;
        if (!b.date) return -1;
        return b.date.getTime() - a.date.getTime();
      });
    return {
      realizados: ps.filter(
        (p) => p.event.date && day(p.event.date)! < today && p.attendance !== "FALTOU",
      ).length,
      futuros: ps.filter((p) => p.event.date && day(p.event.date)! > today).length,
      faltas: ps.filter((p) => p.attendance === "FALTOU").length,
      events,
    };
  }
}
