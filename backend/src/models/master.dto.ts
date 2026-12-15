import {
  IsEmail,
  IsUUID,
  Max,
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
  @IsUUID() registrationId!: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(99999999.99) monthlyFee!: number;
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
