// Rate limiting and quota management for proxy LLM
// Prevents abuse and manages API usage limits

interface RateLimitConfig {
  requestsPerMinute?: number;
  requestsPerHour?: number;
  requestsPerDay?: number;
  tokensPerMinute?: number;
  tokensPerHour?: number;
  tokensPerDay?: number;
  costPerDay?: number;
  concurrentRequests?: number;
}

interface QuotaUsage {
  requestsThisMinute: number;
  requestsThisHour: number;
  requestsThisDay: number;
  tokensThisMinute: number;
  tokensThisHour: number;
  tokensThisDay: number;
  costToday: number;
  concurrentRequests: number;
  lastReset: {
    minute: number;
    hour: number;
    day: number;
  };
}

interface RateLimitResult {
  allowed: boolean;
  reason?: string;
  retryAfter?: number; // seconds
  quotaRemaining?: {
    requests?: number;
    tokens?: number;
    cost?: number;
  };
}

class RateLimiter {
  private config: RateLimitConfig = {};
  private usage: QuotaUsage = {
    requestsThisMinute: 0,
    requestsThisHour: 0,
    requestsThisDay: 0,
    tokensThisMinute: 0,
    tokensThisHour: 0,
    tokensThisDay: 0,
    costToday: 0,
    concurrentRequests: 0,
    lastReset: {
      minute: Date.now(),
      hour: Date.now(),
      day: Date.now(),
    },
  };

  // Per-session/API key tracking
  private sessionLimits = new Map<string, QuotaUsage>();

  setConfig(config: RateLimitConfig) {
    this.config = config;
  }

  // Check if request is allowed
  checkRequest(sessionId?: string): RateLimitResult {
    this.resetCountersIfNeeded();

    const usage = sessionId ? this.getSessionUsage(sessionId) : this.usage;

    // Check concurrent requests
    if (this.config.concurrentRequests && usage.concurrentRequests >= this.config.concurrentRequests) {
      return {
        allowed: false,
        reason: 'Too many concurrent requests',
        retryAfter: 5,
      };
    }

    // Check requests per minute
    if (this.config.requestsPerMinute && usage.requestsThisMinute >= this.config.requestsPerMinute) {
      const secondsUntilReset = Math.ceil((60000 - (Date.now() - usage.lastReset.minute)) / 1000);
      return {
        allowed: false,
        reason: 'Rate limit exceeded: requests per minute',
        retryAfter: secondsUntilReset,
      };
    }

    // Check requests per hour
    if (this.config.requestsPerHour && usage.requestsThisHour >= this.config.requestsPerHour) {
      const secondsUntilReset = Math.ceil((3600000 - (Date.now() - usage.lastReset.hour)) / 1000);
      return {
        allowed: false,
        reason: 'Rate limit exceeded: requests per hour',
        retryAfter: secondsUntilReset,
      };
    }

    // Check requests per day
    if (this.config.requestsPerDay && usage.requestsThisDay >= this.config.requestsPerDay) {
      const secondsUntilReset = Math.ceil((86400000 - (Date.now() - usage.lastReset.day)) / 1000);
      return {
        allowed: false,
        reason: 'Rate limit exceeded: requests per day',
        retryAfter: secondsUntilReset,
      };
    }

    // Calculate remaining quotas
    const quotaRemaining: any = {};
    if (this.config.requestsPerDay) {
      quotaRemaining.requests = this.config.requestsPerDay - usage.requestsThisDay;
    }
    if (this.config.tokensPerDay) {
      quotaRemaining.tokens = this.config.tokensPerDay - usage.tokensThisDay;
    }
    if (this.config.costPerDay) {
      quotaRemaining.cost = this.config.costPerDay - usage.costToday;
    }

    return {
      allowed: true,
      quotaRemaining,
    };
  }

  // Check token quota before processing
  checkTokenQuota(tokens: number, sessionId?: string): RateLimitResult {
    this.resetCountersIfNeeded();

    const usage = sessionId ? this.getSessionUsage(sessionId) : this.usage;

    // Check tokens per minute
    if (this.config.tokensPerMinute && usage.tokensThisMinute + tokens > this.config.tokensPerMinute) {
      const secondsUntilReset = Math.ceil((60000 - (Date.now() - usage.lastReset.minute)) / 1000);
      return {
        allowed: false,
        reason: 'Token quota exceeded: tokens per minute',
        retryAfter: secondsUntilReset,
      };
    }

    // Check tokens per hour
    if (this.config.tokensPerHour && usage.tokensThisHour + tokens > this.config.tokensPerHour) {
      const secondsUntilReset = Math.ceil((3600000 - (Date.now() - usage.lastReset.hour)) / 1000);
      return {
        allowed: false,
        reason: 'Token quota exceeded: tokens per hour',
        retryAfter: secondsUntilReset,
      };
    }

    // Check tokens per day
    if (this.config.tokensPerDay && usage.tokensThisDay + tokens > this.config.tokensPerDay) {
      const secondsUntilReset = Math.ceil((86400000 - (Date.now() - usage.lastReset.day)) / 1000);
      return {
        allowed: false,
        reason: 'Token quota exceeded: tokens per day',
        retryAfter: secondsUntilReset,
      };
    }

    return { allowed: true };
  }

