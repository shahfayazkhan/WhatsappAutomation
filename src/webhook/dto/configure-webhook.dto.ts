import { IsNotEmpty, IsString, IsUrl, IsArray, IsOptional, IsBoolean } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ConfigureWebhookDto {
  @ApiProperty({ description: 'Target callback URL that will receive HTTP POST payloads', example: 'https://webhook.site/your-custom-uuid' })
  @IsNotEmpty()
  @IsUrl()
  url: string;

  @ApiProperty({ description: 'Array of subscribed events', example: ['message.received', 'connection.update'] })
  @IsNotEmpty()
  @IsArray()
  @IsString({ each: true })
  events: string[];

  @ApiProperty({ description: 'Whether the webhook should dispatch events immediately', example: true, required: false })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
