import { Get, Post, Put, Delete } from "@nestjs/common";

export const participantsRoutes = {
  base: "participants",
  list: Get(),
  directory: Get("directory"),
  registrationRequests: Get("registration-requests"),
  create: Post(),
  update: Put(":participantId"),
  remove: Delete(":participantId"),
  approveRegistrationRequest: Post("registration-requests/:requestId/approve"),
  rejectRegistrationRequest: Post("registration-requests/:requestId/reject"),
  retryRegistrationNotification: Post("registration-requests/:requestId/retry-notification"),
  retryRegistrationCredentials: Post("registration-requests/:requestId/retry-credentials"),
} as const;
