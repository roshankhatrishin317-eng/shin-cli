import { Pool, Agent, setGlobalDispatcher } from "undici";

interface PoolMetrics {
  connected: number;
  pending: number;
  running: number;
  size: number;
}

class HttpClientManager {
  private pools: Map<string, Pool> = new Map();
  private globalAgent: Agent;

  constructor() {
    this.globalAgent = new Agent({
      connections: 200,
      pipelining: 10,
      keepAliveTimeout: 60000,
      keepAliveMaxTimeout: 600000,
    });
    setGlobalDispatcher(this.globalAgent);
  }

  getPool(baseUrl: string): Pool {
    if (!this.pools.has(baseUrl)) {
      const pool = new Pool(baseUrl, {
        connections: 100,
        pipelining: 10,
        keepAliveTimeout: 60000,
        keepAliveMaxTimeout: 600000,
      });
      this.pools.set(baseUrl, pool);
    }
    return this.pools.get(baseUrl)!;
  }

  getMetrics(): Record<string, PoolMetrics> {
    const metrics: Record<string, PoolMetrics> = {};
    for (const [url, pool] of this.pools) {
      const stats: any = (pool as any).stats;
      metrics[url] = {
        connected: stats.connected,
        pending: stats.pending,
        running: stats.running,
        size: stats.size,
      };
    }
    return metrics;
  }
}

export const httpClientManager = new HttpClientManager();


