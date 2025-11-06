import client from "prom-client";

const register = new client.Registry();
client.collectDefaultMetrics({ register });

const httpRequestDuration = new client.Histogram({
  name: "ccr_http_request_duration_ms",
  help: "HTTP request duration in milliseconds",
  labelNames: ["method", "route", "status_code", "provider", "model"],
  buckets: [10, 50, 100, 200, 500, 1000, 2000, 5000, 10000],
});

const cacheHits = new client.Counter({
  name: "ccr_cache_hits_total",
  help: "Total number of cache hits",
});

const cacheMisses = new client.Counter({
  name: "ccr_cache_misses_total",
  help: "Total number of cache misses",
});

const cacheSize = new client.Gauge({
  name: "ccr_cache_size",
  help: "Current cache size",
});

const tokensProcessed = new client.Counter({
  name: "ccr_tokens_total",
  help: "Total tokens processed",
  labelNames: ["type", "model"],
});

const providerHealth = new client.Gauge({
  name: "ccr_provider_health",
  help: "Provider health status (1=healthy, 0=unhealthy)",
  labelNames: ["provider"],
});

register.registerMetric(httpRequestDuration);
register.registerMetric(cacheHits);
register.registerMetric(cacheMisses);
register.registerMetric(cacheSize);
register.registerMetric(tokensProcessed);
register.registerMetric(providerHealth);

export const prometheusMetrics = {
  httpRequestDuration,
  cacheHits,
  cacheMisses,
  cacheSize,
  tokensProcessed,
  providerHealth,
  register,
};

// Text exporter compatible with current server endpoints
type Summary = import("./metrics").MetricsSummary;

function escapeLabelValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/"/g, '\\"');
}

function generateMetrics(summary: Summary): string {
  const lines: string[] = [];
  lines.push("# HELP ccr_rps Requests per second");
  lines.push("# TYPE ccr_rps gauge");
  lines.push(`ccr_rps ${summary.rps}`);

  lines.push("# HELP ccr_tps Tokens per second");
  lines.push("# TYPE ccr_tps gauge");
  lines.push(`ccr_tps ${summary.tps}`);

  lines.push("# HELP ccr_error_rate Error rate percentage");
  lines.push("# TYPE ccr_error_rate gauge");
  lines.push(`ccr_error_rate ${summary.errorRate}`);

  lines.push("# HELP ccr_avg_latency_ms Average latency in ms");
  lines.push("# TYPE ccr_avg_latency_ms gauge");
  lines.push(`ccr_avg_latency_ms ${summary.avgLatencyMs}`);

  lines.push("# HELP ccr_total_requests Total requests");
  lines.push("# TYPE ccr_total_requests counter");
  lines.push(`ccr_total_requests ${summary.totalRequests}`);

  lines.push("# HELP ccr_total_tokens Total tokens");
  lines.push("# TYPE ccr_total_tokens counter");
  lines.push(`ccr_total_tokens{type="input"} ${summary.totalInputTokens}`);
  lines.push(`ccr_total_tokens{type="output"} ${summary.totalOutputTokens}`);

  if (summary.totalCostUsd != null) {
    lines.push("# HELP ccr_total_cost_usd Total cost in USD");
    lines.push("# TYPE ccr_total_cost_usd counter");
    lines.push(`ccr_total_cost_usd ${summary.totalCostUsd}`);
  }

  // Model stats
  lines.push("# HELP ccr_model_requests Requests per model");
  lines.push("# TYPE ccr_model_requests counter");
  for (const [model, stats] of Object.entries(summary.modelStats || {})) {
    const m = escapeLabelValue(model);
    lines.push(`ccr_model_requests{model="${m}"} ${stats.requests}`);
  }

  return lines.join("\n") + "\n";
}

function generateOpenMetrics(summary: Summary): string {
  // For simplicity, reuse Prometheus exposition format as OpenMetrics-compatible text
  return generateMetrics(summary);
}

export const prometheusExporter = {
  generateMetrics,
  generateOpenMetrics,
};

// Prometheus metrics exporter
// Exports metrics in Prometheus format for scraping

