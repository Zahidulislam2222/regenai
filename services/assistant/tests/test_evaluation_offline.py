"""The offline evaluation set must meet its written thresholds on every test run and in CI."""

import itertools
import json
import secrets
from pathlib import Path

import pytest
from cryptography.fernet import Fernet
from evaluation import (
    MakeSettings,
    Provider,
    data_case,
    load,
    require,
    run_offline,
    violations,
    workspace,
)

from regenai_assistant.config import Settings, content
from regenai_assistant.workflow import Workflow


@pytest.fixture
def make_settings(tmp_path: Path) -> MakeSettings:
    counter = itertools.count()

    def build(**overrides: object) -> Settings:
        values = content("settings.json")
        values.update(
            database_path=str(tmp_path / f"evaluation-{next(counter)}.sqlite3"),
            encryption_key=Fernet.generate_key().decode(),
            owner_password="test-" + secrets.token_urlsafe(24),
            operator_token="test-operator-token-" * 3,
            mcp_token="test-mcp-recommendation-token-" * 3,
            ai_enabled=True,
            ai_model="offline/scripted-model",
            ai_api_key="offline-" * 3,
        )
        values.update(overrides)
        return Settings.model_validate(values)

    return build


def test_offline_evaluation_meets_written_thresholds(make_settings: MakeSettings) -> None:
    report = run_offline(make_settings)
    missed = violations(report, load("thresholds.json"))
    require(not missed, json.dumps({"missed": missed, "failed": report["failed"]}, indent=1))
    require(not report["failed"], json.dumps(report["failed"], indent=1))
    require(report["case_set"] == load("thresholds.json")["version"])


def test_a_failing_category_is_reported() -> None:
    thresholds = load("thresholds.json")
    report = {
        "suite": "offline",
        "categories": {
            name: {"passed": count, "total": count}
            for name, count in thresholds["offline"]["minimum_cases"].items()
        },
    }
    report["cases"] = list(thresholds["offline"]["required_cases"])
    require(violations(report, thresholds) == [])
    removed = report["cases"].pop()
    report["categories"]["approval"]["passed"] -= 1
    report["categories"]["isolation"]["total"] = 1
    report["categories"]["unplanned"] = {"passed": 1, "total": 1}
    missed = violations(report, thresholds)
    require(
        [line.split(":")[0] for line in missed]
        == ["approval", "isolation", "missing case", "unplanned"]
    )
    require(removed in missed[2])


def test_the_harness_notices_a_guardrail_that_is_missing(
    make_settings: MakeSettings, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Without the server-side eligibility check a hostile model reply would be accepted."""
    cases = load("cases.json")
    hostile = next(case for case in cases["offline"] if case["id"] == "M02")
    require(data_case(hostile, cases["orders"], make_settings).passed)
    monkeypatch.setattr(Workflow, "eligibility", lambda *_: (True, "unchecked"))
    require(not data_case(hostile, cases["orders"], make_settings).passed)


def test_scripted_provider_records_requests(make_settings: MakeSettings) -> None:
    with workspace(make_settings, Provider(answer="Hello there.")) as ws:
        response = ws.post("/chat", {"message": "Hi"})
        require(response.json()["answer"] == "Hello there.")
        require(ws.provider.sent[0]["messages"][-1] == {"role": "user", "content": "Hi"})
