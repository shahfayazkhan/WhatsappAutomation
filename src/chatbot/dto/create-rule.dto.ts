import { IsNotEmpty, IsString, IsEnum, IsOptional, IsBoolean } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateRuleDto {
  @ApiProperty({ description: 'Session ID this rule belongs to', example: 'my_session' })
  @IsNotEmpty()
  @IsString()
  sessionId: string;

  @ApiProperty({ description: 'Phrase or keyword that triggers this rule', example: 'price' })
  @IsNotEmpty()
  @IsString()
  triggerText: string;

  @ApiProperty({ description: 'Strategy to match incoming text', enum: ['EXACT', 'CONTAINS', 'REGEX'], example: 'CONTAINS' })
  @IsNotEmpty()
  @IsEnum(['EXACT', 'CONTAINS', 'REGEX'])
  matchType: string;

  @ApiProperty({ description: 'Response text to reply with', example: 'Our basic plan starts at $9/month!' })
  @IsNotEmpty()
  @IsString()
  replyText: string;

  @ApiProperty({ description: 'Optional image, video, or document URL to attach in reply', example: 'https://example.com/brochure.pdf', required: false })
  @IsOptional()
  @IsString()
  replyMediaUrl?: string;

  @ApiProperty({ description: 'Flag to quickly enable/disable this rule', example: true, required: false })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
