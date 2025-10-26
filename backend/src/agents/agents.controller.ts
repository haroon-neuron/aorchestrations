import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Request } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { AgentsService } from './agents.service';

@ApiTags('Agents')
@Controller('api/agents')
@UseGuards(AuthGuard('jwt'))
@ApiBearerAuth()
export class AgentsController {
  constructor(private readonly agentsService: AgentsService) { }

  @Post()
  @ApiOperation({ summary: 'Create a new agent' })
  @ApiResponse({ status: 201, description: 'Agent created successfully' })
  create(@Body() createAgentDto: any, @Request() req: any) {
    return this.agentsService.create(createAgentDto, req.user.id, req.user.organizationId);
  }

  @Get()
  @ApiOperation({ summary: 'Get all agents in organization' })
  @ApiResponse({ status: 200, description: 'Agents retrieved successfully' })
  findAll(@Request() req: any) {
    return this.agentsService.findAll(req.user.organizationId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get agent by ID' })
  @ApiResponse({ status: 200, description: 'Agent retrieved successfully' })
  findOne(@Param('id') id: string, @Request() req: any) {
    return this.agentsService.findOne(id, req.user.organizationId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update agent' })
  @ApiResponse({ status: 200, description: 'Agent updated successfully' })
  update(@Param('id') id: string, @Body() updateAgentDto: any, @Request() req: any) {
    return this.agentsService.update(id, updateAgentDto, req.user.id, req.user.organizationId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete agent' })
  @ApiResponse({ status: 200, description: 'Agent deleted successfully' })
  remove(@Param('id') id: string, @Request() req: any) {
    return this.agentsService.remove(id, req.user.id, req.user.organizationId);
  }
}
