import { IsUUID } from "class-validator";

export class InviteEventParticipantDto {
  @IsUUID()
  participantId!: string;
}
