// Export and reporting system
// Generate CSV, JSON reports from metrics data

import type { MetricsSummary, ModelStats, ConnectionInfo } from './metrics';
import type { Alert } from './alerts';

interface ReportOptions {
  includeModels?: boolean;
  includeConnections?: boolean;
  includeAlerts?: boolean;
  format?: 'json' | 'csv';
}

interface ReportData {
  generatedAt: number;
  period: string;
  summary: MetricsSummary;
  alerts?: Alert[];
}

class ExportManager {
  // Generate JSON report
  generateJSONReport(data: MetricsSummary, options: ReportOptions = {}): string {
    const report: ReportData = {
      generatedAt: Date.now(),
      period: '24h',
      summary: data,
    };

    return JSON.stringify(report, null, 2);
  }

  // Generate CSV report for summary metrics
  generateSummaryCSV(data: MetricsSummary): string {
    const headers = [
      'Metric',
      'Value',
      'Unit',
    ];

    const rows = [
      ['Requests per Second', data.rps.toString(), 'req/s'],
      ['Requests per Minute', data.rpm.toString(), 'req/min'],
      ['Tokens per Second', data.tps.toString(), 'tokens/s'],
      ['Input TPS', data.inputTps.toString(), 'tokens/s'],
      ['Output TPS', data.outputTps.toString(), 'tokens/s'],
      ['TPS Ratio I/O', data.tpsRatioIo.toString(), 'ratio'],
      ['Active Sessions', data.activeSessions.toString(), 'sessions'],
      ['Error Rate', data.errorRate.toString(), '%'],
      ['Success Rate', data.successRate.toString(), '%'],
      ['Average Latency', data.avgLatencyMs.toString(), 'ms'],
      ['Total Requests', data.totalRequests.toString(), 'requests'],
      ['Total Errors', data.totalErrors.toString(), 'errors'],
      ['Total Input Tokens', data.totalInputTokens.toString(), 'tokens'],
      ['Total Output Tokens', data.totalOutputTokens.toString(), 'tokens'],
      ['Total Cost', data.totalCostUsd?.toFixed(4) || 'N/A', 'USD'],
      ['Peak RPS', data.peakRps.toString(), 'req/s'],
      ['Peak TPS', data.peakTps.toString(), 'tokens/s'],
    ];

    return [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(',')),
    ].join('\n');
  }

  // Generate CSV report for model stats
  generateModelStatsCSV(modelStats: Record<string, ModelStats>): string {
    const headers = [
      'Model',
      'Requests',
      'Input Tokens',
      'Output Tokens',
      'Total Tokens',
      'Errors',
      'Error Rate (%)',
      'Avg Latency (ms)',
      'Cost (USD)',
      'Last Used',
    ];

    const rows = Object.entries(modelStats).map(([model, stats]) => {
      const errorRate = stats.requests > 0 ? (stats.errors / stats.requests * 100).toFixed(2) : '0.00';
      const lastUsed = new Date(stats.lastUsed).toISOString();
      
      return [
        model,
        stats.requests.toString(),
        stats.inputTokens.toString(),
        stats.outputTokens.toString(),
        stats.totalTokens.toString(),
        stats.errors.toString(),
        errorRate,
        stats.avgLatencyMs.toFixed(0),
        stats.cost.toFixed(4),
        lastUsed,
      ];
    });

    return [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(',')),
    ].join('\n');
  }

  // Generate CSV report for active connections
  generateConnectionsCSV(connections: ConnectionInfo[]): string {
    const headers = [
      'Session ID',
      'Model',
      'Duration (s)',
      'Requests',
      'Input Tokens',
      'Output Tokens',
      'Total Tokens',
      'Started At',
    ];

    const rows = connections.map(conn => {
      const duration = Math.floor((Date.now() - conn.startTime) / 1000);
      const startedAt = new Date(conn.startTime).toISOString();
      
      return [
        conn.sessionId,
        conn.model || 'Unknown',
        duration.toString(),
        conn.requestCount.toString(),
        conn.inputTokens.toString(),
        conn.outputTokens.toString(),
        (conn.inputTokens + conn.outputTokens).toString(),
        startedAt,
      ];
    });

    return [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(',')),
    ].join('\n');
  }

  // Generate CSV report for alerts
  generateAlertsCSV(alerts: Alert[]): string {
    const headers = [
      'ID',
      'Type',
      'Severity',
      'Message',
      'Timestamp',
      'Acknowledged',
    ];

    const rows = alerts.map(alert => [
      alert.id,
      alert.type,
      alert.severity,
      alert.message,
      new Date(alert.timestamp).toISOString(),
      alert.acknowledged ? 'Yes' : 'No',
    ]);

    return [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(',')),
    ].join('\n');
  }

  // Generate comprehensive CSV report
  generateFullCSVReport(
    summary: MetricsSummary,
    alerts?: Alert[]
  ): { summary: string; models: string; connections: string; alerts?: string } {
    return {
      summary: this.generateSummaryCSV(summary),
      models: this.generateModelStatsCSV(summary.modelStats),
      connections: this.generateConnectionsCSV(summary.activeConnections),
      alerts: alerts ? this.generateAlertsCSV(alerts) : undefined,
    };
  }

  // Generate time-series CSV for historical data
  generateTimeSeriesCSV(data: {
    timestamps: number[];
    rps: number[];
    tps: number[];
    inputTps: number[];
    outputTps: number[];
    errorRate: number[];
    avgLatencyMs: number[];
    activeSessions: number[];
  }): string {
    const headers = [
      'Timestamp',
      'ISO Time',
      'RPS',
      'TPS',
      'Input TPS',
      'Output TPS',
      'Error Rate (%)',
      'Avg Latency (ms)',
      'Active Sessions',
    ];

    const rows = data.timestamps.map((timestamp, i) => [
      timestamp.toString(),
      new Date(timestamp).toISOString(),
      data.rps[i].toFixed(2),
      data.tps[i].toFixed(2),
      data.inputTps[i].toFixed(2),
      data.outputTps[i].toFixed(2),
      data.errorRate[i].toFixed(2),
      data.avgLatencyMs[i].toFixed(0),
      data.activeSessions[i].toString(),
    ]);

    return [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(',')),
    ].join('\n');
  }
}

// Singleton instance
export const exportManager = new ExportManager();

