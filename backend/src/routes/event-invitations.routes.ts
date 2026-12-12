import { Post } from "@nestjs/common";

export const eventInvitationsRoutes = {
  base: "event-invitations",
  preview: Post("preview"),
  confirm: Post("confirm"),
} as const;
