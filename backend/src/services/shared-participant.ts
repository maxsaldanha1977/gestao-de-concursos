import { findParticipantPhone, findSharedParticipant } from "../repositories/participants.repository";
import { ConflictException } from "@nestjs/common";
import { Prisma } from "@prisma/client";

type PersonalFields = {
  name: string; email: string; cpf: string | null; phone: string | null;
  pixKey: string | null; pixKeyType: string | null;
};

export async function protectSharedParticipant(db: Prisma.TransactionClient, coordinatorId: string,
  participantId: string, requested: PersonalFields) {
  const current = await findSharedParticipant(db, coordinatorId, participantId);
  if (!current) {
    const account = await findParticipantPhone(db, participantId);
    if (account?.phone && account.phone !== requested.phone)
      throw new ConflictException("Somente o participante pode alterar o WhatsApp de recuperação em Meu perfil.");
    return;
  }
  if ((Object.keys(current) as (keyof PersonalFields)[]).some(key => current[key] !== requested[key]))
    throw new ConflictException("Cadastro compartilhado com outra coordenação. Mantenha os dados pessoais e Pix originais.");
}
