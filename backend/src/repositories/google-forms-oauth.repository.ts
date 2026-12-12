import { Prisma } from "@prisma/client";

export function findFirstUserForCallback(db: Prisma.TransactionClient, statePayload: any) {
  return db.user.findFirst({
    where: {
      id: statePayload.sub,
      role: "COORDENADOR",
      active: true,
    },
    select: {
      id: true,
      participantRegistrationFormId: true,
      participantGoogleRefreshToken: true,
    },
  });
}

export function updateUserForCallback(
  db: Prisma.TransactionClient,
  coordinator: { id: string },
  encryptedToken: string,
  questionMap: Record<string, string>,
) {
  return db.user.update({
    where: { id: coordinator.id },
    data: {
      participantGoogleRefreshToken: encryptedToken,
      participantGoogleQuestionMap: questionMap,
      participantGoogleLastSyncAt: new Date(),
      participantGoogleSyncError: null,
    },
  });
}
