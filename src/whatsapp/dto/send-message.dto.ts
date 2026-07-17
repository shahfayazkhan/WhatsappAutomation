import { IsNotEmpty, IsString, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class SendMessageDto {
  @ApiProperty({ description: 'Session ID to send message from', example: 'my_session' })
  @IsNotEmpty()
  @IsString()
  sessionId: string;

  @ApiProperty({ description: 'Recipient phone number (e.g. 1234567890)', example: '5511999999999' })
  @IsNotEmpty()
  @IsString()
  to: string;

  @ApiProperty({ description: 'Message text content (required if sending text)', example: 'Hello, this is an automated message!', required: false })
  @IsOptional()
  @IsString()
  text?: string;

  @ApiProperty({ description: 'URL of the media to send (supports image, video, audio, or document)', example: 'https://images.unsplash.com/photo-1579546929518-9e396f3cc809', required: false })
  @IsOptional()
  @IsString()
  mediaUrl?: string;

  @ApiProperty({ description: 'Caption for the image/video/document', example: 'Beautiful gradient!', required: false })
  @IsOptional()
  @IsString()
  caption?: string;

  @ApiProperty({ description: 'Custom filename for the document', example: 'report.pdf', required: false })
  @IsOptional()
  @IsString()
  filename?: string;
}
