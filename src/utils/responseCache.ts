import { LRUCache } from "lru-cache";
import crypto from "crypto";

interface CacheEntry {
  response: any;
  timestamp: number;
  model: string;
  tokens: { input: number; output: number };
}

interface CacheStats {
  hits: number;
  misses: number;
  hitRate: number;
  size: number;
  maxSize: number;
}

class ResponseCache {
  private cache: LRUCache<string, CacheEntry>;
  private hits = 0;
  private misses = 0;

  constructor(options: { maxSize?: number; ttl?: number } = {}) {
    this.cache = new LRUCache<string, CacheEntry>({
      max: options.maxSize || 1000,
      ttl: options.ttl || 1000 * 60 * 60,
      updateAgeOnGet: true,
      updateAgeOnHas: false,
    });
  }

  generateKey(messages: any[], system: any, model: string, tools?: any[]): string {
    const payload = {
      messages: Array.isArray(messages)
        ? messages.map((m: any) => ({ role: m.role, content: m.content }))
        : messages,
      system,
      model,
      tools: Array.isArray(tools) ? tools.map((t: any) => t.name || t.type || "") : [],
    };
    return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  }

  get(key: string): CacheEntry | undefined {
    const entry = this.cache.get(key);
    if (entry) {
      this.hits++;
      return entry;
    }
    this.misses++;
    return undefined;
  }

  set(key: string, value: CacheEntry): void {
    this.cache.set(key, value);
  }

  getStats(): CacheStats {
    const total = this.hits + this.misses;
    return {
      hits: this.hits,
      misses: this.misses,
      hitRate: total > 0 ? (this.hits / total) * 100 : 0,
      size: this.cache.size,
      maxSize: (this.cache as any).max,
    };
  }

  clear(): void {
    this.cache.clear();
    this.hits = 0;
    this.misses = 0;
  }
}

export const responseCache = new ResponseCache({ maxSize: 2000, ttl: 1000 * 60 * 60 });


