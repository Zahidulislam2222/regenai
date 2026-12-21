"""Anthropic answers first; OpenRouter is asked only when Anthropic certainly did not answer."""

import base64
import json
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
        self.reply: dict | Exception = message()
        self.status = 200
        self.second_status = 200


@pytest.fixture
def providers(session: TestClient, monkeypatch: pytest.MonkeyPatch) -> Providers:
    state = Providers()

    async def primary(_: httpx2.AsyncHTTPTransport, request: httpx2.Request) -> httpx2.Response:
        require(str(request.url) == "https://api.anthropic.com/v1/messages", str(request.url))
        state.primary.append(json.loads(request.content))
        state.headers.append(request.headers)
        if isinstance(state.reply, Exception):
            raise state.reply
        return httpx2.Response(state.status, json=state.reply, request=request)

    async def second(_: httpx.AsyncClient, url: str, **kwargs) -> httpx.Response:
        state.second.append(kwargs["json"])
        choice = {"message": {"content": SECOND}, "finish_reason": "stop"}
        return httpx.Response(
            state.second_status,
            json={"choices": [choice], "usage": {"cost": 0.003}},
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
    audit = session.get("/assistant/api/workspace").json()["audit"]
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


def test_unreachable_primary_falls_back(session, providers) -> None:
    providers.reply = httpx2.ConnectError("offline")
    require(chat(session).json()["answer"] == SECOND)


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
    require(len(failures(session)) == 2 and spend_rows(session) == ["uncertain"])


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
