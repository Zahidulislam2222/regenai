"""Anthropic answers first; OpenRouter is asked only when Anthropic certainly did not answer."""

import asyncio
import base64
import json
import logging
import time
from decimal import Decimal

import httpx
import httpx2
import pytest
from evaluation import require
from fastapi.testclient import TestClient
from pydantic import SecretStr, ValidationError

from regenai_assistant.config import Settings, content

ANSWER = "Orders ship from our own store."
SECOND = "Answer from the second provider."
MODEL_KEY = "offline-primary-" * 2
PNG = "data:image/png;base64," + base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"0" * 64).decode()


def message(text: str = ANSWER, stop: str = "end_turn") -> dict:
    return {
        "id": "msg_offline",
        "type": "message",
        "role": "assistant",
        "model": "claude-sonnet-5-5",
        "content": [{"type": "text", "text": text}] if text else [],
        "stop_reason": stop,
        "stop_sequence": None,
        "usage": {"input_tokens": 1000, "output_tokens": 100},
    }


class Providers:
    """Both providers scripted at the network edge, so the real client code runs."""

    def __init__(self) -> None:
        self.primary: list[dict] = []
        self.headers: list[httpx2.Headers] = []
        self.second: list[dict] = []
        self.reply: dict | list | bytes | Exception = message()
        self.second_body: dict | None = None
        self.timeouts: list[dict] = []
        self.status = 200
        self.second_status = 200


@pytest.fixture
def providers(session: TestClient, monkeypatch: pytest.MonkeyPatch) -> Providers:
    state = Providers()

    async def primary(_: httpx2.AsyncHTTPTransport, request: httpx2.Request) -> httpx2.Response:
        require(str(request.url) == "https://api.anthropic.com/v1/messages", str(request.url))
        state.primary.append(json.loads(request.content))
        state.headers.append(request.headers)
        state.timeouts.append(request.extensions["timeout"])
        if isinstance(state.reply, Exception):
            raise state.reply
        if isinstance(state.reply, bytes):
            return httpx2.Response(state.status, content=state.reply, request=request)
        return httpx2.Response(state.status, json=state.reply, request=request)

    async def second(_: httpx.AsyncClient, url: str, **kwargs) -> httpx.Response:
        state.second.append(kwargs["json"])
        choice = {"message": {"content": SECOND}, "finish_reason": "stop"}
        return httpx.Response(
            state.second_status,
            json=state.second_body or {"choices": [choice], "usage": {"cost": 0.003}},
            request=httpx.Request("POST", url),
        )

    monkeypatch.setattr(httpx2.AsyncHTTPTransport, "handle_async_request", primary)
    monkeypatch.setattr(httpx.AsyncClient, "post", second)
    settings = session.app.state.ai.settings
    settings.ai_enabled = True
    settings.anthropic_api_key = SecretStr(MODEL_KEY)
    settings.ai_api_key = SecretStr("offline-second-" * 2)
    settings.ai_model = "offline/scripted-model"
    return state


def chat(session: TestClient, **extra) -> httpx.Response:
    return session.post("/assistant/api/chat", json={"message": "Where do you ship?", **extra})


def spent(session: TestClient) -> Decimal:
    return Decimal(session.app.state.store.budget()["total"])


def spend_rows(session: TestClient) -> list[str]:
    with session.app.state.store.db() as db:
        return [row["state"] for row in db.execute("SELECT state FROM spend")]


def failures(session: TestClient) -> list[dict]:
    visible = session.get("/assistant/api/workspace").json()["audit"]
    require(
        "ai_provider_failed" not in json.dumps(visible), "Visitors must not see provider errors"
    )
    audit = session.app.state.store.list("merchant", "audit")
    return [entry for entry in audit if "ai_provider_failed" in json.dumps(entry)]


def test_primary_answers_and_is_charged_by_its_reported_tokens(session, providers) -> None:
    response = chat(session)
    require(response.json()["answer"] == ANSWER, response.text)
    require(len(providers.primary) == 1 and not providers.second)
    # 1,000 input tokens at $2 and 100 output tokens at $10 per million.
    require(spent(session) == Decimal("0.003"), str(spent(session)))
    require(spend_rows(session) == ["settled"])


def test_primary_request_shape(session, providers) -> None:
    session.put("/assistant/api/memory", json={"text": "Reply briefly"})
    chat(session, image=PNG)
    sent, headers = providers.primary[0], providers.headers[0]
    require(sent["model"] == "claude-sonnet-5-5" and sent["max_tokens"] == 700)
    require(sent["thinking"] == {"type": "between_tools"})
    require(sent["output_config"] == {"effort": "low"}, str(sent["output_config"]))
    require("VERIFIED CONTEXT" in sent["system"] and "Reply briefly" not in sent["system"])
    require([m["role"] for m in sent["messages"]] == ["user", "user"])
    require("Reply briefly" in sent["messages"][0]["content"])
    image, text = sent["messages"][-1]["content"]
    require(image["source"]["media_type"] == "image/png")
    require(base64.b64decode(image["source"]["data"]).startswith(b"\x89PNG"))
    require(text["text"] == "Where do you ship?")
    require(headers["authorization"] == "Bearer " + MODEL_KEY)
    require("temperature" not in sent)


