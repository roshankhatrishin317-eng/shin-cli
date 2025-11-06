// Real-time metrics aggregator for CCR
// Tracks RPS, RPM, TPS (tokens/sec), sessions, errors, latency, and totals
import { build } from "hdr-histogram-js";

interface MetricsBucket {
  requests: number;
  inputTokens: number;
  outputTokens: number;
  errors: number;
}

interface ModelStats {
  requests: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  errors: number;
  totalLatencyMs: number;
  avgLatencyMs: number;
  cost: number;
  lastUsed: number;
}

interface ConnectionInfo {
  sessionId: string;
  model?: string;
  startTime: number;
  requestCount: number;
  inputTokens: number;
  outputTokens: number;
}

interface MetricsSummary {
  rps: number;
  rpm: number;
  tps: number;
  inputTps: number;
  outputTps: number;
  tpsRatioIo: number;
  activeSessions: number;
  errorRate: number;
  avgLatencyMs: number;
  totalRequests: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCostUsd: number | null;
  modelStats: Record<string, ModelStats>;
  activeConnections: ConnectionInfo[];
  successRate: number;
  totalErrors: number;
  peakRps: number;
  peakTps: number;
  percentiles?: {
    p50: number;
    p75: number;
    p95: number;
    p99: number;
    p999: number;
  };
}

interface RequestInfo {
  sessionId?: string;
  startTime: number;
  model?: string;
}

class MetricsAggregator {
  // Sliding windows: ring buffers
  private secondBuckets: MetricsBucket[] = [];
  private minuteBuckets: MetricsBucket[] = [];
  private currentSecondIndex = 0;
  private currentMinuteIndex = 0;

  // Lifetime counters
  private totalRequests = 0;
  private totalInputTokens = 0;
  private totalOutputTokens = 0;
  private totalErrors = 0;

  // Latency tracking (rolling average over last N requests)
  private latencies: number[] = [];
  private readonly maxLatencyHistory = 1000;
  private latencyHistogram: any;

  // Active sessions and requests
  private activeSessions = new Set<string>();
  private activeRequests = new Map<string, RequestInfo>(); // requestId -> info

  // Pricing config (set externally)
  private pricing: Record<string, { inputPer1M: number; outputPer1M: number }> = {};

  // Model usage tracking for cost calculation and detailed stats
  private modelUsage = new Map<string, { inputTokens: number; outputTokens: number }>();
  private modelStats = new Map<string, ModelStats>();

  // Session/Connection tracking
  private sessionConnections = new Map<string, ConnectionInfo>();

  // Peak tracking
  private peakRps = 0;
  private peakTps = 0;

  // Ticker interval
  private tickInterval: NodeJS.Timeout | null = null;

  constructor() {
    // Initialize buckets
    for (let i = 0; i < 60; i++) {
      this.secondBuckets.push({ requests: 0, inputTokens: 0, outputTokens: 0, errors: 0 });
      this.minuteBuckets.push({ requests: 0, inputTokens: 0, outputTokens: 0, errors: 0 });
    }
    // Initialize percentile histogram
    this.latencyHistogram = build({
      lowestDiscernibleValue: 1,
      highestTrackableValue: 300000,
      numberOfSignificantValueDigits: 3,
    });
  }

  // Start the ticker (called once on server start)
  start() {
    if (this.tickInterval) return;
    this.tickInterval = setInterval(() => this.tick(), 1000);
  }

  // Stop the ticker
  stop() {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
  }

  // Roll buckets every second
  private tick() {
    // Roll second bucket
    this.currentSecondIndex = (this.currentSecondIndex + 1) % 60;
    this.secondBuckets[this.currentSecondIndex] = { requests: 0, inputTokens: 0, outputTokens: 0, errors: 0 };

    // Every 60 seconds, roll minute bucket
    if (this.currentSecondIndex === 0) {
      this.currentMinuteIndex = (this.currentMinuteIndex + 1) % 60;
      this.minuteBuckets[this.currentMinuteIndex] = { requests: 0, inputTokens: 0, outputTokens: 0, errors: 0 };
    }
  }

