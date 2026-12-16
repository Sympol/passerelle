from __future__ import annotations

from .models import ErrorType


class PasserelleError(Exception):
    """A call that did not go through."""

    idempotency_key: str | None
    """The key the call was sent with, on calls that create something. Calling again with it and the
    same arguments never pays twice."""

    def __init__(self, message: str, *, idempotency_key: str | None = None) -> None:
        super().__init__(message)
        self.idempotency_key = idempotency_key


class NetworkError(PasserelleError):
    """Passerelle did not answer. The payment may exist all the same: call again with the same
    `idempotency_key` and the same arguments, never with a new key.
    """


class ApiError(PasserelleError):
    """Passerelle refused the call, or something in front of it did."""

    status: int
    """The HTTP status."""
    type: ErrorType | str | None
    """None when the answer did not come from Passerelle, e.g. from a proxy."""
    param: str | None
    """The argument at fault, when there is one."""

    def __init__(
        self,
        message: str,
        *,
        status: int,
        type: ErrorType | str | None = None,
        param: str | None = None,
        idempotency_key: str | None = None,
    ) -> None:
        super().__init__(message, idempotency_key=idempotency_key)
        self.status = status
        self.type = type
        self.param = param


class SignatureError(Exception):
    """The webhook does not come from your Passerelle server, or is too old. Answer 400 and ignore it."""