@pytest.mark.parametrize("status", [400, 401, 429, 500, 529])
def test_rejected_primary_falls_back_once_on_one_reservation(session, providers, status) -> None:
    providers.status, providers.reply = status, {"type": "error", "error": {"type": "x"}}
    response = chat(session)
    require(response.json()["answer"] == SECOND, response.text)
    require(len(providers.primary) == 1 and len(providers.second) == 1)
    require(spend_rows(session) == ["settled"] and spent(session) == Decimal("0.003"))
    recorded = json.dumps(failures(session))
    require('"provider": "anthropic"' in recorded and str(status) in recorded, recorded)
    require(MODEL_KEY not in recorded and "Where do you ship" not in recorded)
    with session.app.state.store.db() as db:
        require(db.execute("SELECT SUM(turns) FROM sessions").fetchone()[0] == 1)


@pytest.mark.parametrize("error", [httpx2.ConnectError("offline"), httpx2.ConnectTimeout("slow")])
def test_unreachable_primary_falls_back(session, providers, error) -> None:
    providers.reply = error
    require(chat(session).json()["answer"] == SECOND)
    # A silent address must fail early enough to leave the second provider time to answer.
    settings, limit = session.app.state.ai.settings, providers.timeouts[0]
    require(limit["connect"] == settings.ai_connect_timeout_seconds, str(limit))
    left = settings.request_timeout_seconds - limit["connect"]
    require(left > settings.ai_fallback_min_seconds and limit["read"] > limit["connect"])


def test_no_fallback_without_enough_time(session, providers) -> None:
    session.app.state.ai.settings.ai_fallback_min_seconds = 60
    providers.status, providers.reply = 529, {}
    require(chat(session).status_code == 503 and not providers.second)


def test_whole_request_has_one_deadline(session, providers, monkeypatch) -> None:
    async def trickle(_: httpx2.AsyncHTTPTransport, request: httpx2.Request) -> httpx2.Response:
        providers.primary.append({})
        await asyncio.sleep(5)
        return httpx2.Response(200, json=message(), request=request)

    monkeypatch.setattr(httpx2.AsyncHTTPTransport, "handle_async_request", trickle)
    session.app.state.ai.settings.request_timeout_seconds = 0.3
    started = time.monotonic()
    require(chat(session).status_code == 503 and time.monotonic() - started < 4)
    require(len(providers.primary) == 1 and not providers.second)
    require(spend_rows(session) == ["uncertain"] and len(failures(session)) == 1)


@pytest.mark.parametrize(
    "body",
    [
        b"<html>gateway</html>",
        b'{"content": [',
        [1],
        {**message(), "usage": None},
        {**message(), "usage": {"input_tokens": None, "output_tokens": 1}},
        {**message(), "content": None},
    ],
)
def test_malformed_success_is_an_honest_outage(session, providers, body) -> None:
    providers.reply = body
    response = chat(session)
    require(response.status_code == 503, f"{response.status_code} {response.text}")
    require(not providers.second and spend_rows(session) == ["uncertain"])
    require(len(failures(session)) == 1)


@pytest.mark.parametrize("status", [408, 504, 524])
def test_gateway_timeout_is_uncertain(session, providers, status) -> None:
    providers.status, providers.reply = status, {}
    require(chat(session).status_code == 503)
    require(failures(session)[0]["detail"]["status"] == status)
    require(not providers.second and spend_rows(session) == ["uncertain"])


def test_content_filter_rejection_is_a_refusal(session, providers) -> None:
    text = "Output blocked by content filtering policy"
    providers.status = 400
    providers.reply = {"type": "error", "error": {"type": "invalid_request_error", "message": text}}
    require(chat(session).json()["answer"] == content("prompts.json")["refused"])
    require(not providers.second and spend_rows(session) == ["uncertain"])


def test_reported_cost_without_an_answer_is_settled(session, providers) -> None:
    session.app.state.ai.settings.anthropic_api_key = SecretStr("")
    providers.second_body = {"choices": [], "usage": {"cost": 0.003}}
    require(chat(session).status_code == 503 and spent(session) == Decimal("0.003"))
    require(failures(session)[0]["detail"]["provider"] == "openrouter")


def test_empty_success_is_audited_and_not_asked_elsewhere(session, providers) -> None:
    providers.reply = message("")
    require(chat(session).status_code == 503 and not providers.second)
    require(failures(session)[0]["detail"]["status"] == 200)


@pytest.mark.parametrize("cost", [0, -1, "NaN", "Infinity"])
def test_an_implausible_cost_keeps_the_reservation(session, providers, cost) -> None:
    session.app.state.ai.settings.anthropic_api_key = SecretStr("")
    choice = {"message": {"content": SECOND}, "finish_reason": "stop"}
    providers.second_body = {"choices": [choice], "usage": {"cost": cost}}
    require(chat(session).json()["answer"] == SECOND)
    require(spend_rows(session) == ["uncertain"] and spent(session) > 0)
    require(chat(session).status_code == 200, "The ledger must stay readable")


