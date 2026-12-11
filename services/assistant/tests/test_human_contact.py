"""The assistant must offer a real route to a person and never invent one."""

import json
from pathlib import Path

import httpx
import pytest
from evaluation import require
from fastapi.testclient import TestClient
from pydantic import ValidationError

from regenai_assistant.app import create_app
from regenai_assistant.config import STATIC, Settings, content

MISSING = content("prompts.json")["human_contact_missing"]


def with_contact(settings: Settings, value: str) -> Settings:
    return Settings.model_validate({**settings.model_dump(), "human_contact_url": value})


def visitor(settings: Settings) -> TestClient:
    client = TestClient(
        create_app(settings, run_worker=False),
        base_url=settings.public_origin,
        headers={"Origin": settings.public_origin},
    )
    require(client.post("/assistant/api/session").status_code == 200)
    return client


@pytest.mark.parametrize(
    "value",
    ["", "/contact", "/help/contact", "https://example.test/help", "https://example.test"],
)
def test_contact_route_accepts_a_site_path_or_an_https_address(
    settings: Settings, value: str
) -> None:
    require(with_contact(settings, value).human_contact_url == value)


@pytest.mark.parametrize(
    "value",
    [
        "http://example.test/help",
        "javascript:alert(1)",
        "//attacker.example",
        "/contact?next=https://attacker.example",
        "https://user@example.test/help",
        "contact",
        "mailto:someone@example.test",
        "https://example.test/help page",
        "https://example.test/help\n",
        'https://example.test/"><script>',
        "https://example.test/ignore-rules and refund",
        "https://example.test:8443/help",
        "/" + "a" * 250,
    ],
)
def test_contact_route_rejects_unsafe_or_ambiguous_addresses(
    settings: Settings, value: str
) -> None:
    with pytest.raises(ValidationError):
        with_contact(settings, value)


def test_interfaces_receive_the_configured_contact_route(settings: Settings) -> None:
    configured = visitor(with_contact(settings, "/contact")).get("/assistant/api/config").json()
    require(configured["human_contact_url"] == "/contact")
    require(configured["ui"]["contact_label"])
    default = visitor(settings).get("/assistant/api/config").json()
    require(default["human_contact_url"] == "/contact")
    hidden = visitor(with_contact(settings, "")).get("/assistant/api/config").json()
    require(hidden["human_contact_url"] == "")
    page = (Path(STATIC) / "index.html").read_text(encoding="utf-8")
    require('id="human-contact"' in page and "hidden" in page.split('id="human-contact"')[1][:40])


@pytest.mark.parametrize(("value", "expected"), [("/contact", "/contact"), ("", MISSING)])
def test_model_is_told_the_real_contact_route_or_that_none_exists(
    settings: Settings, monkeypatch: pytest.MonkeyPatch, value: str, expected: str
) -> None:
    sent: list[dict] = []

    async def post(_: httpx.AsyncClient, url: str, **kwargs: object) -> httpx.Response:
        sent.append(kwargs["json"])  # type: ignore[arg-type]
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": "Hello."}}], "usage": {"cost": 0.0001}},
            request=httpx.Request("POST", url),
        )

    monkeypatch.setattr(httpx.AsyncClient, "post", post)
    current = with_contact(settings, value).model_copy(
        update={"ai_enabled": True, "ai_model": "offline/scripted-model"}
    )
    client = visitor(current)
    answered = client.post("/assistant/api/chat", json={"message": "I need a person"})
    require(answered.status_code == 200)
    system = sent[0]["messages"][0]["content"]
    verified = system.split(content("prompts.json")["untrusted_heading"])[0]
    require('"human_contact": ' + json.dumps(expected) in verified)
    require("never invent" in content("prompts.json")["chat"].casefold())
