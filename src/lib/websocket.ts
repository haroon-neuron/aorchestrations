import { io, Socket } from 'socket.io-client';
import { toast } from '@/components/ui/use-toast';

export interface APXMessage {
  id: string;
  type: string;
  channel: string;
  data: any;
  timestamp: number;
  userId?: string;
  organizationId?: string;
}

export interface APXEventHandler {
  (message: APXMessage): void;
}

export interface WebSocketConfig {
  url?: string;
  autoConnect?: boolean;
  reconnectAttempts?: number;
  reconnectDelay?: number;
  timeout?: number;
}

class WebSocketClient {
  private socket: Socket | null = null;
  private config: WebSocketConfig;
  private token: string | null = null;
  private eventHandlers = new Map<string, Set<APXEventHandler>>();
  private channelHandlers = new Map<string, Set<APXEventHandler>>();
  private connectionState: 'disconnected' | 'connecting' | 'connected' | 'reconnecting' = 'disconnected';
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000;
  private messageQueue: APXMessage[] = [];
  private subscriptions = new Set<string>();

  constructor(config: WebSocketConfig = {}) {
    this.config = {
      url: config.url || process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:3001',
      autoConnect: config.autoConnect ?? true,
      reconnectAttempts: config.reconnectAttempts || 5,
      reconnectDelay: config.reconnectDelay || 1000,
      timeout: config.timeout || 30000,
      ...config,
    };

    this.maxReconnectAttempts = this.config.reconnectAttempts!;
    this.reconnectDelay = this.config.reconnectDelay!;

    // Load token from localStorage
    if (typeof window !== 'undefined') {
      this.token = localStorage.getItem('auth_token');
    }

    if (this.config.autoConnect && this.token) {
      this.connect();
    }
  }

