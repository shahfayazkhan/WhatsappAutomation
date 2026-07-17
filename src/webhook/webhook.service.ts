import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import axios from 'axios';
import { PrismaService } from '../database/prisma.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { ConfigureWebhookDto } from './dto/configure-webhook.dto';

@Injectable()
export class WebhookService implements OnModuleInit {
  private readonly logger = new Logger(WebhookService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsappService: WhatsappService,
  ) {}

  onModuleInit() {
    // Listen to WhatsApp service events
    this.whatsappService.on('message.received', async (data) => {
      await this.dispatchWebhook('message.received', data);
    });

    this.whatsappService.on('message.sent', async (data) => {
      await this.dispatchWebhook('message.sent', data);
    });

    this.whatsappService.on('connection.update', async (data) => {
      await this.dispatchWebhook('connection.update', data);
    });
  }

  private async dispatchWebhook(event: string, data: any) {
    try {
      const webhooks = await this.prisma.webhookConfig.findMany({
        where: { isActive: true },
      });

      for (const webhook of webhooks) {
        const eventsList: string[] = JSON.parse(webhook.events || '[]');
        if (!eventsList.includes(event)) continue;

        // Run HTTP dispatch asynchronously in background
        axios
          .post(
            webhook.url,
            {
              event,
              timestamp: new Date().toISOString(),
              payload: data,
            },
            {
              headers: {
                'Content-Type': 'application/json',
                'X-Webhook-Secret': webhook.secret,
              },
              timeout: 5000, // 5 seconds timeout
            },
          )
          .then(() => {
            this.logger.debug(`Successfully dispatched webhook event "${event}" to ${webhook.url}`);
          })
          .catch((err) => {
            this.logger.warn(`Failed to dispatch webhook event "${event}" to ${webhook.url}. Error: ${err.message}`);
          });
      }
    } catch (err) {
      this.logger.error('Error during webhook dispatch loop:', err);
    }
  }

  // Webhook CRUD methods
  async configureWebhook(dto: ConfigureWebhookDto) {
    // Delete any existing webhook config to enforce a single target endpoint configuration (standard for simple backends)
    // Or we can allow multiple webhooks. SQLite can easily handle multiple, let's keep all, but update if matching URL!
    const existing = await this.prisma.webhookConfig.findFirst({
      where: { url: dto.url },
    });

    if (existing) {
      return this.prisma.webhookConfig.update({
        where: { id: existing.id },
        data: {
          events: JSON.stringify(dto.events),
          isActive: dto.isActive !== undefined ? dto.isActive : true,
        },
      });
    }

    return this.prisma.webhookConfig.create({
      data: {
        url: dto.url,
        events: JSON.stringify(dto.events),
        isActive: dto.isActive !== undefined ? dto.isActive : true,
      },
    });
  }

  async getWebhooks() {
    const webhooks = await this.prisma.webhookConfig.findMany();
    return webhooks.map((w) => ({
      ...w,
      events: JSON.parse(w.events || '[]'),
    }));
  }

  async deleteWebhook(id: string) {
    return this.prisma.webhookConfig.delete({
      where: { id },
    });
  }

  async toggleWebhook(id: string, isActive: boolean) {
    return this.prisma.webhookConfig.update({
      where: { id },
      data: { isActive },
    });
  }
}
