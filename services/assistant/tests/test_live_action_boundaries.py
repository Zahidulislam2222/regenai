import asyncio
import json
import sqlite3
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient

from regenai_assistant.app import create_app
from regenai_assistant.integrations import ConnectionError
from regenai_assistant.models import TicketInput
from regenai_assistant.store import Conflict


async def prepared(session: TestClient, channel: str = "gmail") -> tuple[dict, dict]:
    workflow = session.app.state.workflow
    store = session.app.state.store
    ticket = workflow.add_ticket(
        "merchant",
        TicketInput(
            subject="Damaged order",
            body="The item arrived broken.",
            customer="test-customer@example.test",
            order_number="1001",
            reason="damaged",
            channel=channel,
            language="English",
            external_id="123",
        ),
        synthetic=False,
    )
    order = store.put(
        "merchant",
        "order",
        "live-test-order",
        {
            "number": "1001",
            "customer": ticket["customer"],
            "currency": "USD",
            "total_cents": 8900,
            "refunded_cents": 0,
            "paid": True,
            "age_days": 5,
            "synthetic": False,
            "transactions": [
                {
                    "id": "test-payment",
                    "kind": "SALE",
                    "status": "SUCCESS",
                    "gateway": "test-gateway",
                    "amountSet": {"shopMoney": {"amount": "89.00"}},
                }
            ],
        },
    )
    ticket = await workflow.recommend("merchant", ticket["id"])
    session.app.state.integrations.settings.live_actions_enabled = True
    return ticket, order


async def test_unsupported_inbox_is_blocked_before_refund(session: TestClient, monkeypatch) -> None:
    ticket, order = await prepared(session, "front")
    adapters = session.app.state.integrations
    monkeypatch.setattr(adapters, "lookup_order", AsyncMock(return_value=order))
    graphql = AsyncMock()
    monkeypatch.setattr(adapters, "graphql", graphql)
    with pytest.raises(ConnectionError):
        await adapters.execute(ticket["id"], ticket["version"], "approve")
    graphql.assert_not_called()
    assert (
        session.app.state.store.get("merchant", "ticket", ticket["id"])["state"]
        == "awaiting_approval"
    )


async def test_zendesk_wrong_requester_is_blocked(session: TestClient, monkeypatch) -> None:
    ticket, _ = await prepared(session, "zendesk")
    adapters = session.app.state.integrations
    monkeypatch.setattr(
        adapters,
        "request",
        AsyncMock(
            side_effect=[
                {"ticket": {"requester_id": 123}},
                {"user": {"email": "wrong-customer@example.test"}},
            ]
        ),
    )
    with pytest.raises(Conflict):
        await adapters.verify_recipient(ticket)


async def test_refund_receipt_is_saved_when_reply_fails_and_retry_is_blocked(
    session: TestClient, monkeypatch
) -> None:
    ticket, order = await prepared(session)
    adapters = session.app.state.integrations
    monkeypatch.setattr(adapters, "lookup_order", AsyncMock(return_value=order))
    monkeypatch.setattr(adapters, "verify_recipient", AsyncMock(return_value={}))
    graphql = AsyncMock(
        return_value={"refundCreate": {"refund": {"id": "test-refund-receipt"}, "userErrors": []}}
    )
    monkeypatch.setattr(adapters, "graphql", graphql)
    monkeypatch.setattr(
        adapters, "send_reply", AsyncMock(side_effect=ConnectionError("test-send-failure"))
    )
    with pytest.raises(ConnectionError):
        await adapters.execute(ticket["id"], ticket["version"], "approve")
    held = session.app.state.store.get("merchant", "ticket", ticket["id"])
    assert held["state"] == "needs_reconciliation"
    assert held["execution"]["refund"] == "test-refund-receipt"
    with pytest.raises(Conflict):
        await adapters.execute(ticket["id"], held["version"], "approve")
    assert graphql.await_count == 1


