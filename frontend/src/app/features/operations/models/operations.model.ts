export type ManualNoticeType = "training" | "rsvp";
export type NoticeType = ManualNoticeType | "payment" | "invitation" | "registration";
export type NoticeMessages = Record<NoticeType, string>;
export interface TeamMember {
  userId: string;
  user?: { name?: string };
  invitedFunction?: { name: string; payAmount?: string | number | null };
  assignments?: { function?: { name: string; payAmount?: string | number | null } }[];
}
export interface NoticeResult {
  userId: string;
  name: string;
  sent: boolean;
  reason?: string;
}
