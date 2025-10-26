import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';
import { EventBusService } from '../uaui/event-bus.service';
import { AgentsService } from '../agents/agents.service';
import { ToolsService } from '../tools/tools.service';

export interface WorkflowStep {
  id: string;
  type: 'AGENT' | 'TOOL' | 'CONDITION' | 'HUMAN_APPROVAL' | 'PARALLEL' | 'LOOP';
  name: string;
  order: number;
  agentId?: string;
  toolId?: string;
  config: any;
  conditions?: any;
  nextSteps?: string[];
}

export interface WorkflowExecution {
  id: string;
  workflowId: string;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'PAUSED' | 'CANCELLED';
  input?: any;
  output?: any;
  currentStep?: string;
  stepResults: Record<string, any>;
  context: any;
  startedAt: Date;
  completedAt?: Date;
  error?: string;
}

@Injectable()
export class WorkflowsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly eventBus: EventBusService,
    private readonly agentsService: AgentsService,
    private readonly toolsService: ToolsService,
  ) {}

  async create(data: any, userId: string, organizationId: string) {
    // Validate workflow steps
    if (data.steps && Array.isArray(data.steps)) {
      this.validateWorkflowSteps(data.steps);
    }

    const workflow = await this.prisma.workflow.create({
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

    // Create workflow steps
    if (data.steps && Array.isArray(data.steps)) {
      await this.createWorkflowSteps(workflow.id, data.steps);
    }

    // Cache workflow configuration
    await this.redisService.set(
      `workflow:${workflow.id}`,
      JSON.stringify(workflow),
      3600 // 1 hour
    );

    // Emit event
    this.eventBus.emit('workflow.created', {
      workflowId: workflow.id,
      organizationId,
      userId,
      workflow,
    });

    return await this.findOne(workflow.id, organizationId);
  }

  async findAll(organizationId: string, params?: {
    page?: number;
    limit?: number;
    search?: string;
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

    if (params?.status) {
      where.isActive = params.status === 'active';
    }

    const [workflows, total] = await Promise.all([
      this.prisma.workflow.findMany({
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
              steps: true,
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
      this.prisma.workflow.count({ where }),
    ]);

    return {
      data: workflows,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string, organizationId: string) {
    // Try cache first
    const cached = await this.redisService.get(`workflow:${id}`);
    if (cached) {
      const workflow = JSON.parse(cached);
      if (workflow.organizationId === organizationId) {
        return workflow;
      }
    }

    const workflow = await this.prisma.workflow.findFirst({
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
        steps: {
          include: {
            agent: {
              select: {
                id: true,
                name: true,
                provider: true,
                model: true,
              },
            },
            tool: {
              select: {
                id: true,
                name: true,
                type: true,
              },
            },
          },
          orderBy: {
            order: 'asc',
          },
        },
        executions: {
          select: {
            id: true,
            status: true,
            startedAt: true,
            completedAt: true,
            error: true,
          },
          orderBy: {
            startedAt: 'desc',
          },
          take: 10,
        },
        _count: {
          select: {
            executions: true,
          },
        },
      },
    });

    if (!workflow) {
      throw new NotFoundException('Workflow not found');
    }

    // Update cache
    await this.redisService.set(
      `workflow:${id}`,
      JSON.stringify(workflow),
      3600
    );

    return workflow;
  }

  async update(id: string, data: any, userId: string, organizationId: string) {
    const existingWorkflow = await this.findOne(id, organizationId);

    // Validate workflow steps if provided
    if (data.steps && Array.isArray(data.steps)) {
      this.validateWorkflowSteps(data.steps);
    }
    
    const workflow = await this.prisma.workflow.update({
      where: { id },
      data: {
        ...data,
        version: existingWorkflow.version + 1,
        metadata: {
          ...existingWorkflow.metadata,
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

    // Update workflow steps if provided
    if (data.steps && Array.isArray(data.steps)) {
      // Delete existing steps
      await this.prisma.workflowStep.deleteMany({
        where: { workflowId: id },
      });
      
      // Create new steps
      await this.createWorkflowSteps(id, data.steps);
    }

    // Update cache
    await this.redisService.del(`workflow:${id}`);

    // Emit event
    this.eventBus.emit('workflow.updated', {
      workflowId: id,
      organizationId,
      userId,
      workflow,
      changes: data,
    });

    return await this.findOne(id, organizationId);
  }

  async remove(id: string, userId: string, organizationId: string) {
    const workflow = await this.findOne(id, organizationId);

    // Check if workflow has running executions
    const runningExecutions = await this.prisma.workflowExecution.count({
      where: {
        workflowId: id,
        status: { in: ['PENDING', 'RUNNING', 'PAUSED'] },
      },
    });

    if (runningExecutions > 0) {
      throw new BadRequestException('Cannot delete workflow with running executions');
    }

    await this.prisma.workflow.delete({
      where: { id },
    });

    // Remove from cache
    await this.redisService.del(`workflow:${id}`);

    // Emit event
    this.eventBus.emit('workflow.deleted', {
      workflowId: id,
      organizationId,
      userId,
      workflow,
    });

    return { message: 'Workflow deleted successfully' };
  }

  async execute(id: string, input?: any, organizationId?: string, userId?: string) {
    const workflow = await this.findOne(id, organizationId);

    if (!workflow.isActive) {
      throw new BadRequestException('Workflow is not active');
    }

    // Create execution record
    const execution = await this.prisma.workflowExecution.create({
      data: {
        workflowId: id,
        input,
        status: 'PENDING',
        stepResults: {},
        context: {
          userId,
          organizationId,
          startedBy: userId,
        },
      },
    });

    // Start execution asynchronously
    this.executeWorkflowAsync(execution.id, workflow);

    // Emit event
    this.eventBus.emit('workflow.execution_started', {
      workflowId: id,
      executionId: execution.id,
      organizationId,
      userId,
      input,
    });

    return {
      executionId: execution.id,
      status: 'PENDING',
      message: 'Workflow execution started',
    };
  }

  private async executeWorkflowAsync(executionId: string, workflow: any) {
    try {
      await this.updateExecution(executionId, {
        status: 'RUNNING',
        startedAt: new Date(),
      });

      const execution = await this.prisma.workflowExecution.findUnique({
        where: { id: executionId },
      });

      let currentStepIndex = 0;
      let stepResults = {};
      let context = execution.context || {};

      // Execute steps sequentially
      while (currentStepIndex < workflow.steps.length) {
        const step = workflow.steps[currentStepIndex];
        
        try {
          const stepResult = await this.executeStep(step, execution.input, stepResults, context);
          stepResults[step.id] = stepResult;

          // Update execution with current progress
          await this.updateExecution(executionId, {
            currentStep: step.id,
            stepResults,
            context,
          });

          // Check if step has conditions for next steps
          if (step.conditions && step.nextSteps) {
            const nextStepId = this.evaluateConditions(step.conditions, stepResult, stepResults);
            const nextStepIndex = workflow.steps.findIndex(s => s.id === nextStepId);
            if (nextStepIndex !== -1) {
              currentStepIndex = nextStepIndex;
            } else {
              currentStepIndex++;
            }
          } else {
            currentStepIndex++;
          }

          // Emit step completed event
          this.eventBus.emit('workflow.step_completed', {
            workflowId: workflow.id,
            executionId,
            stepId: step.id,
            stepResult,
            organizationId: workflow.organizationId,
          });

        } catch (stepError) {
          // Handle step failure
          await this.updateExecution(executionId, {
            status: 'FAILED',
            error: stepError.message,
            completedAt: new Date(),
          });

          this.eventBus.emit('workflow.execution_failed', {
            workflowId: workflow.id,
            executionId,
            stepId: step.id,
            error: stepError.message,
            organizationId: workflow.organizationId,
          });

          return;
        }
      }

      // Workflow completed successfully
      await this.updateExecution(executionId, {
        status: 'COMPLETED',
        output: stepResults,
        completedAt: new Date(),
      });

      this.eventBus.emit('workflow.execution_completed', {
        workflowId: workflow.id,
        executionId,
        output: stepResults,
        organizationId: workflow.organizationId,
      });

    } catch (error) {
      await this.updateExecution(executionId, {
        status: 'FAILED',
        error: error.message,
        completedAt: new Date(),
      });

      this.eventBus.emit('workflow.execution_failed', {
        workflowId: workflow.id,
        executionId,
        error: error.message,
        organizationId: workflow.organizationId,
      });
    }
  }

  private async executeStep(step: WorkflowStep, input: any, stepResults: any, context: any) {
    switch (step.type) {
      case 'AGENT':
        return await this.executeAgentStep(step, input, stepResults, context);
      case 'TOOL':
        return await this.executeToolStep(step, input, stepResults, context);
      case 'CONDITION':
        return await this.executeConditionStep(step, input, stepResults, context);
      case 'HUMAN_APPROVAL':
        return await this.executeHumanApprovalStep(step, input, stepResults, context);
      case 'PARALLEL':
        return await this.executeParallelStep(step, input, stepResults, context);
      case 'LOOP':
        return await this.executeLoopStep(step, input, stepResults, context);
      default:
        throw new Error(`Unsupported step type: ${step.type}`);
    }
  }

  private async executeAgentStep(step: WorkflowStep, input: any, stepResults: any, context: any) {
    if (!step.agentId) {
      throw new Error('Agent step requires agentId');
    }

    // Prepare agent input from step configuration and previous results
    const agentInput = this.prepareStepInput(step.config.input, input, stepResults, context);

    // Execute agent
    const result = await this.agentsService.test(step.agentId, agentInput, context.organizationId);

    return {
      type: 'agent',
      agentId: step.agentId,
      input: agentInput,
      output: result.response,
      duration: result.duration,
      usage: result.usage,
    };
  }

  private async executeToolStep(step: WorkflowStep, input: any, stepResults: any, context: any) {
    if (!step.toolId) {
      throw new Error('Tool step requires toolId');
    }

    // Prepare tool input from step configuration and previous results
    const toolInput = this.prepareStepInput(step.config.input, input, stepResults, context);

    // Execute tool
    const result = await this.toolsService.execute(step.toolId, toolInput, context.organizationId, context);

    return {
      type: 'tool',
      toolId: step.toolId,
      input: toolInput,
      output: result.result,
      duration: result.duration,
      executionId: result.executionId,
    };
  }

  private async executeConditionStep(step: WorkflowStep, input: any, stepResults: any, context: any) {
    const conditions = step.conditions || {};
    const result = this.evaluateConditions(conditions, input, stepResults);

    return {
      type: 'condition',
      conditions,
      result,
      nextStep: result,
    };
  }

  private async executeHumanApprovalStep(step: WorkflowStep, input: any, stepResults: any, context: any) {
    // Create approval request
    const approvalRequest = await this.prisma.workflowApproval.create({
      data: {
        workflowStepId: step.id,
        requestData: {
          input,
          stepResults,
          context,
        },
        status: 'PENDING',
        requestedAt: new Date(),
      },
    });

    // Emit approval request event
    this.eventBus.emit('workflow.approval_requested', {
      approvalId: approvalRequest.id,
      stepId: step.id,
      organizationId: context.organizationId,
      requestData: approvalRequest.requestData,
    });

    // Wait for approval (this would be handled by a separate approval process)
    // For now, we'll return a pending status
    return {
      type: 'human_approval',
      approvalId: approvalRequest.id,
      status: 'PENDING',
      message: 'Waiting for human approval',
    };
  }

  private async executeParallelStep(step: WorkflowStep, input: any, stepResults: any, context: any) {
    const parallelSteps = step.config.steps || [];
    const promises = parallelSteps.map(async (parallelStep: WorkflowStep) => {
      return await this.executeStep(parallelStep, input, stepResults, context);
    });

    const results = await Promise.all(promises);

    return {
      type: 'parallel',
      results,
      count: results.length,
    };
  }

  private async executeLoopStep(step: WorkflowStep, input: any, stepResults: any, context: any) {
    const loopConfig = step.config.loop || {};
    const maxIterations = loopConfig.maxIterations || 10;
    const condition = loopConfig.condition;
    const loopSteps = step.config.steps || [];

    const results = [];
    let iteration = 0;

    while (iteration < maxIterations) {
      // Check loop condition
      if (condition && !this.evaluateConditions(condition, input, stepResults)) {
        break;
      }

      // Execute loop steps
      const iterationResults = {};
      for (const loopStep of loopSteps) {
        const stepResult = await this.executeStep(loopStep, input, stepResults, context);
        iterationResults[loopStep.id] = stepResult;
      }

      results.push(iterationResults);
      iteration++;

      // Update step results for next iteration
      stepResults = { ...stepResults, ...iterationResults };
    }

    return {
      type: 'loop',
      iterations: iteration,
      results,
    };
  }

  private prepareStepInput(inputConfig: any, originalInput: any, stepResults: any, context: any) {
    if (!inputConfig) return originalInput;

    // Replace placeholders with actual values
    const processValue = (value: any): any => {
      if (typeof value === 'string') {
        // Replace {{input.field}} with original input values
        value = value.replace(/\{\{input\.([^}]+)\}\}/g, (match, field) => {
          return originalInput?.[field] || match;
        });

        // Replace {{step.stepId.field}} with step result values
        value = value.replace(/\{\{step\.([^.]+)\.([^}]+)\}\}/g, (match, stepId, field) => {
          return stepResults?.[stepId]?.output?.[field] || stepResults?.[stepId]?.[field] || match;
        });

        // Replace {{context.field}} with context values
        value = value.replace(/\{\{context\.([^}]+)\}\}/g, (match, field) => {
          return context?.[field] || match;
        });
      } else if (typeof value === 'object' && value !== null) {
        const result = {};
        for (const [key, val] of Object.entries(value)) {
          result[key] = processValue(val);
        }
        return result;
      }

      return value;
    };

    return processValue(inputConfig);
  }

  private evaluateConditions(conditions: any, input: any, stepResults: any): any {
    // Simple condition evaluation - in production, use a proper expression evaluator
    if (conditions.type === 'simple') {
      const { field, operator, value } = conditions;
      const actualValue = input?.[field] || stepResults?.[field];

      switch (operator) {
        case 'equals':
          return actualValue === value;
        case 'not_equals':
          return actualValue !== value;
        case 'greater_than':
          return actualValue > value;
        case 'less_than':
          return actualValue < value;
        case 'contains':
          return String(actualValue).includes(value);
        default:
          return false;
      }
    }

    return conditions.defaultValue || false;
  }

  private async createWorkflowSteps(workflowId: string, steps: WorkflowStep[]) {
    const stepData = steps.map((step, index) => ({
      id: step.id,
      workflowId,
      type: step.type,
      name: step.name,
      order: step.order || index,
      agentId: step.agentId,
      toolId: step.toolId,
      config: step.config || {},
      conditions: step.conditions,
      nextSteps: step.nextSteps,
    }));

    await this.prisma.workflowStep.createMany({
      data: stepData,
    });
  }

  private validateWorkflowSteps(steps: WorkflowStep[]) {
    for (const step of steps) {
      if (!step.id || !step.name || !step.type) {
        throw new BadRequestException('Each workflow step must have id, name, and type');
      }

      if (step.type === 'AGENT' && !step.agentId) {
        throw new BadRequestException('Agent steps must have agentId');
      }

      if (step.type === 'TOOL' && !step.toolId) {
        throw new BadRequestException('Tool steps must have toolId');
      }
    }
  }

  async updateExecution(id: string, data: any) {
    return this.prisma.workflowExecution.update({
      where: { id },
      data,
    });
  }

  async getExecution(workflowId: string, executionId: string, organizationId: string) {
    const execution = await this.prisma.workflowExecution.findFirst({
      where: {
        id: executionId,
        workflowId,
        workflow: {
          organizationId,
        },
      },
      include: {
        workflow: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!execution) {
      throw new NotFoundException('Workflow execution not found');
    }

    return execution;
  }

  async getAnalytics(id: string, organizationId: string, params: {
    startDate: Date;
    endDate: Date;
  }) {
    const workflow = await this.findOne(id, organizationId);

    const [
      totalExecutions,
      successfulExecutions,
      failedExecutions,
      averageExecutionTime,
      executionsByDay,
      stepAnalytics,
    ] = await Promise.all([
      this.prisma.workflowExecution.count({
        where: {
          workflowId: id,
          startedAt: {
            gte: params.startDate,
            lte: params.endDate,
          },
        },
      }),
      this.prisma.workflowExecution.count({
        where: {
          workflowId: id,
          status: 'COMPLETED',
          startedAt: {
            gte: params.startDate,
            lte: params.endDate,
          },
        },
      }),
      this.prisma.workflowExecution.count({
        where: {
          workflowId: id,
          status: 'FAILED',
          startedAt: {
            gte: params.startDate,
            lte: params.endDate,
          },
        },
      }),
      this.prisma.workflowExecution.aggregate({
        where: {
          workflowId: id,
          status: 'COMPLETED',
          startedAt: {
            gte: params.startDate,
            lte: params.endDate,
          },
        },
        _avg: {
          duration: true,
        },
      }),
      this.getDailyExecutions(id, params.startDate, params.endDate),
      this.getStepAnalytics(id, params.startDate, params.endDate),
    ]);

    return {
      workflow: {
        id: workflow.id,
        name: workflow.name,
        isActive: workflow.isActive,
        stepCount: workflow.steps?.length || 0,
      },
      metrics: {
        totalExecutions,
        successfulExecutions,
        failedExecutions,
        successRate: totalExecutions > 0 ? (successfulExecutions / totalExecutions) * 100 : 0,
        averageExecutionTime: averageExecutionTime._avg.duration || 0,
      },
      dailyExecutions: executionsByDay,
      stepAnalytics,
    };
  }

  private async getDailyExecutions(workflowId: string, startDate: Date, endDate: Date) {
    const executions = await this.prisma.workflowExecution.findMany({
      where: {
        workflowId,
        startedAt: {
          gte: startDate,
          lte: endDate,
        },
      },
      select: {
        startedAt: true,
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
      const dateKey = execution.startedAt.toISOString().split('T')[0];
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

  private async getStepAnalytics(workflowId: string, startDate: Date, endDate: Date) {
    // This would analyze step performance within workflow executions
    // For now, return placeholder data
    return [];
  }
}