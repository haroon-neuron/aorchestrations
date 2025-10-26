import { Injectable, Inject, OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  constructor(@Inject('REDIS_CLIENT') private readonly redis: Redis) {}

  async onModuleDestroy() {
    await this.redis.disconnect();
  }

  // Session management
  async setSession(sessionId: string, data: any, ttl: number = 3600): Promise<void> {
    await this.redis.setex(`session:${sessionId}`, ttl, JSON.stringify(data));
  }

  async getSession(sessionId: string): Promise<any | null> {
    const data = await this.redis.get(`session:${sessionId}`);
    return data ? JSON.parse(data) : null;
  }

  async deleteSession(sessionId: string): Promise<void> {
    await this.redis.del(`session:${sessionId}`);
  }

  async extendSession(sessionId: string, ttl: number = 3600): Promise<void> {
    await this.redis.expire(`session:${sessionId}`, ttl);
  }

  // Agent memory management
  async setAgentMemory(agentId: string, userId: string, memory: any, ttl: number = 7200): Promise<void> {
    await this.redis.setex(`agent:${agentId}:user:${userId}:memory`, ttl, JSON.stringify(memory));
  }

  async getAgentMemory(agentId: string, userId: string): Promise<any | null> {
    const data = await this.redis.get(`agent:${agentId}:user:${userId}:memory`);
    return data ? JSON.parse(data) : null;
  }

  async clearAgentMemory(agentId: string, userId: string): Promise<void> {
    await this.redis.del(`agent:${agentId}:user:${userId}:memory`);
  }

  // Real-time state synchronization
  async setState(key: string, state: any, ttl: number = 1800): Promise<void> {
    await this.redis.setex(`state:${key}`, ttl, JSON.stringify(state));
  }

  async getState(key: string): Promise<any | null> {
    const data = await this.redis.get(`state:${key}`);
    return data ? JSON.parse(data) : null;
  }

  async deleteState(key: string): Promise<void> {
    await this.redis.del(`state:${key}`);
  }

  // Caching
  async set(key: string, value: any, ttl?: number): Promise<void> {
    if (ttl) {
      await this.redis.setex(key, ttl, JSON.stringify(value));
    } else {
      await this.redis.set(key, JSON.stringify(value));
    }
  }

  async get(key: string): Promise<any | null> {
    const data = await this.redis.get(key);
    return data ? JSON.parse(data) : null;
  }

  async del(key: string): Promise<void> {
    await this.redis.del(key);
  }

  async exists(key: string): Promise<boolean> {
    return (await this.redis.exists(key)) === 1;
  }

  // Pub/Sub for real-time events
  async publish(channel: string, message: any): Promise<void> {
    await this.redis.publish(channel, JSON.stringify(message));
  }

  async subscribe(channel: string, callback: (message: any) => void): Promise<void> {
    const subscriber = this.redis.duplicate();
    await subscriber.subscribe(channel);
    subscriber.on('message', (receivedChannel, message) => {
      if (receivedChannel === channel) {
        callback(JSON.parse(message));
      }
    });
  }

  // Rate limiting
  async checkRateLimit(key: string, limit: number, window: number): Promise<{ allowed: boolean; remaining: number }> {
    const current = await this.redis.incr(key);
    if (current === 1) {
      await this.redis.expire(key, window);
    }
    
    return {
      allowed: current <= limit,
      remaining: Math.max(0, limit - current),
    };
  }

  // Health check
  async ping(): Promise<string> {
    return await this.redis.ping();
  }
}
