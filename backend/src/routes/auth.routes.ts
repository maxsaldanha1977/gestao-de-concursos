import { Post } from "@nestjs/common";

export const authRoutes = {
  base: "auth",
  login: Post("login"),
  forgotPassword: Post("forgot-password"),
  downloadRecovery: Post("recovery-pdf"),
  changePassword: Post("change-password"),
  masterSetup: Post("master-setup"),
} as const;
