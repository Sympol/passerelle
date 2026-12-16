"""Reads the webhooks Passerelle sends you."""

from __future__ import annotations

import hashlib
import hmac
import json
import re
import time
from collections.abc import Sequence

from .errors import SignatureError
from .models import Event


def parse(payload: bytes | str, signature: str | None, secret: str | Sequence[str], *, tolerance: int = 300) -> Event:
    """Checks that a webhook comes from your Passerelle server, then reads it.

    The same event can arrive more than once: handle each `event.id` once.

    Args:
        payload: The raw body, not decoded and encoded again
        signature: The `Passerelle-Signature` header
        secret: Your webhook secret, or both while you replace one with another
        tolerance: Accepted age in seconds, so an old webhook cannot be played again

    Raises:
        SignatureError: It does not come from your server, or is too old
    """
    secrets = [secret] if isinstance(secret, str) else list(secret)
    if not secrets or not all(secrets):
        raise ValueError("The webhook secret is empty: anyone could sign a webhook")
    sent_at = re.search(r"(?:^|,)\s*t=([0-9]{1,12})(?:,|$)", signature or "")
    given = re.findall(r"(?:^|,)\s*v1=([0-9a-f]{64})", signature or "")
    if not sent_at or not given:
        raise SignatureError("Missing or malformed Passerelle-Signature header")
    if abs(time.time() - int(sent_at[1])) > tolerance:
        raise SignatureError("This webhook is too old, or the clock of this server is wrong")
    for s in secrets:
        expected = _hmac(payload, s, sent_at[1])
        if any(hmac.compare_digest(expected, v1) for v1 in given):
            return Event.from_dict(json.loads(payload))
    raise SignatureError("Wrong signature: check the webhook secret, and that the body is the raw one")


def sign(payload: bytes | str, secret: str, at: int | None = None) -> str:
    """The `Passerelle-Signature` header Passerelle would send with this body. For your tests."""
    sent_at = str(int(time.time()) if at is None else at)
    return f"t={sent_at},v1={_hmac(payload, secret, sent_at)}"


def _hmac(payload: bytes | str, secret: str, sent_at: str) -> str:
    body = payload.encode() if isinstance(payload, str) else payload
    return hmac.new(secret.encode(), f"{sent_at}.".encode() + body, hashlib.sha256).hexdigest()
