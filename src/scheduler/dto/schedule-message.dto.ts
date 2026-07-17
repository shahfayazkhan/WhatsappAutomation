import { IsNotEmpty, IsString, IsOptional, IsDateString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ScheduleMessageDto {
  @ApiProperty({ description: 'Session ID to send this message from', example: 'my_session' })
  @IsNotEmpty()
  @IsString()
  sessionId: string;

  @ApiProperty({ description: 'Recipient phone number', example: '5511999999999' })
  @IsNotEmpty()
  @IsString()
  phoneNumber: string;

  @ApiProperty({ description: 'Message content to be sent', example: 'Happy Birthday! Wishing you a great day!' })
  @IsNotEmpty()
  @IsString()
  messageText: string;

  @ApiProperty({ description: 'Optional media URL attachment (image, video, document)', example: 'https://example.com/card.jpg', required: false })
  @IsOptional()
  @IsString()
  mediaUrl?: string;

  @ApiProperty({ description: 'Scheduled date and time in ISO format', example: '2026-07-20T10:00:00Z' })
  @IsNotEmpty()
  @IsDateString()
  scheduledAt: string;
}
