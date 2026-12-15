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
  /**
   * @param retryable Calling again is safe and may work.
   * @param maybeReceived The operator may have received the request even though we got no answer
   *   (timeout, connection reset after sending). The engine then keeps the transaction and asks
   *   the operator what happened, instead of reporting a failure that may be false.
   */
  constructor(
    message: string,
    readonly retryable: boolean,
    override readonly cause?: unknown,
    readonly maybeReceived = false,
  ) {
    super(message);
    this.name = 'ConnectorError';
  }
}
