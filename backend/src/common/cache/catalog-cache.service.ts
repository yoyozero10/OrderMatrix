import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as net from 'net';

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

/**
 * Redis-ready Catalog Cache Service with seamless in-memory TTL fallback.
 * - Uses Redis (RESP2 over TCP) when REDIS_URL is configured and reachable.
 * - Gracefully degrades to a bounded in-memory TTL store when Redis is unavailable.
 */
@Injectable()
export class CatalogCacheService implements OnModuleDestroy {
  private readonly logger = new Logger(CatalogCacheService.name);
  private readonly memoryStore = new Map<string, MemoryEntry>();
  private readonly maxMemoryKeys = 500;
  private readonly redisConfig: { host: string; port: number } | null;

  constructor(private readonly configService?: ConfigService) {
    const redisUrl = this.configService?.get<string>('REDIS_URL');
    this.redisConfig = this.parseRedisUrl(redisUrl);
  }

  onModuleDestroy() {
    this.memoryStore.clear();
  }

  private parseRedisUrl(url?: string): { host: string; port: number } | null {
    if (!url?.trim()) return null;
    try {
      const parsed = new URL(url.trim());
      return {
        host: parsed.hostname || '127.0.0.1',
        port: Number(parsed.port || 6379),
      };
    } catch {
      return null;
    }
  }

  async get<T>(key: string): Promise<T | null> {
    if (this.redisConfig) {
      const raw = await this.redisCommand(['GET', key]);
      if (raw !== null) {
        try {
          return JSON.parse(raw) as T;
        } catch {
          return null;
        }
      }
    }

    const mem = this.memoryStore.get(key);
    if (!mem) return null;
    if (Date.now() > mem.expiresAt) {
      this.memoryStore.delete(key);
      return null;
    }
    try {
      return JSON.parse(mem.value) as T;
    } catch {
      this.memoryStore.delete(key);
      return null;
    }
  }

  async set<T>(key: string, value: T, ttlSeconds = 60): Promise<void> {
    const serialized = JSON.stringify(value);

    // Keep bounded in-memory copy for fast local reads & fallback
    if (this.memoryStore.size >= this.maxMemoryKeys) {
      const oldestKey = this.memoryStore.keys().next().value;
      if (oldestKey) this.memoryStore.delete(oldestKey);
    }
    this.memoryStore.set(key, {
      value: serialized,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });

    if (this.redisConfig) {
      await this.redisCommand(['SET', key, serialized, 'EX', String(ttlSeconds)]);
    }
  }

  async invalidatePrefix(prefix: string): Promise<void> {
    const matchingKeys: string[] = [];
    for (const key of this.memoryStore.keys()) {
      if (key.startsWith(prefix)) {
        matchingKeys.push(key);
        this.memoryStore.delete(key);
      }
    }

    if (this.redisConfig && matchingKeys.length > 0) {
      await this.redisCommand(['DEL', ...matchingKeys]);
    }
  }

  async getOrSet<T>(
    key: string,
    ttlSeconds: number,
    loader: () => Promise<T>,
  ): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) {
      return cached;
    }
    const fresh = await loader();
    await this.set(key, fresh, ttlSeconds);
    return fresh;
  }

  private encodeRespCommand(args: string[]): string {
    let cmd = `*${args.length}\r\n`;
    for (const arg of args) {
      const byteLen = Buffer.byteLength(arg, 'utf8');
      cmd += `$${byteLen}\r\n${arg}\r\n`;
    }
    return cmd;
  }

  private redisCommand(args: string[]): Promise<string | null> {
    if (!this.redisConfig) return Promise.resolve(null);
    const { host, port } = this.redisConfig;

    return new Promise((resolve) => {
      const socket = net.createConnection({ host, port });
      let buffer = '';
      let settled = false;

      const finish = (val: string | null) => {
        if (settled) return;
        settled = true;
        socket.destroy();
        resolve(val);
      };

      socket.setTimeout(400);
      socket.on('timeout', () => finish(null));
      socket.on('error', () => finish(null));

      socket.on('connect', () => {
        socket.write(this.encodeRespCommand(args));
      });

      socket.on('data', (chunk) => {
        buffer += chunk.toString('utf8');
        if (buffer.startsWith('$-1\r\n')) {
          return finish(null);
        }
        if (buffer.startsWith('+') || buffer.startsWith(':') || buffer.startsWith('-')) {
          if (buffer.includes('\r\n')) {
            return finish(buffer.startsWith('-') ? null : buffer.slice(1).trim());
          }
        }
        if (buffer.startsWith('$')) {
          const firstCrLf = buffer.indexOf('\r\n');
          if (firstCrLf !== -1) {
            const len = parseInt(buffer.slice(1, firstCrLf), 10);
            const payloadStart = firstCrLf + 2;
            if (Buffer.byteLength(buffer.slice(payloadStart), 'utf8') >= len + 2) {
              const payload = Buffer.from(buffer.slice(payloadStart), 'utf8')
                .subarray(0, len)
                .toString('utf8');
              return finish(payload);
            }
          }
        }
      });
    });
  }
}
