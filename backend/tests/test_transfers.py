import threading
from decimal import Decimal

from sqlalchemy import func, select

from app.core.database import SessionLocal
from app.models.entities import Account, LedgerEntry
from tests.conftest import make_account

URL = "/api/v1/transfers"


def send(client, headers, sender, receiver_number, amount, key="key-00000001", note=None):
    body = {"sender_account_id": sender["id"], "receiver_account_number": receiver_number, "amount": amount, "note": note}
    return client.post(URL, json=body, headers={**headers, "Idempotency-Key": key})


def balances(client, headers):
    return {a["id"]: a["balance"] for a in client.get("/api/v1/accounts", headers=headers).json()}


def test_transfer_between_users_moves_money(client, alice, bob):
    a = make_account(client, alice, "Alpha", "1000.00")
    b = make_account(client, bob, "Bravo", "50.00")
    r = send(client, alice, a, b["account_number"], "250.25", note="Rent")
    assert r.status_code == 201, r.text
    assert r.json()["status"] == "completed" and r.json()["reference"].startswith("TX")
    assert balances(client, alice)[a["id"]] == "749.75"
    assert balances(client, bob)[b["id"]] == "300.25"


def test_transfer_between_own_accounts(client, alice):
    a = make_account(client, alice, "Alpha", "100.00")
    b = make_account(client, alice, "Beta", "0")
    assert send(client, alice, a, b["account_number"], "40").status_code == 201
    assert balances(client, alice) == {a["id"]: "60.00", b["id"]: "40.00"}


def test_insufficient_balance_rejected_and_nothing_changes(client, alice, bob):
    a = make_account(client, alice, "Alpha", "100.00")
    b = make_account(client, bob, "Bravo", "0")
    r = send(client, alice, a, b["account_number"], "100.01")
    assert r.status_code == 400 and "Insufficient" in r.json()["detail"]
    assert balances(client, alice)[a["id"]] == "100.00"
    assert client.get("/api/v1/transactions", headers=bob).json()["total"] == 0


def test_invalid_amounts_rejected(client, alice, bob):
    a = make_account(client, alice, "Alpha", "100.00")
    b = make_account(client, bob, "Bravo", "0")
    for amount in ("0", "-5", "1.005", "abc"):
        assert send(client, alice, a, b["account_number"], amount).status_code == 422


def test_cannot_send_from_someone_elses_account(client, alice, bob):
    a = make_account(client, alice, "Alpha", "100.00")
    b = make_account(client, bob, "Bravo", "100.00")
    r = send(client, bob, a, b["account_number"], "10")
    assert r.status_code == 404
    assert balances(client, alice)[a["id"]] == "100.00"


def test_same_account_and_unknown_recipient_rejected(client, alice):
    a = make_account(client, alice, "Alpha", "100.00")
    assert send(client, alice, a, a["account_number"], "5").status_code == 422
    assert send(client, alice, a, "123456789012", "5").status_code == 404
    assert send(client, alice, a, "1234", "5").status_code == 422


def test_idempotent_replay_does_not_double_charge(client, alice, bob):
    a = make_account(client, alice, "Alpha", "100.00")
    b = make_account(client, bob, "Bravo", "0")
    first = send(client, alice, a, b["account_number"], "30", key="same-key-123")
    second = send(client, alice, a, b["account_number"], "30", key="same-key-123")
    assert first.status_code == 201 and second.status_code == 200
    assert first.json()["id"] == second.json()["id"]
    assert balances(client, alice)[a["id"]] == "70.00"


def test_idempotency_key_reuse_with_different_payload_conflicts(client, alice, bob):
    a = make_account(client, alice, "Alpha", "100.00")
    b = make_account(client, bob, "Bravo", "0")
    send(client, alice, a, b["account_number"], "30", key="same-key-123")
    assert send(client, alice, a, b["account_number"], "31", key="same-key-123").status_code == 409


def test_missing_idempotency_key_rejected(client, alice, bob):
    a = make_account(client, alice, "Alpha", "100.00")
    b = make_account(client, bob, "Bravo", "0")
    body = {"sender_account_id": a["id"], "receiver_account_number": b["account_number"], "amount": "1"}
    assert client.post(URL, json=body, headers=alice).status_code == 422


