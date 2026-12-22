from __future__ import annotations

import json
import re
from collections.abc import Callable, Mapping
from typing import Any
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

from ._operations import Operations
from .errors import ApiError, NetworkError
from .models import ErrorType, _enum

VERSION = "0.5.3"

Transport = Callable[[str, str, dict[str, str], bytes | None], tuple[int, bytes]]
"""Sends a request (method, URL, headers, body) and returns the status and the body, or raises."""


class _NoRedirect(HTTPRedirectHandler):
    """A redirect would send the secret key to another address, and turn a POST into a GET."""

    def redirect_request(self, *args: Any) -> None:
        return None


_opener = build_opener(_NoRedirect)


class Passerelle(Operations):
    """Calls a Passerelle server with its secret key. For your backend only, never in an app or a page.

    Every call raises `ApiError` when Passerelle refuses it, and `NetworkError` when it does not answer.

    Args:
        url: Your Passerelle server, e.g. https://pay.myshop.cm
        api_key: Its secret key
        timeout: In seconds. A payment waits for the operator's answer, which can take a while
        transport: Sends the requests in place of the standard library, e.g. in your tests
    """

    def __init__(self, url: str, api_key: str, *, timeout: float = 30, transport: Transport | None = None) -> None:
        self._url = url.rstrip("/")
        self._api_key = api_key
        self._timeout = timeout
        self._transport = transport or self._send

    def _request(
        self,
        method: str,
        path: str,
        *,
        query: Mapping[str, int] | None = None,
        body: Mapping[str, Any] | None = None,
        idempotency_key: str | None = None,
    ) -> dict[str, Any]:
        headers = {
            "Accept": "application/json",
            "Authorization": f"Bearer {self._api_key}",
            "User-Agent": f"passerelle-python/{VERSION}",
        }
        if idempotency_key is not None:
            if not re.fullmatch(r"[\x20-\x7e]{1,255}", idempotency_key):
                raise ValueError("An idempotency key is 1 to 255 characters, without accents or line breaks")
            headers["Idempotency-Key"] = idempotency_key
        data = None
        if body is not None:
            headers["Content-Type"] = "application/json"
            data = json.dumps({k: v for k, v in body.items() if v is not None}).encode()
        url = self._url + path + (f"?{urlencode(query)}" if query else "")

        try:
            status, text = self._transport(method, url, headers, data)
        except Exception as error:
            raise NetworkError(f"{method} {url}: {error}", idempotency_key=idempotency_key) from error

        try:
            answer = json.loads(text)
        except ValueError:
            answer = None
        if 200 <= status < 300 and isinstance(answer, dict):
            return answer
        refusal = answer.get("error") if isinstance(answer, dict) else None
        if not isinstance(refusal, dict):
            refusal = {}
        type = refusal.get("type")
        raise ApiError(
            refusal.get("message") or f"{method} {url}: HTTP {status}, not an answer from Passerelle",
            status=status,
            type=None if type is None else _enum(ErrorType, type),
            param=refusal.get("param"),
            idempotency_key=idempotency_key,
        )

    def _send(self, method: str, url: str, headers: dict[str, str], body: bytes | None) -> tuple[int, bytes]:
        request = Request(url, data=body, headers=headers, method=method)
        try:
            with _opener.open(request, timeout=self._timeout) as response:
                return response.status, response.read()
        except HTTPError as error:
            with error:
                return error.code, error.read()
