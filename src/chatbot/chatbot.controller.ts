import { Controller, Get, Post, Delete, Body, Param, Query, Patch } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { ChatbotService } from './chatbot.service';
import { CreateRuleDto } from './dto/create-rule.dto';

@ApiTags('Chatbot')
@Controller('chatbot')
export class ChatbotController {
  constructor(private readonly chatbotService: ChatbotService) {}

  @Post('rules')
  @ApiOperation({ summary: 'Create a new auto-reply rule' })
  async createRule(@Body() dto: CreateRuleDto) {
    return this.chatbotService.createRule(dto);
  }

  @Get('rules')
  @ApiOperation({ summary: 'List auto-reply rules' })
  async getRules(@Query('sessionId') sessionId?: string) {
    if (sessionId) {
      return this.chatbotService.getRulesBySession(sessionId);
    }
    return this.chatbotService.getAllRules();
  }

  @Delete('rules/:id')
  @ApiOperation({ summary: 'Delete an auto-reply rule' })
  async deleteRule(@Param('id') id: string) {
    return this.chatbotService.deleteRule(id);
  }

  @Patch('rules/:id/toggle')
  @ApiOperation({ summary: 'Toggle a rule active state' })
  async toggleRule(@Param('id') id: string, @Body('isActive') isActive: boolean) {
    return this.chatbotService.toggleRuleActive(id, isActive);
  }
}
