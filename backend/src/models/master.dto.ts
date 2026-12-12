import {
  IsEmail,
  IsString,
  MaxLength,
  MinLength,
  IsNumber,
  Min,
  IsOptional,
  IsBoolean,
} from "class-validator";
import { Type } from "class-transformer";

export class CreateCoordinatorDto {
  @IsEmail() email!: string;
  @IsString() @MaxLength(30) phone!: string;
  @IsString() @MinLength(2) name!: string;
  @Type(() => Number) @IsNumber() @Min(0) monthlyFee!: number;
}

export class UpdateCoordinatorDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  monthlyFee?: number;
  @IsOptional() @IsBoolean() vipAccess?: boolean;
}
