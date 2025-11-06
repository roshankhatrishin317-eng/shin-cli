import pRetry, { AbortError } from "p-retry";

interface RetryConfig {
  retries?: number;
  minTimeout?: number;
  maxTimeout?: number;
  factor?: number;
  onFailedAttempt?: (error: any) => void;
}

const RETRIABLE_STATUS_CODES = [408, 429, 500, 502, 503, 504];
const RETRIABLE_ERROR_CODES = [
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "ENOTFOUND",
  "ENETUNREACH",
  "EAI_AGAIN",
];

export function isRetriableError(error: any): boolean {
  if (error?.code && RETRIABLE_ERROR_CODES.includes(error.code)) {
    return true;
  }
  if (error?.statusCode && RETRIABLE_STATUS_CODES.includes(error.statusCode)) {
    return true;
  }
  if (typeof error?.message === "string" && error.message.toLowerCase().includes("rate limit")) {
    return true;
  }
  return false;
}

export async function withRetry<T>(fn: () => Promise<T>, config: RetryConfig = {}): Promise<T> {
  const { retries = 3, minTimeout = 1000, maxTimeout = 60000, factor = 2, onFailedAttempt } = config;
  return pRetry(
    async () => {
      try {
        return await fn();
      } catch (error) {
        if (!isRetriableError(error)) {
          throw new AbortError(error as any);
        }
        throw error;
      }
    },
    {
      retries,
      minTimeout,
      maxTimeout,
      factor,
      onFailedAttempt: (error) => {
        // eslint-disable-next-line no-console
        console.log(`Retry attempt ${error.attemptNumber} failed: ${error.message}`);
        if (onFailedAttempt) onFailedAttempt(error);
      },
    }
  );
}


