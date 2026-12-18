from tests.conftest import make_account


def test_create_account_with_unique_numbers(client, alice):
    a = make_account(client, alice, "One", "500.00")
    b = make_account(client, alice, "Two", "0")
    assert a["account_number"] != b["account_number"]
    assert len(a["account_number"]) == 12 and a["account_number"].isdigit()
    assert a["balance"] == "500.00"


def test_negative_and_excess_precision_balance_rejected(client, alice):
    for bad in ("-1", "10.999"):
        r = client.post("/api/v1/accounts", json={"account_name": "X1", "opening_balance": bad}, headers=alice)
        assert r.status_code == 422


def test_users_only_see_their_own_accounts(client, alice, bob):
    a = make_account(client, alice)
    assert client.get("/api/v1/accounts", headers=bob).json() == []
    assert client.get(f"/api/v1/accounts/{a['id']}", headers=bob).status_code == 404
    assert client.get(f"/api/v1/accounts/{a['id']}", headers=alice).status_code == 200


def test_account_limit(client, alice):
    for i in range(10):
        make_account(client, alice, f"Acc {i}", "0")
    r = client.post("/api/v1/accounts", json={"account_name": "Eleven", "opening_balance": "0"}, headers=alice)
    assert r.status_code == 400


def test_lookup_returns_holder_name(client, alice, bob):
    b = make_account(client, bob, "Bob main")
    r = client.get("/api/v1/accounts/lookup", params={"number": b["account_number"]}, headers=alice)
    assert r.status_code == 200
    assert r.json()["holder_name"] == "Bob Menon" and r.json()["is_own"] is False
    assert client.get("/api/v1/accounts/lookup", params={"number": "999999999999"}, headers=alice).status_code == 404
