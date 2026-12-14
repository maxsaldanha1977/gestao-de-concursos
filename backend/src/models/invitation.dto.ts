import { IsOptional, IsUUID } from "class-validator";

export class InviteEventParticipantDto {
  @IsUUID()
  participantId!: string;

  @IsOptional()
  @IsUUID()
  functionId?: string;
}
