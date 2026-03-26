import type { ProviderType, ErrorCategory } from './types.js';
import { ClassifiedProviderError } from './types.js';

export function classifyHttpError(
  provider: ProviderType,
  statusCode: number,
  body: string,
): ClassifiedProviderError {
  let category: ErrorCategory;
  let retryable: boolean;

  if (statusCode === 429) {
    category = 'rate_limit';
    retryable = true;
  } else if (statusCode === 401 || statusCode === 403) {
    category = 'auth';
    retryable = false;
  } else if (statusCode === 402) {
    category = 'billing';
    retryable = false;
  } else if (statusCode === 400 || statusCode === 422) {
    category = 'format';
    retryable = false;
  } else if (statusCode === 408) {
    category = 'timeout';
    retryable = true;
  } else if (statusCode >= 500) {
    category = 'server';
    retryable = true;
  } else {
    category = 'unknown';
    retryable = false;
  }

  return new ClassifiedProviderError(
    provider,
    category,
    statusCode,
    retryable,
    new Error(`HTTP ${statusCode}: ${body}`),
  );
}

export function classifyNetworkError(
  provider: ProviderType,
  err: Error,
): ClassifiedProviderError {
  return new ClassifiedProviderError(
    provider,
    'network',
    null,
    true,
    err,
  );
}
