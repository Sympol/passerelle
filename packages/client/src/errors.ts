import type { ErrorType } from './models.generated.js';

/** A call that did not go through. */
export class PasserelleError extends Error {
  override name = 'PasserelleError';
  /**
   * The key the call was sent with, on calls that create something. Calling again with it and the
   * same arguments never pays twice.
   */
  readonly idempotencyKey: string | undefined;

  constructor(message: string, options: ErrorOptions & { idempotencyKey?: string } = {}) {
    super(message, options);
    this.idempotencyKey = options.idempotencyKey;
  }
}

/**
 * Passerelle did not answer. The payment may exist all the same: call again with the same
 * `idempotencyKey` and the same arguments, never with a new key.
 */
export class NetworkError extends PasserelleError {
  override name = 'NetworkError';
}

/** Passerelle refused the call, or something in front of it did. */
export class ApiError extends PasserelleError {
  override name = 'ApiError';
  /** The HTTP status. */
  readonly status: number;
  /** `null` when the answer did not come from Passerelle, e.g. from a proxy. */
  readonly type: ErrorType | null;
  /** The argument at fault, when there is one. */
  readonly param: string | null;

  constructor(message: string, options: { status: number; type?: ErrorType; param?: string; idempotencyKey?: string }) {
    super(message, options);
    this.status = options.status;
    this.type = options.type ?? null;
    this.param = options.param ?? null;
  }
}

/** The webhook does not come from your Passerelle server, or is too old. Answer 400 and ignore it. */
export class SignatureError extends Error {
  override name = 'SignatureError';
}
