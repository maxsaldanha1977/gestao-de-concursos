import { stepActions, type StepAction } from "../utils/coordination-actions";
import { Type } from "class-transformer";
import {
  IsString,
  ArrayMinSize, ArrayMaxSize, MaxLength, ValidateNested,
  Matches,
  IsOptional,
  IsBoolean,
  IsNumber,
  Min,
  IsEmail,
  IsArray,
  IsInt, IsIn, Max,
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
  @IsString() @Matches(/\S/) description!: string;
  @IsInt() @Min(1) quantity!: number;
}

export class UpdateCoordinationStepDto {
  @IsOptional() @IsIn(stepActions) action?: StepAction;
  @IsOptional() @IsBoolean() showResult?: boolean;
  @IsOptional() @IsBoolean() automatic?: boolean;
  @IsString() @Matches(/\S/) @MaxLength(500) description!: string;
}

class CoordinationStepDto extends UpdateCoordinationStepDto {
  @Matches(/^[a-z0-9-]{1,80}$/) key!: string;
}

export class CoordinationStepsDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200)
  @ValidateNested({ each: true }) @Type(() => CoordinationStepDto)
  steps!: CoordinationStepDto[];
}


export class CoordinationPhaseParams {
  @IsString() id!: string;
  @Matches(/^d(?:\d{1,5}|\d{4}-\d{2}-\d{2})-(?:am|pm)-[a-z0-9]{1,22}-$/)
  prefix!: string;
}

export class CoordinationPhaseDto {
  @IsString() @Matches(/\S/) @MaxLength(150) title!: string;
  @IsString() @Matches(/\S/) @MaxLength(80) time!: string;
  @IsIn(["Preparação", "Manhã", "Tarde", "Devolução"]) group!: string;
  @IsInt() @Min(1) @Max(9999) position!: number;
}