async def test_order_lock_prevents_concurrent_ticket_claims(session: TestClient) -> None:
    ticket, order = await prepared(session)
    store = session.app.state.store
    rules = session.app.state.workflow.rulebook("merchant")
    store.claim_action(ticket, order, rules)
    second = store.put(
        "merchant", "ticket", "second-test-ticket", {**ticket, "id": "second-test-ticket"}
    )
    with pytest.raises(Conflict):
        store.claim_action(second, order, rules)


REFUNDED = {
    "refundCreate": {
        "refund": {
            "id": "test-refund-receipt",
            "transactions": {
                "nodes": [
                    {
                        "id": "t",
                        "kind": "REFUND",
                        "status": "SUCCESS",
                        "amountSet": {"shopMoney": {"amount": "89.00", "currencyCode": "USD"}},
                    }
                ]
            },
        },
        "userErrors": [],
    }
}


async def test_the_customer_gets_only_the_maintained_refund_sentence(session, monkeypatch) -> None:
    ticket, order = await prepared(session)
    adapters = session.app.state.integrations
    monkeypatch.setattr(adapters, "lookup_order", AsyncMock(return_value=order))
    monkeypatch.setattr(adapters, "verify_recipient", AsyncMock(return_value={}))
    monkeypatch.setattr(adapters, "graphql", AsyncMock(return_value=REFUNDED))
    send = AsyncMock(return_value={"id": "message-1"})
    monkeypatch.setattr(adapters, "send_reply", send)
    done = await adapters.execute(ticket["id"], ticket["version"], "approve")
    assert done["state"] == "completed"
    sent = send.await_args.args[1]
    assert sent.startswith("We are sorry") and "We have refunded 89.00 USD" in sent


@pytest.mark.parametrize("still_failing", [False, True])
async def test_storage_failing_after_a_refund_never_hides_it_or_allows_a_second_one(
    session: TestClient, monkeypatch, still_failing: bool
) -> None:
    ticket, order = await prepared(session)
    adapters, store = session.app.state.integrations, session.app.state.store
    monkeypatch.setattr(adapters, "lookup_order", AsyncMock(return_value=order))
    monkeypatch.setattr(adapters, "verify_recipient", AsyncMock(return_value={}))
    send = AsyncMock()
    monkeypatch.setattr(adapters, "send_reply", send)
    real, failures = store.put, []

    async def refund(*_: object) -> dict:
        def put(*args: object, **kwargs: object) -> dict:
            if still_failing or not failures:
                failures.append(args[1])
                raise sqlite3.OperationalError("database is locked")
            return real(*args, **kwargs)

        monkeypatch.setattr(store, "put", put)
        return REFUNDED

    graphql = AsyncMock(side_effect=refund)
    monkeypatch.setattr(adapters, "graphql", graphql)
    with pytest.raises(ConnectionError, match="reconciliation"):
        await adapters.execute(ticket["id"], ticket["version"], "approve")
    send.assert_not_awaited()
    monkeypatch.setattr(store, "put", real)
    held = store.get("merchant", "ticket", ticket["id"])
    if still_failing:
        assert held["state"] == "executing"
        store.hold_interrupted_actions()
        held = store.get("merchant", "ticket", ticket["id"])
    else:
        assert held["execution"]["refund"] == "test-refund-receipt"
    assert held["state"] == "needs_reconciliation"
    with pytest.raises(Conflict):
        await adapters.execute(ticket["id"], held["version"], "approve")
    assert graphql.await_count == 1


