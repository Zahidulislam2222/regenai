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
