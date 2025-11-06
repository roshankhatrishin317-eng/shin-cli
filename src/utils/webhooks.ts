// Webhook notification system for alerts
// Supports Slack, Discord, and generic webhooks

import type { Alert } from './alerts';

export interface WebhookConfig {
  enabled: boolean;
  slack?: {
    webhookUrl: string;
    channel?: string;
    username?: string;
  };
  discord?: {
    webhookUrl: string;
    username?: string;
  };
  generic?: {
    webhookUrl: string;
    headers?: Record<string, string>;
  };
  email?: {
    enabled: boolean;
    smtpHost: string;
    smtpPort: number;
    from: string;
    to: string[];
    username?: string;
    password?: string;
  };
}

class WebhookManager {
  private config: WebhookConfig = { enabled: false };

  setConfig(config: WebhookConfig) {
    this.config = config;
  }

  getConfig(): WebhookConfig {
    return { ...this.config };
  }

  // Send alert to configured webhooks
  async sendAlert(alert: Alert): Promise<void> {
    if (!this.config.enabled) {
      return;
    }

    const promises: Promise<any>[] = [];

    // Send to Slack
    if (this.config.slack?.webhookUrl) {
      promises.push(this.sendToSlack(alert));
    }

    // Send to Discord
    if (this.config.discord?.webhookUrl) {
      promises.push(this.sendToDiscord(alert));
    }

    // Send to generic webhook
    if (this.config.generic?.webhookUrl) {
      promises.push(this.sendToGenericWebhook(alert));
    }

    await Promise.allSettled(promises);
  }

  // Send to Slack
  private async sendToSlack(alert: Alert): Promise<void> {
    if (!this.config.slack?.webhookUrl) return;

    const color = this.getSeverityColor(alert.severity);
    const emoji = this.getSeverityEmoji(alert.severity);

    const payload = {
      channel: this.config.slack.channel,
      username: this.config.slack.username || 'CCR Alerts',
      attachments: [
        {
          color,
          title: `${emoji} ${alert.type.replace(/_/g, ' ').toUpperCase()}`,
          text: alert.message,
          fields: [
            {
              title: 'Severity',
              value: alert.severity.toUpperCase(),
              short: true,
            },
            {
              title: 'Time',
              value: new Date(alert.timestamp).toISOString(),
              short: true,
            },
          ],
          footer: 'Claude Code Router',
          ts: Math.floor(alert.timestamp / 1000),
        },
      ],
    };

    try {
      const response = await fetch(this.config.slack.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        console.error('Failed to send Slack notification:', await response.text());
      }
    } catch (error) {
      console.error('Error sending Slack notification:', error);
    }
  }

  // Send to Discord
  private async sendToDiscord(alert: Alert): Promise<void> {
    if (!this.config.discord?.webhookUrl) return;

    const color = this.getDiscordColor(alert.severity);
    const emoji = this.getSeverityEmoji(alert.severity);

    const payload = {
      username: this.config.discord.username || 'CCR Alerts',
      embeds: [
        {
          title: `${emoji} ${alert.type.replace(/_/g, ' ').toUpperCase()}`,
          description: alert.message,
          color,
          fields: [
            {
              name: 'Severity',
              value: alert.severity.toUpperCase(),
              inline: true,
            },
            {
              name: 'Time',
              value: new Date(alert.timestamp).toLocaleString(),
              inline: true,
            },
          ],
          footer: {
            text: 'Claude Code Router',
          },
          timestamp: new Date(alert.timestamp).toISOString(),
        },
      ],
    };

    try {
      const response = await fetch(this.config.discord.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        console.error('Failed to send Discord notification:', await response.text());
      }
    } catch (error) {
      console.error('Error sending Discord notification:', error);
    }
  }

  // Send to generic webhook
  private async sendToGenericWebhook(alert: Alert): Promise<void> {
    if (!this.config.generic?.webhookUrl) return;

    const payload = {
      alert: {
        id: alert.id,
        type: alert.type,
        severity: alert.severity,
        message: alert.message,
        timestamp: alert.timestamp,
        metadata: alert.metadata,
      },
      service: 'claude-code-router',
    };

    try {
      const response = await fetch(this.config.generic.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...this.config.generic.headers,
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        console.error('Failed to send generic webhook:', await response.text());
      }
    } catch (error) {
      console.error('Error sending generic webhook:', error);
    }
  }

  // Test webhook configuration
  async testWebhooks(): Promise<{ slack?: boolean; discord?: boolean; generic?: boolean }> {
    const results: any = {};

    if (this.config.slack?.webhookUrl) {
      try {
        const response = await fetch(this.config.slack.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: '✅ CCR Webhook Test: Slack connection successful!',
          }),
        });
        results.slack = response.ok;
      } catch (error) {
        results.slack = false;
      }
    }

    if (this.config.discord?.webhookUrl) {
      try {
        const response = await fetch(this.config.discord.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content: '✅ CCR Webhook Test: Discord connection successful!',
          }),
        });
        results.discord = response.ok;
      } catch (error) {
        results.discord = false;
      }
    }

    if (this.config.generic?.webhookUrl) {
      try {
        const response = await fetch(this.config.generic.webhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...this.config.generic.headers,
          },
          body: JSON.stringify({
            test: true,
            message: 'CCR Webhook Test',
          }),
        });
        results.generic = response.ok;
      } catch (error) {
        results.generic = false;
      }
    }

    return results;
  }

  // Helper methods
  private getSeverityColor(severity: string): string {
    switch (severity) {
      case 'critical':
        return '#dc2626'; // red-600
      case 'error':
        return '#ea580c'; // orange-600
      case 'warning':
        return '#ca8a04'; // yellow-600
      case 'info':
      default:
        return '#2563eb'; // blue-600
    }
  }

  private getDiscordColor(severity: string): number {
    // Convert hex to decimal
    switch (severity) {
      case 'critical':
        return 14423100; // #dc2626
      case 'error':
        return 15358988; // #ea580c
      case 'warning':
        return 13272580; // #ca8a04
      case 'info':
      default:
        return 2450155; // #2563eb
    }
  }

  private getSeverityEmoji(severity: string): string {
    switch (severity) {
      case 'critical':
        return '🚨';
      case 'error':
        return '❌';
      case 'warning':
        return '⚠️';
      case 'info':
      default:
        return 'ℹ️';
    }
  }
}

// Singleton instance
export const webhookManager = new WebhookManager();