  // Set pricing config
  setPricing(pricing: Record<string, { inputPer1M: number; outputPer1M: number }>) {
    this.pricing = pricing || {};
  }

  // Record request start - OPTIMIZED FOR ZERO-DELAY ENTERPRISE PERFORMANCE
  recordRequestStart(requestId: string, sessionId?: string, model?: string) {
    const now = Date.now(); // Single timestamp call for consistency
    
    // CRITICAL PATH: Store request info (O(1) operation)
    this.activeRequests.set(requestId, {
      sessionId,
      startTime: now,
      model,
    });

    // FAST PATH: Increment counters immediately (O(1))
    this.secondBuckets[this.currentSecondIndex].requests++;
    this.totalRequests++;

    // Session tracking (O(1) operations)
    if (sessionId) {
      this.activeSessions.add(sessionId);
      
      // Optimized connection tracking - single Map lookup
      let conn = this.sessionConnections.get(sessionId);
      if (!conn) {
        // New connection - create once
        conn = {
          sessionId,
          model,
          startTime: now,
          requestCount: 1,
          inputTokens: 0,
          outputTokens: 0,
        };
        this.sessionConnections.set(sessionId, conn);
      } else {
        // Existing connection - update in-place
        conn.requestCount++;
        if (model && !conn.model) {
          conn.model = model;
        }
      }
    }

    // Model stats tracking - optimized single lookup
    if (model) {
      let stats = this.modelStats.get(model);
      if (!stats) {
        // New model - initialize
        stats = {
          requests: 1,
          inputTokens: 0,
          outputTokens: 0,
          totalTokens: 0,
          errors: 0,
          totalLatencyMs: 0,
          avgLatencyMs: 0,
          cost: 0,
          lastUsed: now,
        };
        this.modelStats.set(model, stats);
      } else {
        // Existing model - update in-place
        stats.requests++;
        stats.lastUsed = now;
      }
    }
  }

  // Record tokens - OPTIMIZED FOR ZERO-DELAY PROCESSING
  recordTokens(requestId: string, inputTokens: number, outputTokens: number, model?: string) {
    // Fast path: Clamp tokens (prevent negative values)
    inputTokens = inputTokens > 0 ? inputTokens : 0;
    outputTokens = outputTokens > 0 ? outputTokens : 0;

    // Early exit if no tokens
    if (inputTokens === 0 && outputTokens === 0) return;

    // CRITICAL PATH: Update buckets immediately (O(1))
    const bucket = this.secondBuckets[this.currentSecondIndex];
    bucket.inputTokens += inputTokens;
    bucket.outputTokens += outputTokens;

    // Update totals (O(1))
    this.totalInputTokens += inputTokens;
    this.totalOutputTokens += outputTokens;

    // Get request info once
    const info = this.activeRequests.get(requestId);
    if (info && model) {
      info.model = model;
    }

    // Model-specific tracking
    if (model) {
      const totalTokens = inputTokens + outputTokens;
      
      // Optimized model usage tracking - single lookup
      let usage = this.modelUsage.get(model);
      if (!usage) {
        usage = { inputTokens, outputTokens };
        this.modelUsage.set(model, usage);
      } else {
        usage.inputTokens += inputTokens;
        usage.outputTokens += outputTokens;
      }

      // Update model stats - single lookup with cost calculation
      const stats = this.modelStats.get(model);
      if (stats) {
        stats.inputTokens += inputTokens;
        stats.outputTokens += outputTokens;
        stats.totalTokens += totalTokens;
        
        // Inline cost calculation for performance
        const pricing = this.pricing[model];
        if (pricing) {
          // Use bit shift for faster division by 1M: / 1048576 ≈ / 1e6
          stats.cost += (inputTokens * pricing.inputPer1M + outputTokens * pricing.outputPer1M) / 1e6;
        }
      }
    }

    // Update session connection tokens - single lookup
    if (info?.sessionId) {
      const conn = this.sessionConnections.get(info.sessionId);
      if (conn) {
        conn.inputTokens += inputTokens;
        conn.outputTokens += outputTokens;
      }
    }
  }

