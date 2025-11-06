# 🚀 Quick Reference Guide

## CLI Commands

```bash
# Start the proxy
ccr start

# Stop the proxy
ccr stop

# Open main UI dashboard
ccr ui

# Open metrics dashboard (Level 1+)
ccr us

# Check status
ccr status
```

---

## API Endpoints

### Metrics
```bash
# Get current metrics summary
GET /api/metrics/summary

# SSE stream (real-time updates)
GET /api/metrics/sse?apiKey=<your-key>

# Historical data (Level 2)
GET /api/metrics/history?minutes=60

# Trend analysis (Level 2)
GET /api/metrics/trends

# Statistics (Level 2)
GET /api/metrics/stats
```

### Alerts (Level 2)
```bash
# Get all alerts
GET /api/alerts

# Acknowledge alert
POST /api/alerts/:id/acknowledge

# Acknowledge all alerts
POST /api/alerts/acknowledge-all

# Get thresholds
GET /api/alerts/thresholds

# Set thresholds
POST /api/alerts/thresholds
```

### Rate Limits (Level 2)
```bash
# Get session usage
GET /api/rate-limits?sessionId=<session-id>

# Get all session usages
GET /api/rate-limits/all
```

### Export (Level 2)
```bash
# Export summary
GET /api/export/summary?format=csv|json

# Export model stats
GET /api/export/models

# Export connections
GET /api/export/connections

# Export alerts
GET /api/export/alerts

# Export time series
GET /api/export/timeseries?minutes=60

# Full export
GET /api/export/full
```

### Webhooks (Level 2)
```bash
# Get webhook config
GET /api/webhooks/config

# Set webhook config
POST /api/webhooks/config

# Test webhooks
POST /api/webhooks/test
```

### API Keys (Level 3)
```bash
# Generate key
POST /api/keys/generate

# List keys
GET /api/keys

# Get key details
GET /api/keys/:key

# Update key
PUT /api/keys/:key

# Delete key
DELETE /api/keys/:key

# Revoke key
POST /api/keys/:key/revoke

# Get key usage
GET /api/keys/:key/usage

# Get statistics
GET /api/keys/stats/summary
```

### Prometheus (Level 3)
```bash
# Prometheus format
GET /metrics

# OpenMetrics format
GET /metrics/openmetrics
```

---

## Configuration Examples

### Generate API Key
```bash
curl -X POST http://localhost:5006/api/keys/generate \
  -H "Authorization: Bearer <admin-key>" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Production Key",
    "email": "user@example.com",
    "permissions": {
      "canUseModels": ["claude-3-5-sonnet-20241022"],
      "canViewMetrics": true,
      "canExport": true
    },
    "quotas": {
      "requestsPerDay": 10000,
      "tokensPerDay": 5000000,
      "costPerDay": 100.00,
      "concurrentRequests": 10
    }
  }'
```

### Configure Alert Thresholds
```bash
curl -X POST http://localhost:5006/api/alerts/thresholds \
  -H "Authorization: Bearer <admin-key>" \
  -H "Content-Type: application/json" \
  -d '{
    "errorRate": 5,
    "avgLatency": 2000,
    "successRate": 95,
    "rps": 100,
    "tps": 5000
  }'
```

### Configure Webhooks
```bash
curl -X POST http://localhost:5006/api/webhooks/config \
  -H "Authorization: Bearer <admin-key>" \
  -H "Content-Type: application/json" \
  -d '{
    "enabled": true,
    "slack": {
      "webhookUrl": "https://hooks.slack.com/services/YOUR/WEBHOOK/URL",
      "channel": "#alerts"
    },
    "discord": {
      "webhookUrl": "https://discord.com/api/webhooks/YOUR/WEBHOOK/URL"
    }
  }'
```

### Prometheus Configuration
```yaml
# prometheus.yml
scrape_configs:
  - job_name: 'ccr'
    scrape_interval: 10s
    static_configs:
      - targets: ['localhost:5006']
    metrics_path: '/metrics'
    bearer_token: '<your-api-key>'
```

---

## Common Prometheus Queries

```promql
# Request rate (5-minute average)
rate(ccr_requests_total[5m])

# Token throughput
rate(ccr_tokens_total_input[5m]) + rate(ccr_tokens_total_output[5m])

# Error percentage
ccr_error_rate

# Average latency
ccr_latency_average_milliseconds

# Cost per hour
increase(ccr_cost_total_usd[1h])

# Cost per day
increase(ccr_cost_total_usd[1d])

# Top 5 models by requests
topk(5, sum by (model) (ccr_model_requests_total))

# Top 5 models by cost
topk(5, sum by (model) (ccr_model_cost_usd))

# Success rate
ccr_success_rate
```

---

## Metric Types

### Real-time Metrics
- `rps` - Requests per second
- `rpm` - Requests per minute
- `tps` - Tokens per second (total)
- `inputTps` - Input tokens per second
- `outputTps` - Output tokens per second
- `tpsRatioIo` - Input to output TPS ratio
- `activeSessions` - Active sessions count
- `errorRate` - Error percentage
- `successRate` - Success percentage
- `avgLatencyMs` - Average latency in milliseconds

