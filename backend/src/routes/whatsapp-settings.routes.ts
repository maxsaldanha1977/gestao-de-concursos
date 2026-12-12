import { Get, Post, Delete, Put } from "@nestjs/common";

export const whatsAppSettingsRoutes = {
  base: "whatsapp/settings",
  status: Get(),
  pair: Post("pair"),
  disconnect: Delete("connection"),
  saveUrl: Put("invitation-url"),
} as const;
