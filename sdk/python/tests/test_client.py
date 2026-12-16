"""The client without a server: what it sends, and what it makes of the answers."""

import json
import pickle
import threading
import time
import unittest
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer

from nativia_passerelle import (
    ApiError,
    ErrorType,
    EventType,
    NetworkError,
    Operator,
    Passerelle,
    SignatureError,
    Status,
    Transaction,
    webhook,
)

PAYMENT = {
    "id": "pay_1", "object": "payment", "account_id": "acct_default", "amount": 15000, "currency": "XAF",
    "operator": "mtn_momo", "phone": "+237670000000", "status": "pending", "failure_code": None,
    "failure_message": None, "reference": "CMD-1042", "description": None, "metadata": {},
    "operator_reference": None, "payment_id": None, "amount_refunded": 0, "next_action": None,
    "livemode": False, "created_at": "2026-12-16T09:00:00.000Z", "updated_at": "2026-12-16T09:00:00.000Z",
    "expires_at": "2026-12-16T09:05:00.000Z",
}
SIGNED = "t=1734250000,v1=e26e29e73910180e91f409e3bf3fb5b34021c082d549e6a81859d11cd73eb925"


class ClientTest(unittest.TestCase):
    def client(self, status, answer):
        self.sent = []

        def transport(*request):
            self.sent.append(request)
            return status, (answer if isinstance(answer, str) else json.dumps(answer)).encode()

        return Passerelle("https://pay.myshop.cm/", "sk_test", transport=transport)

    def test_creates_a_payment(self):
        payment = self.client(201, PAYMENT).create_payment(
            amount=15000, currency="XAF", phone="+237670000000", operator=Operator.MTN_MOMO, metadata={}, idempotency_key="CMD-1042-1",
        )
        method, url, headers, body = self.sent[0]
        self.assertEqual(("POST", "https://pay.myshop.cm/v1/payments"), (method, url))
        self.assertEqual(("Bearer sk_test", "CMD-1042-1"), (headers["Authorization"], headers["Idempotency-Key"]))
        self.assertEqual({"amount": 15000, "currency": "XAF", "phone": "+237670000000", "operator": "mtn_momo", "metadata": {}}, json.loads(body))
        self.assertIs(Status.PENDING, payment.status)
        self.assertEqual(datetime(2026, 12, 16, 9, 5, tzinfo=timezone.utc), payment.expires_at)
        self.assertEqual(PAYMENT, payment.raw)

    def test_an_empty_refund_is_an_object_and_ids_are_escaped(self):
        self.client(201, PAYMENT).create_refund("pay/1?")
        self.assertEqual(("https://pay.myshop.cm/v1/payments/pay%2F1%3F/refunds", b"{}"), (self.sent[0][1], self.sent[0][3]))

    def test_keeps_values_it_does_not_know_as_text(self):
        """New operators may come without a new /v1: an older client must keep reading its webhooks."""
        payment = Transaction.from_dict({**PAYMENT, "operator": "new_money", "status": "succeeded", "new_field": 1})
        self.assertEqual(("new_money", Status.SUCCEEDED, 1), (payment.operator, payment.status, payment.raw["new_field"]))

    def test_errors_say_what_happened_and_keep_the_key(self):
        error = {"error": {"type": "invalid_request", "message": "amount must be positive", "param": "amount"}}
        with self.assertRaises(ApiError) as caught:
            self.client(400, error).create_payment(amount=0, currency="XAF", phone="+237670000000")
        e = caught.exception
        self.assertEqual((400, ErrorType.INVALID_REQUEST, "amount", "amount must be positive"), (e.status, e.type, e.param, str(e)))
        self.assertEqual(self.sent[0][2]["Idempotency-Key"], e.idempotency_key)

        for status, answer in (502, "<html>Bad gateway</html>"), (200, "not json"), (500, '{"error":"text"}'), (200, "[]"):
            with self.subTest(answer), self.assertRaises(ApiError) as caught:
                self.client(status, answer).get_payment("pay_1")
            self.assertEqual((status, None), (caught.exception.status, caught.exception.type))

    def test_a_cut_connection_keeps_the_key_to_call_again_without_paying_twice(self):
        with self.assertRaises(NetworkError) as caught:
            Passerelle("http://127.0.0.1:1", "sk_test").create_payment(amount=500, currency="XAF", phone="+237670000000")
        self.assertRegex(caught.exception.idempotency_key, "^[0-9a-f]{32}$")
        self.assertNotIn("sk_test", str(caught.exception))

    def test_refuses_a_key_that_would_add_a_header_or_is_empty(self):
        for key in "a\r\nX-Other: b", "a\n", "":
            with self.subTest(key), self.assertRaises(ValueError):
                self.client(201, PAYMENT).create_payment(amount=500, currency="XAF", phone="+237670000000", idempotency_key=key)

    def test_never_follows_a_redirect_with_the_secret_key(self):
        seen = []

        class Elsewhere(BaseHTTPRequestHandler):
            def do_GET(self):
                seen.append(self.path)
                self.send_response(302)
                self.send_header("Location", "/stolen")
                self.end_headers()

            def log_message(self, *args):
                pass

        server = HTTPServer(("127.0.0.1", 0), Elsewhere)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with self.assertRaises(ApiError) as caught:
                Passerelle(f"http://127.0.0.1:{server.server_port}", "sk_test").get_payment("pay_1")
        finally:
            server.shutdown()
            server.server_close()
        self.assertEqual((302, ["/v1/payments/pay_1"]), (caught.exception.status, seen))


class WebhookTest(unittest.TestCase):
    def test_reads_a_signed_webhook(self):
        body = json.dumps({"id": "evt_1", "object": "event", "type": "payment.succeeded", "created_at": "2026-12-16T09:00:03.000Z", "data": PAYMENT})
        for payload in body, body.encode():
            event = webhook.parse(payload, webhook.sign(payload, "new"), ["old", "new"])
            self.assertEqual(("evt_1", EventType.PAYMENT_SUCCEEDED, "CMD-1042"), (event.id, event.type, event.data.reference))
        self.assertEqual(event, pickle.loads(pickle.dumps(event)), "a task queue gets the same event")

    def test_signs_as_the_server_does(self):
        # Written by signPayload() in packages/core/src/webhooks/signature.ts.
        self.assertEqual(SIGNED, webhook.sign('{"id":"evt_1","note":"payé"}', "whsec_test", 1734250000))

    def test_refuses_other_webhooks(self):
        good = webhook.sign("{}", "whsec")
        now = int(time.time())
        cases = {
            "no header": ("{}", None),
            "malformed": ("{}", "v1=abc"),
            "changed body": ('{"a":1}', good),
            "other secret": ("{}", webhook.sign("{}", "other")),
            "too old": ("{}", webhook.sign("{}", "whsec", now - 302)),
            "changed time": ("{}", f"t={now - 10},{good.split(',')[1]}"),
        }
        for name, (body, header) in cases.items():
            with self.subTest(name), self.assertRaises(SignatureError):
                webhook.parse(body, header, "whsec")

    def test_refuses_an_empty_secret(self):
        for secret in "", [], ["whsec", ""]:
            with self.subTest(secret), self.assertRaises(ValueError):
                webhook.parse("{}", webhook.sign("{}", ""), secret)


if __name__ == "__main__":
    unittest.main()
