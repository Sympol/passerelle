import type { Connector, ConnectorRequest, ConnectorResult } from '@nativia/passerelle-core';
import { ConnectorError, CURRENCIES } from '@nativia/passerelle-core';
import { newId } from '@nativia/passerelle-core';
import type { Currency, Operator } from '@nativia/passerelle-core';
import { FAILURE_BY_SCENARIO, scenarioFor } from './scenarios.js';

export interface SimulatorOptions {
  /** Time before a normal payment is confirmed. Default 3s. */
  confirmDelayMs?: number;
  /** Time before the `slow_success` scenario confirms. Default 20s. */
  slowDelayMs?: number;
  /** Time before the `timeout` scenario expires. Default 15s. */
  timeoutMs?: number;
  /**
   * Public URL of the dev server. When set, simulated Wave and Orange Money payments get a
   * `next_action.url` to a fake checkout page, like the real redirect flow.
   */
  publicUrl?: string;
}

const REDIRECT_OPERATORS: readonly Operator[] = ['wave', 'orange_money'];

interface SimulatedTransaction {
  scenario: string;
  createdAt: number;
  manual?: ConnectorResult['status'];
}

const NAMES: Record<Operator, string> = {
  mtn_momo: 'MTN MoMo',
  orange_money: 'Orange Money',
  wave: 'Wave',
  mpesa: 'M-Pesa',
  airtel_money: 'Airtel Money',
  moov_money: 'Moov Money',
};

const ALL_CURRENCIES: readonly Currency[] = CURRENCIES;

/** Shared state of the fake mobile money network, so the dashboard can approve manual payments. */
export class SimulatedNetwork {
  readonly transactions = new Map<string, SimulatedTransaction>();
  readonly flakyAttempts = new Map<string, number>();

  constructor(public options: SimulatorOptions = {}) {}

  /** Approves or declines a simulated transaction, as the customer would on their phone. */
  resolve(operatorReference: string, outcome: 'succeeded' | 'failed'): boolean {
    const tx = this.transactions.get(operatorReference);
    if (!tx || tx.manual) return false;
    tx.manual = outcome;
    return true;
  }

  connector(operator: Operator): SimulatorConnector {
    return new SimulatorConnector(operator, this);
  }

  connectors(operators: readonly Operator[]): SimulatorConnector[] {
    return operators.map((o) => this.connector(o));
  }
}

/** A connector that behaves like a real operator, offline, with reproducible edge cases. */
export class SimulatorConnector implements Connector {
  readonly livemode = false;
  readonly currencies = ALL_CURRENCIES;
  readonly supportsPayouts = true;
  readonly supportsRefunds = true;
  /** The simulator never charges anyone, so retrying is always safe (and the flaky scenario needs it). */
  readonly idempotentInitiate = true;
  readonly name: string;

  constructor(
    readonly operator: Operator,
    private readonly network: SimulatedNetwork,
  ) {
    this.name = `${NAMES[operator]} (simulator)`;
  }

  async initiate(request: ConnectorRequest): Promise<ConnectorResult> {
    const scenario = scenarioFor(request.phone).name;
    if (scenario === 'operator_flaky') {
      const n = (this.network.flakyAttempts.get(request.id) ?? 0) + 1;
      this.network.flakyAttempts.set(request.id, n);
      if (n <= 2) throw new ConnectorError('503 Service Unavailable (simulated)', true);
    }
    const operatorReference = newId('sim');
    this.network.transactions.set(operatorReference, { scenario, createdAt: Date.now() });
    if (scenario === 'invalid_account') return this.fail(operatorReference, scenario);
    const publicUrl = this.network.options.publicUrl;
    if (publicUrl && REDIRECT_OPERATORS.includes(this.operator))
      return { operatorReference, status: 'pending', redirectUrl: `${publicUrl.replace(/\/$/, '')}/checkout/${request.id}` };
    return { operatorReference, status: 'pending' };
  }

  async getStatus(_request: ConnectorRequest, operatorReference: string): Promise<ConnectorResult> {
    const tx = this.network.transactions.get(operatorReference);
    if (!tx) throw new ConnectorError(`Unknown transaction ${operatorReference}`, false);
    const o = this.network.options;
    const elapsed = Date.now() - tx.createdAt;
    const pending: ConnectorResult = { operatorReference, status: 'pending' };

    if (tx.manual === 'succeeded') return { operatorReference, status: 'succeeded' };
    if (tx.manual === 'failed') return this.fail(operatorReference, 'rejected_by_user');
    switch (tx.scenario) {
      case 'manual':
        return pending;
      case 'timeout':
        return elapsed >= (o.timeoutMs ?? 15_000)
          ? { operatorReference, status: 'expired', failureCode: 'timeout', failureMessage: 'The customer did not confirm in time' }
          : pending;
      case 'slow_success':
        return elapsed >= (o.slowDelayMs ?? 20_000) ? { operatorReference, status: 'succeeded' } : pending;
      default: {
        if (elapsed < (o.confirmDelayMs ?? 3_000)) return pending;
        if (FAILURE_BY_SCENARIO[tx.scenario]) return this.fail(operatorReference, tx.scenario);
        return { operatorReference, status: 'succeeded' };
      }
    }
  }

  private fail(operatorReference: string, scenario: string): ConnectorResult {
    const f = FAILURE_BY_SCENARIO[scenario]!;
    return { operatorReference, status: 'failed', failureCode: f.code, failureMessage: f.message };
  }
}
