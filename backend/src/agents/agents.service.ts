import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { ProvidersService } from '../providers/providers.service';
import { RedisService } from '../redis/redis.service';
import { EventBusService } from '../uaui/event-bus.service';

@Injectable()
export class AgentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly providersService: ProvidersService,
    private readonly redisService: RedisService,
    private readonly eventBus: EventBusService,
  ) { }

  async create(data: any, userId: string, organizationId: string) {
    const agent = await this.prisma.agent.create({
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

    // Cache agent configuration
    await this.redisService.set(
      `agent:${agent.id}`,
      JSON.stringify(agent),
      3600 // 1 hour
    );

    // Emit event
    this.eventBus.emit('agent.created', {
      agentId: agent.id,
      organizationId,
      userId,
      agent,
    });

    return agent;
  }

  async findAll(organizationId: string, params?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    provider?: string;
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

    if (params?.status) {
      where.isActive = params.status === 'active';
    }

    if (params?.provider) {
      where.provider = params.provider;
    }

    const [agents, total] = await Promise.all([
      this.prisma.agent.findMany({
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
              sessions: true,
            },
          },
        },
        orderBy: {
          updatedAt: 'desc',
        },
        skip,
        take: limit,
      }),
      this.prisma.agent.count({ where }),
    ]);

    return {
      data: agents,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string, organizationId: string) {
    // Try cache first
    const cached = await this.redisService.get(`agent:${id}`);
    if (cached) {
      const agent = JSON.parse(cached);
      if (agent.organizationId === organizationId) {
        return agent;
      }
    }

    const agent = await this.prisma.agent.findFirst({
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
        sessions: {
          select: {
            id: true,
            expiresAt: true,
            createdAt: true,
          },
          orderBy: {
            createdAt: 'desc',
          },
          take: 5,
        },
        _count: {
          select: {
            sessions: true,
          },
        },
      },
    });

    if (!agent) {
      throw new NotFoundException('Agent not found');
    }

    // Update cache
    await this.redisService.set(
      `agent:${id}`,
      JSON.stringify(agent),
      3600
    );

    return agent;
  }

  async update(id: string, data: any, userId: string, organizationId: string) {
    const existingAgent = await this.findOne(id, organizationId);

    const agent = await this.prisma.agent.update({
      where: { id },
      data: {
        ...data,
        version: existingAgent.version + 1,
        metadata: {
          ...existingAgent.metadata,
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
      `agent:${id}`,
      JSON.stringify(agent),
      3600
    );

    // Emit event
    this.eventBus.emit('agent.updated', {
      agentId: id,
      organizationId,
      userId,
      agent,
      changes: data,
    });

    return agent;
  }

  async remove(id: string, userId: string, organizationId: string) {
    const agent = await this.findOne(id, organizationId);

    // Check if agent has active sessions (sessions that haven't expired yet)
    const activeSessions = await this.prisma.session.count({
      where: {
        agentId: id,
        expiresAt: {
          gt: new Date(),
        },
      },
    });

    if (activeSessions > 0) {
      throw new ForbiddenException('Cannot delete agent with active sessions');
    }

    await this.prisma.agent.delete({
      where: { id },
    });

    // Remove from cache
    await this.redisService.del(`agent:${id}`);

    // Emit event
    this.eventBus.emit('agent.deleted', {
      agentId: id,
      organizationId,
      userId,
      agent,
    });

    return { message: 'Agent deleted successfully' };
  }

  async test(id: string, input: any, organizationId: string) {
    const agent = await this.findOne(id, organizationId);

    try {
      // Process the prompt template with input parameters
      let processedPrompt = agent.prompt;
      if (input && typeof input === 'object') {
        Object.entries(input).forEach(([key, value]) => {
          const regex = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'g');
          processedPrompt = processedPrompt.replace(regex, String(value));
        });
      }

      // Get provider response
      const response = await this.providersService.generateResponse({
        provider: agent.provider,
        model: agent.model,
        messages: [
          {
            role: 'system',
            content: agent.systemPrompt,
          },
          {
            role: 'user',
            content: processedPrompt,
          },
        ],
        temperature: agent.temperature,
        maxTokens: agent.maxTokens,
      });

      // Log test execution
      await this.prisma.agentTestLog.create({
        data: {
          agentId: id,
          input,
          output: response.content,
          usage: response.usage,
          duration: response.duration,
          success: true,
        },
      });

      // Emit event
      this.eventBus.emit('agent.tested', {
        agentId: id,
        organizationId,
        input,
        response: response.content,
        success: true,
      });

      return {
        response: response.content,
        usage: response.usage,
        duration: response.duration,
      };
    } catch (error) {
      // Log failed test
      await this.prisma.agentTestLog.create({
        data: {
          agentId: id,
          input,
          output: null,
          usage: null,
          duration: 0,
          success: false,
          error: error.message,
        },
      });

      // Emit event
      this.eventBus.emit('agent.test_failed', {
        agentId: id,
        organizationId,
        input,
        error: error.message,
      });

      throw error;
    }
  }

  async deploy(id: string, userId: string, organizationId: string) {
    const agent = await this.update(
      id,
      { isActive: true, deployedAt: new Date() },
      userId,
      organizationId
    );

    // Emit deployment event
    this.eventBus.emit('agent.deployed', {
      agentId: id,
      organizationId,
      userId,
      agent,
    });

    return agent;
  }

  async getAnalytics(id: string, organizationId: string, params: {
    startDate: Date;
    endDate: Date;
  }) {
    const agent = await this.findOne(id, organizationId);

    const [
      totalSessions,
      activeSessions,
      testLogs,
      usageStats,
    ] = await Promise.all([
      this.prisma.session.count({
        where: {
          agentId: id,
          createdAt: {
            gte: params.startDate,
            lte: params.endDate,
          },
      this.prisma.session.count({
        where: {
          agentId: id,
          expiresAt: {
            gt: new Date(),
          },
        },
      }),
        },
      }),
      this.prisma.agentTestLog.findMany({
        where: {
          agentId: id,
          createdAt: {
            gte: params.startDate,
            lte: params.endDate,
          },
        },
        select: {
          success: true,
          duration: true,
          usage: true,
          createdAt: true,
        },
      }),
      this.prisma.session.groupBy({
        by: ['status'],
        where: {
          agentId: id,
          createdAt: {
            gte: params.startDate,
            lte: params.endDate,
          },
        },
        _count: {
          id: true,
        },
      }),
    ]);

    const successfulTests = testLogs.filter(log => log.success).length;
    const failedTests = testLogs.filter(log => !log.success).length;
    const averageResponseTime = testLogs.length > 0
      ? testLogs.reduce((sum, log) => sum + (log.duration || 0), 0) / testLogs.length
      : 0;

    const totalTokensUsed = testLogs.reduce((sum, log) => {
      if (log.usage && typeof log.usage === 'object') {
        return sum + (log.usage.totalTokens || 0);
      }
      return sum;
    }, 0);

    return {
      agent: {
        id: agent.id,
        name: agent.name,
        isActive: agent.isActive,
      },
      metrics: {
        totalSessions,
        activeSessions,
        successfulTests,
        failedTests,
        successRate: testLogs.length > 0 ? (successfulTests / testLogs.length) * 100 : 0,
        averageResponseTime,
        totalTokensUsed,
      },
      sessionsByStatus: usageStats.reduce((acc, stat) => {
        acc[stat.status] = stat._count.id;
        return acc;
      }, {}),
      dailyUsage: await this.getDailyUsage(id, params.startDate, params.endDate),
    };
  }

  private async getDailyUsage(agentId: string, startDate: Date, endDate: Date) {
    const sessions = await this.prisma.session.findMany({
      where: {
        agentId,
        createdAt: {
          gte: startDate,
          lte: endDate,
        },
      },
      select: {
        createdAt: true,
      },
    });

    const dailyUsage = {};
    const currentDate = new Date(startDate);

    while (currentDate <= endDate) {
      const dateKey = currentDate.toISOString().split('T')[0];
      dailyUsage[dateKey] = 0;
      currentDate.setDate(currentDate.getDate() + 1);
    }

    sessions.forEach(session => {
      const dateKey = session.createdAt.toISOString().split('T')[0];
      if (dailyUsage[dateKey] !== undefined) {
        dailyUsage[dateKey]++;
      }
    });

    return Object.entries(dailyUsage).map(([date, count]) => ({
      date,
      count,
    }));
  }
}