import { MaxLength, IsEmail, IsString, MinLength, IsOptional } from "class-validator";

export class CoordinatorParticipantDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(2) name!: string;
  @IsOptional() @IsString() cpf?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() pixKey?: string;
  @IsOptional() @IsString() pixKeyType?: string;
}

export class CoordinatorContactDto {
  @IsString() @MinLength(1) @MaxLength(254) coordinator!: string;
}

export class ParticipantSignupDto {
  @IsString() @MinLength(8) @MaxLength(72) password!: string;
  @IsString() @MaxLength(254) coordinator!: string;
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @MaxLength(18) cpf!: string;
  @IsString() @MaxLength(30) phone!: string;
}
