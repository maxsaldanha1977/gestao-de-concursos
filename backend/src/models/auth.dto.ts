import { IsEmail, MaxLength, MinLength, IsOptional, IsString } from "class-validator";

export class CoordinatorRecoveryDto {
  @IsEmail() @MaxLength(254) email!: string;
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
