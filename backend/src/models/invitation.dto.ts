import { IsUUID } from "class-validator";

export class InviteEventParticipantDto {
  @IsUUID()
  participantId!: string;

  @IsUUID()
  functionId!: string;
}
