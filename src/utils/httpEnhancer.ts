import { httpClientManager } from "./httpClient";
import { withRetry } from "./retry";
import { providerCircuitBreaker } from "./circuitBreaker";
import { queueManager } from "./requestQueue";

function getHostFromUrl(input: any): string | null {
  try {
    const url = typeof input === "string" ? new URL(input) : new URL(input?.url || "");
    return url.host || null;
  } catch {
    return null;
  }
}

export function initHttpEnhancer() {
  // Initialize global undici agent
  // Accessing httpClientManager ensures constructor runs
  void httpClientManager;

  const originalFetch: any = (globalThis as any).fetch;
  if (typeof originalFetch !== "function") return;

  (globalThis as any).fetch = async (input: any, init?: any) => {
    const host = getHostFromUrl(input);
    // Skip local requests
    if (!host || host.startsWith("127.0.0.1") || host.startsWith("localhost")) {
      return originalFetch(input, init);
    }

    const exec = async () => originalFetch(input, init);
    return queueManager.enqueue(host, () => providerCircuitBreaker.wrapCall(host, () => withRetry(exec)));
  };
}


