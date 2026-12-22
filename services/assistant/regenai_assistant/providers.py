"""One request to one model provider. No provider is retried here and none can run actions."""

import logging
from dataclasses import dataclass
from decimal import Decimal
from typing import Any, cast

import anthropic
import httpx
import httpx2

from .config import Settings

# ANTHROPIC_LOG=debug in the environment would otherwise write visitor messages to the log.
for name in ("anthropic", "httpx2"):
    logging.getLogger(name).setLevel(logging.WARNING)


class ProviderUnavailable(Exception):
    def __init__(self, message: str, status: int | None = None):
        super().__init__(message)
        self.status = status


class NotServed(ProviderUnavailable):
    """The provider certainly produced no answer, so another provider may be asked."""


@dataclass(frozen=True)
class Call:
    purpose: str
    system: str
    conversation: list[dict[str, Any]]
    image: str | None
    schema: dict | None
    timeout: float


@dataclass(frozen=True)
class Reply:
    text: str
    refused: bool
    cost: Decimal | None


ATTENTION = "AI access, credits or rate limit needs owner attention"
FAILED = "AI request failed; the request was not automatically retried"
CONTENT_FILTER = "content filtering policy"


# A gateway gave up waiting: the model may still have answered and been billed.
UNCERTAIN_STATUSES = {408, 504, 524}


def failure(status: int) -> ProviderUnavailable:
    if status in UNCERTAIN_STATUSES:
        return ProviderUnavailable(FAILED, status)
    return NotServed(ATTENTION if status in {401, 402, 403, 429} else FAILED, status)


def token_cost(settings: Settings, input_tokens: int, output_tokens: int) -> Decimal:
    return (
        Decimal(input_tokens) * settings.input_price_per_million
        + Decimal(output_tokens) * settings.output_price_per_million
    ) / Decimal(1000000)


def billed(cost: Decimal) -> Decimal | None:
    """A cost the ledger can trust. Zero, negative or unreadable figures keep the reservation."""
    return cost if cost.is_finite() and cost > 0 else None


async def ask_anthropic(settings: Settings, call: Call) -> Reply:
    messages = [dict(message) for message in call.conversation]
    # The Messages API needs a user turn first; trimmed history can start with an answer.
    while len(messages) > 1 and messages[0]["role"] != "user":
        messages.pop(0)
    if call.image:
        header, data = call.image.split(",", 1)
        media_type = header.removeprefix("data:").removesuffix(";base64")
        messages[-1]["content"] = [
            {
                "type": "image",
                "source": {"type": "base64", "media_type": media_type, "data": data},
            },
            {"type": "text", "text": messages[-1]["content"]},
        ]
    output: dict[str, Any] = {"effort": settings.anthropic_effort}
    if call.schema:
        output["format"] = {
            "type": "json_schema",
            "schema": anthropic.transform_schema(call.schema),
        }
    async with anthropic.AsyncAnthropic(
        api_key=settings.anthropic_api_key.get_secret_value(),
        base_url=settings.anthropic_base_url,
        timeout=httpx2.Timeout(
            call.timeout, connect=min(settings.ai_connect_timeout_seconds, call.timeout)
        ),
        max_retries=0,
        open_telemetry=False,
        http_client=anthropic.DefaultAsyncHttpxClient(trust_env=False, follow_redirects=False),
    ) as client:
        try:
            message = await client.messages.create(
                model=settings.anthropic_model,
                max_tokens=settings.max_output_tokens,
                system=call.system,
                messages=cast(Any, messages),
                thinking=cast(Any, {"type": settings.anthropic_thinking}),
                output_config=cast(Any, output),
            )
        except anthropic.APIStatusError as exc:
            # A content decision is an answer; asking another provider would work around it.
            if exc.status_code == 400 and CONTENT_FILTER in str(exc.message).lower():
                return Reply("", True, None)
            raise failure(exc.status_code) from exc
        except anthropic.APIConnectionError as exc:
            if isinstance(exc.__cause__, (httpx2.ConnectError, httpx2.ConnectTimeout)):
                raise NotServed(FAILED) from exc
            raise ProviderUnavailable(FAILED) from exc
        except (anthropic.AnthropicError, ValueError) as exc:
            raise ProviderUnavailable(FAILED) from exc
    try:
        return anthropic_reply(settings, call, message)
    except (AttributeError, TypeError, ValueError) as exc:
        # The SDK does not validate a 200 response; a malformed one may still have been billed.
        raise ProviderUnavailable(FAILED) from exc


