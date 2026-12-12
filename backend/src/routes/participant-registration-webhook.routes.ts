import { Post } from "@nestjs/common";

export const participantRegistrationWebhookRoutes = {
  base: "participants/google-form",
  submit: Post("submissions"),
} as const;
