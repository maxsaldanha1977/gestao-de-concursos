import { Matches, IsEmail, MaxLength, MinLength, IsOptional, IsString } from "class-validator";

export class CoordinatorRecoveryDto {
  @IsEmail() @MaxLength(254) email!: string;
}

export class RecoveryDownloadDto {
  @IsString() @Matches(/^[A-Za-z0-9_-]{43}$/) code!: string;
}

export class LoginDto {
  @IsEmail() email!: string;
  @MinLength(8) password!: string;
}

export class ChangePasswordDto {
  @MinLength(8) password!: string;
}

export class MasterSetupDto {
  @IsEmail() email!: string;
  @MinLength(12) password!: string;
}

export class MasterCredentialUpdateDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsString() @MinLength(8) currentPassword!: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() @MinLength(12) password?: string;
}
