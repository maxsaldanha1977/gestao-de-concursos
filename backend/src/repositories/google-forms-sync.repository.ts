import { Prisma } from "@prisma/client";

export function updateUserForSyncCoordinator(
  db: Prisma.TransactionClient,
  coordinator: any,
  responseSyncError: string | null,
  syncStartedAt: Date,
) {
  return db.user.update({
    where: { id: coordinator.id },
    data: {
      ...(responseSyncError
        ? { participantGoogleSyncError: responseSyncError }
        : {
            participantGoogleLastSyncAt: syncStartedAt,
            participantGoogleSyncError: null,
          }),
    },
  });
}

export function listUserForSyncConnectedForms(db: Prisma.TransactionClient) {
  return db.user.findMany({
    where: {
      role: "COORDENADOR",
      active: true,
      participantGoogleRefreshToken: { not: null },
      participantRegistrationFormId: { not: null },
    },
    select: {
      id: true,
      email: true,
      participantRegistrationFormId: true,
      participantGoogleRefreshToken: true,
      participantGoogleQuestionMap: true,
      participantGoogleLastSyncAt: true,
    },
  });
}

export function updateUserForSyncConnectedForms(
  db: Prisma.TransactionClient,
  coordinator: { id: string },
  message: string,
) {
  return db.user.update({
    where: { id: coordinator.id },
    data: { participantGoogleSyncError: message },
  });
}
