import { Post } from "@nestjs/common";

export const authRoutes = {
  base: "auth",
  login: Post("login"),
  registerCoordinator: Post("coordinator-registrations"),
  registerParticipant: Post("participant-registrations"),
  coordinatorContact: Post("coordinator-contact"),
  forgotPassword: Post("forgot-password"),
  changePassword: Post("change-password"),
  masterSetup: Post("master-setup"),
} as const;
