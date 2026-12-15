// Minimal webhook receiver, no dependency.
// 1. node examples/webhook-receiver.mjs
// 2. node packages/passerelle/dist/cli.js dev --forward-to http://localhost:3000/webhooks
// 3. Create a payment in the dashboard and watch this terminal.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';

const SECRET = process.env.PASSERELLE_WEBHOOK_SECRET ?? 'whsec_test_passerelle';
const seen = new Set();

function verify(body, header) {
  const parts = Object.fromEntries((header ?? '').split(',').map((kv) => kv.split('=')));
  const t = Number(parts.t);
  if (!t || !parts.v1 || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const expected = createHmac('sha256', SECRET).update(`${t}.${body}`).digest();
  const given = Buffer.from(parts.v1, 'hex');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    if (!verify(body, req.headers['passerelle-signature'])) {
      console.log('Rejected: bad signature');
      return res.writeHead(400).end();
    }
    const event = JSON.parse(body);
    if (seen.has(event.id)) {
      console.log(`Duplicate ${event.id} ignored`);
      return res.writeHead(200).end();
    }
    seen.add(event.id);
    const tx = event.data;
    console.log(`${event.type}: ${tx.amount} ${tx.currency} from ${tx.phone} (${tx.reference ?? tx.id})`);
    // Fulfil the order here.
    res.writeHead(200).end();
  });
}).listen(3000, () => console.log('Listening on http://localhost:3000/webhooks'));
