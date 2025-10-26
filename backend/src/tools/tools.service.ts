import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';
import { EventBusService } from '../uaui/event-bus.service';
import axios, { AxiosRequestConfig } from 'axios';

@Injectable()
export class ToolsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly eventBus: EventBusService,
  ) {}

  async create(data: any, userId: string, organizationId: string) {
    // Validate input/output schemas
    if (data.inputSchema) {
      this.validateJsonSchema(data.inputSchema);
    }
    if (data.outputSchema) {
      this.validateJsonSchema(data.outputSchema);
    }

    const tool = await this.prisma.tool.create({
      data: {
        ...data,
        userId,
        organizationId,
        version: 1,
        settings: data.settings || {},
        metadata: {
          createdBy: userId,
          lastModifiedBy: userId,
        },
      },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
        organization: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    // Cache tool configuration
    await this.redisService.set(
      `tool:${tool.id}`,
      JSON.stringify(tool),
      3600 // 1 hour
    );

    // Emit event
    this.eventBus.emit('tool.created', {
      toolId: tool.id,
      organizationId,
      userId,
      tool,
    });

    return tool;
  }

  async findAll(organizationId: string, params?: {
    page?: number;
    limit?: number;
    search?: string;
    type?: string;
    status?: string;
  }) {
    const page = params?.page || 1;
    const limit = Math.min(params?.limit || 20, 100);
    const skip = (page - 1) * limit;

    const where: any = { organizationId };

    if (params?.search) {
      where.OR = [
        { name: { contains: params.search, mode: 'insensitive' } },
        { description: { contains: params.search, mode: 'insensitive' } },
      ];
    }

    if (params?.type) {
      where.type = params.type;
    }

    if (params?.status) {
      where.isActive = params.status === 'active';
    }

    const [tools, total] = await Promise.all([
      this.prisma.tool.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
            },
          },
          _count: {
            select: {
              executions: true,
            },
          },
        },
        orderBy: {
          updatedAt: 'desc',
        },
        skip,
        take: limit,
      }),
      this.prisma.tool.count({ where }),
    ]);

    return {
      data: tools,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string, organizationId: string) {
    // Try cache first
    const cached = await this.redisService.get(`tool:${id}`);
    if (cached) {
      const tool = JSON.parse(cached);
      if (tool.organizationId === organizationId) {
        return tool;
      }
    }

    const tool = await this.prisma.tool.findFirst({
      where: { id, organizationId },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
        organization: {
          select: {
            id: true,
            name: true,
          },
        },
        executions: {
          select: {
            id: true,
            status: true,
            createdAt: true,
            duration: true,
          },
          orderBy: {
            createdAt: 'desc',
          },
          take: 5,
        },
        _count: {
          select: {
            executions: true,
          },
        },
      },
    });

    if (!tool) {
      throw new NotFoundException('Tool not found');
    }

    // Update cache
    await this.redisService.set(
      `tool:${id}`,
      JSON.stringify(tool),
      3600
    );

    return tool;
  }

  async update(id: string, data: any, userId: string, organizationId: string) {
    const existingTool = await this.findOne(id, organizationId);

    // Validate schemas if provided
    if (data.inputSchema) {
      this.validateJsonSchema(data.inputSchema);
    }
    if (data.outputSchema) {
      this.validateJsonSchema(data.outputSchema);
    }
    
    const tool = await this.prisma.tool.update({
      where: { id },
      data: {
        ...data,
        version: existingTool.version + 1,
        metadata: {
          ...existingTool.metadata,
          lastModifiedBy: userId,
          lastModifiedAt: new Date(),
        },
      },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
        organization: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    // Update cache
    await this.redisService.set(
      `tool:${id}`,
      JSON.stringify(tool),
      3600
    );

    // Emit event
    this.eventBus.emit('tool.updated', {
      toolId: id,
      organizationId,
      userId,
      tool,
      changes: data,
    });

    return tool;
  }

  async remove(id: string, userId: string, organizationId: string) {
    const tool = await this.findOne(id, organizationId);

    // Check if tool is used in any workflows
    const workflowSteps = await this.prisma.workflowStep.count({
      where: {
        toolId: id,
        workflow: {
          organizationId,
        },
      },
    });

    if (workflowSteps > 0) {
      throw new BadRequestException('Cannot delete tool that is used in workflows');
    }

    await this.prisma.tool.delete({
      where: { id },
    });

    // Remove from cache
    await this.redisService.del(`tool:${id}`);

    // Emit event
    this.eventBus.emit('tool.deleted', {
      toolId: id,
      organizationId,
      userId,
      tool,
    });

    return { message: 'Tool deleted successfully' };
  }

  async execute(id: string, input: any, organizationId: string, context?: any) {
    const tool = await this.findOne(id, organizationId);

    if (!tool.isActive) {
      throw new BadRequestException('Tool is not active');
    }

    // Validate input against schema
    if (tool.inputSchema) {
      this.validateInputAgainstSchema(input, tool.inputSchema);
    }

    const execution = await this.prisma.toolExecution.create({
      data: {
        toolId: id,
        input,
        context,
        status: 'RUNNING',
        startedAt: new Date(),
      },
    });

    try {
      let result;
      const startTime = Date.now();

      switch (tool.type) {
        case 'HTTP_API':
          result = await this.executeHttpApi(tool, input);
          break;
        case 'WEBHOOK':
          result = await this.executeWebhook(tool, input);
          break;
        case 'DATABASE':
          result = await this.executeDatabase(tool, input);
          break;
        case 'SCRIPT':
          result = await this.executeScript(tool, input);
          break;
        default:
          throw new BadRequestException(`Unsupported tool type: ${tool.type}`);
      }

      const duration = Date.now() - startTime;

      // Update execution record
      await this.prisma.toolExecution.update({
        where: { id: execution.id },
        data: {
          status: 'COMPLETED',
          output: result,
          duration,
          completedAt: new Date(),
        },
      });

      // Emit success event
      this.eventBus.emit('tool.executed', {
        toolId: id,
        executionId: execution.id,
        organizationId,
        input,
        output: result,
        duration,
        success: true,
      });

      return {
        executionId: execution.id,
        result,
        duration,
        status: 'COMPLETED',
      };
    } catch (error) {
      const duration = Date.now() - Date.parse(execution.startedAt.toISOString());

      // Update execution record with error
      await this.prisma.toolExecution.update({
        where: { id: execution.id },
        data: {
          status: 'FAILED',
          error: error.message,
          duration,
          completedAt: new Date(),
        },
      });

      // Emit failure event
      this.eventBus.emit('tool.execution_failed', {
        toolId: id,
        executionId: execution.id,
        organizationId,
        input,
        error: error.message,
        duration,
      });

      throw error;
    }
  }

  async test(id: string, input: any, organizationId: string) {
    const tool = await this.findOne(id, organizationId);

    try {
      const result = await this.execute(id, input, organizationId, { test: true });
      
      return {
        success: true,
        result: result.result,
        duration: result.duration,
        executionId: result.executionId,
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        duration: 0,
      };
    }
  }

  private async executeHttpApi(tool: any, input: any) {
    const config: AxiosRequestConfig = {
      method: tool.method || 'POST',
      url: tool.endpoint,
      timeout: tool.timeout || 30000,
      headers: {
        'Content-Type': 'application/json',
        ...tool.headers,
      },
    };

    // Handle authentication
    if (tool.authentication) {
      switch (tool.authentication.type) {
        case 'bearer':
          config.headers.Authorization = `Bearer ${tool.authentication.token}`;
          break;
        case 'api_key':
          config.headers[tool.authentication.headerName || 'X-API-Key'] = tool.authentication.apiKey;
          break;
        case 'basic':
          config.auth = {
            username: tool.authentication.username,
            password: tool.authentication.password,
          };
          break;
      }
    }

    // Set request data
    if (['POST', 'PUT', 'PATCH'].includes(config.method.toUpperCase())) {
      config.data = input;
    } else {
      config.params = input;
    }

    const response = await axios(config);
    return response.data;
  }

  private async executeWebhook(tool: any, input: any) {
    const config: AxiosRequestConfig = {
      method: 'POST',
      url: tool.endpoint,
      timeout: tool.timeout || 30000,
      headers: {
        'Content-Type': 'application/json',
        ...tool.headers,
      },
      data: {
        ...input,
        timestamp: new Date().toISOString(),
        toolId: tool.id,
      },
    };

    const response = await axios(config);
    return response.data;
  }

  private async executeDatabase(tool: any, input: any) {
    // This would integrate with database connections
    // For now, return a placeholder
    throw new BadRequestException('Database tools not yet implemented');
  }

  private async executeScript(tool: any, input: any) {
    // This would execute custom scripts in a sandboxed environment
    // For now, return a placeholder
    throw new BadRequestException('Script tools not yet implemented');
  }

  private validateJsonSchema(schema: any) {
    try {
      if (typeof schema === 'string') {
        JSON.parse(schema);
      } else if (typeof schema !== 'object') {
        throw new Error('Schema must be a valid JSON object');
      }
    } catch (error) {
      throw new BadRequestException('Invalid JSON schema format');
    }
  }

  private validateInputAgainstSchema(input: any, schema: any) {
    // Basic validation - in production, use a proper JSON schema validator like ajv
    if (typeof schema === 'string') {
      schema = JSON.parse(schema);
    }

    if (schema.required && Array.isArray(schema.required)) {
      for (const field of schema.required) {
        if (!(field in input)) {
          throw new BadRequestException(`Required field '${field}' is missing`);
        }
      }
    }
  }

  async getAnalytics(id: string, organizationId: string, params: {
    startDate: Date;
    endDate: Date;
  }) {
    const tool = await this.findOne(id, organizationId);

    const [
      totalExecutions,
      successfulExecutions,
      failedExecutions,
      averageResponseTime,
      executionsByDay,
    ] = await Promise.all([
      this.prisma.toolExecution.count({
        where: {
          toolId: id,
          createdAt: {
            gte: params.startDate,
            lte: params.endDate,
          },
        },
      }),
      this.prisma.toolExecution.count({
        where: {
          toolId: id,
          status: 'COMPLETED',
          createdAt: {
            gte: params.startDate,
            lte: params.endDate,
          },
        },
      }),
      this.prisma.toolExecution.count({
        where: {
          toolId: id,
          status: 'FAILED',
          createdAt: {
            gte: params.startDate,
            lte: params.endDate,
          },
        },
      }),
      this.prisma.toolExecution.aggregate({
        where: {
          toolId: id,
          status: 'COMPLETED',
          createdAt: {
            gte: params.startDate,
            lte: params.endDate,
          },
        },
        _avg: {
          duration: true,
        },
      }),
      this.getDailyExecutions(id, params.startDate, params.endDate),
    ]);

    return {
      tool: {
        id: tool.id,
        name: tool.name,
        type: tool.type,
        isActive: tool.isActive,
      },
      metrics: {
        totalExecutions,
        successfulExecutions,
        failedExecutions,
        successRate: totalExecutions > 0 ? (successfulExecutions / totalExecutions) * 100 : 0,
        averageResponseTime: averageResponseTime._avg.duration || 0,
      },
      dailyExecutions: executionsByDay,
    };
  }

  private async getDailyExecutions(toolId: string, startDate: Date, endDate: Date) {
    const executions = await this.prisma.toolExecution.findMany({
      where: {
        toolId,
        createdAt: {
          gte: startDate,
          lte: endDate,
        },
      },
      select: {
        createdAt: true,
        status: true,
      },
    });

    const dailyStats = {};
    const currentDate = new Date(startDate);
    
    while (currentDate <= endDate) {
      const dateKey = currentDate.toISOString().split('T')[0];
      dailyStats[dateKey] = { total: 0, successful: 0, failed: 0 };
      currentDate.setDate(currentDate.getDate() + 1);
    }

    executions.forEach(execution => {
      const dateKey = execution.createdAt.toISOString().split('T')[0];
      if (dailyStats[dateKey]) {
        dailyStats[dateKey].total++;
        if (execution.status === 'COMPLETED') {
          dailyStats[dateKey].successful++;
        } else if (execution.status === 'FAILED') {
          dailyStats[dateKey].failed++;
        }
      }
    });

    return Object.entries(dailyStats).map(([date, stats]) => ({
      date,
      ...stats,
    }));
  }
}