def test_history_shows_incoming_and_outgoing(client, alice, bob):
    a = make_account(client, alice, "Alpha", "100.00")
    b = make_account(client, bob, "Bravo", "0")
    send(client, alice, a, b["account_number"], "30", note="Lunch")
    out = client.get("/api/v1/transactions", headers=alice).json()["items"]
    inc = client.get("/api/v1/transactions", headers=bob).json()["items"]
    sent = next(t for t in out if t["entry_type"] == "TRANSFER")
    got = inc[0]
    assert sent["direction"] == "DEBIT" and sent["counterparty_name"] == "Bob Menon"
    assert got["direction"] == "CREDIT" and got["counterparty_name"] == "Alice Rao"
    assert got["note"] == "Lunch" and got["reference"] == sent["reference"]
    assert got["balance_after"] == "30.00"


def test_transaction_filters(client, alice, bob):
    a = make_account(client, alice, "Alpha", "100.00")
    b = make_account(client, bob, "Bravo", "0")
    send(client, alice, a, b["account_number"], "10", key="key-00000001", note="coffee")
    send(client, alice, a, b["account_number"], "20", key="key-00000002", note="books")
    base = "/api/v1/transactions"
    assert client.get(base, params={"direction": "DEBIT"}, headers=alice).json()["total"] == 2
    assert client.get(base, params={"direction": "CREDIT"}, headers=alice).json()["total"] == 1  # opening
    assert client.get(base, params={"q": "book"}, headers=alice).json()["total"] == 1
    assert client.get(base, params={"account_id": a["id"], "limit": 1}, headers=alice).json()["items"].__len__() == 1
    assert client.get(base, params={"date_from": "2999-01-01"}, headers=alice).json()["total"] == 0


def test_ledger_reconciles_with_balances(client, alice, bob):
    a = make_account(client, alice, "Alpha", "500.00")
    b = make_account(client, bob, "Bravo", "100.00")
    for i, amt in enumerate(["10.10", "20.20", "30.30"]):
        send(client, alice, a, b["account_number"], amt, key=f"key-0000000{i}")
    send(client, bob, b, a["account_number"], "5.05", key="key-bob-0001")
    with SessionLocal() as db:
        for acc in db.scalars(select(Account)):
            credits = db.scalar(select(func.coalesce(func.sum(LedgerEntry.amount), 0)).where(LedgerEntry.account_id == acc.id, LedgerEntry.direction == "CREDIT"))
            debits = db.scalar(select(func.coalesce(func.sum(LedgerEntry.amount), 0)).where(LedgerEntry.account_id == acc.id, LedgerEntry.direction == "DEBIT"))
            assert Decimal(credits) - Decimal(debits) == acc.balance
        total = db.scalar(select(func.sum(Account.balance)))
        assert total == Decimal("600.00")


def test_concurrent_transfers_never_overdraw(client, alice, bob):
    """Row locks: 10 parallel transfers of 30 from a balance of 100 -> exactly 3 succeed."""
    a = make_account(client, alice, "Alpha", "100.00")
    b = make_account(client, bob, "Bravo", "0")
    results = []

    def worker(i):
        results.append(send(client, alice, a, b["account_number"], "30", key=f"parallel-key-{i:03d}").status_code)

    threads = [threading.Thread(target=worker, args=(i,)) for i in range(10)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert results.count(201) == 3 and results.count(400) == 7
    assert balances(client, alice)[a["id"]] == "10.00"
    assert balances(client, bob)[b["id"]] == "90.00"


def test_concurrent_duplicate_requests_charge_once(client, alice, bob):
    a = make_account(client, alice, "Alpha", "100.00")
    b = make_account(client, bob, "Bravo", "0")
    results = []

    def worker():
        results.append(send(client, alice, a, b["account_number"], "40", key="dup-key-000001").status_code)

    threads = [threading.Thread(target=worker) for _ in range(8)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert set(results) <= {200, 201} and results.count(201) >= 1
    assert balances(client, alice)[a["id"]] == "60.00"
