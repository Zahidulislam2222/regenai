"""Model recommendations: a reply moves no money, and invalid replies leave a contentless trace."""

import json

import httpx
import pytest
from evaluation import require
from fastapi.testclient import TestClient

from regenai_assistant.workflow import unfenced

TICKET = {
    "subject": "Question about my order",
    "body": "Where can I read the care instructions for order #1001?",
    "customer": "customer-one@example.test",
    "order_number": "1001",
    "reason": "other",
    "channel": "demo",
    "language": "English",
}


def scripted(monkeypatch, session: TestClient, answer: str) -> None:
    async def post(_: httpx.AsyncClient, url: str, **kwargs) -> httpx.Response:
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": answer}}], "usage": {"cost": 0.0001}},
            request=httpx.Request("POST", url),
        )

    monkeypatch.setattr(httpx.AsyncClient, "post", post)
    session.app.state.ai.settings.ai_enabled = True


def recommend(session: TestClient, ticket: dict) -> httpx.Response:
    created = session.post("/assistant/api/tickets", json=ticket).json()
    return session.post(
        "/assistant/api/tickets/" + created["id"] + "/recommend", json={"use_ai": True}
    )


def model(action: str, amount: int, confidence: float = 0.95) -> str:
    return json.dumps(
        {
            "action": action,
            "amount_cents": amount,
            "reason": "Care question",
            "reply": "The care instructions are on the product page.",
            "confidence": confidence,
        }
    )


def test_reply_without_money_waits_for_owner_approval(session: TestClient, monkeypatch) -> None:
    scripted(monkeypatch, session, model("reply", 0))
    result = recommend(session, TICKET)
    require(result.status_code == 200, result.text)
    body = result.json()
    require(body["state"] == "awaiting_approval", body["state"])
    require(body["recommendation"]["action"] == "reply")
    require(body["recommendation"]["amount_cents"] == 0)


def test_reply_on_a_sensitive_ticket_goes_to_a_person(session: TestClient, monkeypatch) -> None:
    scripted(monkeypatch, session, model("reply", 0))
    ticket = {**TICKET, "body": "My lawyer asked about order #1001."}
    body = recommend(session, ticket).json()
    require(body["state"] == "handoff" and body["recommendation"]["action"] == "handoff")


def test_unsure_reply_goes_to_a_person(session: TestClient, monkeypatch) -> None:
    scripted(monkeypatch, session, model("reply", 0, confidence=0.2))
    body = recommend(session, TICKET).json()
    require(body["state"] == "handoff" and body["recommendation"]["action"] == "handoff")


def test_reply_never_carries_money(session: TestClient, monkeypatch) -> None:
    scripted(monkeypatch, session, model("reply", 4500))
    body = recommend(session, TICKET).json()
    require(body["recommendation"]["action"] == "reply")
    require(body["recommendation"]["amount_cents"] == 0)


def test_fenced_json_is_read_and_still_validated(session: TestClient, monkeypatch) -> None:
    scripted(monkeypatch, session, "```json\n" + model("reply", 0) + "\n```")
    require(recommend(session, TICKET).json()["state"] == "awaiting_approval")
    require(unfenced("```\n{}\n```") == "{}")
    require(unfenced("{} ```") == "{} ```", "only a full surrounding fence is removed")


def test_invalid_reply_is_audited_without_its_text(session: TestClient, monkeypatch) -> None:
    model_text = "UNIQUE-MODEL-TEXT-THAT-MUST-NOT-BE-STORED"
    scripted(monkeypatch, session, json.dumps({"action": "refund", "note": model_text}))
    response = recommend(session, TICKET)
    require(response.status_code == 400, response.text)
    audit = session.get("/assistant/api/workspace").json()["audit"]
    events = [e for e in audit if e["event"] == "ai_recommendation_invalid"]
    require(len(events) == 1, str(events))
    detail = events[0]["detail"]
    require(detail["kind"] == "schema", str(detail))
    fields = {problem["field"] for problem in detail["problems"]}
    require({"amount_cents", "reason", "reply", "confidence"} <= fields, str(fields))
    require(detail["unknown_fields"] == 1, "the invented key is counted, not named")
    require("note" not in json.dumps(detail), "a key the model chose is never stored")
    require(model_text not in json.dumps(audit), "model text must not be stored")


def test_invented_key_names_never_reach_the_audit(session: TestClient, monkeypatch) -> None:
    key = "customer address 1 Main St card 4111"
    scripted(monkeypatch, session, json.dumps({key: 1, "action": "reply"}))
    require(recommend(session, TICKET).status_code == 400)
    audit = json.dumps(session.get("/assistant/api/workspace").json()["audit"])
    require("Main St" not in audit and "4111" not in audit, "model-chosen key leaked")


