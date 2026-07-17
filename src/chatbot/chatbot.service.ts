import { Injectable, OnModuleInit, Logger, Inject, forwardRef } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { CreateRuleDto } from './dto/create-rule.dto';

@Injectable()
export class ChatbotService implements OnModuleInit {
  private readonly logger = new Logger(ChatbotService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => WhatsappService))
    private readonly whatsappService: WhatsappService,
  ) {}

  onModuleInit() {
    // Subscribe to incoming messages from the WhatsappService
    this.whatsappService.on('message.received', async (data) => {
      try {
        await this.processIncomingMessage(data.sessionId, data.message);
      } catch (err) {
        this.logger.error(`Error processing autoreply for message:`, err);
      }
    });
  }

  private async processIncomingMessage(sessionId: string, log: any) {
    const text = log.messageText?.trim();
    if (!text) return;

    // Fetch active chatbot rules for this session
    const rules = await this.prisma.chatbotRule.findMany({
      where: {
        sessionId,
        isActive: true,
      },
    });

    // Evaluate rules to find a match
    const matchedRule = rules.find((rule) => {
      const matchType = rule.matchType.toUpperCase();
      const trigger = rule.triggerText.toLowerCase();
      const incoming = text.toLowerCase();

      if (matchType === 'EXACT') {
        return incoming === trigger;
      }
      if (matchType === 'CONTAINS') {
        return incoming.includes(trigger);
      }
      if (matchType === 'REGEX') {
        try {
          const regex = new RegExp(rule.triggerText, 'i');
          return regex.test(text);
        } catch (e) {
          this.logger.warn(`Invalid regex trigger in rule ${rule.id}: ${rule.triggerText}`);
          return false;
        }
      }
      return false;
    });

    if (matchedRule) {
      this.logger.log(`Autoreply match found on session ${sessionId} for trigger "${matchedRule.triggerText}". Replying...`);

      // Add a slight human delay before replying (1 to 2 seconds)
      setTimeout(async () => {
        try {
          if (matchedRule.replyMediaUrl) {
            await this.whatsappService.sendMediaMessage(
              sessionId,
              log.fromNumber,
              matchedRule.replyMediaUrl,
              matchedRule.replyText,
            );
          } else {
            await this.whatsappService.sendTextMessage(
              sessionId,
              log.fromNumber,
              matchedRule.replyText,
            );
          }
        } catch (err) {
          this.logger.error(`Failed to send auto-reply message:`, err);
        }
      }, 1500);
    }
  }

  // Rules CRUD
  async createRule(dto: CreateRuleDto) {
    return this.prisma.chatbotRule.create({
      data: {
        sessionId: dto.sessionId,
        triggerText: dto.triggerText,
        matchType: dto.matchType,
        replyText: dto.replyText,
        replyMediaUrl: dto.replyMediaUrl,
        isActive: dto.isActive !== undefined ? dto.isActive : true,
      },
    });
  }

  async getRulesBySession(sessionId: string) {
    return this.prisma.chatbotRule.findMany({
      where: { sessionId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getAllRules() {
    return this.prisma.chatbotRule.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async deleteRule(id: string) {
    return this.prisma.chatbotRule.delete({
      where: { id },
    });
  }

  async toggleRuleActive(id: string, isActive: boolean) {
    return this.prisma.chatbotRule.update({
      where: { id },
      data: { isActive },
    });
  }
}