async def test_a_failed_lock_release_does_not_report_a_finished_action_as_uncertain(
    session: TestClient, monkeypatch
) -> None:
    ticket, order = await prepared(session)
    adapters, store = session.app.state.integrations, session.app.state.store
    monkeypatch.setattr(adapters, "lookup_order", AsyncMock(return_value=order))
    monkeypatch.setattr(adapters, "verify_recipient", AsyncMock(return_value={}))
    monkeypatch.setattr(adapters, "graphql", AsyncMock(return_value=REFUNDED))
    monkeypatch.setattr(adapters, "send_reply", AsyncMock(return_value={"id": "message-1"}))

    def locked(_: str) -> None:
        raise sqlite3.OperationalError("database is locked")

    real = store.release_action
    monkeypatch.setattr(store, "release_action", locked)
    done = await adapters.execute(ticket["id"], ticket["version"], "approve")
    assert done["state"] == "completed" and done["execution"]["message"] == "message-1"
    monkeypatch.setattr(store, "release_action", real)
    store.hold_interrupted_actions()
    with store.db() as db:
        assert db.execute("SELECT COUNT(*) FROM action_locks").fetchone()[0] == 0
    audit = store.get("merchant", "audit", done["execution_audit_id"])
    assert audit["event"] == "live_action_completed"


async def test_no_live_action_starts_until_cut_off_ones_are_settled(settings, monkeypatch) -> None:
    def locked() -> None:
        raise sqlite3.OperationalError("database is locked")

    app = create_app(settings, run_worker=False)
    monkeypatch.setattr(app.state.store, "hold_interrupted_actions", locked)
    with TestClient(app, base_url=settings.public_origin) as client:
        assert client.get(settings.base_path + "/health").status_code < 500
        ticket, order = await prepared(client)
        adapters = app.state.integrations
        monkeypatch.setattr(adapters, "lookup_order", AsyncMock(return_value=order))
        graphql = AsyncMock(return_value=REFUNDED)
        monkeypatch.setattr(adapters, "graphql", graphql)
        with pytest.raises(sqlite3.OperationalError):
            await adapters.execute(ticket["id"], ticket["version"], "approve")
        graphql.assert_not_called()
        assert app.state.store.get("merchant", "ticket", ticket["id"])["state"] == (
            "awaiting_approval"
        )


@pytest.mark.parametrize("outcome", ["happened", "did_not_happen"])
async def test_the_owner_closes_a_held_action_once(
    session: TestClient, settings, monkeypatch, outcome: str
) -> None:
    ticket, order = await prepared(session)
    adapters, store = session.app.state.integrations, session.app.state.store
    monkeypatch.setattr(adapters, "lookup_order", AsyncMock(return_value=order))
    monkeypatch.setattr(adapters, "verify_recipient", AsyncMock(return_value={}))
    monkeypatch.setattr(adapters, "graphql", AsyncMock(side_effect=ConnectionError("lost")))
    with pytest.raises(ConnectionError):
        await adapters.execute(ticket["id"], ticket["version"], "approve")
    held = store.get("merchant", "ticket", ticket["id"])
    path = settings.base_path + "/api/tickets/" + ticket["id"]
    body = {"outcome": outcome, "version": held["version"]}
    assert session.post(path + "/reconcile", json=body).status_code == 403
    password = settings.owner_password.get_secret_value()
    assert session.post(settings.base_path + "/api/login", json={"password": password}).is_success
    assert session.post(path + "/recommend", json={"use_ai": False}).status_code == 409
    stale = {**body, "version": held["version"] - 1}
    assert session.post(path + "/reconcile", json=stale).status_code == 409
    assert session.post(path + "/reconcile", json=body).status_code == 200
    assert session.post(path + "/reconcile", json=body).status_code == 409
    with store.db() as db:
        assert db.execute("SELECT COUNT(*) FROM action_locks").fetchone()[0] == 0
    events = [e for e in store.list("merchant", "audit") if e["event"] == "live_action_reconciled"]
    assert [e["detail"]["outcome"] for e in events] == [outcome]
    again = session.post(path + "/recommend", json={"use_ai": False}).status_code
    assert again == (409 if outcome == "happened" else 200)


