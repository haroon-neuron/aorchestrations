// @ts-nocheck
import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { RedisService } from '../redis/redis.service';
import { EventBusService } from '../uaui/event-bus.service';

interface AuthenticatedSocket extends Socket {
  userId?: string;
  organizationId?: string;
  user?: any;
}

interface APXMessage {
  id: string;
  type: string;
  channel: string;
  data: any;
  timestamp: number;
  userId?: string;
  organizationId?: string;
}

@Injectable()
@WebSocketGateway({
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
  },
  namespace: '/apix',
})
export class WebsocketGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(WebsocketGateway.name);
  private connectedClients = new Map<string, AuthenticatedSocket>();
  private userSockets = new Map<string, Set<string>>();
  private organizationSockets = new Map<string, Set<string>>();

  constructor(
    private readonly jwtService: JwtService,
    private readonly redisService: RedisService,
    private readonly eventBus: EventBusService,
  ) {
    // Subscribe to internal events
    this.setupEventListeners();
  }

  async handleConnection(client: AuthenticatedSocket) {
    try {
      const token = client.handshake.auth?.token || client.handshake.headers?.authorization?.replace('Bearer ', '');
      
      if (!token) {
        client.disconnect();
        return;
      }

      const payload = this.jwtService.verify(token);
      client.userId = payload.sub;
      client.organizationId = payload.organizationId;
      client.user = {
        id: payload.sub,
        email: payload.email,
        role: payload.role,
        organizationId: payload.organizationId,
      };

      // Store client connection
      this.connectedClients.set(client.id, client);

      // Track user connections
      if (!this.userSockets.has(client.userId)) {
        this.userSockets.set(client.userId, new Set());
      }
      this.userSockets.get(client.userId).add(client.id);

      // Track organization connections
      if (!this.organizationSockets.has(client.organizationId)) {
        this.organizationSockets.set(client.organizationId, new Set());
      }
      this.organizationSockets.get(client.organizationId).add(client.id);

      // Join user and organization rooms
      await client.join(`user:${client.userId}`);
      await client.join(`org:${client.organizationId}`);

      // Store connection in Redis for scaling
      await this.redisService.set(
        `socket:${client.id}`,
        JSON.stringify({
          userId: client.userId,
          organizationId: client.organizationId,
          connectedAt: new Date().toISOString(),
        }),
        3600 // 1 hour
      );

      this.logger.log(`Client connected: ${client.id} (User: ${client.userId}, Org: ${client.organizationId})`);

      // Send connection confirmation
      client.emit('apix:connected', {
        id: this.generateMessageId(),
        type: 'connection_established',
        channel: 'system',
        data: {
          clientId: client.id,
          userId: client.userId,
          organizationId: client.organizationId,
          serverTime: new Date().toISOString(),
        },
        timestamp: Date.now(),
      });

    } catch (error) {
      this.logger.error(`Authentication failed for client ${client.id}:`, error.message);
      client.disconnect();
    }
  }

  async handleDisconnect(client: AuthenticatedSocket) {
    // Remove from tracking maps
    this.connectedClients.delete(client.id);

    if (client.userId && this.userSockets.has(client.userId)) {
      this.userSockets.get(client.userId).delete(client.id);
      if (this.userSockets.get(client.userId).size === 0) {
        this.userSockets.delete(client.userId);
      }
    }

    if (client.organizationId && this.organizationSockets.has(client.organizationId)) {
      this.organizationSockets.get(client.organizationId).delete(client.id);
      if (this.organizationSockets.get(client.organizationId).size === 0) {
        this.organizationSockets.delete(client.organizationId);
      }
    }

    // Remove from Redis
    await this.redisService.del(`socket:${client.id}`);

    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('apix:subscribe')
  async handleSubscribe(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { channels: string[] }
  ) {
    const { channels } = data;

    for (const channel of channels) {
      // Validate channel access
      if (this.canAccessChannel(client, channel)) {
        await client.join(channel);
        this.logger.log(`Client ${client.id} subscribed to channel: ${channel}`);
      } else {
        client.emit('apix:error', {
          id: this.generateMessageId(),
          type: 'subscription_denied',
          channel: 'system',
          data: {
            channel,
            reason: 'Access denied',
          },
          timestamp: Date.now(),
        });
      }
    }

    client.emit('apix:subscribed', {
      id: this.generateMessageId(),
      type: 'subscription_confirmed',
      channel: 'system',
      data: {
        channels: channels.filter(channel => this.canAccessChannel(client, channel)),
      },
      timestamp: Date.now(),
    });
  }

  @SubscribeMessage('apix:unsubscribe')
  async handleUnsubscribe(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { channels: string[] }
  ) {
    const { channels } = data;

    for (const channel of channels) {
      await client.leave(channel);
      this.logger.log(`Client ${client.id} unsubscribed from channel: ${channel}`);
    }

    client.emit('apix:unsubscribed', {
      id: this.generateMessageId(),
      type: 'unsubscription_confirmed',
      channel: 'system',
      data: {
        channels,
      },
      timestamp: Date.now(),
    });
  }

  @SubscribeMessage('apix:message')
  async handleMessage(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: Partial<APXMessage>
  ) {
    const message: APXMessage = {
      id: data.id || this.generateMessageId(),
      type: data.type,
      channel: data.channel,
      data: data.data,
      timestamp: Date.now(),
      userId: client.userId,
      organizationId: client.organizationId,
    };

    // Validate message
    if (!message.type || !message.channel) {
      client.emit('apix:error', {
        id: this.generateMessageId(),
        type: 'invalid_message',
        channel: 'system',
        data: {
          reason: 'Message must have type and channel',
        },
        timestamp: Date.now(),
      });
      return;
    }

    // Check channel access
    if (!this.canAccessChannel(client, message.channel)) {
      client.emit('apix:error', {
        id: this.generateMessageId(),
        type: 'access_denied',
        channel: 'system',
        data: {
          channel: message.channel,
          reason: 'Access denied',
        },
        timestamp: Date.now(),
      });
      return;
    }

    // Store message in Redis for persistence and replay
    await this.storeMessage(message);

    // Broadcast message to channel subscribers
    this.server.to(message.channel).emit('apix:message', message);

    // Emit to internal event bus
    this.eventBus.emit(`apix.${message.type}`, message);

    this.logger.log(`Message sent to channel ${message.channel}: ${message.type}`);
  }

  @SubscribeMessage('apix:ping')
  handlePing(@ConnectedSocket() client: AuthenticatedSocket) {
    client.emit('apix:pong', {
      id: this.generateMessageId(),
      type: 'pong',
      channel: 'system',
      data: {
        timestamp: Date.now(),
      },
      timestamp: Date.now(),
    });
  }

  // Public methods for sending messages from services
  async sendToUser(userId: string, message: Partial<APXMessage>) {
    const fullMessage: APXMessage = {
      id: message.id || this.generateMessageId(),
      type: message.type,
      channel: message.channel || 'system',
      data: message.data,
      timestamp: Date.now(),
      userId,
    };

    this.server.to(`user:${userId}`).emit('apix:message', fullMessage);
    await this.storeMessage(fullMessage);
  }

  async sendToOrganization(organizationId: string, message: Partial<APXMessage>) {
    const fullMessage: APXMessage = {
      id: message.id || this.generateMessageId(),
      type: message.type,
      channel: message.channel || 'system',
      data: message.data,
      timestamp: Date.now(),
      organizationId,
    };

    this.server.to(`org:${organizationId}`).emit('apix:message', fullMessage);
    await this.storeMessage(fullMessage);
  }

  async sendToChannel(channel: string, message: Partial<APXMessage>) {
    const fullMessage: APXMessage = {
      id: message.id || this.generateMessageId(),
      type: message.type,
      channel,
      data: message.data,
      timestamp: Date.now(),
    };

    this.server.to(channel).emit('apix:message', fullMessage);
    await this.storeMessage(fullMessage);
  }

  async broadcastSystemMessage(message: Partial<APXMessage>) {
    const fullMessage: APXMessage = {
      id: message.id || this.generateMessageId(),
      type: message.type,
      channel: 'system',
      data: message.data,
      timestamp: Date.now(),
    };

    this.server.emit('apix:message', fullMessage);
    await this.storeMessage(fullMessage);
  }

  // Event listeners for internal events
  private setupEventListeners() {
    // Agent events
    this.eventBus.on('agent.created', (data) => {
      this.sendToOrganization(data.organizationId, {
        type: 'agent_created',
        channel: 'agent-events',
        data,
      });
    });

    this.eventBus.on('agent.updated', (data) => {
      this.sendToOrganization(data.organizationId, {
        type: 'agent_updated',
        channel: 'agent-events',
        data,
      });
    });

    this.eventBus.on('agent.deployed', (data) => {
      this.sendToOrganization(data.organizationId, {
        type: 'agent_deployed',
        channel: 'agent-events',
        data,
      });
    });

    this.eventBus.on('agent.tested', (data) => {
      this.sendToOrganization(data.organizationId, {
        type: 'agent_test_result',
        channel: 'agent-events',
        data,
      });
    });

    // Tool events
    this.eventBus.on('tool.created', (data) => {
      this.sendToOrganization(data.organizationId, {
        type: 'tool_created',
        channel: 'tool-events',
        data,
      });
    });

    this.eventBus.on('tool.executed', (data) => {
      this.sendToOrganization(data.organizationId, {
        type: 'tool_executed',
        channel: 'tool-events',
        data,
      });
    });

    this.eventBus.on('tool.execution_failed', (data) => {
      this.sendToOrganization(data.organizationId, {
        type: 'tool_execution_failed',
        channel: 'tool-events',
        data,
      });
    });

    // Workflow events
    this.eventBus.on('workflow.execution_started', (data) => {
      this.sendToOrganization(data.organizationId, {
        type: 'workflow_execution_started',
        channel: 'workflow-events',
        data,
      });
    });

    this.eventBus.on('workflow.step_completed', (data) => {
      this.sendToOrganization(data.organizationId, {
        type: 'workflow_step_completed',
        channel: 'workflow-events',
        data,
      });
    });

    this.eventBus.on('workflow.execution_completed', (data) => {
      this.sendToOrganization(data.organizationId, {
        type: 'workflow_execution_completed',
        channel: 'workflow-events',
        data,
      });
    });

    this.eventBus.on('workflow.execution_failed', (data) => {
      this.sendToOrganization(data.organizationId, {
        type: 'workflow_execution_failed',
        channel: 'workflow-events',
        data,
      });
    });

    this.eventBus.on('workflow.approval_requested', (data) => {
      this.sendToOrganization(data.organizationId, {
        type: 'workflow_approval_requested',
        channel: 'workflow-events',
        data,
      });
    });

    // Session events
    this.eventBus.on('session.started', (data) => {
      this.sendToOrganization(data.organizationId, {
        type: 'session_started',
        channel: 'session-events',
        data,
      });
    });

    this.eventBus.on('session.message', (data) => {
      this.sendToOrganization(data.organizationId, {
        type: 'session_message',
        channel: 'session-events',
        data,
      });
    });

    this.eventBus.on('session.ended', (data) => {
      this.sendToOrganization(data.organizationId, {
        type: 'session_ended',
        channel: 'session-events',
        data,
      });
    });

    // System events
    this.eventBus.on('system.maintenance', (data) => {
      this.broadcastSystemMessage({
        type: 'system_maintenance',
        channel: 'system-events',
        data,
      });
    });

    this.eventBus.on('system.alert', (data) => {
      if (data.organizationId) {
        this.sendToOrganization(data.organizationId, {
          type: 'system_alert',
          channel: 'system-events',
          data,
        });
      } else {
        this.broadcastSystemMessage({
          type: 'system_alert',
          channel: 'system-events',
          data,
        });
      }
    });
  }

  private canAccessChannel(client: AuthenticatedSocket, channel: string): boolean {
    // System channels are accessible to all authenticated users
    if (channel.startsWith('system')) {
      return true;
    }

    // Organization-specific channels
    if (channel.startsWith(`org:${client.organizationId}`)) {
      return true;
    }

    // User-specific channels
    if (channel.startsWith(`user:${client.userId}`)) {
      return true;
    }

    // Event channels are accessible to organization members
    const eventChannels = ['agent-events', 'tool-events', 'workflow-events', 'session-events', 'system-events'];
    if (eventChannels.includes(channel)) {
      return true;
    }

    // Private channels require specific permissions
    if (channel.startsWith('private:')) {
      // Implement specific permission logic here
      return false;
    }

    return false;
  }

  private async storeMessage(message: APXMessage) {
    const key = `apix:messages:${message.channel}:${new Date().toISOString().split('T')[0]}`;
    await this.redisService.lpush(key, JSON.stringify(message));
    await this.redisService.expire(key, 86400 * 7); // Keep for 7 days
  }

  private generateMessageId(): string {
    return `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // Health check methods
  getConnectedClientsCount(): number {
    return this.connectedClients.size;
  }

  getOrganizationConnectionsCount(organizationId: string): number {
    return this.organizationSockets.get(organizationId)?.size || 0;
  }

  getUserConnectionsCount(userId: string): number {
    return this.userSockets.get(userId)?.size || 0;
  }

  async getChannelHistory(channel: string, limit: number = 50): Promise<APXMessage[]> {
    const key = `apix:messages:${channel}:${new Date().toISOString().split('T')[0]}`;
    const messages = await this.redisService.lrange(key, 0, limit - 1);
    return messages.map(msg => JSON.parse(msg)).reverse();
  }
}