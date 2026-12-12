import {
  IsString,
  Matches,
  IsOptional,
  IsBoolean,
  IsNumber,
  Min,
  IsEmail,
  IsArray,
  IsInt,
} from "class-validator";

export class ConfirmEventInvitationDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  code!: string;
}

export class AssignEventParticipantDto {
  @IsString() userId!: string;
  @IsString() spaceId!: string;
  @IsOptional() @IsString() functionId?: string;
  @IsOptional() @IsBoolean() additionalTime?: boolean;
  @IsOptional() @IsNumber() @Min(0) additionalPayAmount?: number;
}

export class UpdateEventParticipantDto {
  @IsEmail() email!: string;
  @IsString() name!: string;
  @IsOptional() @IsString() cpf?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() pixKey?: string;
  @IsOptional() @IsString() pixKeyType?: string;
  @IsString() spaceId!: string;
  @IsString() functionId!: string;
  @IsOptional() @IsString() floorId?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) floorIds?: string[];
  @IsOptional() @IsBoolean() allFloors?: boolean;
  @IsOptional() @IsString() arrivalTime?: string;
  @IsOptional() @IsBoolean() additionalTime?: boolean;
  @IsOptional() @IsNumber() @Min(0) additionalPayAmount?: number;
}

export class ChecklistItemDto {
  @IsString() description!: string;
  @IsInt() @Min(1) quantity!: number;
}