def test_zero_tokens_are_not_a_free_answer(session, providers) -> None:
    providers.reply = {**message(""), "usage": {"input_tokens": 0, "output_tokens": 0}}
    chat(session)
    require(spend_rows(session) == ["uncertain"] and spent(session) > 0)


def test_full_owner_storage_does_not_stop_the_fallback(session, providers) -> None:
    store = session.app.state.store
    session.get("/assistant/api/workspace")
    with store.db() as db:
        held = db.execute("SELECT COUNT(*) FROM records WHERE scope='merchant'").fetchone()[0]
    for number in range(max(store.settings.max_records_per_workspace - held, 0)):
        store.audit("merchant", "filler", {"n": number})
    providers.status, providers.reply = 401, {}
    require(chat(session).json()["answer"] == SECOND)


def test_ambient_headers_stop_startup(settings: Settings, monkeypatch) -> None:
    values = settings.model_dump() | {"anthropic_api_key": MODEL_KEY}
    monkeypatch.setenv("ANTHROPIC_CUSTOM_HEADERS", "Authorization: Bearer other")
    with pytest.raises(ValidationError, match="ANTHROPIC_CUSTOM_HEADERS"):
        Settings.model_validate(values)


def test_message_text_is_not_logged(session, providers, caplog) -> None:
    caplog.set_level(logging.DEBUG)
    chat(session)
    require("Where do you ship" not in caplog.text)


@pytest.mark.parametrize("error", [httpx2.ReadTimeout("slow"), httpx2.ReadError("dropped")])
def test_uncertain_primary_is_not_asked_elsewhere(session, providers, error) -> None:
    providers.reply = error
    require(chat(session).status_code == 503)
    require(not providers.second and spend_rows(session) == ["uncertain"])
    require(spent(session) > 0)


def test_both_providers_failing_is_an_outage(session, providers) -> None:
    providers.status, providers.reply, providers.second_status = 500, {}, 500
    require(chat(session).status_code == 503)
    require(len(providers.primary) == 1 and len(providers.second) == 1)
    chat(session)
    kinds = failures(session)
    # One record per kind, however often it happens: visitors must not fill the owner's storage.
    require([item["detail"]["count"] for item in kinds] == [2, 2], str(kinds))
    require(set(spend_rows(session)) == {"uncertain"})


def test_primary_refusal_is_final(session, providers) -> None:
    providers.reply = message("Partial text", "refusal")
    response = chat(session)
    require(response.json()["answer"] == content("prompts.json")["refused"], response.text)
    require(not providers.second and spent(session) == Decimal("0.003"))


@pytest.mark.parametrize("stop", ["max_tokens", "schema_enforcement_failed"])
def test_unfinished_structured_answer_is_not_used(session, providers, stop) -> None:
    providers.reply = message('{"action": "refund"', stop)
    response = session.post("/assistant/api/tickets/demo-ticket-1/recommend", json={"use_ai": True})
    require(response.status_code == 503, response.text)
    require(not providers.second and spent(session) == Decimal("0.003"))
    schema = providers.primary[0]["output_config"]["format"]
    require(schema["type"] == "json_schema" and "maxLength" not in schema["schema"]["properties"])
    require("maxLength" not in schema["schema"]["properties"]["reason"])


def test_history_that_starts_with_an_answer_is_trimmed(session, providers) -> None:
    store = session.app.state.store
    scope = store.authenticate(session.cookies.get("regenai_support") or "")
    if scope is None:
        scope = store.authenticate(next(iter(session.cookies.values())))
    store.put(scope["scope"], "message", "m1", {"role": "assistant", "text": "Old", "time": 1})
    chat(session)
    require([m["role"] for m in providers.primary[0]["messages"]] == ["user"])


def test_without_a_primary_key_only_openrouter_is_used(session, providers) -> None:
    session.app.state.ai.settings.anthropic_api_key = SecretStr("")
    require(chat(session).json()["answer"] == SECOND)
    require(not providers.primary)
    require(providers.second[0]["provider"] == {"data_collection": "deny"})


@pytest.mark.parametrize(
    ("change", "valid"),
    [
        ({"anthropic_api_key": MODEL_KEY}, True),
        ({"ai_api_key": MODEL_KEY, "ai_model": "offline/m"}, True),
        ({"ai_api_key": MODEL_KEY}, False),
        ({"anthropic_api_key": MODEL_KEY, "anthropic_model": ""}, False),
        ({"anthropic_api_key": " "}, False),
        ({"ai_api_key": MODEL_KEY, "ai_model": "offline/m", "anthropic_base_url": ""}, True),
        ({"anthropic_api_key": MODEL_KEY, "anthropic_base_url": "http://x.test"}, False),
        ({}, False),
    ],
)
def test_enabled_ai_needs_a_complete_provider(settings: Settings, change, valid) -> None:
    values = {
        name: value.get_secret_value() if isinstance(value, SecretStr) else value
        for name, value in settings.model_dump().items()
    }
    try:
        Settings.model_validate({**values, "ai_enabled": True, **change})
    except ValidationError:
        require(not valid, str(list(change)))
    else:
        require(valid, str(list(change)))
