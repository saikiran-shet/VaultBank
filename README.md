# VaultBank

A banking simulation for managing accounts and transferring money between them. Register, open accounts, send money to any VaultBank account number, and review the full transaction history. Light and dark themes, responsive layout.

VaultBank is a simulation. It is not connected to any bank or payment network and does not move real money.

| Layer | Technology |
| --- | --- |
| Frontend | React, TypeScript, Tailwind CSS, Vite |
| Backend | Python, FastAPI, SQLAlchemy, Alembic |
| Database | PostgreSQL (Neon in production) |
| Delivery | Docker, Docker Compose, GitHub Actions, Vercel |

## Run locally with Docker

Requires Docker with Compose.

```bash
git clone <your-repo-url> vaultbank
cd vaultbank
docker compose up --build
```

- App: http://localhost:5173
- API docs: http://localhost:8000/docs (development mode only)

The database is created and migrated automatically on first start, and its data persists in a Docker volume. Defaults work out of the box. To change the secret key or database password, copy `.env.example` to `.env` and edit it.

Stop with `docker compose down`. Add `-v` to also delete the local data.

### Sample data (optional)

```bash
docker compose exec backend python -m app.scripts_seed
```

Creates `demo@vaultbank.app` with password `DemoPassword123` and two funded accounts.

## Demo flow

1. Open http://localhost:5173, choose **Create account**, and register as *Asha* (password of 10+ characters).
2. Create an account **Salary** with an opening balance of `25000`.
3. Sign out, register a second user, *Ravi*, and create an account **Everyday** with `500`. Copy its 12-digit account number.
4. Sign in as Asha, open **Transfer**, paste Ravi's account number. His name appears as confirmation.
5. Enter `1250.50`, add a note, choose **Review transfer**, then **Confirm transfer**. The confirmation shows the reference and new balance.
6. Open **Transactions**: the outgoing transfer is listed. Select it for full details.
7. Sign in as Ravi: the same transfer appears as incoming, and his balance has increased.
8. Try sending more than the balance: the form blocks it, and the API rejects it with no change to either account.

## Run without Docker

Needs Python 3.12, Node 22 and a PostgreSQL database.

```bash
# backend
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env          # set DATABASE_URL and SECRET_KEY
alembic upgrade head
uvicorn app.main:app --reload   # http://localhost:8000

# frontend (second terminal)
cd frontend
npm install
npm run dev                     # http://localhost:5173, proxies /api to :8000
```

## Tests

Backend tests run against a real PostgreSQL database, because they verify row locking and concurrency.

```bash
createdb vaultbank_test
cd backend
export DATABASE_URL=postgresql+psycopg://USER:PASSWORD@localhost:5432/vaultbank_test
export SECRET_KEY=any-test-secret-of-at-least-32-characters
pytest -q
```

```bash
cd frontend && npm test
```

The backend suite covers registration and Argon2id hashing, authorization boundaries, transfers (insufficient balance, invalid amounts, foreign accounts), idempotent replays, ledger reconciliation, 10 parallel transfers on one balance, and 8 parallel duplicate requests. GitHub Actions runs both suites, checks that migrations apply and roll back, and builds the frontend on every push.

## How money moves

- Each transfer runs in one database transaction. Both account rows are locked (`SELECT ... FOR UPDATE`) in a fixed order, so concurrent transfers cannot overdraw an account or deadlock.
- Every transfer writes a debit and a credit ledger entry. An account's balance always equals its credits minus its debits.
- A `CHECK (balance >= 0)` constraint is a second line of defence behind the application check.
- Money is `NUMERIC(15,2)` in the database and `Decimal` in Python. Floats are never used for amounts. The browser compares amounts in integer paise.
- `POST /transfers` requires an `Idempotency-Key` header. Replaying the same key and payload returns the original transfer; reusing a key with a different payload returns `409`. A unique constraint settles simultaneous duplicates.
- Transfers can only be started from an account you own. Recipients are identified by account number.

## API

Base path `/api/v1`. All routes except `auth/*` need `Authorization: Bearer <token>`.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/auth/register`, `/auth/login` | Create user / sign in |
| GET | `/auth/me` | Current user |
| GET, POST | `/accounts` | List / create accounts |
| GET | `/accounts/{id}` | Account details (own accounts only) |
| GET | `/accounts/lookup?number=` | Recipient name for an account number |
| POST | `/transfers` | Transfer money (`Idempotency-Key` required) |
| GET | `/transactions` | History. Filters: `account_id`, `direction`, `date_from`, `date_to`, `q`, `limit`, `offset` |

Health: `GET /health` (liveness), `GET /health/ready` (checks the database). Logs are JSON, one line per request, with a request ID that is also returned in the `X-Request-ID` header.

## Deploy to Vercel with Neon

Create two Vercel projects from the same GitHub repository, and a Neon database.

**1. Database (Neon)**
Create a project and copy two connection strings: the pooled one (runtime) and the direct one (migrations).

**2. Backend: Vercel project, root directory `backend`**

| Variable | Value |
| --- | --- |
| `APP_ENV` | `production` |
| `SECRET_KEY` | 48+ random characters |
| `DATABASE_URL` | Neon **pooled** connection string |
| `CORS_ORIGINS` | the frontend's public URL, e.g. `https://vaultbank.vercel.app` |

**3. Frontend: Vercel project, root directory `frontend`**

| Variable | Value |
| --- | --- |
| `VITE_API_URL` | `https://<backend-project>.vercel.app/api/v1` |

**4. Migrate**
Add the repository secrets `PRODUCTION_DATABASE_URL` (Neon **direct** string) and `SECRET_KEY`, then run the **Migrate production database** workflow from the Actions tab. Run it again after any release that adds migrations.

**5. Verify**
Open `https://<backend>.vercel.app/health/ready`, then register on the frontend URL.

## Publish Docker images

Add the repository secrets `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN`. Every push to `main` that passes tests publishes `vaultbank-backend` and `vaultbank-frontend` to Docker Hub, tagged `latest` and with the commit SHA.

## Security notes

- Passwords are hashed with Argon2id. Login responses are identical for unknown emails and wrong passwords.
- Production refuses to start with a `SECRET_KEY` shorter than 32 characters, and hides the interactive API docs.
- Users can only read their own accounts and only send from their own accounts. Other users' accounts are visible only as a name when entering a recipient.
- All input is validated server-side; the browser validation is a convenience.
- The access token is a 60-minute JWT kept in browser storage. A production system would add refresh-token rotation, rate limiting and email verification, which are out of scope here.

## Backups

See [docs/backup-and-recovery.md](docs/backup-and-recovery.md).

## Project layout

```
backend/    FastAPI app, SQLAlchemy models, Alembic migrations, pytest suite
frontend/   React app (Vite, Tailwind), Vitest suite, nginx config
docs/       Backup and recovery
.github/    CI, Docker Hub publishing, production migration workflow
```
