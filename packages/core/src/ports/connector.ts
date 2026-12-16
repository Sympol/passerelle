import type { Currency, FailureCode, Operator, TransactionKind, TransactionStatus } from '../domain/transaction.js';

export interface ConnectorRequest {
  /** Passerelle transaction id, usable as the operator's external id. */
  id: string;
  kind: TransactionKind;
  amount: number;
  currency: Currency;
  phone: string;
  description: string | null;
  /** Your own reference, if any. */
  reference: string | null;
  /** When Passerelle stops waiting (ISO 8601). Give it to an operator whose payment link can expire. */
  expiresAt?: string;
  /** On a refund: the operator's reference of the payment being refunded. */
  paymentOperatorReference?: string;
}

export interface ConnectorResult {
  operatorReference: string;
  status: TransactionStatus;
  failureCode?: FailureCode;
  failureMessage?: string;
  /** Set by redirect based operators (Wave, Orange Money Web Payment): where the customer confirms. */
  redirectUrl?: string;
}

/**
 * A connector translates the Open Mobile Money API to one operator's API.
 * To add an operator, implement this interface (see docs/writing-a-connector.md).
 */
export interface Connector {
  readonly operator: Operator;
  /** Human readable name, e.g. "MTN MoMo (Cameroon)". */
  readonly name: string;
  /** `false` for the simulator. */
  readonly livemode: boolean;
  readonly currencies: readonly Currency[];
  readonly supportsPayouts: boolean;
  /** `true` when `initiate` accepts `kind: 'refund'` with `paymentOperatorReference`. */
  readonly supportsRefunds?: boolean;
  /**
   * `true` only when calling `initiate` twice with the same request id cannot charge twice
   * (the operator deduplicates on our id). The engine retries a failed initiate only then.
   */
  readonly idempotentInitiate?: boolean;

  /** Starts a transaction. Usually returns `pending`: the customer confirms on their phone. */
  initiate(request: ConnectorRequest): Promise<ConnectorResult>;

  /** Asks the operator for the current status. Called with backoff until a final status. */
  getStatus(request: ConnectorRequest, operatorReference: string): Promise<ConnectorResult>;

  /**
   * Finds a transaction by our own id, when `initiate` got no answer. Returns `null` when the
   * operator has no such transaction. Without it, a lost answer is reported as `operator_error`.
   */
  findByRequestId?(request: ConnectorRequest): Promise<ConnectorResult | null>;
}
