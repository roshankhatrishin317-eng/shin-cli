// Multi-user API key management system
// Tracks usage per API key with quotas and permissions

import { v4 as uuidv4 } from 'uuid';

export interface APIKeyConfig {
  key: string;
  name: string;
  userId?: string;
  email?: string;
  createdAt: number;
  expiresAt?: number;
  enabled: boolean;
  permissions: {
    canUseModels?: string[]; // Specific models allowed
    canExport?: boolean;
    canViewMetrics?: boolean;
    canManageAlerts?: boolean;
    isAdmin?: boolean;
  };
  quotas: {
    requestsPerDay?: number;
    tokensPerDay?: number;
    costPerDay?: number;
    concurrentRequests?: number;
  };
  metadata?: Record<string, any>;
}

export interface APIKeyUsage {
  key: string;
  requestCount: number;
  tokenCount: number;
  costAccumulated: number;
  lastUsed: number;
  firstUsed: number;
}

class APIKeyManager {
  private keys = new Map<string, APIKeyConfig>();
  private usage = new Map<string, APIKeyUsage>();

  // Generate new API key
  generateKey(config: Omit<APIKeyConfig, 'key' | 'createdAt' | 'enabled'>): APIKeyConfig {
    const key = `ccr_${uuidv4().replace(/-/g, '')}`;
    const fullConfig: APIKeyConfig = {
      key,
      createdAt: Date.now(),
      enabled: true,
      ...config,
    };

    this.keys.set(key, fullConfig);
    return fullConfig;
  }

  // Add existing key
  addKey(config: APIKeyConfig): void {
    this.keys.set(config.key, config);
  }

  // Get key config
  getKey(key: string): APIKeyConfig | undefined {
    return this.keys.get(key);
  }

  // List all keys
  listKeys(): APIKeyConfig[] {
    return Array.from(this.keys.values());
  }

  // Update key
  updateKey(key: string, updates: Partial<Omit<APIKeyConfig, 'key' | 'createdAt'>>): boolean {
    const existing = this.keys.get(key);
    if (!existing) return false;

    this.keys.set(key, { ...existing, ...updates });
    return true;
  }

  // Revoke key
  revokeKey(key: string): boolean {
    const existing = this.keys.get(key);
    if (!existing) return false;

    existing.enabled = false;
    this.keys.set(key, existing);
    return true;
  }

  // Delete key
  deleteKey(key: string): boolean {
    this.keys.delete(key);
    this.usage.delete(key);
    return true;
  }

  // Validate key
  validateKey(key: string): { valid: boolean; reason?: string; config?: APIKeyConfig } {
    const config = this.keys.get(key);

    if (!config) {
      return { valid: false, reason: 'Invalid API key' };
    }

    if (!config.enabled) {
      return { valid: false, reason: 'API key has been revoked' };
    }

    if (config.expiresAt && Date.now() > config.expiresAt) {
      return { valid: false, reason: 'API key has expired' };
    }

    return { valid: true, config };
  }

  // Check permissions
  hasPermission(key: string, permission: keyof APIKeyConfig['permissions']): boolean {
    const config = this.keys.get(key);
    if (!config) return false;

    // Admin has all permissions
    if (config.permissions.isAdmin) return true;

    return !!config.permissions[permission];
  }

  // Check model access
  canUseModel(key: string, model: string): boolean {
    const config = this.keys.get(key);
    if (!config) return false;

    // Admin or no model restrictions
    if (config.permissions.isAdmin || !config.permissions.canUseModels) return true;

    // Check if model is in allowed list
    return config.permissions.canUseModels.includes(model);
  }

  // Record usage
  recordUsage(key: string, tokens: number, cost: number): void {
    const existing = this.usage.get(key);

    if (existing) {
      existing.requestCount++;
      existing.tokenCount += tokens;
      existing.costAccumulated += cost;
      existing.lastUsed = Date.now();
    } else {
      this.usage.set(key, {
        key,
        requestCount: 1,
        tokenCount: tokens,
        costAccumulated: cost,
        lastUsed: Date.now(),
        firstUsed: Date.now(),
      });
    }
  }

  // Get usage for key
  getUsage(key: string): APIKeyUsage | undefined {
    return this.usage.get(key);
  }

  // Get all usage
  getAllUsage(): Map<string, APIKeyUsage> {
    return new Map(this.usage);
  }

  // Check quota
  checkQuota(key: string, tokens: number, cost: number): { allowed: boolean; reason?: string } {
    const config = this.keys.get(key);
    if (!config) return { allowed: false, reason: 'Invalid API key' };

    const usage = this.usage.get(key);
    if (!usage) return { allowed: true }; // First request

    // Check daily request quota
    if (config.quotas.requestsPerDay && usage.requestCount >= config.quotas.requestsPerDay) {
      return { allowed: false, reason: 'Daily request quota exceeded' };
    }

    // Check daily token quota
    if (config.quotas.tokensPerDay && usage.tokenCount + tokens > config.quotas.tokensPerDay) {
      return { allowed: false, reason: 'Daily token quota exceeded' };
    }

    // Check daily cost quota
    if (config.quotas.costPerDay && usage.costAccumulated + cost > config.quotas.costPerDay) {
      return { allowed: false, reason: 'Daily cost budget exceeded' };
    }

    return { allowed: true };
  }

  // Reset daily quotas (call this daily)
  resetDailyQuotas(): void {
    this.usage.clear();
  }

  // Get statistics
  getStatistics(): {
    totalKeys: number;
    activeKeys: number;
    expiredKeys: number;
    revokedKeys: number;
    totalRequests: number;
    totalTokens: number;
    totalCost: number;
  } {
    const now = Date.now();
    let activeKeys = 0;
    let expiredKeys = 0;
    let revokedKeys = 0;

    for (const config of this.keys.values()) {
      if (!config.enabled) {
        revokedKeys++;
      } else if (config.expiresAt && now > config.expiresAt) {
        expiredKeys++;
      } else {
        activeKeys++;
      }
    }

    let totalRequests = 0;
    let totalTokens = 0;
    let totalCost = 0;

    for (const usage of this.usage.values()) {
      totalRequests += usage.requestCount;
      totalTokens += usage.tokenCount;
      totalCost += usage.costAccumulated;
    }

    return {
      totalKeys: this.keys.size,
      activeKeys,
      expiredKeys,
      revokedKeys,
      totalRequests,
      totalTokens,
      totalCost,
    };
  }

  // Export/Import for persistence
  export(): { keys: APIKeyConfig[]; usage: APIKeyUsage[] } {
    return {
      keys: Array.from(this.keys.values()),
      usage: Array.from(this.usage.values()),
    };
  }

  import(data: { keys: APIKeyConfig[]; usage: APIKeyUsage[] }): void {
    this.keys.clear();
    this.usage.clear();

    for (const key of data.keys) {
      this.keys.set(key.key, key);
    }

    for (const usage of data.usage) {
      this.usage.set(usage.key, usage);
    }
  }
}

// Singleton instance
export const apiKeyManager = new APIKeyManager();