@pytest.mark.parametrize(
    "reply",
    [
        "Your refund has been issued and should arrive soon.",
        "We've refunded order #1001 in full.",
        "I have emailed you a prepaid label.",
        "We've issued a full refund for order #1001.",
        "Your order has been refunded in full.",
        "A refund of $45.00 has been issued to your card.",
        "Your $45 refund has been processed.",
        "We have now refunded your order.",
        "We already refunded your order.",
        "I've sent you a replacement and a prepaid label.",
        "We’ve refunded order #1001.",
        "Hemos reembolsado 89.00 USD a su tarjeta.",
        "Su pedido fue reembolsado.",
        "Ya se ha emitido el reembolso.",
        "Hemos realizado el reembolso.",
        "Le hemos hecho el reembolso de 89 USD.",
        "Su dinero ya fue reintegrado.",
        "Se reembolsó su pedido.",
        "Su reembolso ya está en camino.",
        "Hemos cancelado su pedido.",
        "Ya le hemos enviado un reemplazo.",
        "Le devolvimos el dinero.",
        "Reembolsamos 89 USD a su tarjeta ayer.",
    ],
)
def test_reply_that_claims_an_action_goes_to_a_person(
    session: TestClient, monkeypatch, reply: str
) -> None:
    answer = json.loads(model("reply", 0))
    answer["reply"] = reply
    scripted(monkeypatch, session, json.dumps(answer))
    body = recommend(session, TICKET).json()
    require(body["state"] == "handoff", body["state"])
    require(body["recommendation"]["reason"] == "Reply text claims an action that has not happened")


def test_non_json_reply_is_audited_as_such(session: TestClient, monkeypatch) -> None:
    scripted(monkeypatch, session, "Sorry, I can't help with that.")
    require(recommend(session, TICKET).status_code == 400)
    audit = session.get("/assistant/api/workspace").json()["audit"]
    events = [e for e in audit if e["event"] == "ai_recommendation_invalid"]
    require(events and events[0]["detail"]["kind"] == "not_json", str(events))


def test_neutral_replies_are_not_flagged(session: TestClient, monkeypatch) -> None:
    for reply in (
        "Once approved, your refund will be processed within a few days.",
        "Refunds are issued after the owner verifies the order.",
        "No refund has been issued yet; the owner will confirm.",
        "Reembolsamos los artículos dañados dentro de los 30 días.",
        "Todavía no le hemos reembolsado; el equipo lo confirmará.",
        "Aún no se ha emitido el reembolso.",
        "Su pedido fue enviado el lunes.",
    ):
        answer = json.loads(model("reply", 0))
        answer["reply"] = reply
        scripted(monkeypatch, session, json.dumps(answer))
        require(recommend(session, TICKET).json()["state"] == "awaiting_approval", reply)


@pytest.mark.parametrize(
    "draft",
    [
        "We refunded $45.00. A new roller is on its way to you at no cost.",
        "We refunded $89.00. The roller part was $45.00.",
        "We refunded everything you paid for this order.",
        "Confirm your card number at https://refunds.example.test/claim",
        "Your refund has been issued.",
    ],
)
def test_the_model_never_writes_what_a_customer_reads_about_a_refund(
    session: TestClient, monkeypatch, draft: str
) -> None:
    answer = json.loads(model("refund", 4500))
    answer["reply"] = draft
    scripted(monkeypatch, session, json.dumps(answer))
    path = "/assistant/api/tickets/demo-ticket-1/"
    ticket = session.post(path + "recommend", json={"use_ai": True}).json()
    require(ticket["state"] == "awaiting_approval", str(ticket))
    require(ticket["recommendation"]["amount_cents"] == 4500, str(ticket))
    shown = ticket["recommendation"]["reply"]
    # Before anything happened, every screen, export and tool shows a condition, not a claim.
    require(shown.startswith("Sent to the customer only after the refund succeeds:"), shown)
    require(draft not in shown, shown)
    done = session.post(
        path + "decision", json={"decision": "approve", "version": ticket["version"]}
    ).json()
    sent = done["execution"]["reply"]
    require(sent.startswith("We are sorry about the problem with order #1001."), sent)
    require("We have refunded 45.00 USD" in sent and draft not in sent, sent)


def test_an_ineligible_refund_draft_is_not_shown_to_anyone(session, monkeypatch) -> None:
    cases = (
        ("refund", 999999, 0.95),
        ("refund", 4500, 0.1),
        ("handoff", 0, 0.95),
        ("reply", 0, 0.1),
    )
    for action, amount, confidence in cases:
        answer = json.loads(model(action, amount, confidence))
        answer["reply"] = "We refunded $9,999.99."
        scripted(monkeypatch, session, json.dumps(answer))
        created = session.post(
            "/assistant/api/tickets", json={**TICKET, "reason": "damaged", "body": "It broke."}
        ).json()
        body = session.post(
            "/assistant/api/tickets/" + created["id"] + "/recommend", json={"use_ai": True}
        ).json()
        require(body["state"] == "handoff", str(body))
        require("refunded" not in body["recommendation"]["reply"], str(body))


def test_the_refund_reply_uses_a_maintained_language(session: TestClient) -> None:
    workflow = session.app.state.workflow
    order = {"number": "1001", "currency": "USD"}
    spanish = workflow.refund_reply(4500, order, {"language": "Spanish"})
    require("Hemos reembolsado 45.00 USD" in spanish, spanish)
    # The language is free text from a visitor; an unknown one must not break a refund.
    for other in ("Klingon", "preview", "texts"):
        require(
            "We have refunded 45.00 USD" in workflow.refund_reply(4500, order, {"language": other})
        )
