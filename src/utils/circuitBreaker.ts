import CircuitBreaker from "opossum";

interface BreakerStats {
  state: "closed" | "open" | "half_open";
  failures: number;
  successes: number;
  fallbacks: number;
  rejected: number;
}

class ProviderCircuitBreaker {
  private breakers: Map<string, any> = new Map();

  getBreaker(providerName: string): any {
    if (!this.breakers.has(providerName)) {
      const breaker: any = new (CircuitBreaker as any)(async (fn: Function) => fn(), {
        timeout: 300000,
        errorThresholdPercentage: 50,
        resetTimeout: 30000,
        rollingCountTimeout: 10000,
        rollingCountBuckets: 10,
        name: providerName,
      });

      breaker.on("open", () => {
        // eslint-disable-next-line no-console
        console.warn(`Circuit breaker OPEN for ${providerName}`);
      });

      breaker.on("halfOpen", () => {
        // eslint-disable-next-line no-console
        console.log(`Circuit breaker HALF-OPEN for ${providerName}`);
      });

      breaker.on("close", () => {
        // eslint-disable-next-line no-console
        console.log(`Circuit breaker CLOSED for ${providerName}`);
      });

      this.breakers.set(providerName, breaker);
    }
    return this.breakers.get(providerName)!;
  }

  async wrapCall<T>(providerName: string, fn: () => Promise<T>): Promise<T> {
    const breaker = this.getBreaker(providerName);
    return breaker.fire(fn);
  }

  getHealthStatus(): Record<string, BreakerStats> {
    const status: Record<string, BreakerStats> = {};
    for (const [name, breaker] of this.breakers) {
      const stats = breaker.stats;
      status[name] = {
        state: breaker.opened ? "open" : breaker.halfOpen ? "half_open" : "closed",
        failures: stats.failures,
        successes: stats.successes,
        fallbacks: stats.fallbacks,
        rejected: stats.rejected,
      };
    }
    return status;
  }
}

export const providerCircuitBreaker = new ProviderCircuitBreaker();


