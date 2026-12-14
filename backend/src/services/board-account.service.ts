import * as sharedRepository from "../repositories/shared.repository";
import { BadRequestException } from "@nestjs/common";
import { EventBoardMemberDto } from "../models/board.dto";
import { Prisma } from "@prisma/client";
import { whatsappRecipient } from "./whatsapp-invitations.service";

export function createBoardAccount(
  db: Prisma.TransactionClient,
  email: string,
  { name, phone }: Pick<EventBoardMemberDto, "name" | "phone">,
  coordinatorId: string,
) {
  const fullName = name?.trim();
  const recipient = whatsappRecipient(phone ?? null);
  if (!fullName || fullName.length < 2 || !recipient)
    throw new BadRequestException(
      "Para uma nova conta, informe nome completo e WhatsApp válido com DDD.",
    );

  return sharedRepository.createUserForCreateBoardAccount(db, email, fullName, recipient, coordinatorId);
}
