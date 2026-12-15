import type { Engine, HttpRoute } from '@nativia/passerelle-core';
import { ApiError } from '@nativia/passerelle-core';
import { SCENARIOS } from './scenarios.js';
import type { SimulatedNetwork } from './simulator.js';

export interface SimulatorRoutesOptions {
  network: SimulatedNetwork;
  engine: Engine;
  /** Recent webhook deliveries, shown by the dashboard. */
  webhookLog?: () => { deliveries: readonly unknown[]; endpoints: readonly string[] };
}

/**
 * HTTP controls of the simulator, plugged into the server with its `routes` option.
 * Development only: never mount them in production.
 *
 * The `/v1/simulator/checkout/:id/*` pair is public, because the simulated customer page
 * has no API key, like a real operator page.
 */
export function simulatorRoutes({ network, engine, webhookLog }: SimulatorRoutesOptions): HttpRoute[] {
  const decide = async (id: string, verb: 'approve' | 'decline') => {
    const tx = await engine.get(id);
    if (!tx.operator_reference || !network.resolve(tx.operator_reference, verb === 'approve' ? 'succeeded' : 'failed'))
      throw new ApiError(400, 'invalid_request', 'This transaction is not pending in the simulator, or was already resolved');
    return { status: 200, body: await engine.refresh(id) };
  };
  return [
    { method: 'GET', path: '/v1/simulator/scenarios', handle: async () => ({ status: 200, body: { object: 'list', data: SCENARIOS } }) },
    {
      method: 'GET',
      path: '/v1/simulator/webhooks',
      handle: async () => {
        const log = webhookLog?.() ?? { deliveries: [], endpoints: [] };
        return { status: 200, body: { object: 'list', data: log.deliveries, endpoints: log.endpoints } };
      },
    },
    { method: 'POST', path: '/v1/simulator/transactions/:id/approve', handle: async ({ params }) => decide(params.id!, 'approve') },
    { method: 'POST', path: '/v1/simulator/transactions/:id/decline', handle: async ({ params }) => decide(params.id!, 'decline') },
    {
      method: 'POST',
      path: '/v1/simulator/checkout/:id/approve',
      public: true,
      handle: async ({ params }) => ({ status: 200, body: { status: ((await decide(params.id!, 'approve')).body as { status: string }).status } }),
    },
    {
      method: 'POST',
      path: '/v1/simulator/checkout/:id/decline',
      public: true,
      handle: async ({ params }) => ({ status: 200, body: { status: ((await decide(params.id!, 'decline')).body as { status: string }).status } }),
    },
  ];
}