import type { MetricsSummary } from './metrics';

class PrometheusExporter {
  private namespace = 'ccr';

  // Generate Prometheus metrics format
  generateMetrics(summary: MetricsSummary): string {
    const lines: string[] = [];
    const timestamp = Date.now();

    // Helper to add metric
    const addMetric = (name: string, type: string, help: string, value: number, labels: Record<string, string> = {}) => {
      const metricName = `${this.namespace}_${name}`;
      const labelStr = Object.entries(labels)
        .map(([k, v]) => `${k}="${v}"`)
        .join(',');
      const labelPart = labelStr ? `{${labelStr}}` : '';

      lines.push(`# HELP ${metricName} ${help}`);
      lines.push(`# TYPE ${metricName} ${type}`);
      lines.push(`${metricName}${labelPart} ${value} ${timestamp}`);
      lines.push('');
    };

    // Request metrics
    addMetric('requests_per_second', 'gauge', 'Current requests per second', summary.rps);
    addMetric('requests_per_minute', 'gauge', 'Current requests per minute', summary.rpm);
    addMetric('requests_total', 'counter', 'Total number of requests', summary.totalRequests);
    addMetric('requests_peak_rps', 'gauge', 'Peak requests per second', summary.peakRps);

    // Token metrics
    addMetric('tokens_per_second', 'gauge', 'Total tokens per second', summary.tps);
    addMetric('tokens_per_second_input', 'gauge', 'Input tokens per second', summary.inputTps);
    addMetric('tokens_per_second_output', 'gauge', 'Output tokens per second', summary.outputTps);
    addMetric('tokens_total_input', 'counter', 'Total input tokens', summary.totalInputTokens);
    addMetric('tokens_total_output', 'counter', 'Total output tokens', summary.totalOutputTokens);
    addMetric('tokens_peak_tps', 'gauge', 'Peak tokens per second', summary.peakTps);
    addMetric('tokens_ratio_io', 'gauge', 'Input to output token ratio', summary.tpsRatioIo);

    // Session metrics
    addMetric('sessions_active', 'gauge', 'Number of active sessions', summary.activeSessions);

    // Error metrics
    addMetric('error_rate', 'gauge', 'Error rate percentage', summary.errorRate);
    addMetric('errors_total', 'counter', 'Total number of errors', summary.totalErrors);
    addMetric('success_rate', 'gauge', 'Success rate percentage', summary.successRate);

    // Latency metrics
    addMetric('latency_average_milliseconds', 'gauge', 'Average latency in milliseconds', summary.avgLatencyMs);

    // Cost metrics
    if (summary.totalCostUsd !== null) {
      addMetric('cost_total_usd', 'counter', 'Total cost in USD', summary.totalCostUsd);
    }

    // Per-model metrics
    for (const [modelName, stats] of Object.entries(summary.modelStats)) {
      const labels = { model: modelName };

      addMetric('model_requests_total', 'counter', 'Total requests per model', stats.requests, labels);
      addMetric('model_tokens_input', 'counter', 'Input tokens per model', stats.inputTokens, labels);
      addMetric('model_tokens_output', 'counter', 'Output tokens per model', stats.outputTokens, labels);
      addMetric('model_tokens_total', 'counter', 'Total tokens per model', stats.totalTokens, labels);
      addMetric('model_errors_total', 'counter', 'Total errors per model', stats.errors, labels);
      addMetric('model_latency_average_milliseconds', 'gauge', 'Average latency per model', stats.avgLatencyMs, labels);
      addMetric('model_cost_usd', 'counter', 'Cost per model in USD', stats.cost, labels);
    }

    // Connection metrics
    addMetric('connections_active_count', 'gauge', 'Number of active connections', summary.activeConnections.length);

    return lines.join('\n');
  }

  // Generate OpenMetrics format (newer standard)
  generateOpenMetrics(summary: MetricsSummary): string {
    const metrics = this.generateMetrics(summary);
    return metrics + '\n# EOF\n';
  }
}

// Singleton instance
export const prometheusExporter = new PrometheusExporter();