def anthropic_reply(settings: Settings, call: Call, message: Any) -> Reply:
    usage = message.usage
    cost = token_cost(
        settings,
        usage.input_tokens
        + (usage.cache_creation_input_tokens or 0)
        + (usage.cache_read_input_tokens or 0),
        usage.output_tokens,
    )
    text = "".join(block.text for block in message.content if block.type == "text")
    # Output cut short or rejected by schema enforcement is not a usable structured answer.
    if message.stop_reason == "schema_enforcement_failed" or (
        call.schema and message.stop_reason != "end_turn"
    ):
        text = ""
    return Reply(text, message.stop_reason == "refusal", billed(cost))


async def ask_openrouter(settings: Settings, call: Call) -> Reply:
    messages: list[dict[str, Any]] = [
        {"role": "system", "content": call.system},
        *(dict(message) for message in call.conversation),
    ]
    if call.image:
        messages[-1]["content"] = [
            {"type": "text", "text": messages[-1]["content"]},
            {"type": "image_url", "image_url": {"url": call.image}},
        ]
    payload: dict[str, Any] = {
        "model": settings.ai_model,
        "messages": messages,
        "max_tokens": settings.max_output_tokens,
        "provider": {"data_collection": settings.ai_data_collection},
    }
    if call.schema:
        payload["response_format"] = {
            "type": "json_schema",
            "json_schema": {"name": call.purpose, "strict": True, "schema": call.schema},
        }
    try:
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(
                call.timeout, connect=min(settings.ai_connect_timeout_seconds, call.timeout)
            ),
            follow_redirects=False,
            trust_env=False,
        ) as client:
            response = await client.post(
                settings.ai_base_url.rstrip("/") + "/chat/completions",
                json=payload,
                headers={
                    "Authorization": "Bearer " + settings.ai_api_key.get_secret_value(),
                    "HTTP-Referer": settings.public_origin,
                    "X-Title": settings.app_name,
                },
            )
        if response.status_code != 200:
            raise failure(response.status_code)
        result = response.json()
        usage = result.get("usage", {})
        cost = None
        if usage.get("cost") is not None:
            cost = billed(Decimal(str(usage["cost"])))
        elif "prompt_tokens" in usage and "completion_tokens" in usage:
            cost = billed(token_cost(settings, usage["prompt_tokens"], usage["completion_tokens"]))
        # A reported cost is kept even when the reply holds no usable answer.
        choice = (result.get("choices") or [{}])[0]
        reply = choice.get("message") or {}
        answer = reply.get("content")
        refused = bool(reply.get("refusal")) or (choice.get("finish_reason") == "content_filter")
        return Reply(answer if isinstance(answer, str) else "", refused, cost)
    except (httpx.ConnectError, httpx.ConnectTimeout) as exc:
        raise NotServed(FAILED) from exc
    except (
        httpx.HTTPError,
        ArithmeticError,
        AttributeError,
        LookupError,
        TypeError,
        ValueError,
    ) as exc:
        raise ProviderUnavailable(FAILED) from exc


def configured(settings: Settings) -> list[tuple[str, Any]]:
    """Providers in order of use: Anthropic first, OpenRouter second."""
    chain: list[tuple[str, Any]] = []
    if settings.anthropic_api_key.get_secret_value():
        chain.append(("anthropic", ask_anthropic))
    if settings.ai_api_key.get_secret_value() or not chain:
        chain.append(("openrouter", ask_openrouter))
    return chain
