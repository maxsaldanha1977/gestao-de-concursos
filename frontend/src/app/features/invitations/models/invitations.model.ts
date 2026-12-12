export interface EventInvitation {
  event: { name: string; date: string | null };
  confirmed: boolean;
}
