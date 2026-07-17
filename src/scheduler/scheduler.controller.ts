import { Controller, Get, Post, Delete, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { SchedulerService } from './scheduler.service';
import { ScheduleMessageDto } from './dto/schedule-message.dto';

@ApiTags('Scheduler')
@Controller('scheduler')
export class SchedulerController {
  constructor(private readonly schedulerService: SchedulerService) {}

  @Post()
  @ApiOperation({ summary: 'Schedule a message' })
  async scheduleMessage(@Body() dto: ScheduleMessageDto) {
    return this.schedulerService.scheduleMessage(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get list of scheduled messages' })
  async getSchedules(@Query('sessionId') sessionId?: string) {
    if (sessionId) {
      return this.schedulerService.getSchedulesBySession(sessionId);
    }
    return this.schedulerService.getAllSchedules();
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Cancel/Delete a scheduled message' })
  async deleteSchedule(@Param('id') id: string) {
    return this.schedulerService.deleteSchedule(id);
  }
}
