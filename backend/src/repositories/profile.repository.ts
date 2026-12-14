import { normalizeWhatsApp } from "../utils/phone";
import { Prisma } from "@prisma/client";
import { ProfileDto, ParticipantRegistrationLinksDto } from "../models/profile.dto";
import { validateGoogleResourceUrl } from "../utils/google-forms";

export function requireUserForRead(db: Prisma.TransactionClient, actorId: string, select: any) {
  return db.user.findUniqueOrThrow({
    where: { id: actorId },
    select,
  });
}

export function requireUserForReadRpaTemplate(db: Prisma.TransactionClient, actorId: string) {
  return db.user.findUniqueOrThrow({
    where: { id: actorId },
    select: { rpaTemplate: true },
  });
}

export function updateUserForUpdateRpaTemplate(
  db: Prisma.TransactionClient,
  actorId: string,
  rpaTemplate: {
    title: string;
    firstStatement: string;
    firstSignature: string;
    secondStatement: string;
    secondSignature: string;
  },
) {
  return db.user.update({
    where: { id: actorId },
    data: { rpaTemplate },
    select: { rpaTemplate: true },
  });
}

export function requireUserForUpdate(db: Prisma.TransactionClient, actorId: string) {
  return db.user.findUniqueOrThrow({
    where: { id: actorId },
    select: { phone: true, whatsappSenderPhone: true },
  });
}

export function updateUserForUpdate(
  db: Prisma.TransactionClient,
  actorId: string,
  actorRole: string,
  d: ProfileDto,
  pixKey: string,
  type: string,
  recoveryDestinationChanged: boolean,
) {
  return db.user.update({
    where: { id: actorId },
    data: {
      name: d.name.trim(),
      phone: normalizeWhatsApp(d.phone),
      pixKey: pixKey || null,
      pixKeyType: pixKey ? type : null,
      ...(recoveryDestinationChanged
        ? { coordinatorRecoveryHash: null, coordinatorRecoveryExpiresAt: null }
        : {}),
    },
    select:
      actorRole === "MASTER"
        ? {
            id: true,
            name: true,
            email: true,
            role: true,
            deletionRequestedAt: true,
          }
        : {
            id: true,
            name: true,
            email: true,
            phone: true,
            pixKey: true,
            pixKeyType: true,
            role: true,
            deletionRequestedAt: true,
          },
  });
}

export function requireUserForUpdateParticipantRegistrationLinks(
  db: Prisma.TransactionClient,
  actorId: string,
) {
  return db.user.findUniqueOrThrow({
    where: { id: actorId },
    select: {
      participantRegistrationFormId: true,
      participantGoogleRefreshToken: true,
    },
  });
}

export function updateUserForUpdateParticipantRegistrationLinks(
  db: Prisma.TransactionClient,
  actorId: string,
  d: ParticipantRegistrationLinksDto,
  formDetails: { url: string; id: string },
  formChanged: boolean,
) {
  return db.user.update({
    where: { id: actorId },
    data: {
      participantRegistrationFormUrl: validateGoogleResourceUrl(
        d.participantRegistrationFormUrl,
        "form",
      ),
      participantRegistrationSheetUrl: validateGoogleResourceUrl(
        d.participantRegistrationSheetUrl,
        "sheet",
      ),
      participantRegistrationFormEditUrl: formDetails.url,
      participantRegistrationFormId: formDetails.id,
      ...(formChanged
        ? {
            participantGoogleRefreshToken: null,
            participantGoogleLastSyncAt: null,
            participantGoogleSyncError: null,
          }
        : {}),
    },
    select: {
      participantRegistrationFormUrl: true,
      participantRegistrationSheetUrl: true,
      participantRegistrationFormEditUrl: true,
    },
  });
}

export function requireUserForConnectGoogleForms(db: Prisma.TransactionClient, actorId: string) {
  return db.user.findUniqueOrThrow({
    where: { id: actorId },
    select: { participantRegistrationFormId: true },
  });
}