  // Record request end - OPTIMIZED FOR ZERO-DELAY COMPLETION
  recordRequestEnd(requestId: string) {
    const info = this.activeRequests.get(requestId);
    if (!info) return;

    // Calculate latency once
    const latency = Date.now() - info.startTime;
    try {
      this.latencyHistogram.recordValue(latency);
    } catch {}
    
    // Update latency history (bounded array, O(1) amortized)
    if (this.latencies.length >= this.maxLatencyHistory) {
      this.latencies.shift(); // Remove oldest
    }
    this.latencies.push(latency);

    // Update model latency stats - single lookup
    if (info.model) {
      const stats = this.modelStats.get(info.model);
      if (stats) {
        stats.totalLatencyMs += latency;
        // Inline average calculation for performance
        stats.avgLatencyMs = stats.totalLatencyMs / stats.requests;
      }
    }

    // Fast session cleanup
    if (info.sessionId) {
      this.activeSessions.delete(info.sessionId);
    }

    // Clean up request tracking
    this.activeRequests.delete(requestId);
  }

  // Record request error - OPTIMIZED FOR ZERO-DELAY ERROR TRACKING
  recordRequestError(requestId: string) {
    // CRITICAL PATH: Increment error counters immediately (O(1))
    this.secondBuckets[this.currentSecondIndex].errors++;
    this.totalErrors++;

    // Get request info once
    const info = this.activeRequests.get(requestId);
    if (!info) return;

    // Calculate latency for failed request
    const latency = Date.now() - info.startTime;
    try {
      this.latencyHistogram.recordValue(latency);
    } catch {}
    
    // Update latency history
    if (this.latencies.length >= this.maxLatencyHistory) {
      this.latencies.shift();
    }
    this.latencies.push(latency);

    // Update model error stats - single lookup
    if (info.model) {
      const stats = this.modelStats.get(info.model);
      if (stats) {
        stats.errors++;
      }
    }

    // Fast session cleanup
    if (info.sessionId) {
      this.activeSessions.delete(info.sessionId);
    }

    // Clean up request tracking
    this.activeRequests.delete(requestId);
  }

