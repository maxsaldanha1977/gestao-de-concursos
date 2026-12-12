import { Get, Post, Delete } from "@nestjs/common";

export const privacyRoutes = {
  base: "privacy",
  subscription: Get("subscription"),
  requestDeletion: Post("deletion-request"),
  deleteParticipant: Delete("participants/:userId"),
} as const;
