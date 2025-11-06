// Historical metrics storage and analytics
// Stores time-series data for charts and trend analysis

interface HistoricalDataPoint {
  timestamp: number;
  rps: number;
  tps: number;
  inputTps: number;
  outputTps: number;
  errorRate: number;
  avgLatencyMs: number;
  activeSessions: number;
}

interface TimeSeriesData {
  timestamps: number[];
  rps: number[];
  tps: number[];
  inputTps: number[];
  outputTps: number[];
  errorRate: number[];
  avgLatencyMs: number[];
  activeSessions: number[];
}

interface CostDataPoint {
  timestamp: number;
  cost: number;
  model: string;
}

interface ModelUsageTrend {
  model: string;
  dataPoints: Array<{
    timestamp: number;
    requests: number;
    tokens: number;
    cost: number;
  }>;
}

class MetricsHistoryManager {
  private dataPoints: HistoricalDataPoint[] = [];
  private costHistory: CostDataPoint[] = [];
  private maxDataPoints = 1000; // Keep last 1000 data points (~16 minutes at 1s intervals)
  private retentionTime = 24 * 60 * 60 * 1000; // 24 hours

  // Add a new data point
  addDataPoint(point: Omit<HistoricalDataPoint, 'timestamp'>) {
    const dataPoint: HistoricalDataPoint = {
      timestamp: Date.now(),
      ...point,
    };

    this.dataPoints.push(dataPoint);

    // Cleanup old data
    if (this.dataPoints.length > this.maxDataPoints) {
      this.dataPoints.shift();
    }

    // Remove data older than retention time
    const cutoffTime = Date.now() - this.retentionTime;
    this.dataPoints = this.dataPoints.filter(dp => dp.timestamp > cutoffTime);
  }

  // Add cost tracking
  addCostPoint(model: string, cost: number) {
    this.costHistory.push({
      timestamp: Date.now(),
      cost,
      model,
    });

    // Cleanup old cost data
    const cutoffTime = Date.now() - this.retentionTime;
    this.costHistory = this.costHistory.filter(cp => cp.timestamp > cutoffTime);
  }

  // Get data for time range
  getTimeSeriesData(minutes: number = 10): TimeSeriesData {
    const cutoffTime = Date.now() - (minutes * 60 * 1000);
    const relevantData = this.dataPoints.filter(dp => dp.timestamp > cutoffTime);

    return {
      timestamps: relevantData.map(dp => dp.timestamp),
      rps: relevantData.map(dp => dp.rps),
      tps: relevantData.map(dp => dp.tps),
      inputTps: relevantData.map(dp => dp.inputTps),
      outputTps: relevantData.map(dp => dp.outputTps),
      errorRate: relevantData.map(dp => dp.errorRate),
      avgLatencyMs: relevantData.map(dp => dp.avgLatencyMs),
      activeSessions: relevantData.map(dp => dp.activeSessions),
    };
  }

  // Get cost over time
  getCostOverTime(minutes: number = 60): Array<{ timestamp: number; cost: number }> {
    const cutoffTime = Date.now() - (minutes * 60 * 1000);
    const relevantCosts = this.costHistory.filter(cp => cp.timestamp > cutoffTime);

    // Aggregate costs by minute
    const costByMinute = new Map<number, number>();
    for (const cp of relevantCosts) {
      const minute = Math.floor(cp.timestamp / 60000) * 60000;
      costByMinute.set(minute, (costByMinute.get(minute) || 0) + cp.cost);
    }

    return Array.from(costByMinute.entries())
      .map(([timestamp, cost]) => ({ timestamp, cost }))
      .sort((a, b) => a.timestamp - b.timestamp);
  }

  // Get cost breakdown by model
  getCostByModel(minutes: number = 60): Record<string, number> {
    const cutoffTime = Date.now() - (minutes * 60 * 1000);
    const relevantCosts = this.costHistory.filter(cp => cp.timestamp > cutoffTime);

    const costByModel: Record<string, number> = {};
    for (const cp of relevantCosts) {
      costByModel[cp.model] = (costByModel[cp.model] || 0) + cp.cost;
    }

    return costByModel;
  }

