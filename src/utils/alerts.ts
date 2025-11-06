// Alert system for monitoring thresholds and anomalies
// Notifies when metrics exceed configured thresholds

export enum AlertSeverity {
  INFO = 'info',
  WARNING = 'warning',
  ERROR = 'error',
  CRITICAL = 'critical',
}

export enum AlertType {
  HIGH_ERROR_RATE = 'high_error_rate',
  HIGH_LATENCY = 'high_latency',
  HIGH_COST = 'high_cost',
  QUOTA_EXCEEDED = 'quota_exceeded',
  RATE_LIMIT_HIT = 'rate_limit_hit',
  MODEL_FAILURE = 'model_failure',
  HIGH_TRAFFIC = 'high_traffic',
  LOW_SUCCESS_RATE = 'low_success_rate',
}

export interface Alert {
  id: string;
  type: AlertType;
  severity: AlertSeverity;
  message: string;
  timestamp: number;
  metadata?: Record<string, any>;
  acknowledged: boolean;
}

export interface AlertThresholds {
  errorRate?: number; // percentage
  avgLatency?: number; // milliseconds
  costPerHour?: number; // USD
  rps?: number; // requests per second
  tps?: number; // tokens per second
  successRate?: number; // percentage (minimum)
}

class AlertManager {
  private alerts: Alert[] = [];
  private thresholds: AlertThresholds = {
    errorRate: 10, // 10%
    avgLatency: 5000, // 5 seconds
    costPerHour: 10, // $10/hour
    rps: 100,
    tps: 10000,
    successRate: 95, // 95%
  };
  private maxAlerts = 1000;
  private alertCooldowns = new Map<string, number>(); // Prevent alert spam
  private cooldownPeriod = 5 * 60 * 1000; // 5 minutes

  // Callbacks for external notification systems
  private callbacks: Array<(alert: Alert) => void> = [];

  setThresholds(thresholds: Partial<AlertThresholds>) {
    this.thresholds = { ...this.thresholds, ...thresholds };
  }

  getThresholds(): AlertThresholds {
    return { ...this.thresholds };
  }

  // Register callback for new alerts
  onAlert(callback: (alert: Alert) => void) {
    this.callbacks.push(callback);
  }

  // Check metrics and generate alerts
  checkMetrics(metrics: {
    errorRate: number;
    avgLatencyMs: number;
    rps: number;
    tps: number;
    successRate: number;
    costPerHour?: number;
  }) {
    // High error rate
    if (this.thresholds.errorRate && metrics.errorRate > this.thresholds.errorRate) {
      this.createAlert({
        type: AlertType.HIGH_ERROR_RATE,
        severity: metrics.errorRate > 20 ? AlertSeverity.CRITICAL : AlertSeverity.WARNING,
        message: `Error rate (${metrics.errorRate.toFixed(1)}%) exceeds threshold (${this.thresholds.errorRate}%)`,
        metadata: { errorRate: metrics.errorRate, threshold: this.thresholds.errorRate },
      });
    }

    // High latency
    if (this.thresholds.avgLatency && metrics.avgLatencyMs > this.thresholds.avgLatency) {
      this.createAlert({
        type: AlertType.HIGH_LATENCY,
        severity: metrics.avgLatencyMs > this.thresholds.avgLatency * 2 ? AlertSeverity.ERROR : AlertSeverity.WARNING,
        message: `Average latency (${metrics.avgLatencyMs}ms) exceeds threshold (${this.thresholds.avgLatency}ms)`,
        metadata: { latency: metrics.avgLatencyMs, threshold: this.thresholds.avgLatency },
      });
    }

    // High cost
    if (this.thresholds.costPerHour && metrics.costPerHour && metrics.costPerHour > this.thresholds.costPerHour) {
      this.createAlert({
        type: AlertType.HIGH_COST,
        severity: AlertSeverity.ERROR,
        message: `Cost per hour ($${metrics.costPerHour.toFixed(2)}) exceeds budget ($${this.thresholds.costPerHour})`,
        metadata: { costPerHour: metrics.costPerHour, threshold: this.thresholds.costPerHour },
      });
    }

    // High traffic
    if (this.thresholds.rps && metrics.rps > this.thresholds.rps) {
      this.createAlert({
        type: AlertType.HIGH_TRAFFIC,
        severity: AlertSeverity.INFO,
        message: `High traffic detected: ${metrics.rps.toFixed(1)} RPS (threshold: ${this.thresholds.rps})`,
        metadata: { rps: metrics.rps, threshold: this.thresholds.rps },
      });
    }

    // Low success rate
    if (this.thresholds.successRate && metrics.successRate < this.thresholds.successRate) {
      this.createAlert({
        type: AlertType.LOW_SUCCESS_RATE,
        severity: metrics.successRate < 90 ? AlertSeverity.CRITICAL : AlertSeverity.WARNING,
        message: `Success rate (${metrics.successRate.toFixed(1)}%) below threshold (${this.thresholds.successRate}%)`,
        metadata: { successRate: metrics.successRate, threshold: this.thresholds.successRate },
      });
    }
  }

