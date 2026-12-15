export type ApiErrorType =
  | 'invalid_request'
  | 'authentication_error'
  | 'not_found'
  | 'idempotency_conflict'
  | 'operator_not_supported'
  | 'operator_error';

/** Error returned to API clients as `{ "error": { type, message, param? } }`. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly type: ApiErrorType,
    message: string,
    readonly param?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  toJSON() {
    return { error: { type: this.type, message: this.message, ...(this.param ? { param: this.param } : {}) } };
  }
}

/** Error thrown by a connector. `retryable` errors are retried with backoff. */
export class ConnectorError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
    override readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'ConnectorError';
  }
}
