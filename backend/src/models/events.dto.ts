import {
  IsBoolean,
  ValidateIf,
  IsOptional,
  IsString,
  Matches,
  ValidateNested,
  IsArray,
  IsObject,
  IsInt,
  Min,
  Max,
} from "class-validator";
import { Type } from "class-transformer";

export class ExamShiftDto {
  @IsOptional() @IsString() examType?: string;
  @IsOptional() @IsString() coordinatorArrival?: string;
  @IsOptional() @IsString() teamArrival?: string;
  @IsOptional() @IsString() venueCheck?: string;
  @IsOptional() @IsString() gatesOpen?: string;
  @IsOptional() @IsString() gatesClose?: string;
  @IsOptional() @IsString() examStart?: string;
  @IsOptional() @IsString() exitWithoutQuestionBooklet?: string;
  @IsOptional() @IsString() exitWithQuestionBooklet?: string;
  @IsOptional() @IsString() examEndWithoutExtraTime?: string;
  @IsOptional() @IsString() examEndWithExtraTime?: string;
}

export class ExamDayDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) date!: string;
  @IsOptional() @ValidateNested() @Type(() => ExamShiftDto) morning?: ExamShiftDto;
  @IsOptional() @ValidateNested() @Type(() => ExamShiftDto) afternoon?: ExamShiftDto;
}

export class EventScheduleDetailsDto {
  @IsOptional() @IsString() description?: string;
  @IsOptional() @ValidateNested() @Type(() => ExamShiftDto) morning?: ExamShiftDto;
  @IsOptional() @ValidateNested() @Type(() => ExamShiftDto) afternoon?: ExamShiftDto;
  @IsOptional()
  @IsArray()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ExamDayDto)
  additionalDays?: ExamDayDto[];
}

export class EventDto {
  @IsString() name!: string;
  @IsOptional() @IsString() organizer?: string;
  @IsOptional() date?: string;
  @IsOptional() @IsInt() @Min(1) @Max(2147483647) rsvpLeadDays?: number;
  @IsOptional() @IsString() entryTime?: string;
  @IsOptional() @IsString() exitNormal?: string;
  @IsOptional() @IsString() exitExtra?: string;
  @IsOptional() @IsString() teamArrival?: string;
  @IsOptional() @IsString() teamDeparture?: string;
  @IsOptional() @IsString() venueContact?: string;
  @IsOptional() @IsString() venueWhatsapp?: string;
  @IsOptional() @IsString() trainingLink?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  mailbagsEnabled?: boolean;
  @IsOptional() onlineTraining?: boolean;
  @IsOptional() paymentDate?: string;
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => EventScheduleDetailsDto)
  scheduleDetails?: EventScheduleDetailsDto;
}
