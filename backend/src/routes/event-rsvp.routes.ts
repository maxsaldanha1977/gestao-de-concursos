import { Get, Post } from "@nestjs/common";

export const eventRsvpRoutes = {
  base: "event-rsvps",
  team: Get(":eventId/team"),
  preview: Post("preview"),
  respond: Post("respond"),
} as const;
