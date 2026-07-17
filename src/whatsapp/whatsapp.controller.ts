import { Controller, Get, Post, Delete, Body, Param, Res, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { Response } from 'express';
import * as QRCode from 'qrcode';
import { WhatsappService } from './whatsapp.service';
import { StartSessionDto } from './dto/start-session.dto';
import { SendMessageDto } from './dto/send-message.dto';

@ApiTags('WhatsApp')
@Controller('whatsapp')
export class WhatsappController {
  constructor(private readonly whatsappService: WhatsappService) {}

  @Post('sessions')
  @ApiOperation({ summary: 'Start a new WhatsApp session connection' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Initialization process started.' })
  async startSession(@Body() dto: StartSessionDto) {
    return this.whatsappService.startSession(dto.sessionId, dto.name);
  }

  @Get('sessions')
  @ApiOperation({ summary: 'Get list of all sessions' })
  async getSessions() {
    return this.whatsappService.getAllSessions();
  }

  @Post('sessions/:id/stop')
  @ApiOperation({ summary: 'Disconnect an active session' })
  async stopSession(@Param('id') id: string) {
    return this.whatsappService.stopSession(id);
  }

  @Delete('sessions/:id')
  @ApiOperation({ summary: 'Delete session configurations and local auth folder' })
  async deleteSession(@Param('id') id: string) {
    return this.whatsappService.deleteSession(id);
  }

  @Get('sessions/:id/qr')
  @ApiOperation({ summary: 'Retrieve session QR code as a PNG image' })
  async getSessionQr(@Param('id') id: string, @Res() res: any) {
    const qrString = this.whatsappService.getQrCode(id);
    if (!qrString) {
      return res.status(HttpStatus.NOT_FOUND).json({
        message: 'QR code not found. The session might be already connected or disconnected.',
      });
    }

    try {
      res.setHeader('Content-Type', 'image/png');
      await QRCode.toFileStream(res, qrString);
    } catch (err) {
      return res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
        message: 'Could not generate QR code image streams.',
      });
    }
  }

  @Post('messages/send')
  @ApiOperation({ summary: 'Send text or media message to a destination' })
  async sendMessage(@Body() dto: SendMessageDto) {
    if (dto.mediaUrl) {
      return this.whatsappService.sendMediaMessage(
        dto.sessionId,
        dto.to,
        dto.mediaUrl,
        dto.caption,
        dto.filename,
      );
    }
    return this.whatsappService.sendTextMessage(dto.sessionId, dto.to, dto.text || '');
  }

  @Get('logs')
  @ApiOperation({ summary: 'Get recent message logs' })
  async getLogs() {
    return this.whatsappService.getMessageLogs();
  }
}

