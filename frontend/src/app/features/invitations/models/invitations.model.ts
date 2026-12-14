export interface EventInvitation {
  event: { name: string; date: string | null };
  offer?: { funcao: string; valorFuncao: string; chegadaEquipe: string } | null;
  hasRegistrationForm?: boolean;
  registrationUrl?: string;
  confirmed: boolean;
}
