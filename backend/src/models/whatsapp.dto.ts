import { IsString, MaxLength } from "class-validator";

export class WhatsAppSenderDto {
  @IsString() @MaxLength(30) phone!: string;
}

export class WhatsAppInvitationUrlDto {
  @IsString() @MaxLength(2048) url!: string;
}
