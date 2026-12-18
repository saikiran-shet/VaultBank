from datetime import date, datetime, time, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Response
from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session, aliased

from app.api.deps import current_user
from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import create_access_token, hash_password, verify_password
from app.models.entities import Account, LedgerEntry, Transfer, User
from app.schemas.auth import LoginIn, RegisterIn, TokenOut, UserOut
from app.schemas.banking import (
    AccountCreate,
    AccountLookupOut,
    AccountOut,
    TransactionOut,
    TransactionPage,
    TransferCreate,
    TransferOut,
)
from app.services.transfers import execute_transfer, open_account

router = APIRouter()


# ---------- auth ----------
@router.post("/auth/register", response_model=TokenOut, status_code=201)
def register(payload: RegisterIn, db: Session = Depends(get_db)):
    email = payload.email.lower()
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(409, "An account with this email already exists")
    user = User(full_name=payload.full_name, email=email, password_hash=hash_password(payload.password))
    db.add(user)
    db.commit()
    return TokenOut(access_token=create_access_token(user.id), user=UserOut.model_validate(user))


@router.post("/auth/login", response_model=TokenOut)
def login(payload: LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email.lower()))
    if not verify_password(payload.password, user.password_hash if user else None) or user is None:
        raise HTTPException(401, "Email or password is incorrect")
    if not user.is_active:
        raise HTTPException(403, "This user is disabled")
    return TokenOut(access_token=create_access_token(user.id), user=UserOut.model_validate(user))


@router.get("/auth/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user


# ---------- accounts ----------
@router.get("/accounts", response_model=list[AccountOut])
def list_accounts(db: Session = Depends(get_db), user: User = Depends(current_user)):
    stmt = select(Account).where(Account.owner_id == user.id).order_by(Account.created_at, Account.id)
    return list(db.scalars(stmt))


@router.post("/accounts", response_model=AccountOut, status_code=201)
def create_account(payload: AccountCreate, db: Session = Depends(get_db), user: User = Depends(current_user)):
    settings = get_settings()
    if payload.opening_balance > settings.max_opening_balance:
        raise HTTPException(422, f"Opening balance cannot exceed {settings.max_opening_balance:,}")
    return open_account(db, user, payload.account_name, payload.opening_balance, settings.max_accounts_per_user)


@router.get("/accounts/lookup", response_model=AccountLookupOut)
def lookup_account(
    number: str = Query(min_length=12, max_length=20),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    digits = "".join(ch for ch in number if ch.isdigit())
    account = db.scalar(select(Account).where(Account.account_number == digits))
    if account is None:
        raise HTTPException(404, "No account found with this number")
    owner = db.get(User, account.owner_id)
    return AccountLookupOut(
        account_number=account.account_number,
        holder_name=owner.full_name,
        is_own=account.owner_id == user.id,
    )


@router.get("/accounts/{account_id}", response_model=AccountOut)
def get_account(account_id: str, db: Session = Depends(get_db), user: User = Depends(current_user)):
    account = db.get(Account, account_id)
    if account is None or account.owner_id != user.id:
        raise HTTPException(404, "Account not found")
    return account


# ---------- transfers ----------
@router.post("/transfers", response_model=TransferOut, status_code=201)
def create_transfer(
    payload: TransferCreate,
    response: Response,
    idempotency_key: str = Header(alias="Idempotency-Key", min_length=8, max_length=100),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    transfer, created = execute_transfer(
        db,
        user,
        sender_account_id=payload.sender_account_id,
        receiver_account_number=payload.receiver_account_number,
        amount=payload.amount,
        note=payload.note,
        idempotency_key=idempotency_key,
    )
    if not created:
        response.status_code = 200
    return transfer


# ---------- transactions ----------
@router.get("/transactions", response_model=TransactionPage)
def list_transactions(
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
    account_id: str | None = None,
    direction: Literal["DEBIT", "CREDIT"] | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    q: str | None = Query(default=None, max_length=60),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    Counter = aliased(Account)
    CounterLedger = aliased(LedgerEntry)
    CounterOwner = aliased(User)

    conditions = [Account.owner_id == user.id]
    if account_id:
        conditions.append(LedgerEntry.account_id == account_id)
    if direction:
        conditions.append(LedgerEntry.direction == direction)
    if date_from:
        conditions.append(LedgerEntry.created_at >= datetime.combine(date_from, time.min, tzinfo=timezone.utc))
    if date_to:
        conditions.append(
            LedgerEntry.created_at < datetime.combine(date_to + timedelta(days=1), time.min, tzinfo=timezone.utc)
        )
    if q:
        like = f"%{q.strip()}%"
        conditions.append(or_(LedgerEntry.reference.ilike(like), Transfer.note.ilike(like)))

    base = (
        select(LedgerEntry, Account, Transfer, Counter, CounterOwner)
        .join(Account, Account.id == LedgerEntry.account_id)
        .outerjoin(Transfer, Transfer.id == LedgerEntry.transfer_id)
        .outerjoin(
            CounterLedger,
            and_(CounterLedger.transfer_id == LedgerEntry.transfer_id, CounterLedger.id != LedgerEntry.id),
        )
        .outerjoin(Counter, Counter.id == CounterLedger.account_id)
        .outerjoin(CounterOwner, CounterOwner.id == Counter.owner_id)
        .where(and_(*conditions))
    )
    total = db.scalar(select(func.count()).select_from(base.with_only_columns(LedgerEntry.id).subquery())) or 0
    rows = db.execute(base.order_by(LedgerEntry.created_at.desc(), LedgerEntry.id.desc()).limit(limit).offset(offset))

    items = [
        TransactionOut(
            id=entry.id,
            reference=entry.reference,
            entry_type=entry.entry_type,
            direction=entry.direction,
            amount=entry.amount,
            balance_after=entry.balance_after,
            status=transfer.status if transfer else "completed",
            note=transfer.note if transfer else "Opening balance",
            created_at=entry.created_at,
            account_id=account.id,
            account_name=account.account_name,
            account_number=account.account_number,
            counterparty_name=owner.full_name if owner else None,
            counterparty_account_number=counter.account_number if counter else None,
        )
        for entry, account, transfer, counter, owner in rows
    ]
    return TransactionPage(items=items, total=total, limit=limit, offset=offset)
