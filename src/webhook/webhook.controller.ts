import { Controller, Get, Post, Delete, Body, Param, Patch } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { WebhookService } from './webhook.service';
import { ConfigureWebhookDto } from './dto/configure-webhook.dto';

@ApiTags('Webhooks')
@Controller('webhooks')
export class WebhookController {
  constructor(private readonly webhookService: WebhookService) {}

  @Post()
  @ApiOperation({ summary: 'Create or update a webhook endpoint config' })
  async configureWebhook(@Body() dto: ConfigureWebhookDto) {
    return this.webhookService.configureWebhook(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List all registered webhooks' })
  async getWebhooks() {
    return this.webhookService.getWebhooks();
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a webhook configuration' })
  async deleteWebhook(@Param('id') id: string) {
    return this.webhookService.deleteWebhook(id);
  }

  @Patch(':id/toggle')
  @ApiOperation({ summary: 'Toggle webhook active state' })
  async toggleWebhook(@Param('id') id: string, @Body('isActive') isActive: boolean) {
    return this.webhookService.toggleWebhook(id, isActive);
  }
}
