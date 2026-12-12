import { Get, Put, Patch, Post } from "@nestjs/common";

export const profileRoutes = {
  base: "users/me",
  read: Get(),
  readRpaTemplate: Get("rpa-template"),
  updateRpaTemplate: Put("rpa-template"),
  update: Patch(),
  updateParticipantRegistrationLinks: Put("participant-registration-links"),
  connectGoogleForms: Post("google-forms/connect"),
} as const;
