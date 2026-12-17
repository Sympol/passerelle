import { signPayload, verifySignature } from '@nativia/passerelle-core';
import { SignatureError } from './errors.js';
import type { Event } from './models.generated.js';

/**
 * Checks that a webhook comes from your Passerelle server, then reads it. Throws `SignatureError`
 * when it does not, or is too old.
 *
 * The same event can arrive more than once: handle each `event.id` once.
 *
 * @param payload The raw body, not parsed and written again
 * @param signature The `Passerelle-Signature` header
 * @param secret Your webhook secret, or both while you replace one with another
 * @param options.tolerance Accepted age in seconds, so an old webhook cannot be played again. Default 300
 */
export function parse(
  payload: string | Uint8Array,
  signature: string | null | undefined,
  secret: string | readonly string[],
  { tolerance = 300 }: { tolerance?: number } = {},
): Event {
  const secrets = [secret].flat();
  if (!secrets.length || !secrets.every(Boolean)) throw new TypeError('The webhook secret is empty: anyone could sign a webhook');
  // Frameworks that parse JSON on their own give an object here: its text is not the one that was signed.
  if (typeof payload !== 'string' && !(payload instanceof Uint8Array)) throw new TypeError('Give the raw body, not the parsed one');
  const text = typeof payload === 'string' ? payload : new TextDecoder().decode(payload);
  if (!secrets.some((s) => verifySignature(text, signature, s, tolerance))) {
    throw new SignatureError('Wrong or too old signature: check the webhook secret, that the body is the raw one, and the clock of this server');
  }
  return JSON.parse(text) as Event;
}

/** The `Passerelle-Signature` header Passerelle would send with this body. For your tests. */
export const sign = (payload: string, secret: string): string => signPayload(payload, secret);