async def test_a_saved_receipt_rules_out_did_not_happen_and_stays_with_its_attempt(
    session: TestClient, monkeypatch
) -> None:
    ticket, order = await prepared(session)
    adapters, store = session.app.state.integrations, session.app.state.store
    monkeypatch.setattr(adapters, "lookup_order", AsyncMock(return_value=order))
    monkeypatch.setattr(adapters, "verify_recipient", AsyncMock(return_value={}))
    monkeypatch.setattr(adapters, "graphql", AsyncMock(return_value=REFUNDED))
    monkeypatch.setattr(adapters, "send_reply", AsyncMock(side_effect=ConnectionError("lost")))
    with pytest.raises(ConnectionError):
        await adapters.execute(ticket["id"], ticket["version"], "approve")
    held = store.get("merchant", "ticket", ticket["id"])
    assert held["execution"]["refund"] == "test-refund-receipt"
    with pytest.raises(Conflict, match="receipt"):
        store.reconcile_action(ticket["id"], held["version"], "did_not_happen")
    assert store.reconcile_action(ticket["id"], held["version"], "happened")["state"] == "completed"
    # An old receipt must not follow the ticket into a new attempt.
    old = store.put(
        "merchant", "ticket", "t2", {**ticket, "id": "t2", "execution": {"refund": "old"}}
    )
    rules = session.app.state.workflow.rulebook("merchant")
    assert "execution" not in store.claim_action({**old, "id": "t2"}, order, rules)


def refund_with(*statuses: str) -> dict:
    nodes = [{"kind": "REFUND", "status": status} for status in statuses]
    return {"refund": {"transactions": {"nodes": nodes}}}


@pytest.mark.parametrize(
    ("answer", "allowed"),
    [
        (refund_with("FAILURE"), True),
        (refund_with("PENDING"), False),
        (refund_with("SUCCESS"), False),
        (refund_with("ERROR"), False),
        (refund_with("UNKNOWN"), False),
        (refund_with("FAILURE", "SUCCESS"), False),
        (refund_with(), False),
        ({"refund": None}, False),
        ({"refund": {"transactions": {"nodes": [None]}}}, False),
        (ConnectionError("lost"), False),
    ],
)
async def test_only_a_refund_shopify_reports_as_failed_allows_a_new_attempt(
    session: TestClient, settings, monkeypatch, answer, allowed: bool
) -> None:
    ticket, order = await prepared(session)
    adapters, store = session.app.state.integrations, session.app.state.store
    monkeypatch.setattr(adapters, "lookup_order", AsyncMock(return_value=order))
    monkeypatch.setattr(adapters, "verify_recipient", AsyncMock(return_value={}))
    send = AsyncMock()
    monkeypatch.setattr(adapters, "send_reply", send)
    created = json.loads(json.dumps(REFUNDED))
    created["refundCreate"]["refund"]["transactions"]["nodes"][0]["status"] = "PENDING"
    monkeypatch.setattr(adapters, "graphql", AsyncMock(return_value=created))
    with pytest.raises(ConnectionError):
        await adapters.execute(ticket["id"], ticket["version"], "approve")
    send.assert_not_awaited()
    held = store.get("merchant", "ticket", ticket["id"])
    lookup = AsyncMock(side_effect=[answer])
    monkeypatch.setattr(adapters, "graphql", lookup)
    password = settings.owner_password.get_secret_value()
    assert session.post(settings.base_path + "/api/login", json={"password": password}).is_success
    path = settings.base_path + "/api/tickets/" + ticket["id"]
    body = {"outcome": "did_not_happen", "version": held["version"]}
    stale = {**body, "version": held["version"] - 1}
    assert session.post(path + "/reconcile", json=stale).status_code == 409
    lookup.assert_not_awaited()
    response = session.post(path + "/reconcile", json=body)
    assert lookup.await_args.args[1] == {"id": "test-refund-receipt"}
    after = store.get("merchant", "ticket", ticket["id"])
    with store.db() as db:
        locks = db.execute("SELECT COUNT(*) FROM action_locks").fetchone()[0]
    if not allowed:
        assert response.status_code >= 400
        assert (after, locks) == (held, 1)
        return
    assert response.status_code == 200
    assert (after["state"], locks) == ("rejected", 0)
    assert "execution" not in after
    events = [e for e in store.list("merchant", "audit") if e["event"] == "live_action_reconciled"]
    assert events[0]["detail"]["refund"] == "test-refund-receipt"
    # The next attempt needs a new recommendation and a new approval, with a new key.
    assert session.post(path + "/recommend", json={"use_ai": False}).status_code == 200