  connect(token?: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (token) {
        this.token = token;
      }

      if (!this.token) {
        reject(new Error('No authentication token provided'));
        return;
      }

      if (this.socket?.connected) {
        resolve();
        return;
      }

      this.connectionState = 'connecting';

      this.socket = io(`${this.config.url}/apix`, {
        auth: {
          token: this.token,
        },
        timeout: this.config.timeout,
        transports: ['websocket', 'polling'],
        upgrade: true,
        rememberUpgrade: true,
      });

      this.setupEventListeners();

      this.socket.on('connect', () => {
        this.connectionState = 'connected';
        this.reconnectAttempts = 0;

        // Resubscribe to channels
        if (this.subscriptions.size > 0) {
          this.subscribe(Array.from(this.subscriptions));
        }

        // Process queued messages
        this.processMessageQueue();

        resolve();
      });

      this.socket.on('connect_error', (error) => {
        this.connectionState = 'disconnected';
        console.error('WebSocket connection error:', error);

        if (error.message.includes('Authentication')) {
          // Clear invalid token
          this.token = null;
          if (typeof window !== 'undefined') {
            localStorage.removeItem('auth_token');
          }
          reject(new Error('Authentication failed'));
        } else {
          this.handleReconnection();
          reject(error);
        }
      });

      this.socket.on('disconnect', (reason) => {
        this.connectionState = 'disconnected';
        console.log('WebSocket disconnected:', reason);

        if (reason === 'io server disconnect') {
          // Server initiated disconnect, don't reconnect automatically
          return;
        }

        this.handleReconnection();
      });

      // Set connection timeout
      setTimeout(() => {
        if (this.connectionState === 'connecting') {
          reject(new Error('Connection timeout'));
        }
      }, this.config.timeout);
    });
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.connectionState = 'disconnected';
    this.reconnectAttempts = 0;
    this.subscriptions.clear();
  }

  private setupEventListeners(): void {
    if (!this.socket) return;

    // Handle APIX protocol messages
    this.socket.on('apix:connected', (message: APXMessage) => {
      console.log('APIX connected:', message);
      this.emit('connected', message);
    });

    this.socket.on('apix:message', (message: APXMessage) => {
      this.handleMessage(message);
    });

    this.socket.on('apix:subscribed', (message: APXMessage) => {
      console.log('Subscribed to channels:', message.data.channels);
      this.emit('subscribed', message);
    });

    this.socket.on('apix:unsubscribed', (message: APXMessage) => {
      console.log('Unsubscribed from channels:', message.data.channels);
      this.emit('unsubscribed', message);
    });

    this.socket.on('apix:error', (message: APXMessage) => {
      console.error('APIX error:', message);
      this.emit('error', message);

      toast({
        title: 'WebSocket Error',
        description: message.data.reason || 'An error occurred',
        variant: 'destructive',
      });
    });

    this.socket.on('apix:pong', (message: APXMessage) => {
      this.emit('pong', message);
    });
  }

  private handleMessage(message: APXMessage): void {
    // Emit to event type handlers
    const eventHandlers = this.eventHandlers.get(message.type);
    if (eventHandlers) {
      eventHandlers.forEach(handler => {
        try {
          handler(message);
        } catch (error) {
          console.error('Error in event handler:', error);
        }
      });
    }

    // Emit to channel handlers
    const channelHandlers = this.channelHandlers.get(message.channel);
    if (channelHandlers) {
      channelHandlers.forEach(handler => {
        try {
          handler(message);
        } catch (error) {
          console.error('Error in channel handler:', error);
        }
      });
    }

    // Emit to global message handlers
    this.emit('message', message);
  }

  private handleReconnection(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error('Max reconnection attempts reached');
      toast({
        title: 'Connection Lost',
        description: 'Unable to reconnect to the server. Please refresh the page.',
        variant: 'destructive',
      });
      return;
    }

    this.connectionState = 'reconnecting';
    this.reconnectAttempts++;

    const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1); // Exponential backoff

    console.log(`Attempting to reconnect (${this.reconnectAttempts}/${this.maxReconnectAttempts}) in ${delay}ms`);

    setTimeout(() => {
      if (this.connectionState === 'reconnecting') {
        this.connect().catch(error => {
          console.error('Reconnection failed:', error);
        });
      }
    }, delay);
  }

  private processMessageQueue(): void {
    while (this.messageQueue.length > 0) {
      const message = this.messageQueue.shift();
      if (message) {
        this.send(message);
      }
    }
  }

  // Public API methods
  subscribe(channels: string | string[]): void {
    const channelArray = Array.isArray(channels) ? channels : [channels];

    channelArray.forEach(channel => {
      this.subscriptions.add(channel);
    });

    if (this.socket?.connected) {
      this.socket.emit('apix:subscribe', { channels: channelArray });
    }
  }

  unsubscribe(channels: string | string[]): void {
    const channelArray = Array.isArray(channels) ? channels : [channels];

    channelArray.forEach(channel => {
      this.subscriptions.delete(channel);
    });

    if (this.socket?.connected) {
      this.socket.emit('apix:unsubscribe', { channels: channelArray });
    }
  }

  send(message: Partial<APXMessage>): void {
    if (!this.socket?.connected) {
      // Queue message for later
      this.messageQueue.push(message as APXMessage);
      return;
    }

    this.socket.emit('apix:message', message);
  }

  ping(): void {
    if (this.socket?.connected) {
      this.socket.emit('apix:ping');
    }
  }

  // Event handling
  on(eventType: string, handler: APXEventHandler): void {
    if (!this.eventHandlers.has(eventType)) {
      this.eventHandlers.set(eventType, new Set());
    }
    this.eventHandlers.get(eventType)!.add(handler);
  }

  off(eventType: string, handler: APXEventHandler): void {
    const handlers = this.eventHandlers.get(eventType);
    if (handlers) {
      handlers.delete(handler);
      if (handlers.size === 0) {
        this.eventHandlers.delete(eventType);
      }
    }
  }

  onChannel(channel: string, handler: APXEventHandler): void {
    if (!this.channelHandlers.has(channel)) {
      this.channelHandlers.set(channel, new Set());
    }
    this.channelHandlers.get(channel)!.add(handler);
  }

  offChannel(channel: string, handler: APXEventHandler): void {
    const handlers = this.channelHandlers.get(channel);
    if (handlers) {
      handlers.delete(handler);
      if (handlers.size === 0) {
        this.channelHandlers.delete(channel);
      }
    }
  }

  private emit(eventType: string, data: any): void {
    const handlers = this.eventHandlers.get(eventType);
    if (handlers) {
      handlers.forEach(handler => {
        try {
          handler(data);
        } catch (error) {
          console.error('Error in event handler:', error);
        }
      });
    }
  }

  // Utility methods
  isConnected(): boolean {
    return this.socket?.connected || false;
  }

  getConnectionState(): string {
    return this.connectionState;
  }

  setToken(token: string): void {
    this.token = token;
    if (typeof window !== 'undefined') {
      localStorage.setItem('auth_token', token);
    }
  }

  clearToken(): void {
    this.token = null;
    if (typeof window !== 'undefined') {
      localStorage.removeItem('auth_token');
    }
  }

  // Convenience methods for common event types
  onAgentEvent(handler: APXEventHandler): void {
    this.onChannel('agent-events', handler);
  }

  onToolEvent(handler: APXEventHandler): void {
    this.onChannel('tool-events', handler);
  }

  onWorkflowEvent(handler: APXEventHandler): void {
    this.onChannel('workflow-events', handler);
  }

  onSessionEvent(handler: APXEventHandler): void {
    this.onChannel('session-events', handler);
  }

  onSystemEvent(handler: APXEventHandler): void {
    this.onChannel('system-events', handler);
  }

  // Send specific event types
  sendAgentEvent(type: string, data: any): void {
    this.send({
      type,
      channel: 'agent-events',
      data,
    });
  }

  sendToolEvent(type: string, data: any): void {
    this.send({
      type,
      channel: 'tool-events',
      data,
    });
  }

  sendWorkflowEvent(type: string, data: any): void {
    this.send({
      type,
      channel: 'workflow-events',
      data,
    });
  }
}