  // Calculate trends
  getTrends(): {
    rpsChange: number;
    tpsChange: number;
    latencyChange: number;
    errorRateChange: number;
    costTrend: number;
  } {
    if (this.dataPoints.length < 2) {
      return { rpsChange: 0, tpsChange: 0, latencyChange: 0, errorRateChange: 0, costTrend: 0 };
    }

    // Compare last minute average vs previous minute
    const now = Date.now();
    const lastMinute = this.dataPoints.filter(dp => dp.timestamp > now - 60000);
    const prevMinute = this.dataPoints.filter(dp => dp.timestamp > now - 120000 && dp.timestamp <= now - 60000);

    if (lastMinute.length === 0 || prevMinute.length === 0) {
      return { rpsChange: 0, tpsChange: 0, latencyChange: 0, errorRateChange: 0, costTrend: 0 };
    }

    const avgLast = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;

    const lastRps = avgLast(lastMinute.map(dp => dp.rps));
    const prevRps = avgLast(prevMinute.map(dp => dp.rps));
    const rpsChange = prevRps > 0 ? ((lastRps - prevRps) / prevRps) * 100 : 0;

    const lastTps = avgLast(lastMinute.map(dp => dp.tps));
    const prevTps = avgLast(prevMinute.map(dp => dp.tps));
    const tpsChange = prevTps > 0 ? ((lastTps - prevTps) / prevTps) * 100 : 0;

    const lastLatency = avgLast(lastMinute.map(dp => dp.avgLatencyMs));
    const prevLatency = avgLast(prevMinute.map(dp => dp.avgLatencyMs));
    const latencyChange = prevLatency > 0 ? ((lastLatency - prevLatency) / prevLatency) * 100 : 0;

    const lastError = avgLast(lastMinute.map(dp => dp.errorRate));
    const prevError = avgLast(prevMinute.map(dp => dp.errorRate));
    const errorRateChange = lastError - prevError;

    // Cost trend (last 5 minutes vs previous 5 minutes)
    const lastCosts = this.costHistory.filter(cp => cp.timestamp > now - 5 * 60000);
    const prevCosts = this.costHistory.filter(cp => cp.timestamp > now - 10 * 60000 && cp.timestamp <= now - 5 * 60000);
    const lastCostTotal = lastCosts.reduce((sum, cp) => sum + cp.cost, 0);
    const prevCostTotal = prevCosts.reduce((sum, cp) => sum + cp.cost, 0);
    const costTrend = prevCostTotal > 0 ? ((lastCostTotal - prevCostTotal) / prevCostTotal) * 100 : 0;

    return {
      rpsChange: Math.round(rpsChange * 100) / 100,
      tpsChange: Math.round(tpsChange * 100) / 100,
      latencyChange: Math.round(latencyChange * 100) / 100,
      errorRateChange: Math.round(errorRateChange * 100) / 100,
      costTrend: Math.round(costTrend * 100) / 100,
    };
  }

  // Get statistics
  getStats() {
    if (this.dataPoints.length === 0) {
      return null;
    }

    const allRps = this.dataPoints.map(dp => dp.rps);
    const allTps = this.dataPoints.map(dp => dp.tps);
    const allLatency = this.dataPoints.map(dp => dp.avgLatencyMs);

    return {
      avgRps: allRps.reduce((a, b) => a + b, 0) / allRps.length,
      maxRps: Math.max(...allRps),
      minRps: Math.min(...allRps),
      avgTps: allTps.reduce((a, b) => a + b, 0) / allTps.length,
      maxTps: Math.max(...allTps),
      minTps: Math.min(...allTps),
      avgLatency: allLatency.reduce((a, b) => a + b, 0) / allLatency.length,
      maxLatency: Math.max(...allLatency),
      minLatency: Math.min(...allLatency),
      dataPointCount: this.dataPoints.length,
    };
  }

  // Clear all data
  clear() {
    this.dataPoints = [];
    this.costHistory = [];
  }
}

// Singleton instance
export const metricsHistory = new MetricsHistoryManager();
export type { HistoricalDataPoint, TimeSeriesData };