### Cumulative Metrics
- `totalRequests` - All-time request count
- `totalInputTokens` - All-time input tokens
- `totalOutputTokens` - All-time output tokens
- `totalErrors` - All-time error count
- `totalCostUsd` - All-time cost (if configured)
- `peakRps` - Peak requests per second
- `peakTps` - Peak tokens per second

### Per-Model Metrics
- `requests` - Request count for model
- `inputTokens` - Input tokens for model
- `outputTokens` - Output tokens for model
- `totalTokens` - Total tokens for model
- `errors` - Error count for model
- `avgLatencyMs` - Average latency for model
- `cost` - Cost for model
- `lastUsed` - Last usage timestamp

---

## Alert Types

- `HIGH_ERROR_RATE` - Error rate exceeds threshold
- `HIGH_LATENCY` - Latency exceeds threshold
- `HIGH_COST` - Cost exceeds threshold
- `QUOTA_EXCEEDED` - User quota exceeded
- `RATE_LIMIT_HIT` - Rate limit reached
- `MODEL_FAILURE` - Model-specific failure
- `HIGH_TRAFFIC` - Traffic exceeds threshold
- `LOW_SUCCESS_RATE` - Success rate below threshold
- `CUSTOM` - Custom alert type

## Alert Severities

- `info` - Informational
- `warning` - Warning level
- `error` - Error level
- `critical` - Critical level

---

## Permission Types

- `canUseModels` - Array of allowed models
- `canExport` - Export data permissions
- `canViewMetrics` - View metrics permissions
- `canManageAlerts` - Manage alerts permissions
- `isAdmin` - Admin permissions (all access)

---

## Quota Types

- `requestsPerMinute` - Max requests per minute
- `requestsPerHour` - Max requests per hour
- `requestsPerDay` - Max requests per day
- `tokensPerMinute` - Max tokens per minute
- `tokensPerHour` - Max tokens per hour
- `tokensPerDay` - Max tokens per day
- `costPerDay` - Max cost per day (USD)
- `concurrentRequests` - Max concurrent requests

---

## Export Formats

### CSV Exports
- Summary metrics
- Model statistics
- Active connections
- Alert history
- Time-series data

### JSON Exports
- Full metrics summary
- Structured data
- Nested objects preserved

---

## Default Values

### Alert Thresholds
- `errorRate`: 5%
- `avgLatency`: 2000ms
- `costPerHour`: $10
- `rps`: 100
- `tps`: 5000
- `successRate`: 95%

### Rate Limiting
- Cooldown period: 5 minutes
- Max sessions: 1000 (LRU cache)
- Session TTL: 24 hours

### Historical Data
- Max snapshots: 1000 (~16 minutes)
- Minute aggregates: 1440 (24 hours)
- Cleanup interval: 1 hour

---

## Troubleshooting

### Metrics not updating
```bash
# Check SSE connection
curl http://localhost:5006/api/metrics/sse?apiKey=<your-key>

# Check metrics summary
curl http://localhost:5006/api/metrics/summary \
  -H "Authorization: Bearer <your-key>"
```

### Prometheus scraping fails
```bash
# Verify metrics endpoint
curl http://localhost:5006/metrics \
  -H "Authorization: Bearer <your-key>"

# Check Prometheus config
cat prometheus.yml

# Check Prometheus logs
tail -f /path/to/prometheus.log
```

### Webhooks not delivering
```bash
# Test webhook configuration
curl -X POST http://localhost:5006/api/webhooks/test \
  -H "Authorization: Bearer <admin-key>"

# Check webhook config
curl http://localhost:5006/api/webhooks/config \
  -H "Authorization: Bearer <admin-key>"
```

### API key validation fails
```bash
# Check key details
curl http://localhost:5006/api/keys/<your-key> \
  -H "Authorization: Bearer <admin-key>"

# Check key usage
curl http://localhost:5006/api/keys/<your-key>/usage \
  -H "Authorization: Bearer <admin-key>"
```

---

## Best Practices

### API Keys
1. Create separate keys per service/application
2. Set expiration dates for temporary access
3. Use model restrictions to control costs
4. Monitor usage regularly
5. Rotate keys periodically
6. Revoke compromised keys immediately

### Alerting
1. Start with default thresholds
2. Adjust based on your workload
3. Acknowledge alerts promptly
4. Use webhooks for critical alerts
5. Review alert history regularly

### Cost Management
1. Set daily cost budgets per key
2. Monitor costs via Prometheus
3. Use model restrictions strategically
4. Review cost reports weekly
5. Set up cost alert thresholds

### Monitoring
1. Set up Grafana dashboards
2. Configure Prometheus alerts
3. Monitor all severity levels
4. Track trends over time
5. Export data for analysis

---

## URLs

- Main UI: `http://localhost:5006/ui/`
- Metrics Dashboard: `http://localhost:5006/ui/?view=metrics`
- API Base: `http://localhost:5006/api/`
- Prometheus: `http://localhost:5006/metrics`
- OpenMetrics: `http://localhost:5006/metrics/openmetrics`

---

## Support

- Documentation: Check `LEVEL3_FEATURES.md` and `ENTERPRISE_FEATURES_COMPLETE.md`
- Examples: See configuration examples above
- Troubleshooting: See troubleshooting section above

---

**Quick Tip**: Use `ccr us` to quickly open the metrics dashboard! 🚀

