import Server from "@musistudio/llms";
import { readConfigFile, writeConfigFile, backupConfigFile } from "./utils";
import { checkForUpdates, performUpdate } from "./utils";
import { join } from "path";
import fastifyStatic from "@fastify/static";
import { readdirSync, statSync, readFileSync, writeFileSync, existsSync } from "fs";
import { homedir } from "os";
import {calculateTokenCount} from "./utils/router";
import { metricsAggregator, collectMetricsSnapshot } from "./utils/metrics";
import { responseCache } from "./utils/responseCache";
import { providerCircuitBreaker } from "./utils/circuitBreaker";
import { queueManager } from "./utils/requestQueue";
import { httpClientManager } from "./utils/httpClient";
import { metricsHistory } from "./utils/metricsHistory";
import { alertManager } from "./utils/alerts";
import { rateLimiter } from "./utils/rateLimiter";
import { exportManager } from "./utils/export";
import { webhookManager } from "./utils/webhooks";
import { prometheusExporter } from "./utils/prometheus";
import { apiKeyManager } from "./utils/apiKeyManager";

export const createServer = (config: any): Server => {
  const server = new Server(config);

  server.app.post("/v1/messages/count_tokens", async (req, reply) => {
    const {messages, tools, system} = req.body;
    const tokenCount = calculateTokenCount(messages, system, tools);
    return { "input_tokens": tokenCount }
  });

  // Add endpoint to read config.json with access control
  server.app.get("/api/config", async (req, reply) => {
    return await readConfigFile();
  });

  server.app.get("/api/transformers", async () => {
    const transformers =
      server.app._server!.transformerService.getAllTransformers();
    const transformerList = Array.from(transformers.entries()).map(
      ([name, transformer]: any) => ({
        name,
        endpoint: transformer.endPoint || null,
      })
    );
    return { transformers: transformerList };
  });

  // Add endpoint to save config.json with access control
  server.app.post("/api/config", async (req, reply) => {
    const newConfig = req.body;

    // Backup existing config file if it exists
    const backupPath = await backupConfigFile();
    if (backupPath) {
      console.log(`Backed up existing configuration file to ${backupPath}`);
    }

    await writeConfigFile(newConfig);
    return { success: true, message: "Config saved successfully" };
  });

  // Add endpoint to restart the service with access control
  server.app.post("/api/restart", async (req, reply) => {
    reply.send({ success: true, message: "Service restart initiated" });

    // Restart the service after a short delay to allow response to be sent
    setTimeout(() => {
      const { spawn } = require("child_process");
      spawn(process.execPath, [process.argv[1], "restart"], {
        detached: true,
        stdio: "ignore",
      });
    }, 1000);
  });

  // Register static file serving with caching
  server.app.register(fastifyStatic, {
    root: join(__dirname, "..", "dist"),
    prefix: "/ui/",
    maxAge: "1h",
  });

  // Redirect /ui to /ui/ for proper static file serving
  server.app.get("/ui", async (_, reply) => {
    return reply.redirect("/ui/");
  });

  // 版本检查端点
  server.app.get("/api/update/check", async (req, reply) => {
    try {
      // 获取当前版本
      const currentVersion = require("../package.json").version;
      const { hasUpdate, latestVersion, changelog } = await checkForUpdates(currentVersion);

      return {
        hasUpdate,
        latestVersion: hasUpdate ? latestVersion : undefined,
        changelog: hasUpdate ? changelog : undefined
      };
    } catch (error) {
      console.error("Failed to check for updates:", error);
      reply.status(500).send({ error: "Failed to check for updates" });
    }
  });

  // 执行更新端点
  server.app.post("/api/update/perform", async (req, reply) => {
    try {
      // 只允许完全访问权限的用户执行更新
      const accessLevel = (req as any).accessLevel || "restricted";
      if (accessLevel !== "full") {
        reply.status(403).send("Full access required to perform updates");
        return;
      }

      // 执行更新逻辑
      const result = await performUpdate();

      return result;
    } catch (error) {
      console.error("Failed to perform update:", error);
      reply.status(500).send({ error: "Failed to perform update" });
    }
  });

  // 获取日志文件列表端点
  server.app.get("/api/logs/files", async (req, reply) => {
    try {
      const logDir = join(homedir(), ".claude-code-router", "logs");
      const logFiles: Array<{ name: string; path: string; size: number; lastModified: string }> = [];

      if (existsSync(logDir)) {
        const files = readdirSync(logDir);

        for (const file of files) {
          if (file.endsWith('.log')) {
            const filePath = join(logDir, file);
            const stats = statSync(filePath);

            logFiles.push({
              name: file,
              path: filePath,
              size: stats.size,
              lastModified: stats.mtime.toISOString()
            });
          }
        }

        // 按修改时间倒序排列
        logFiles.sort((a, b) => new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime());
      }

      return logFiles;
    } catch (error) {
      console.error("Failed to get log files:", error);
      reply.status(500).send({ error: "Failed to get log files" });
    }
  });

  // 获取日志内容端点
  server.app.get("/api/logs", async (req, reply) => {
    try {
      const filePath = (req.query as any).file as string;
      let logFilePath: string;

      if (filePath) {
        // 如果指定了文件路径，使用指定的路径
        logFilePath = filePath;
      } else {
        // 如果没有指定文件路径，使用默认的日志文件路径
        logFilePath = join(homedir(), ".claude-code-router", "logs", "app.log");
      }

      if (!existsSync(logFilePath)) {
        return [];
      }

      const logContent = readFileSync(logFilePath, 'utf8');
      const logLines = logContent.split('\n').filter(line => line.trim())

      return logLines;
    } catch (error) {
      console.error("Failed to get logs:", error);
      reply.status(500).send({ error: "Failed to get logs" });
    }
  });

  // 清除日志内容端点
  server.app.delete("/api/logs", async (req, reply) => {
    try {
      const filePath = (req.query as any).file as string;
      let logFilePath: string;

      if (filePath) {
        // 如果指定了文件路径，使用指定的路径
        logFilePath = filePath;
      } else {
        // 如果没有指定文件路径，使用默认的日志文件路径
        logFilePath = join(homedir(), ".claude-code-router", "logs", "app.log");
      }

      if (existsSync(logFilePath)) {
        writeFileSync(logFilePath, '', 'utf8');
      }

      return { success: true, message: "Logs cleared successfully" };
    } catch (error) {
      console.error("Failed to clear logs:", error);
      reply.status(500).send({ error: "Failed to clear logs" });
    }
  });

  // Metrics endpoints
  server.app.get("/api/metrics/summary", async (req, reply) => {
    try {
      const summary = metricsAggregator.getSummary();
      return summary;
    } catch (error) {
      console.error("Failed to get metrics summary:", error);
      reply.status(500).send({ error: "Failed to get metrics summary" });
    }
  });

  server.app.get("/api/metrics/sse", async (req, reply) => {
    try {
      // Set SSE headers
      reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      });

      // Send initial summary
      const initialSummary = metricsAggregator.getSummary();
      reply.raw.write(`event: summary\ndata: ${JSON.stringify(initialSummary)}\n\n`);

      // Send updates every second
      const interval = setInterval(() => {
        try {
          const summary = metricsAggregator.getSummary();
          reply.raw.write(`event: summary\ndata: ${JSON.stringify(summary)}\n\n`);
          
          // Collect for history and alerts
          const snapshot = collectMetricsSnapshot(summary);
          metricsHistory.addDataPoint(snapshot);
          alertManager.checkMetrics({
            ...snapshot,
            successRate: summary.successRate,
          });
        } catch (err) {
          console.error("Error sending metrics update:", err);
          clearInterval(interval);
          reply.raw.end();
        }
      }, 1000);

      // Clean up on client disconnect
      req.raw.on('close', () => {
        clearInterval(interval);
        reply.raw.end();
      });

      req.raw.on('error', () => {
        clearInterval(interval);
        reply.raw.end();
      });
    } catch (error) {
      console.error("Failed to start metrics SSE:", error);
      reply.status(500).send({ error: "Failed to start metrics SSE" });
    }
  });

  // Historical data endpoints
  server.app.get("/api/metrics/history", async (req, reply) => {
    try {
      const minutes = parseInt((req.query as any).minutes || '10');
      const timeSeriesData = metricsHistory.getTimeSeriesData(minutes);
      return timeSeriesData;
    } catch (error) {
      console.error("Failed to get metrics history:", error);
      reply.status(500).send({ error: "Failed to get metrics history" });
    }
  });

  server.app.get("/api/metrics/trends", async (req, reply) => {
    try {
      const trends = metricsHistory.getTrends();
      return trends;
    } catch (error) {
      console.error("Failed to get trends:", error);
      reply.status(500).send({ error: "Failed to get trends" });
    }
  });

  server.app.get("/api/metrics/stats", async (req, reply) => {
    try {
      const stats = metricsHistory.getStats();
      return stats || {};
    } catch (error) {
      console.error("Failed to get stats:", error);
      reply.status(500).send({ error: "Failed to get stats" });
    }
  });

  // Alert endpoints
  server.app.get("/api/alerts", async (req, reply) => {
    try {
      const query = req.query as any;
      const alerts = alertManager.getAlerts({
        limit: query.limit ? parseInt(query.limit) : undefined,
        severity: query.severity,
        type: query.type,
        unacknowledgedOnly: query.unacknowledgedOnly === 'true',
      });
      return { alerts, counts: alertManager.getAlertCounts() };
    } catch (error) {
      console.error("Failed to get alerts:", error);
      reply.status(500).send({ error: "Failed to get alerts" });
    }
  });

  server.app.post("/api/alerts/:id/acknowledge", async (req, reply) => {
    try {
      const { id } = req.params as { id: string };
      alertManager.acknowledgeAlert(id);
      return { success: true };
    } catch (error) {
      console.error("Failed to acknowledge alert:", error);
      reply.status(500).send({ error: "Failed to acknowledge alert" });
    }
  });

  server.app.post("/api/alerts/acknowledge-all", async (req, reply) => {
    try {
      alertManager.acknowledgeAll();
      return { success: true };
    } catch (error) {
      console.error("Failed to acknowledge all alerts:", error);
      reply.status(500).send({ error: "Failed to acknowledge all alerts" });
    }
  });

  server.app.get("/api/alerts/thresholds", async (req, reply) => {
    try {
      return alertManager.getThresholds();
    } catch (error) {
      console.error("Failed to get alert thresholds:", error);
      reply.status(500).send({ error: "Failed to get alert thresholds" });
    }
  });

  server.app.post("/api/alerts/thresholds", async (req, reply) => {
    try {
      alertManager.setThresholds(req.body);
      return { success: true, thresholds: alertManager.getThresholds() };
    } catch (error) {
      console.error("Failed to set alert thresholds:", error);
      reply.status(500).send({ error: "Failed to set alert thresholds" });
    }
  });

  // Rate limiting endpoints
  server.app.get("/api/rate-limits", async (req, reply) => {
    try {
      const sessionId = (req.query as any).sessionId;
      const usage = rateLimiter.getUsage(sessionId);
      return usage;
    } catch (error) {
      console.error("Failed to get rate limits:", error);
      reply.status(500).send({ error: "Failed to get rate limits" });
    }
  });

  server.app.get("/api/rate-limits/all", async (req, reply) => {
    try {
      const allUsages = rateLimiter.getAllSessionUsages();
      return Object.fromEntries(allUsages);
    } catch (error) {
      console.error("Failed to get all rate limits:", error);
      reply.status(500).send({ error: "Failed to get all rate limits" });
    }
  });

  // Export endpoints
  server.app.get("/api/export/summary", async (req, reply) => {
    try {
      const format = (req.query as any).format || 'json';
      const summary = metricsAggregator.getSummary();

      if (format === 'csv') {
        reply.header('Content-Type', 'text/csv');
        reply.header('Content-Disposition', `attachment; filename="metrics-summary-${Date.now()}.csv"`);
        return exportManager.generateSummaryCSV(summary);
      } else {
        reply.header('Content-Type', 'application/json');
        reply.header('Content-Disposition', `attachment; filename="metrics-summary-${Date.now()}.json"`);
        return exportManager.generateJSONReport(summary);
      }
    } catch (error) {
      console.error("Failed to export summary:", error);
      reply.status(500).send({ error: "Failed to export summary" });
    }
  });

  server.app.get("/api/export/models", async (req, reply) => {
    try {
      const summary = metricsAggregator.getSummary();
      reply.header('Content-Type', 'text/csv');
      reply.header('Content-Disposition', `attachment; filename="model-stats-${Date.now()}.csv"`);
      return exportManager.generateModelStatsCSV(summary.modelStats);
    } catch (error) {
      console.error("Failed to export model stats:", error);
      reply.status(500).send({ error: "Failed to export model stats" });
    }
  });

  server.app.get("/api/export/connections", async (req, reply) => {
    try {
      const summary = metricsAggregator.getSummary();
      reply.header('Content-Type', 'text/csv');
      reply.header('Content-Disposition', `attachment; filename="connections-${Date.now()}.csv"`);
      return exportManager.generateConnectionsCSV(summary.activeConnections);
    } catch (error) {
      console.error("Failed to export connections:", error);
      reply.status(500).send({ error: "Failed to export connections" });
    }
  });

  server.app.get("/api/export/alerts", async (req, reply) => {
    try {
      const alerts = alertManager.getAlerts();
      reply.header('Content-Type', 'text/csv');
      reply.header('Content-Disposition', `attachment; filename="alerts-${Date.now()}.csv"`);
      return exportManager.generateAlertsCSV(alerts);
    } catch (error) {
      console.error("Failed to export alerts:", error);
      reply.status(500).send({ error: "Failed to export alerts" });
    }
  });

  server.app.get("/api/export/timeseries", async (req, reply) => {
    try {
      const minutes = parseInt((req.query as any).minutes || '60');
      const timeSeriesData = metricsHistory.getTimeSeriesData(minutes);
      reply.header('Content-Type', 'text/csv');
      reply.header('Content-Disposition', `attachment; filename="timeseries-${Date.now()}.csv"`);
      return exportManager.generateTimeSeriesCSV(timeSeriesData);
    } catch (error) {
      console.error("Failed to export time series:", error);
      reply.status(500).send({ error: "Failed to export time series" });
    }
  });

  server.app.get("/api/export/full", async (req, reply) => {
    try {
      const summary = metricsAggregator.getSummary();
      const alerts = alertManager.getAlerts();
      const fullReport = exportManager.generateFullCSVReport(summary, alerts);
      
      // Return as JSON with multiple CSV files
      return {
        summary: fullReport.summary,
        models: fullReport.models,
        connections: fullReport.connections,
        alerts: fullReport.alerts,
        generatedAt: Date.now(),
      };
    } catch (error) {
      console.error("Failed to export full report:", error);
      reply.status(500).send({ error: "Failed to export full report" });
    }
  });

  // Webhook endpoints
  server.app.get("/api/webhooks/config", async (req, reply) => {
    try {
      // Don't expose sensitive webhook URLs, only return enabled status
      const config = webhookManager.getConfig();
      return {
        enabled: config.enabled,
        slack: !!config.slack?.webhookUrl,
        discord: !!config.discord?.webhookUrl,
        generic: !!config.generic?.webhookUrl,
      };
    } catch (error) {
      console.error("Failed to get webhook config:", error);
      reply.status(500).send({ error: "Failed to get webhook config" });
    }
  });

  server.app.post("/api/webhooks/config", async (req, reply) => {
    try {
      webhookManager.setConfig(req.body);
      return { success: true, message: "Webhook configuration updated" };
    } catch (error) {
      console.error("Failed to set webhook config:", error);
      reply.status(500).send({ error: "Failed to set webhook config" });
    }
  });

  server.app.post("/api/webhooks/test", async (req, reply) => {
    try {
      const results = await webhookManager.testWebhooks();
      return { success: true, results };
    } catch (error) {
      console.error("Failed to test webhooks:", error);
      reply.status(500).send({ error: "Failed to test webhooks" });
    }
  });

  // Prometheus metrics endpoint
  server.app.get("/metrics", async (req, reply) => {
    try {
      const summary = metricsAggregator.getSummary();
      const metrics = prometheusExporter.generateMetrics(summary);
      reply.header('Content-Type', 'text/plain; version=0.0.4');
      return metrics;
    } catch (error) {
      console.error("Failed to generate Prometheus metrics:", error);
      reply.status(500).send({ error: "Failed to generate Prometheus metrics" });
    }
  });

  server.app.get("/metrics/openmetrics", async (req, reply) => {
    try {
      const summary = metricsAggregator.getSummary();
      const metrics = prometheusExporter.generateOpenMetrics(summary);
      reply.header('Content-Type', 'application/openmetrics-text; version=1.0.0');
      return metrics;
    } catch (error) {
      console.error("Failed to generate OpenMetrics:", error);
      reply.status(500).send({ error: "Failed to generate OpenMetrics" });
    }
  });

  // Health and readiness endpoints
  server.app.get("/health", async (req, reply) => {
    try {
      const providers = providerCircuitBreaker.getHealthStatus();
      const health = {
        status: "healthy",
        uptime: process.uptime(),
        timestamp: Date.now(),
        memory: process.memoryUsage(),
        cache: responseCache.getStats(),
        providers,
        queues: queueManager.getMetrics(),
        connections: httpClientManager.getMetrics(),
      } as any;
      const hasHealthyProvider = Object.values(providers).some((p: any) => p.state === "closed");
      return reply.status(hasHealthyProvider ? 200 : 503).send(health);
    } catch (error) {
      return reply.status(500).send({ status: "unhealthy" });
    }
  });

  server.app.get("/ready", async (_req, reply) => {
    return { ready: true, timestamp: Date.now() };
  });

  server.app.get("/alive", async (_req, reply) => {
    return { alive: true };
  });

  // API Key Management endpoints
  server.app.post("/api/keys/generate", async (req, reply) => {
    try {
      const keyConfig = apiKeyManager.generateKey(req.body);
      return { success: true, key: keyConfig };
    } catch (error) {
      console.error("Failed to generate API key:", error);
      reply.status(500).send({ error: "Failed to generate API key" });
    }
  });

  server.app.get("/api/keys", async (req, reply) => {
    try {
      const keys = apiKeyManager.listKeys().map(k => ({
        ...k,
        key: k.key.slice(0, 12) + '...' + k.key.slice(-4), // Mask key
      }));
      return { keys };
    } catch (error) {
      console.error("Failed to list API keys:", error);
      reply.status(500).send({ error: "Failed to list API keys" });
    }
  });

  server.app.get("/api/keys/:key", async (req, reply) => {
    try {
      const { key } = req.params as { key: string };
      const keyConfig = apiKeyManager.getKey(key);
      if (!keyConfig) {
        reply.status(404).send({ error: "API key not found" });
        return;
      }
      return keyConfig;
    } catch (error) {
      console.error("Failed to get API key:", error);
      reply.status(500).send({ error: "Failed to get API key" });
    }
  });

  server.app.put("/api/keys/:key", async (req, reply) => {
    try {
      const { key } = req.params as { key: string };
      const success = apiKeyManager.updateKey(key, req.body);
      if (!success) {
        reply.status(404).send({ error: "API key not found" });
        return;
      }
      return { success: true };
    } catch (error) {
      console.error("Failed to update API key:", error);
      reply.status(500).send({ error: "Failed to update API key" });
    }
  });

  server.app.delete("/api/keys/:key", async (req, reply) => {
    try {
      const { key } = req.params as { key: string };
      apiKeyManager.deleteKey(key);
      return { success: true };
    } catch (error) {
      console.error("Failed to delete API key:", error);
      reply.status(500).send({ error: "Failed to delete API key" });
    }
  });

  server.app.post("/api/keys/:key/revoke", async (req, reply) => {
    try {
      const { key } = req.params as { key: string };
      const success = apiKeyManager.revokeKey(key);
      if (!success) {
        reply.status(404).send({ error: "API key not found" });
        return;
      }
      return { success: true };
    } catch (error) {
      console.error("Failed to revoke API key:", error);
      reply.status(500).send({ error: "Failed to revoke API key" });
    }
  });

  server.app.get("/api/keys/:key/usage", async (req, reply) => {
    try {
      const { key } = req.params as { key: string };
      const usage = apiKeyManager.getUsage(key);
      return usage || { requestCount: 0, tokenCount: 0, costAccumulated: 0 };
    } catch (error) {
      console.error("Failed to get API key usage:", error);
      reply.status(500).send({ error: "Failed to get API key usage" });
    }
  });

  server.app.get("/api/keys/stats/summary", async (req, reply) => {
    try {
      const stats = apiKeyManager.getStatistics();
      return stats;
    } catch (error) {
      console.error("Failed to get API key statistics:", error);
      reply.status(500).send({ error: "Failed to get API key statistics" });
    }
  });

  return server;
};
