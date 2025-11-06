import PQueue from "p-queue";

interface QueueMetrics {
  size: number;
  pending: number;
  concurrency: number;
}

class ProviderQueueManager {
  private queues: Map<string, PQueue> = new Map();
  private defaultConcurrency = 50;

  getQueue(providerName: string, concurrency?: number): PQueue {
    if (!this.queues.has(providerName)) {
      const queue = new PQueue({
        concurrency: concurrency || this.defaultConcurrency,
        timeout: 300000,
        throwOnTimeout: false,
      });
      this.queues.set(providerName, queue);
    }
    return this.queues.get(providerName)!;
  }

  async enqueue<T>(providerName: string, fn: () => Promise<T>, priority?: number): Promise<T> {
    const queue = this.getQueue(providerName);
    return queue.add(fn, { priority: priority || 0 });
  }

  getMetrics(): Record<string, QueueMetrics> {
    const metrics: Record<string, QueueMetrics> = {};
    for (const [name, queue] of this.queues) {
      metrics[name] = {
        size: queue.size,
        pending: queue.pending,
        concurrency: queue.concurrency,
      };
    }
    return metrics;
  }

  setConcurrency(providerName: string, concurrency: number): void {
    const queue = this.getQueue(providerName);
    queue.concurrency = concurrency;
  }
}

export const queueManager = new ProviderQueueManager();


