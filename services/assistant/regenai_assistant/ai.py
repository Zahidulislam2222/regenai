"""Bounded provider calls. The model cannot execute support actions."""

import asyncio
import base64
import json
import logging
import sqlite3
import time
from decimal import Decimal

from .config import Settings, content
from .providers import FAILED, Call, NotServed, ProviderUnavailable, Reply, configured
from .store import BudgetExceeded, Store

logger = logging.getLogger(__name__)


class ModelRefused(ValueError):
    """The model declined the request. Chat answers with the maintained refusal; every other
    purpose fails closed as an invalid request (HTTP 400) and changes nothing."""


class AI:
    def __init__(self, settings: Settings, store: Store):
        self.settings = settings
        self.store = store
        self.prompts = content("prompts.json")

    def image(self, data_url: str) -> str:
        types = {
            "data:image/png;base64,": b"\x89PNG\r\n\x1a\n",
            "data:image/jpeg;base64,": b"\xff\xd8\xff",
            "data:image/webp;base64,": b"RIFF",
        }
        prefix = next((p for p in types if data_url.startswith(p)), None)
        if prefix is None:
            raise ValueError("Use a PNG, JPEG or WebP image")
        try:
            data = base64.b64decode(data_url[len(prefix) :], validate=True)
        except ValueError as exc:
            raise ValueError("Invalid image encoding") from exc
        if not data.startswith(types[prefix]) or len(data) > self.settings.max_image_bytes:
            raise ValueError("Invalid image or image exceeds the configured size limit")
        return data_url

    async def complete(
        self,
        scope: str,
        purpose: str,
        context: dict,
        messages: list[dict] | None = None,
        image: str | None = None,
        schema: dict | None = None,
        untrusted: dict | None = None,
    ) -> str:
        if not self.settings.ai_enabled:
            raise ProviderUnavailable(self.prompts["offline"])
        system = self.prompts[purpose] + "\nVERIFIED CONTEXT:\n" + json.dumps(context)
        conversation = [dict(message) for message in messages or []]
        # Text from users, inboxes and web pages is data. It never enters the system message:
        # it travels as a labelled user-role block just before the newest user message.
        supplied = {key: value for key, value in (untrusted or {}).items() if value is not None}
        if supplied:
            block = {
                "role": "user",
                "content": self.prompts["untrusted_heading"] + "\n" + json.dumps(supplied),
            }
            conversation.insert(max(len(conversation) - 1, 0), block)
        if image:
            self.image(image)
        estimate_messages = json.dumps(
            [{"role": "system", "content": system}, *conversation]
        ).encode()
        # Byte upper bound for text tokenization, plus a conservative vision allowance.
        if len(estimate_messages) > self.settings.max_prompt_bytes:
            raise ValueError("Context is too large for the configured AI budget")
        input_tokens = len(estimate_messages) + (self.settings.image_token_reserve if image else 0)
        reserved = (
            Decimal(input_tokens) * self.settings.input_price_per_million
            + Decimal(self.settings.max_output_tokens) * self.settings.output_price_per_million
        ) / Decimal(1000000)
        reservation = self.store.reserve(scope, reserved)
        reply: Reply | None = None
        try:
            reply = await self.ask(purpose, system, conversation, image, schema)
        finally:
            # Without a reported cost the reservation stays: the request may have been billed.
            self.store.settle(reservation, reply.cost if reply else None)
        cost = str(reply.cost) if reply.cost is not None else None
        # A refusal signal wins over any partial text: the model declined, so neither an
        # outage error nor a half-written answer is shown, and no model text is kept.
        if reply.refused:
            self.store.audit(scope, "ai_refused", {"purpose": purpose, "cost_usd": cost})
            raise ModelRefused(self.prompts["refused_request"])
        if not reply.text.strip():
            raise ProviderUnavailable("The AI provider returned no answer")
        self.store.audit(scope, "ai_response", {"purpose": purpose, "cost_usd": cost})
        return reply.text

    def record_failure(self, purpose: str, provider: str, status: int | None) -> None:
        """Tell the owner, never the visitor, and never at the cost of the answer.

        One record per kind of failure: visitors cause these, so a growing list could fill the
        owner's storage and block approvals.
        """
        key = f"provider-{provider}-{purpose}-{status or 'none'}"
        try:
            previous = self.store.get("merchant", "audit", key) or {}
            detail = {
                "purpose": purpose,
                "provider": provider,
                "status": status,
                "count": previous.get("detail", {}).get("count", 0) + 1,
            }
            entry = {"event": "ai_provider_failed", "detail": detail, "time": time.time()}
            self.store.put("merchant", "audit", key, entry)
        except (BudgetExceeded, sqlite3.Error):
            logger.warning("provider failure could not be recorded")

    async def ask(
        self,
        purpose: str,
        system: str,
        conversation: list[dict],
        image: str | None,
        schema: dict | None,
    ) -> Reply:
        """Ask the primary provider; use the next one only if this one certainly did not answer."""
        deadline = time.monotonic() + self.settings.request_timeout_seconds
        chain = configured(self.settings)
        for position, (name, provider) in enumerate(chain):
            remaining = max(deadline - time.monotonic(), 0.1)
            call = Call(purpose, system, conversation, image, schema, remaining)
            try:
                # The clients time each network step; this bounds the whole request.
                async with asyncio.timeout(remaining):
                    reply = await provider(self.settings, call)
                if not reply.refused and not reply.text.strip():
                    self.record_failure(purpose, name, 200)
                return reply
            except (ProviderUnavailable, TimeoutError) as exc:
                status = exc.status if isinstance(exc, ProviderUnavailable) else None
                self.record_failure(purpose, name, status)
                last = position == len(chain) - 1
                left = deadline - time.monotonic()
                if isinstance(exc, TimeoutError):
                    raise ProviderUnavailable(FAILED) from exc
                # Too little time left would mean paying for an answer that arrives too late.
                if (
                    last
                    or not isinstance(exc, NotServed)
                    or left < self.settings.ai_fallback_min_seconds
                ):
                    raise
        raise ProviderUnavailable(self.prompts["offline"])
