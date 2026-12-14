import type { SessionUser } from "../models/session.model";
import * as eventBoardRepository from "../repositories/event-board.repository";
import { Db } from "../repositories/database.repository";
import { randomBytes } from "node:crypto";
import { storedRecipient, whatsappRecipient } from "../utils/phone";
import { CreateBoardAccountDto, EventBoardMemberDto } from "../models/board.dto";
import { Injectable, ForbiddenException, ConflictException, BadRequestException, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { createBoardAccount } from "./board-account.service";

@Injectable()
export class EventBoardService {
  constructor(private db: Db) {}

  private ensureCoordinator(actor: SessionUser) {
    if (actor.role !== "COORDENADOR") throw new ForbiddenException("Acesso exclusivo do coordenador.");
  }

  listBoardMembers(actor: SessionUser) {
    this.ensureCoordinator(actor);
    return eventBoardRepository.listBoardAccounts(this.db, actor.sub).then(rows =>
      rows.map(({ boardCoordinatorId, _count, ...account }) => ({
        ...account,
        canManage: boardCoordinatorId === actor.sub && _count.boardEvents === 0,
      })),
    );
  }

  async createBoardMember(actor: SessionUser, body: CreateBoardAccountDto) {
    this.ensureCoordinator(actor);
    try {
      const { id, name, email, phone } = await createBoardAccount(
        this.db,
        body.email.trim().toLowerCase(),
        body,
        actor.sub,
      );
      return { id, name, email, phone, canManage: true };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        throw new ConflictException("Este e-mail já está cadastrado.");
      throw error;
    }
  }

  async updateBoardMember(actor: SessionUser, id: string, body: CreateBoardAccountDto) {
    this.ensureCoordinator(actor);
    const name = body.name.trim();
    const email = body.email.trim().toLowerCase();
    const recipient = whatsappRecipient(body.phone);
    if (name.length < 2 || !recipient)
      throw new BadRequestException("Informe nome completo e WhatsApp válido com DDD.");
    const phone = storedRecipient(recipient);
    try {
      return await this.db.$transaction(async (tx) => {
        const current = await eventBoardRepository.findBoardAccount(tx, id, actor.sub);
        if (!current) throw new NotFoundException("Responsável não encontrado ou compartilhado com outra coordenação.");
        const contactChanged = current.email !== email || whatsappRecipient(current.phone) !== recipient;
        const updated = await eventBoardRepository.updateBoardAccount(tx, id, actor.sub, {
          name, email, phone,
          ...(contactChanged && {
            coordinatorRecoveryHash: null,
            coordinatorRecoveryExpiresAt: null,
            passwordSessionVersion: randomBytes(16).toString("hex"),
          }),
        });
        await eventBoardRepository.logBoardAccountChange(tx, actor.sub, id, "BOARD_MEMBER_UPDATED");
        return { ...updated, canManage: true };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        throw new ConflictException("Este e-mail já está cadastrado.");
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025")
        throw new NotFoundException("Responsável não encontrado ou compartilhado com outra coordenação.");
      throw error;
    }
  }

  async deleteBoardMember(actor: SessionUser, id: string) {
    this.ensureCoordinator(actor);
    try {
      return await this.db.$transaction(async (tx) => {
        const deleted = await eventBoardRepository.deleteBoardAccount(tx, id, actor.sub);
        await eventBoardRepository.logBoardAccountChange(tx, actor.sub, id, "BOARD_MEMBER_DELETED");
        return deleted;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025")
        throw new NotFoundException("Responsável não encontrado ou compartilhado com outra coordenação.");
      throw error;
    }
  }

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
          (await createBoardAccount(tx, email, body, actor.sub));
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