  // Check cost quota
  checkCostQuota(cost: number, sessionId?: string): RateLimitResult {
    this.resetCountersIfNeeded();

    const usage = sessionId ? this.getSessionUsage(sessionId) : this.usage;

    if (this.config.costPerDay && usage.costToday + cost > this.config.costPerDay) {
      const secondsUntilReset = Math.ceil((86400000 - (Date.now() - usage.lastReset.day)) / 1000);
      return {
        allowed: false,
        reason: 'Daily cost budget exceeded',
        retryAfter: secondsUntilReset,
        quotaRemaining: {
          cost: Math.max(0, this.config.costPerDay - usage.costToday),
        },
      };
    }

    return { allowed: true };
  }

  // Record a request
  recordRequest(sessionId?: string) {
    this.resetCountersIfNeeded();

    const usage = sessionId ? this.getSessionUsage(sessionId) : this.usage;

    usage.requestsThisMinute++;
    usage.requestsThisHour++;
    usage.requestsThisDay++;
    usage.concurrentRequests++;

    if (sessionId) {
      this.sessionLimits.set(sessionId, usage);
    }
  }

  // Record tokens used
  recordTokens(tokens: number, sessionId?: string) {
    this.resetCountersIfNeeded();

    const usage = sessionId ? this.getSessionUsage(sessionId) : this.usage;

    usage.tokensThisMinute += tokens;
    usage.tokensThisHour += tokens;
    usage.tokensThisDay += tokens;

    if (sessionId) {
      this.sessionLimits.set(sessionId, usage);
    }
  }

  // Record cost
  recordCost(cost: number, sessionId?: string) {
    this.resetCountersIfNeeded();

    const usage = sessionId ? this.getSessionUsage(sessionId) : this.usage;

    usage.costToday += cost;

    if (sessionId) {
      this.sessionLimits.set(sessionId, usage);
    }
  }

  // Complete a request (decrement concurrent)
  completeRequest(sessionId?: string) {
    const usage = sessionId ? this.getSessionUsage(sessionId) : this.usage;

    usage.concurrentRequests = Math.max(0, usage.concurrentRequests - 1);

    if (sessionId) {
      this.sessionLimits.set(sessionId, usage);
    }
  }

  // Get current usage for a session
  getUsage(sessionId?: string): QuotaUsage {
    this.resetCountersIfNeeded();
    return sessionId ? this.getSessionUsage(sessionId) : { ...this.usage };
  }

  // Get all session usages
  getAllSessionUsages(): Map<string, QuotaUsage> {
    return new Map(this.sessionLimits);
  }

  // Reset counters when time windows expire
  private resetCountersIfNeeded() {
    const now = Date.now();

    // Reset minute counter
    if (now - this.usage.lastReset.minute >= 60000) {
      this.usage.requestsThisMinute = 0;
      this.usage.tokensThisMinute = 0;
      this.usage.lastReset.minute = now;

      // Also reset for all sessions
      for (const [sessionId, usage] of this.sessionLimits.entries()) {
        if (now - usage.lastReset.minute >= 60000) {
          usage.requestsThisMinute = 0;
          usage.tokensThisMinute = 0;
          usage.lastReset.minute = now;
          this.sessionLimits.set(sessionId, usage);
        }
      }
    }

    // Reset hour counter
    if (now - this.usage.lastReset.hour >= 3600000) {
      this.usage.requestsThisHour = 0;
      this.usage.tokensThisHour = 0;
      this.usage.lastReset.hour = now;

      for (const [sessionId, usage] of this.sessionLimits.entries()) {
        if (now - usage.lastReset.hour >= 3600000) {
          usage.requestsThisHour = 0;
          usage.tokensThisHour = 0;
          usage.lastReset.hour = now;
          this.sessionLimits.set(sessionId, usage);
        }
      }
    }

    // Reset day counter
    if (now - this.usage.lastReset.day >= 86400000) {
      this.usage.requestsThisDay = 0;
      this.usage.tokensThisDay = 0;
      this.usage.costToday = 0;
      this.usage.lastReset.day = now;

      for (const [sessionId, usage] of this.sessionLimits.entries()) {
        if (now - usage.lastReset.day >= 86400000) {
          usage.requestsThisDay = 0;
          usage.tokensThisDay = 0;
          usage.costToday = 0;
          usage.lastReset.day = now;
          this.sessionLimits.set(sessionId, usage);
        }
      }
    }
  }

  // Get or create session usage
  private getSessionUsage(sessionId: string): QuotaUsage {
    if (!this.sessionLimits.has(sessionId)) {
      this.sessionLimits.set(sessionId, {
        requestsThisMinute: 0,
        requestsThisHour: 0,
        requestsThisDay: 0,
        tokensThisMinute: 0,
        tokensThisHour: 0,
        tokensThisDay: 0,
        costToday: 0,
        concurrentRequests: 0,
        lastReset: {
          minute: Date.now(),
          hour: Date.now(),
          day: Date.now(),
        },
      });
    }
    return this.sessionLimits.get(sessionId)!;
  }

  // Clear session limits (cleanup old sessions)
  cleanupOldSessions() {
    const now = Date.now();
    const dayAgo = now - 86400000;

    for (const [sessionId, usage] of this.sessionLimits.entries()) {
      // Remove sessions that haven't been used in 24 hours
      if (usage.lastReset.day < dayAgo && usage.concurrentRequests === 0) {
        this.sessionLimits.delete(sessionId);
      }
    }
  }
}

// Singleton instance
export const rateLimiter = new RateLimiter();
export type { RateLimitConfig, RateLimitResult, QuotaUsage };

