import { sha256 } from "./juris.text";

interface CacheEntry {
  value: string;
  expiresAt: number;
}

type RedisClientLike = {
  connect: () => Promise<void>;
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string, options?: { EX?: number }) => Promise<unknown>;
};

export class JurisCache {
  private readonly memory = new Map<string, CacheEntry>();
  private redisClient: RedisClientLike | null = null;
  private redisInitPromise: Promise<RedisClientLike | null> | null = null;

  constructor(
    private readonly defaultTtlSeconds = 300,
    private readonly redisUrl = String(process.env.JURIS_REDIS_URL || "").trim(),
  ) {}

  private purgeExpired() {
    const now = Date.now();
    for (const [key, entry] of this.memory.entries()) {
      if (entry.expiresAt <= now) this.memory.delete(key);
    }
  }

  private async getRedisClient(): Promise<RedisClientLike | null> {
    if (!this.redisUrl) return null;
    if (this.redisClient) return this.redisClient;
    if (!this.redisInitPromise) {
      this.redisInitPromise = (async () => {
        try {
          const dynamicImport = new Function("m", "return import(m)") as (m: string) => Promise<unknown>;
          const redisModule = (await dynamicImport("redis")) as {
            createClient?: (config: { url: string }) => RedisClientLike;
          };
          if (!redisModule.createClient) return null;
          const client = redisModule.createClient({ url: this.redisUrl });
          await client.connect();
          this.redisClient = client;
          return client;
        } catch {
          return null;
        }
      })();
    }
    return this.redisInitPromise;
  }

  key(raw: string): string {
    return `juris:${sha256(raw)}`;
  }

  async get<T>(rawKey: string): Promise<T | null> {
    this.purgeExpired();
    const key = this.key(rawKey);
    const local = this.memory.get(key);
    if (local && local.expiresAt > Date.now()) {
      try {
        return JSON.parse(local.value) as T;
      } catch {
        this.memory.delete(key);
      }
    }

    const redis = await this.getRedisClient();
    if (redis) {
      const value = await redis.get(key);
      if (value) {
        try {
          return JSON.parse(value) as T;
        } catch {
          return null;
        }
      }
    }
    return null;
  }

  async set<T>(rawKey: string, value: T, ttlSeconds?: number): Promise<void> {
    const key = this.key(rawKey);
    const ttl = Math.max(5, ttlSeconds ?? this.defaultTtlSeconds);
    const serialized = JSON.stringify(value);
    this.memory.set(key, {
      value: serialized,
      expiresAt: Date.now() + ttl * 1000,
    });

    const redis = await this.getRedisClient();
    if (redis) {
      await redis.set(key, serialized, { EX: ttl });
    }
  }
}
