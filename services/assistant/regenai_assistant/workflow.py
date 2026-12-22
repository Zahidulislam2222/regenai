"""Policy gates and approval-bound support state transitions."""

import json
import re
import secrets
import time
from typing import Any

from pydantic import ValidationError

from .ai import AI
from .config import content
from .models import Recommendation, Rulebook, TicketInput
from .store import Conflict, Store

GUARDS = content("guards.json")
CLAIMED_ACTION = re.compile(GUARDS["claimed_action_pattern"])
REFUND_REPLY_TOPICS = re.compile(GUARDS["refund_reply_topics_pattern"])
FULL_REFUND = re.compile(GUARDS["full_refund_pattern"])
MONEY = re.compile(GUARDS["money_pattern"])
TYPOGRAPHIC = str.maketrans({"\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"'})


def plain(text: str) -> str:
    """Straight quotes, so English patterns match typographic apostrophes too."""
    return text.translate(TYPOGRAPHIC)


# Free-text rulebook fields. Limits (window, amount, reasons, threshold) are enforced in code.
RULEBOOK_TEXT = ("store_name", "voice", "handoff_terms", "policies")


def unfenced(raw: str) -> str:
    """Remove one Markdown code fence around a JSON reply; the content is validated as before."""
    text = raw.strip()
    if text.startswith("```") and text.endswith("```") and text.count("```") == 2:
        text = text[3:-3]
        if text.startswith("json"):
            text = text[4:]
    return text.strip()


def invalid_shape(raw: str, exc: ValueError) -> dict[str, Any]:
    """Describe why a model reply failed validation without storing any of its text."""
    if isinstance(exc, ValidationError):
        # Field names come from the model's JSON, so only the schema's own names are kept.
        known = set(Recommendation.model_fields)
        problems, unknown = [], 0
        for error in exc.errors():
            name = str(error["loc"][0]) if error["loc"] else ""
            if name in known:
                problems.append({"field": name, "type": error["type"]})
            else:
                unknown += 1
        return {
            "kind": "schema",
            "problems": problems[:10],
            "unknown_fields": unknown,
            "length": len(raw),
        }
    return {"kind": "not_json", "length": len(raw), "fenced": raw.strip().startswith("```")}


def stated_cents(text: str) -> set[int]:
    """Amounts of money written in a reply, as cents. 1,234.50 and 1.234,50 mean the same."""
    found = set()
    for match in MONEY.finditer(text):
        whole, _, cents = (match[1] or match[2]).replace(",", ".").rpartition(".")
        if not whole or len(cents) == 3:
            whole, cents = whole + cents, "0"
        found.add(int(whole.replace(".", "")) * 100 + int(cents.ljust(2, "0")[:2]))
    return found


def describes_only(text: str, refund_cents: int, order: dict) -> bool:
    """Whether a drafted refund reply says nothing beyond the approved refund."""
    text = plain(text)
    stated = stated_cents(text)
    if stated and (refund_cents not in stated or stated - {refund_cents, order["total_cents"]}):
        return False
    if refund_cents != order["total_cents"] and FULL_REFUND.search(text):
        return False
    return REFUND_REPLY_TOPICS.search(text) is None


class Workflow:
    def __init__(self, store: Store, ai: AI):
        self.store = store
        self.ai = ai
        self.demo = content("demo.json")

    def seed(self, scope: str) -> None:
        if self.store.get(scope, "rulebook", "active"):
            return
        self.store.put(
            scope, "rulebook", "active", Rulebook.model_validate(self.demo["rulebook"]).model_dump()
        )
        for order in self.demo["orders"]:
            self.store.put(scope, "order", order["id"], order)
        for ticket in self.demo["tickets"]:
            self.store.put(
                scope, "ticket", ticket["id"], {**ticket, "state": "new", "synthetic": True}
            )
        self.store.audit(scope, "workspace_created", {"synthetic": True})

    def rulebook(self, scope: str) -> dict:
        result = self.store.get(scope, "rulebook", "active")
        if result is None:
            raise ValueError("Store rulebook has not been configured")
        return result

    def save_rulebook(self, scope: str, rulebook: Rulebook, version: int) -> dict:
        with self.store.db() as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute(
                "SELECT * FROM records WHERE scope=? AND kind='rulebook' AND id='active'", (scope,)
            ).fetchone()
            if row is None or row["version"] != version:
                raise Conflict("Policy changed; reload before saving")
            self.store.record_capacity(db, scope, 2)
            now = time.time()
            db.execute(
                "INSERT INTO records VALUES (?,?,?,?,?,?)",
                (scope, "rulebook_history", str(version), row["data"], 1, now),
            )
            db.execute(
                "UPDATE records SET data=?,version=version+1,updated=? "
                "WHERE scope=? AND kind='rulebook' AND id='active'",
                (self.store.encrypt(rulebook.model_dump()), now, scope),
            )
            db.execute(
                "INSERT INTO records VALUES (?,?,?,?,?,?)",
                (
                    scope,
                    "audit",
                    secrets.token_hex(16),
                    self.store.encrypt(
                        {
                            "event": "rulebook_updated",
                            "detail": {"version": version + 1},
                            "time": now,
                        }
                    ),
                    1,
                    now,
                ),
            )
        return {**rulebook.model_dump(), "id": "active", "version": version + 1}

    def add_ticket(self, scope: str, ticket: TicketInput, synthetic: bool) -> dict:
        if not synthetic and ticket.channel == "demo":
            synthetic = True
        record_id = secrets.token_hex(16)
        value = {**ticket.model_dump(), "state": "new", "synthetic": synthetic}
        result = self.store.put(scope, "ticket", record_id, value)
        self.store.audit(scope, "ticket_created", {"ticket": record_id, "synthetic": synthetic})
        return result

    def matching_order(self, scope: str, ticket: dict) -> dict | None:
        return next(
            (
                o
                for o in self.store.list(scope, "order")
                if o["number"] == ticket["order_number"]
                and o["customer"].casefold() == ticket["customer"].casefold()
                and o["synthetic"] == ticket["synthetic"]
            ),
            None,
        )

    def eligibility(
        self, ticket: dict, order: dict | None, rules: dict, amount: int | None = None
    ) -> tuple[bool, str]:
        sensitive_ok, why = self.reply_allowed(ticket, rules)
        if not sensitive_ok:
            return False, why
        if not order:
            return False, "No authoritative order matches this customer and order number"
        if not order["paid"]:
            return False, "The order is not paid"
        if order["currency"] not in self.store.settings.refund_currencies:
            return False, "Order currency needs a verified refund configuration"
        if order["age_days"] > rules["refund_window_days"]:
            return False, "Order is outside the refund window"
        if ticket["reason"] not in rules["refund_reasons"]:
            return False, "The stated reason is not covered by the active refund policy"
        remaining = order["total_cents"] - order["refunded_cents"]
        proposed = remaining if amount is None else amount
        if proposed <= 0 or proposed > remaining or proposed > rules["max_refund_cents"]:
            return False, "Refund exceeds the refundable balance or store limit"
        return True, "Matched paid order and current refund policy"

    def reply_allowed(self, ticket: dict, rules: dict) -> tuple[bool, str]:
        """A reply moves no money, so only the sensitive-topic gate applies."""
        combined = (ticket["subject"] + " " + ticket["body"]).casefold()
        if any(term.casefold() in combined for term in rules["handoff_terms"] if term):
            return False, "Sensitive request requires human review"
        return True, "Reply only; no money moves"

    def model_rulebook(self, rules: dict, owner: bool) -> tuple[dict, dict | None]:
        """Rulebook as the model sees it.

        The owner's rulebook and the shipped demonstration rulebook are verified. Text a
        visitor wrote into their own demonstration rulebook is untrusted; its limits stay
        verified because the policy engine enforces them in code.
        """
        text = {key: rules[key] for key in RULEBOOK_TEXT}
        shipped = Rulebook.model_validate(self.demo["rulebook"]).model_dump()
        if owner or text == {key: shipped[key] for key in RULEBOOK_TEXT}:
            return rules, None
        return {key: value for key, value in rules.items() if key not in RULEBOOK_TEXT}, text

    def refund_reply(self, amount_cents: int, order: dict) -> str:
        """The maintained sentence, sent only after the refund succeeds."""
        amount = f"{amount_cents / 100:.2f} {order['currency']}"
        return self.demo["reply_templates"]["refund"].format(amount=amount, order=order["number"])

    async def recommend(
        self, scope: str, ticket_id: str, use_ai: bool = False, owner: bool = False
    ) -> dict:
        ticket = self.store.get(scope, "ticket", ticket_id)
        if not ticket:
            raise KeyError("Ticket not found")
        if ticket["state"] not in {"new", "rejected", "awaiting_approval", "handoff"}:
            raise Conflict("This ticket has already entered execution")
        order = self.matching_order(scope, ticket)
        rules = self.rulebook(scope)
        eligible, reason = self.eligibility(ticket, order, rules)
        action = "refund" if eligible else "handoff"
        amount = order["total_cents"] - order["refunded_cents"] if eligible and order else 0
        recommendation = Recommendation.model_validate(
            {
                "action": action,
                "amount_cents": amount,
                "reason": reason,
                "reply": self.refund_reply(amount, order)
                if eligible and order
                else self.demo["reply_templates"][action],
                "confidence": 1.0,
            }
        )
        if use_ai:
            verified_rules, visitor_text = self.model_rulebook(rules, owner)
            raw = await self.ai.complete(
                scope,
                "recommend",
                {"order": order, "rulebook": verified_rules},
                schema=Recommendation.model_json_schema(),
                untrusted={"ticket": ticket, "visitor_edited_rulebook_text": visitor_text},
            )
            try:
                recommendation = Recommendation.model_validate(json.loads(unfenced(raw)))
            except ValueError as exc:
                self.store.audit(
                    scope,
                    "ai_recommendation_invalid",
                    {"ticket": ticket_id, **invalid_shape(raw, exc)},
                )
                raise ValueError("AI recommendation was invalid; no action was taken") from exc
            if recommendation.action == "refund":
                valid, why = self.eligibility(ticket, order, rules, recommendation.amount_cents)
            else:
                valid, why = self.reply_allowed(ticket, rules)
            if (
                valid
                and recommendation.action == "reply"
                and CLAIMED_ACTION.search(plain(recommendation.reply))
            ):
                # A reply-only recommendation moves no money; text saying an action happened is
                # false when sent, so it goes to a person. (A refund's reply is sent after the
                # refund succeeds, so the same words are true there.)
                valid, why = False, "Reply text claims an action that has not happened"
            if (
                valid
                and order
                and recommendation.action == "refund"
                and not describes_only(recommendation.reply, recommendation.amount_cents, order)
            ):
                recommendation.reply = self.refund_reply(recommendation.amount_cents, order)
                self.store.audit(scope, "refund_reply_replaced", {"ticket": ticket_id})
            if (
                not valid
                or recommendation.confidence < rules["confidence_threshold"]
                or recommendation.action == "handoff"
            ):
                recommendation.action = "handoff"
                recommendation.amount_cents = 0
                recommendation.reason = why if not valid else "Recommendation needs human review"
            elif recommendation.action != "refund":
                recommendation.amount_cents = 0
        value = {
            **ticket,
            "recommendation": recommendation.model_dump(),
            "recommendation_source": "claude" if use_ai else "policy_engine",
            "rulebook_version": rules["version"],
            "order_id": order["id"] if order else None,
            "order_version": order["version"] if order else None,
            "state": "handoff" if recommendation.action == "handoff" else "awaiting_approval",
        }
        result = self.store.put(scope, "ticket", ticket_id, value, ticket["version"])
        self.store.audit(
            scope,
            "recommendation_created",
            {
                "ticket": ticket_id,
                "action": recommendation.action,
                "source": value["recommendation_source"],
            },
        )
        if result["state"] == "handoff":
            self.store.put(scope, "human_queue", ticket_id, self.handoff(scope, ticket_id))
            self.store.audit(scope, "human_review_queued", {"ticket": ticket_id})
        return result

    def decide_demo(self, scope: str, ticket_id: str, version: int, decision: str) -> dict:
        # Order balance, approval version and ticket completion change in ONE transaction.
        with self.store.db() as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute(
                "SELECT * FROM records WHERE scope=? AND kind='ticket' AND id=?", (scope, ticket_id)
            ).fetchone()
            if not row:
                raise KeyError("Ticket not found")
            ticket = self.store.decrypt(row["data"])
            if row["version"] != version or ticket["state"] != "awaiting_approval":
                raise Conflict("Approval is stale or this action was already handled")
            self.store.record_capacity(db, scope, 1)
            if not ticket["synthetic"]:
                raise Conflict("Real actions require the owner execution connector")
            rules_row = db.execute(
                "SELECT * FROM records WHERE scope=? AND kind='rulebook' AND id='active'", (scope,)
            ).fetchone()
            if not rules_row or rules_row["version"] != ticket["rulebook_version"]:
                raise Conflict("Policy changed; create a new recommendation")
            rules = self.store.decrypt(rules_row["data"])
            if decision == "reject":
                ticket["state"] = "rejected"
            else:
                rec = ticket["recommendation"]
                if rec["action"] == "refund":
                    order_row = db.execute(
                        "SELECT * FROM records WHERE scope=? AND kind='order' AND id=?",
                        (scope, ticket["order_id"]),
                    ).fetchone()
                    if not order_row or order_row["version"] != ticket["order_version"]:
                        raise Conflict("Order changed; create a new recommendation")
                    order = self.store.decrypt(order_row["data"])
                    valid, why = self.eligibility(ticket, order, rules, rec["amount_cents"])
                    if not valid:
                        raise Conflict(why)
                    order["refunded_cents"] += rec["amount_cents"]
                    db.execute(
                        "UPDATE records SET data=?,version=version+1,updated=? WHERE "
                        "scope=? AND kind='order' AND id=?",
                        (self.store.encrypt(order), time.time(), scope, ticket["order_id"]),
                    )
                ticket["state"] = "completed"
                ticket["execution"] = {
                    "mode": "simulation",
                    "refund_cents": rec["amount_cents"],
                    "reply": rec["reply"],
                    "recipient": ticket["customer"],
                    "external_refund": False,
                    "external_message": False,
                    "approved_at": time.time(),
                }
            db.execute(
                "UPDATE records SET data=?,version=version+1,updated=? "
                "WHERE scope=? AND kind='ticket' AND id=?",
                (self.store.encrypt(ticket), time.time(), scope, ticket_id),
            )
            db.execute(
                "INSERT INTO records VALUES (?,?,?,?,?,?)",
                (
                    scope,
                    "audit",
                    secrets.token_hex(16),
                    self.store.encrypt(
                        {
                            "event": "owner_" + decision,
                            "detail": {"ticket": ticket_id, "mode": "simulation"},
                            "time": time.time(),
                        }
                    ),
                    1,
                    time.time(),
                ),
            )
        return {**ticket, "id": ticket_id, "version": version + 1}

    def handoff(self, scope: str, ticket_id: str) -> dict[str, Any]:
        ticket = self.store.get(scope, "ticket", ticket_id)
        if not ticket:
            raise KeyError("Ticket not found")
        return {
            "ticket": ticket,
            "order": self.matching_order(scope, ticket),
            "rulebook_version": self.rulebook(scope)["version"],
            "conversation": list(reversed(self.store.list(scope, "message"))),
            "audit": list(reversed(self.store.list(scope, "audit"))),
            "delivery": "Prepared for owner download; no human notification sent",
        }
