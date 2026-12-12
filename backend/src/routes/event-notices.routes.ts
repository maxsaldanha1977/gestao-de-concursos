import { Get, Put, Post } from "@nestjs/common";

export const eventNoticesRoutes = {
  base: "events/:eventId/notices",
  getMessages: Get("messages"),
  saveMessages: Put("messages"),
  updateReminder: Put("reminder"),
  send: Post(),
} as const;
