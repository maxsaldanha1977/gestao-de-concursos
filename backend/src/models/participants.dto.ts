import { Matches, MaxLength, IsEmail, IsString, MinLength, IsOptional } from "class-validator";

export class ParticipantIdentityDto {
  @IsString() @Matches(/\S.*\S/) @MaxLength(120) name!: string;
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @Matches(/\d/) @MaxLength(18) cpf!: string;
  @IsString() @Matches(/\d/) @MaxLength(30) phone!: string;
}

export class CoordinatorParticipantDto extends ParticipantIdentityDto {
  @IsOptional() @IsString() pixKey?: string;
  @IsOptional() @IsString() pixKeyType?: string;
}

export class CoordinatorContactDto {
  @IsString() @MinLength(1) @MaxLength(254) coordinator!: string;
}

export class ParticipantSignupDto extends ParticipantIdentityDto {
  @IsString() @MinLength(8) @MaxLength(72) password!: string;
  @IsString() @MaxLength(254) coordinator!: string;
}
