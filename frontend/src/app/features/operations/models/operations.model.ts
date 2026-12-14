export type NoticeType = "payment" | "training" | "rsvp";
export type NoticeMessages = Record<NoticeType, string>;
export interface TeamMember {
  userId: string;
  user?: { name?: string };
}
export interface NoticeResult {
  userId: string;
  name: string;
  sent: boolean;
  reason?: string;
}
