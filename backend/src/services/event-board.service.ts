import type { SessionUser } from "../models/session.model";
import * as eventBoardRepository from "../repositories/event-board.repository";
import { Db } from "../repositories/database.repository";
import { EventBoardMemberDto } from "../models/board.dto";
import { Injectable, ForbiddenException, ConflictException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { createBoardAccount } from "./board-account.service";

@Injectable()
export class EventBoardService {
  constructor(private db: Db) {}

  async reports(actor: SessionUser) {
    if (actor.role !== "RESPONSAVEL_BANCA") throw new ForbiddenException();
    const events = await eventBoardRepository.listEventForReports(this.db, actor.sub);
    return events.map(({ venues, ...event }) => ({
      ...event,
      ...venues
        .flatMap((venue) => venue.floors)
        .flatMap((floor) => floor.spaces)
        .reduce(
          (total, room) => ({
            present: total.present + room.studentsPresent,
            absent: total.absent + room.studentsAbsent,
          }),
          { present: 0, absent: 0 },
        ),
    }));
  }

  private async ensureOwner(user: any, eventId: string) {
    if (
      user.role !== "COORDENADOR" ||
      !(await eventBoardRepository.findFirstEventForEnsureOwner(this.db, eventId, user))
    )
      throw new ForbiddenException("Acesso negado ao evento.");
  }

  async add(actor: SessionUser, eventId: string, body: EventBoardMemberDto) {
    await this.ensureOwner(actor, eventId);
    const email = body.email.trim().toLowerCase();
    try {
      return await this.db.$transaction(async (tx) => {
        const user =
          (await eventBoardRepository.findUserForAdd(tx, email)) ??
          (await createBoardAccount(tx, email, body));
        if (user.role !== "RESPONSAVEL_BANCA" || !user.active)
          throw new ConflictException(
            "Este e-mail pertence a uma conta inelegível para o perfil de banca.",
          );
        await eventBoardRepository.upsertEventBoardMemberForAdd(tx, eventId, user);
        return { id: user.id, name: user.name, phone: user.phone };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        throw new ConflictException(
          "O cadastro foi atualizado simultaneamente. Tente vincular o e-mail novamente.",
        );
      throw error;
    }
  }

  async remove(actor: SessionUser, eventId: string, userId: string) {
    await this.ensureOwner(actor, eventId);
    await eventBoardRepository.deleteManyEventBoardMemberForRemove(this.db, eventId, userId);
  }
}
