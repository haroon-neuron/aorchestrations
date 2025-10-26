import { Module } from '@nestjs/common';
import { ToolsService } from './tools.service';
import { ToolsController } from './tools.controller';
import { ToolExecutionService } from './tool-execution.service';

@Module({
  providers: [ToolsService, ToolExecutionService],
  controllers: [ToolsController],
  exports: [ToolsService, ToolExecutionService],
})
export class ToolsModule {}