async def held_ticket(session: TestClient, monkeypatch, execution: dict) -> dict:
    """A ticket held after a cut-off refund, with the receipts the test needs."""
    ticket, order = await prepared(session)
    adapters, store = session.app.state.integrations, session.app.state.store
    monkeypatch.setattr(adapters, "lookup_order", AsyncMock(return_value=order))
    monkeypatch.setattr(adapters, "verify_recipient", AsyncMock(return_value={}))
    monkeypatch.setattr(adapters, "graphql", AsyncMock(side_effect=ConnectionError("lost")))
    with pytest.raises(ConnectionError):
        await adapters.execute(ticket["id"], ticket["version"], "approve")
    held = store.get("merchant", "ticket", ticket["id"])
    changed = {**held, "execution": {**held["execution"], **execution}}
    return store.put("merchant", "ticket", held["id"], changed, held["version"])


@pytest.mark.parametrize("refund", [None, "refund-1"])
async def test_a_sent_reply_always_rules_out_a_new_attempt(
    session: TestClient, monkeypatch, refund: str | None
) -> None:
    held = await held_ticket(session, monkeypatch, {"refund": refund, "message": "mail-1"})
    adapters, store = session.app.state.integrations, session.app.state.store
    lookup = AsyncMock(return_value=refund_with("FAILURE"))
    monkeypatch.setattr(adapters, "graphql", lookup)
    with pytest.raises(Conflict, match="receipt"):
        await adapters.reconcile(held["id"], held["version"], "did_not_happen")
    lookup.assert_not_awaited()
    with pytest.raises(Conflict, match="receipt"):
        store.reconcile_action(held["id"], held["version"], "did_not_happen", refund)
    assert store.get("merchant", "ticket", held["id"]) == held


async def test_parallel_and_overtaken_closings_change_the_ticket_once(
    session: TestClient, monkeypatch
) -> None:
    held = await held_ticket(session, monkeypatch, {"refund": "refund-1"})
    adapters, store = session.app.state.integrations, session.app.state.store

    async def slow(*_: object) -> dict:
        await asyncio.sleep(0.05)
        return refund_with("FAILURE")

    monkeypatch.setattr(adapters, "graphql", slow)
    calls = [adapters.reconcile(held["id"], held["version"], "did_not_happen") for _ in range(3)]
    results = await asyncio.gather(*calls, return_exceptions=True)
    assert sum(isinstance(r, dict) for r in results) == 1
    assert sum(isinstance(r, Conflict) for r in results) == 2
    events = [e for e in store.list("merchant", "audit") if e["event"] == "live_action_reconciled"]
    assert len(events) == 1


async def test_a_ticket_changed_during_the_shopify_read_is_not_closed(
    session: TestClient, monkeypatch
) -> None:
    held = await held_ticket(session, monkeypatch, {"refund": "refund-1"})
    adapters, store = session.app.state.integrations, session.app.state.store

    async def overtaken(*_: object) -> dict:
        store.put("merchant", "ticket", held["id"], held, held["version"])
        return refund_with("FAILURE")

    monkeypatch.setattr(adapters, "graphql", overtaken)
    with pytest.raises(Conflict):
        await adapters.reconcile(held["id"], held["version"], "did_not_happen")
    assert store.get("merchant", "ticket", held["id"])["state"] == "needs_reconciliation"


async def test_a_shopify_answer_without_data_is_a_connection_problem(
    session: TestClient, monkeypatch
) -> None:
    adapters = session.app.state.integrations
    for answer in ({}, {"data": None}):
        monkeypatch.setattr(adapters, "request", AsyncMock(return_value=answer))
        with pytest.raises(ConnectionError):
            await adapters.refund_failed("refund-1")
