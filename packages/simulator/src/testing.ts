/** Helpers to test code that uses Passerelle: a fast simulated engine and event waiters. */
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { Engine, type EngineOptions } from '@nativia/passerelle-core';
import { OPERATORS, type PasserelleEvent, type Transaction } from '@nativia/passerelle-core';
import { SimulatedNetwork } from './simulator.js';

export function fastEngine(extra: Partial<EngineOptions> = {}) {
  const network = new SimulatedNetwork({ confirmDelayMs: 30, slowDelayMs: 120, timeoutMs: 80, statusOutageMs: 60 });
  const engine = new Engine({
    connectors: network.connectors(OPERATORS),
    pollIntervalMs: 10,
    maxPollIntervalMs: 20,
    initiateRetryDelayMs: 5,
    ...extra,
  });
  return { engine, network };
}

export function waitForEvent(engine: Engine, id: string, timeoutMs = 2000): Promise<PasserelleEvent> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no event for ${id}`)), timeoutMs);
    const off = engine.onEvent((e) => {
      if (e.data.id === id) {
        clearTimeout(timer);
        off();
        resolve(e);
      }
    });
  });
}

export async function final(engine: Engine, tx: Transaction): Promise<Transaction> {
  if (tx.status !== 'pending') return tx;
  return (await waitForEvent(engine, tx.id)).data;
}

export async function listen(server: Server): Promise<string> {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
