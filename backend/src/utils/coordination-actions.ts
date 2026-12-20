import { progress } from "./mailbag-volumes";
import type { RoomStudentCounts } from "../models/structure.model";
import { roomCountError } from "./structure";
import type { CoordinationStep } from "@prisma/client";
import type { listVisibleEvents } from "../repositories/events.repository";

export const stepActions = ["none", "participants", "structure", "counts", "mailbags", "receipt", "dispatch", "checklist", "notices"] as const;
export type StepAction = typeof stepActions[number];

type EventData = Awaited<ReturnType<typeof listVisibleEvents>>[number];

// Passos importados antes do vínculo configurável mantêm os atalhos do manual.
// A opção explícita "none" sempre tem prioridade, inclusive após uma edição.
export function templateAction(key: string): StepAction {
  const suffix = key.match(/^d(?:\d+|\d{4}-\d{2}-\d{2})-(?:am|pm)-([a-z]+-\d+)$/)?.[1];
  const defaults: Record<string, StepAction> = {
    "planning-0": "checklist", "venue-0": "structure", "staff-0": "participants",
    "training-0": "participants", "receipt-0": "receipt", "ready-0": "structure",
    "open-0": "mailbags", "start-1": "counts", "pack-0": "mailbags", "return-1": "dispatch",
  };
  return defaults[suffix ?? ""] ?? "none";
}

export function hasRoomCounts(room: RoomStudentCounts & { countsRegisteredAt: Date | null }) {
  return Boolean(room.countsRegisteredAt) && !roomCountError(room);
}

export function actionResults(event: EventData) {
  const spaces = event.venues.flatMap(venue => venue.floors.flatMap(floor => floor.spaces));
  const rooms = spaces.filter(space => space.type === "SALA");
  const registered = rooms.filter(hasRoomCounts).length;
  const assigned = new Map<string, number>();
  for (const member of event.participations) {
    for (const { spaceId } of member.assignments) assigned.set(spaceId, (assigned.get(spaceId) ?? 0) + 1);
  }
  const staffed = spaces.filter(space => space.type !== "SALA_COORDENACAO" && space.requiredStaff > 0);
  const needed = staffed.reduce((sum, space) => sum + space.requiredStaff, 0);
  const filled = staffed.reduce((sum, space) => sum + Math.min(space.requiredStaff, assigned.get(space.id) ?? 0), 0);
  const bags = event.mailbags.length;
  const receipt = progress(event.mailbags, "ABERTURA");
  const dispatch = progress(event.mailbags, "FECHAMENTO");
  const received = receipt.checks.length;
  const dispatched = dispatch.checks.length;
  const materials = event.checklist.length;
  const checked = event.checklist.filter(item => item.checked).length;
  const notice = event.lastNoticeResult as { sent: number; total: number; type: string; all?: boolean } | null;
  const noBags = event.mailbagsEnabled === false || (bags === 0 && event.operationStatus === "ENCERRADO");
  const audience = notice?.all ? "toda a equipe" : "seleção";
  return {
    none: { done: false, text: "" },
    participants: { done: needed > 0 && filled === needed, text: `${filled} de ${needed} vagas preenchidas nos ambientes.` },
    structure: { done: rooms.length > 0, text: `Salas de aplicação cadastradas: ${rooms.length}.` },
    counts: { done: rooms.length > 0 && registered === rooms.length, text: `${registered} de ${rooms.length} salas com quantitativo registrado.` },
    mailbags: event.mailbagsEnabled === false ? { done: true, text: "Não se aplica." } : { done: event.operationStatus === "ENCERRADO", text: !bags ? "Sem malotes registrados." : `Malotes recebidos: ${received}. Envios registrados: ${dispatched}.` },
    receipt: { done: noBags || receipt.complete, text: noBags ? "Não se aplica." : `${received} de ${receipt.total} malotes com recebimento registrado.` },
    dispatch: { done: noBags || dispatch.complete, text: noBags ? "Não se aplica." : !dispatched ? "Envio ainda não iniciado." : `${dispatched} de ${dispatch.total} malotes com envio registrado.` },
    checklist: { done: materials > 0 && checked === materials, text: `${checked} de ${materials} materiais conferidos.` },
    notices: {
      done: !!notice && notice.total > 0 && notice.sent === notice.total,
      text: notice ? `Último aviso de ${notice.type === "training" ? "treinamento" : "presença"} (${audience}): ${notice.sent} de ${notice.total} envios confirmados.` : "Nenhum envio de aviso registrado.",
    },
  };
}

export function presentStep(step: CoordinationStep, results: ReturnType<typeof actionResults>) {
  const action = (step.action ?? templateAction(step.key)) as StepAction;
  const showResult = step.action == null ? action === "counts" : step.showResult;
  const result = results[action];
  return {
    ...step, action, showResult,
    checked: step.automatic ? result.done : step.checked,
    result: showResult ? result.text : null,
  };
}
