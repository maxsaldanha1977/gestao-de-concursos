import { EventNoticeType } from "./notices.model";
import {
  IsString,
  MaxLength,
  IsBoolean,
  MinLength,
  IsIn,
  IsOptional,
  IsArray,
  IsUUID,
  IsInt,
  Min,
  Max,
} from "class-validator";

export class RsvpTokenDto {
  @IsString() @MaxLength(1024) code!: string;
}

export class RsvpResponseDto extends RsvpTokenDto {
  @IsBoolean() confirmed!: boolean;
}

export class NoticeMessagesDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(2000) invitation?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(2000) registration?: string;
  @IsString() @MinLength(1) @MaxLength(2000) payment!: string;
  @IsString() @MinLength(1) @MaxLength(2000) training!: string;
  @IsString() @MinLength(1) @MaxLength(2000) rsvp!: string;
}

export class EventNoticeDto {
  @IsIn(["training", "rsvp"]) type!: Extract<EventNoticeType, "training" | "rsvp">;
  @IsBoolean() all!: boolean;
  @IsOptional() @IsArray() @IsUUID("all", { each: true }) participantIds?: string[];
}

export class EventReminderSettingsDto {
  @IsInt() @Min(1) @Max(2147483647) rsvpLeadDays!: number;
}
