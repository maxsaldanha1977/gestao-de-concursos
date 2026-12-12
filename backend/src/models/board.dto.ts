import { IsEmail, MaxLength, IsString, MinLength, IsOptional } from "class-validator";

export class CreateBoardAccountDto {
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsString() @MaxLength(30) phone!: string;
}

export class EventBoardMemberDto {
  @IsEmail() @MaxLength(254) email!: string;
  @IsOptional() @IsString() @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
}
