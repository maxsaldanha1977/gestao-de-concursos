import { Get } from "@nestjs/common";

export const googleFormsOAuthRoutes = {
  base: "google-forms/oauth",
  callback: Get("callback"),
} as const;