  // Create a new alert
  createAlert(alertData: Omit<Alert, 'id' | 'timestamp' | 'acknowledged'>) {
    // Check cooldown to prevent spam
    const cooldownKey = `${alertData.type}_${alertData.severity}`;
    const lastAlert = this.alertCooldowns.get(cooldownKey);
    
    if (lastAlert && Date.now() - lastAlert < this.cooldownPeriod) {
      return; // Skip this alert (in cooldown)
    }

    const alert: Alert = {
      id: `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      timestamp: Date.now(),
      acknowledged: false,
      ...alertData,
    };

    this.alerts.unshift(alert);

    // Cleanup old alerts
    if (this.alerts.length > this.maxAlerts) {
      this.alerts = this.alerts.slice(0, this.maxAlerts);
    }

    // Update cooldown
    this.alertCooldowns.set(cooldownKey, Date.now());

    // Trigger callbacks
    for (const callback of this.callbacks) {
      try {
        callback(alert);
      } catch (error) {
        console.error('Alert callback error:', error);
      }
    }
  }

  // Get all alerts
  getAlerts(options?: {
    limit?: number;
    severity?: AlertSeverity;
    type?: AlertType;
    unacknowledgedOnly?: boolean;
  }): Alert[] {
    let filtered = this.alerts;

    if (options?.severity) {
      filtered = filtered.filter(a => a.severity === options.severity);
    }

    if (options?.type) {
      filtered = filtered.filter(a => a.type === options.type);
    }

    if (options?.unacknowledgedOnly) {
      filtered = filtered.filter(a => !a.acknowledged);
    }

    if (options?.limit) {
      filtered = filtered.slice(0, options.limit);
    }

    return filtered;
  }

  // Acknowledge an alert
  acknowledgeAlert(alertId: string) {
    const alert = this.alerts.find(a => a.id === alertId);
    if (alert) {
      alert.acknowledged = true;
    }
  }

  // Acknowledge all alerts
  acknowledgeAll() {
    for (const alert of this.alerts) {
      alert.acknowledged = true;
    }
  }

  // Clear acknowledged alerts
  clearAcknowledged() {
    this.alerts = this.alerts.filter(a => !a.acknowledged);
  }

  // Clear all alerts
  clearAll() {
    this.alerts = [];
    this.alertCooldowns.clear();
  }

  // Get alert counts by severity
  getAlertCounts(): Record<AlertSeverity, number> {
    const counts: Record<AlertSeverity, number> = {
      [AlertSeverity.INFO]: 0,
      [AlertSeverity.WARNING]: 0,
      [AlertSeverity.ERROR]: 0,
      [AlertSeverity.CRITICAL]: 0,
    };

    for (const alert of this.alerts) {
      if (!alert.acknowledged) {
        counts[alert.severity]++;
      }
    }

    return counts;
  }

  // Get unacknowledged count
  getUnacknowledgedCount(): number {
    return this.alerts.filter(a => !a.acknowledged).length;
  }
}

// Singleton instance
export const alertManager = new AlertManager();

