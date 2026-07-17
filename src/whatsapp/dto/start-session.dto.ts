import { IsNotEmpty, IsString, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class StartSessionDto {
  @ApiProperty({ description: 'Unique identifier for the WhatsApp session', example: 'my_session' })
  @IsNotEmpty()
  @IsString()
  sessionId: string;

  @ApiProperty({ description: 'Friendly name for the session', example: 'My Personal WhatsApp', required: false })
  @IsOptional()
  @IsString()
  name?: string;
}