// Create singleton instance
export const webSocketClient = new WebSocketClient();

// React hook for using WebSocket
export function useWebSocket() {
  return {
    client: webSocketClient,
    connect: (token?: string) => webSocketClient.connect(token),
    disconnect: () => webSocketClient.disconnect(),
    subscribe: (channels: string | string[]) => webSocketClient.subscribe(channels),
    unsubscribe: (channels: string | string[]) => webSocketClient.unsubscribe(channels),
    send: (p0: string, p1: { workflowId: string | undefined; workflowData: WorkflowData; }, message: Partial<APXMessage>) => webSocketClient.send(message),
    on: (eventType: string, handler: APXEventHandler) => webSocketClient.on(eventType, handler),
    off: (eventType: string, handler: APXEventHandler) => webSocketClient.off(eventType, handler),
    onChannel: (channel: string, handler: APXEventHandler) => webSocketClient.onChannel(channel, handler),
    offChannel: (channel: string, handler: APXEventHandler) => webSocketClient.offChannel(channel, handler),
    isConnected: () => webSocketClient.isConnected(),
    getConnectionState: () => webSocketClient.getConnectionState(),
    // Convenience helpers for common event channels
    onAgentEvent: (handler: APXEventHandler) => webSocketClient.onAgentEvent(handler),
    onToolEvent: (handler: APXEventHandler) => webSocketClient.onToolEvent(handler),
    onWorkflowEvent: (handler: APXEventHandler) => webSocketClient.onWorkflowEvent(handler),
    onSessionEvent: (handler: APXEventHandler) => webSocketClient.onSessionEvent(handler),
    onSystemEvent: (handler: APXEventHandler) => webSocketClient.onSystemEvent(handler),
  };
}

export default webSocketClient;