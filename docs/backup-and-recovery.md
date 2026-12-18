# Database backup and recovery

All VaultBank data (users, accounts, transfers, ledger) lives in PostgreSQL.

## Production (Neon)

- Neon keeps a continuous history of changes. Use **Branches → Restore** in the Neon console to restore to any point inside your plan's retention window.
- Before a risky change, create a branch from the production branch. It is an instant, isolated copy.
- Take a logical backup as well, so you are not tied to one provider:

```bash
pg_dump "$DIRECT_DATABASE_URL" --format=custom --no-owner --file=vaultbank-$(date +%F).dump
```

Store dumps in a location separate from the database account, and test restores regularly.

## Local (Docker Compose)

Backup:

```bash
docker compose exec -T db pg_dump -U vaultbank --format=custom vaultbank > vaultbank.dump
```

Restore into a running stack (this replaces existing data):

```bash
docker compose exec -T db dropdb -U vaultbank --if-exists vaultbank
docker compose exec -T db createdb -U vaultbank vaultbank
docker compose exec -T db pg_restore -U vaultbank -d vaultbank --no-owner < vaultbank.dump
```

`docker compose down -v` deletes the local database volume. Take a backup first if you want to keep the data.

## Verifying a restore

Balances must equal the sum of their ledger entries. Run this after any restore; it returns no rows when the data is consistent:

```sql
SELECT a.account_number, a.balance,
       COALESCE(SUM(CASE l.direction WHEN 'CREDIT' THEN l.amount ELSE -l.amount END), 0) AS ledger_balance
FROM accounts a
LEFT JOIN ledger_entries l ON l.account_id = a.id
GROUP BY a.id
HAVING a.balance <> COALESCE(SUM(CASE l.direction WHEN 'CREDIT' THEN l.amount ELSE -l.amount END), 0);
```