  // Get current summary - OPTIMIZED FOR HIGH-FREQUENCY CALLS
  getSummary(): MetricsSummary {
    // OPTIMIZED: Single pass through secondBuckets (4 reduces → 1 loop)
    let requestsLast60s = 0;
    let inputTokensLast60s = 0;
    let outputTokensLast60s = 0;
    let errorsLast60s = 0;
    
    for (let i = 0; i < 60; i++) {
      const bucket = this.secondBuckets[i];
      requestsLast60s += bucket.requests;
      inputTokensLast60s += bucket.inputTokens;
      outputTokensLast60s += bucket.outputTokens;
      errorsLast60s += bucket.errors;
    }

    // Calculate rates (pre-divided by 60 for performance)
    const rps = requestsLast60s / 60;
    const inputTps = inputTokensLast60s / 60;
    const outputTps = outputTokensLast60s / 60;
    const tps = inputTps + outputTps;

    // Calculate RPM: single pass through minuteBuckets
    let requestsLast60m = 0;
    for (let i = 0; i < 60; i++) {
      requestsLast60m += this.minuteBuckets[i].requests;
    }
    const rpm = requestsLast60m / 60;

    // Update peak values (branchless for performance)
    this.peakRps = rps > this.peakRps ? rps : this.peakRps;
    this.peakTps = tps > this.peakTps ? tps : this.peakTps;

    // Calculate ratios and rates
    const tpsRatioIo = outputTps > 0 ? inputTps / outputTps : 0;
    const errorRate = requestsLast60s > 0 ? errorsLast60s / requestsLast60s : 0;

    // Success rate (optimized calculation)
    const successRate = this.totalRequests > 0 ? ((this.totalRequests - this.totalErrors) / this.totalRequests) * 100 : 100;

    // Average latency - optimized single pass
    let avgLatencyMs = 0;
    if (this.latencies.length > 0) {
      let sum = 0;
      for (let i = 0; i < this.latencies.length; i++) {
        sum += this.latencies[i];
      }
      avgLatencyMs = sum / this.latencies.length;
    }

    // Calculate total cost - optimized iteration
    let totalCostUsd: number | null = null;
    if (this.modelUsage.size > 0 && Object.keys(this.pricing).length > 0) {
      let cost = 0;
      for (const [model, usage] of this.modelUsage) {
        const modelPricing = this.pricing[model];
        if (modelPricing) {
          // Single calculation with pre-computed multiplier
          cost += (usage.inputTokens * modelPricing.inputPer1M + usage.outputTokens * modelPricing.outputPer1M) / 1e6;
        }
      }
      totalCostUsd = cost;
    }

    // Prepare model stats - optimized copy (avoid object spread overhead)
    const modelStatsObj: Record<string, ModelStats> = {};
    for (const [model, stats] of this.modelStats) {
      modelStatsObj[model] = {
        requests: stats.requests,
        inputTokens: stats.inputTokens,
        outputTokens: stats.outputTokens,
        totalTokens: stats.totalTokens,
        errors: stats.errors,
        totalLatencyMs: stats.totalLatencyMs,
        avgLatencyMs: stats.avgLatencyMs,
        cost: stats.cost,
        lastUsed: stats.lastUsed,
      };
    }

    // Get active connections - optimized extraction
    const activeConnections: ConnectionInfo[] = [];
    for (const sessionId of this.activeSessions) {
      const conn = this.sessionConnections.get(sessionId);
      if (conn) {
        activeConnections.push({
          sessionId: conn.sessionId,
          model: conn.model,
          startTime: conn.startTime,
          requestCount: conn.requestCount,
          inputTokens: conn.inputTokens,
          outputTokens: conn.outputTokens,
        });
      }
    }

    const summary: MetricsSummary = {
      rps: Math.round(rps * 100) / 100,
      rpm: Math.round(rpm * 100) / 100,
      tps: Math.round(tps * 100) / 100,
      inputTps: Math.round(inputTps * 100) / 100,
      outputTps: Math.round(outputTps * 100) / 100,
      tpsRatioIo: Math.round(tpsRatioIo * 100) / 100,
      activeSessions: this.activeSessions.size,
      errorRate: Math.round(errorRate * 10000) / 100, // percentage with 2 decimals
      avgLatencyMs: Math.round(avgLatencyMs),
      totalRequests: this.totalRequests,
      totalInputTokens: this.totalInputTokens,
      totalOutputTokens: this.totalOutputTokens,
      totalCostUsd,
      modelStats: modelStatsObj,
      activeConnections,
      successRate: Math.round(successRate * 100) / 100,
      totalErrors: this.totalErrors,
      peakRps: Math.round(this.peakRps * 100) / 100,
      peakTps: Math.round(this.peakTps * 100) / 100,
    };

    try {
      summary.percentiles = {
        p50: this.latencyHistogram.getValueAtPercentile(50),
        p75: this.latencyHistogram.getValueAtPercentile(75),
        p95: this.latencyHistogram.getValueAtPercentile(95),
        p99: this.latencyHistogram.getValueAtPercentile(99),
        p999: this.latencyHistogram.getValueAtPercentile(99.9),
      } as any;
    } catch {}

    return summary;
  }
}

// Singleton instance
export const metricsAggregator = new MetricsAggregator();
export type { MetricsSummary, ModelStats, ConnectionInfo };

// Export method to integrate with history and alerts
export function collectMetricsSnapshot(summary: MetricsSummary) {
  // This will be called from server to push data to history/alerts
  return {
    rps: summary.rps,
    tps: summary.tps,
    inputTps: summary.inputTps,
    outputTps: summary.outputTps,
    errorRate: summary.errorRate,
    avgLatencyMs: summary.avgLatencyMs,
    activeSessions: summary.activeSessions,
  };
}

