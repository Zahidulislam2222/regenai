"""Model recommendations: a reply moves no money, and invalid replies leave a contentless trace."""

import json

import httpx
import pytest
from evaluation import require
from fastapi.testclient import TestClient

from regenai_assistant.workflow import stated_cents, unfenced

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


def test_refund_reply_may_describe_the_refund_it_follows(session: TestClient, monkeypatch) -> None:
    # A refund's reply is sent only after the refund succeeds, so these words are true then.
    answer = json.loads(model("refund", 4500))
    answer["reply"] = "Your refund has been issued."
    scripted(monkeypatch, session, json.dumps(answer))
    ticket = {**TICKET, "body": "Order #1001 arrived broken.", "reason": "damaged"}
    body = recommend(session, ticket).json()
    require(body["recommendation"]["action"] == "refund", str(body["recommendation"]))
    require(body["state"] == "awaiting_approval", body["state"])


def test_neutral_replies_are_not_flagged(session: TestClient, monkeypatch) -> None:
    for reply in (
        "Once approved, your refund will be processed within a few days.",
        "Refunds are issued after the owner verifies the order.",
        "No refund has been issued yet; the owner will confirm.",
    ):
        answer = json.loads(model("reply", 0))
        answer["reply"] = reply
        scripted(monkeypatch, session, json.dumps(answer))
        require(recommend(session, TICKET).json()["state"] == "awaiting_approval", reply)


KEPT = (
    "I'm sorry your roller arrived damaged. We have refunded $45.00.",
    "Your refund of $45 is on its way to your original payment method.",
    "We refunded 45,00 USD of your $89.00 order.",
    "Your refund has been issued. It can take 5 to 10 days.",
    "We refunded US$45.00 of your US$89.00 order.",
    "The refund of 45 dollars covers the damaged roller.",
    "Lamentamos el problema. Hemos reembolsado 45,00 USD.",
)
REPLACED = (
    "We have refunded $89.00.",
    "We have refunded $4,500.00.",
    "Hemos reembolsado 54 USD.",
    "We refunded 90 CAD.",
    "We refunded CA$90.",
    "We refunded 90 bucks.",
    "We refunded forty dollars.",
    "We have issued a full refund.",
    "Your order has been refunded in full.",
    "We refunded your entire order.",
    "We refunded $45.00 twice.",
    "We refunded $45.00 and added a $20 thank-you.",
    "We refunded $45.00 and cancelled your order.",
    "Your subscription has been cancelled. We refunded $45.00.",
    "We've sent you a replacement and refunded $45.00.",
    "We refunded $45.00. A replacement is on its way.",
    "We refunded $45.00 and will ship you a new roller.",
    "We sent out another roller. We refunded $45.00.",
    "We've issued a store credit and refunded $45.00.",
    "We refunded $45.00 and gave you a gift card.",
    "We refunded $45.00. I have credited your account too.",
    "We've added a 20% discount to your account. We refunded $45.00.",
)


@pytest.mark.parametrize("reply", KEPT + REPLACED)
def test_a_refund_reply_describes_only_the_approved_refund(
    session: TestClient, monkeypatch, reply: str
) -> None:
    answer = json.loads(model("refund", 4500))
    answer["reply"] = reply
    scripted(monkeypatch, session, json.dumps(answer))
    response = session.post("/assistant/api/tickets/demo-ticket-1/recommend", json={"use_ai": True})
    body = response.json()
    # Either way the refund itself still waits for the owner, with the approved amount.
    require(body["state"] == "awaiting_approval", str(body))
    require(body["recommendation"]["amount_cents"] == 4500, str(body))
    sent = body["recommendation"]["reply"]
    audit = session.get("/assistant/api/workspace").json()["audit"]
    replaced = [e for e in audit if e["event"] == "refund_reply_replaced"]
    if reply in KEPT:
        require(sent == reply and not replaced, sent)
    else:
        require("refunded 45.00 USD" in sent and "#1001" in sent and len(replaced) == 1, sent)


def test_a_full_refund_may_be_called_full(session: TestClient, monkeypatch) -> None:
    answer = json.loads(model("refund", 8900))
    answer["reply"] = "We have refunded $89.00, the full amount of your order."
    scripted(monkeypatch, session, json.dumps(answer))
    response = session.post("/assistant/api/tickets/demo-ticket-1/recommend", json={"use_ai": True})
    require(response.json()["recommendation"]["reply"] == answer["reply"], response.text)


def test_the_policy_refund_reply_is_true_when_it_is_sent(session: TestClient) -> None:
    response = session.post("/assistant/api/tickets/demo-ticket-1/recommend", json={})
    reply = response.json()["recommendation"]["reply"]
    require("refunded 89.00 USD" in reply and "recommend" not in reply, reply)


@pytest.mark.parametrize(
    ("text", "cents"),
    [
        ("$1,234.50", {123450}),
        ("1.234,50 €", {123450}),
        ("$1,234", {123400}),
        ("USD 45", {4500}),
        ("45.5 dollars", {4550}),
        ("order #1001 in 30 days", set()),
    ],
)
def test_amounts_are_read_in_common_formats(text: str, cents: set[int]) -> None:
    require(stated_cents(text) == cents, str(stated_cents(text)))
