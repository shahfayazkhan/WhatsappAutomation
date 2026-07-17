import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../database/prisma.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { ScheduleMessageDto } from './dto/schedule-message.dto';

@Injectable()
export class SchedulerService {
  private readonly logger = new Logger(SchedulerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsappService: WhatsappService,
  ) {}

  @Interval(10000) // Runs every 10 seconds
  async checkAndSendScheduledMessages() {
    try {
      const now = new Date();

      // Find pending messages that are scheduled for now or in the past
      const messages = await this.prisma.scheduledMessage.findMany({
        where: {
          status: 'PENDING',
          scheduledAt: {
            lte: now,
          },
        },
      });

      if (messages.length === 0) return;

      this.logger.log(`Found ${messages.length} scheduled messages to process.`);

      for (const msg of messages) {
        const sessionStatus = this.whatsappService.getStatus(msg.sessionId);

        if (sessionStatus !== 'CONNECTED') {
          this.logger.warn(
            `Could not send scheduled message ${msg.id}: Session "${msg.sessionId}" is not connected (Status: ${sessionStatus}).`,
          );
          await this.prisma.scheduledMessage.update({
            where: { id: msg.id },
            data: { status: 'FAILED', error: 'WhatsApp session is not active/connected.' },
          });
          continue;
        }

        try {
          if (msg.mediaUrl) {
            await this.whatsappService.sendMediaMessage(
              msg.sessionId,
              msg.phoneNumber,
              msg.mediaUrl,
              msg.messageText,
            );
          } else {
            await this.whatsappService.sendTextMessage(
              msg.sessionId,
              msg.phoneNumber,
              msg.messageText,
            );
          }

          // Mark as sent
          await this.prisma.scheduledMessage.update({
            where: { id: msg.id },
            data: { status: 'SENT' },
          });

          this.logger.log(`Scheduled message ${msg.id} sent successfully to ${msg.phoneNumber}`);
        } catch (err) {
          this.logger.error(`Error sending scheduled message ${msg.id}:`, err);
          await this.prisma.scheduledMessage.update({
            where: { id: msg.id },
            data: { status: 'FAILED', error: err.message || 'Unknown send error' },
          });
        }
      }
    } catch (err) {
      this.logger.error('Error during scheduled message processing loop:', err);
    }
  }

  // CRUD API helpers
  async scheduleMessage(dto: ScheduleMessageDto) {
    return this.prisma.scheduledMessage.create({
      data: {
        sessionId: dto.sessionId,
        phoneNumber: dto.phoneNumber,
        messageText: dto.messageText,
        mediaUrl: dto.mediaUrl,
        scheduledAt: new Date(dto.scheduledAt),
        status: 'PENDING',
      },
    });
  }

  async getAllSchedules() {
    return this.prisma.scheduledMessage.findMany({
      orderBy: { scheduledAt: 'desc' },
    });
  }

  async getSchedulesBySession(sessionId: string) {
    return this.prisma.scheduledMessage.findMany({
      where: { sessionId },
      orderBy: { scheduledAt: 'desc' },
    });
  }

  async deleteSchedule(id: string) {
    return this.prisma.scheduledMessage.delete({
      where: { id },
    });
  }
}
