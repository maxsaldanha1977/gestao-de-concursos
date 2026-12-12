import { IsEmail, IsString, MinLength, IsOptional } from "class-validator";

export class CoordinatorParticipantDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(2) name!: string;
  @IsOptional() @IsString() cpf?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() pixKey?: string;
  @IsOptional() @IsString() pixKeyType?: string;
}

export class ParticipantFormSubmissionDto {
  @IsEmail() coordinatorEmail!: string;
  @IsString() @MinLength(2) name!: string;
  @IsEmail() email!: string;
  @IsString() cpf!: string;
  @IsString() phone!: string;
  @IsOptional() @IsString() pixKey?: string;
  @IsOptional() @IsString() pixKeyType?: string;
  @IsOptional() @IsString() responseId?: string;
}
