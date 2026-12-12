import { IsString, IsOptional, MaxLength, MinLength } from "class-validator";

export class ProfileDto {
  @IsString() name!: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() pixKey?: string;
  @IsOptional() @IsString() pixKeyType?: string;
}

export class RpaTemplateDto {
  @IsString() @MaxLength(120) title!: string;
  @IsString() @MaxLength(2000) firstStatement!: string;
  @IsString() @MaxLength(200) firstSignature!: string;
  @IsString() @MaxLength(2000) secondStatement!: string;
  @IsString() @MaxLength(200) secondSignature!: string;
}

export class ParticipantRegistrationLinksDto {
  @IsString() @MinLength(12) participantRegistrationFormUrl!: string;
  @IsString() @MinLength(12) participantRegistrationSheetUrl!: string;
  @IsString() @MinLength(12) participantRegistrationFormEditUrl!: string;
}
