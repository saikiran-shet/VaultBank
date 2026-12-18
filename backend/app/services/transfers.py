import logging
import secrets
import string
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.entities import Account, LedgerEntry, Transfer, User

log = logging.getLogger("vaultbank.transfers")


def new_reference(prefix: str = "TX") -> str:
    return prefix + secrets.token_hex(8).upper()


def generate_account_number(db: Session) -> str:
    for _ in range(20):
        candidate = "".join(secrets.choice(string.digits) for _ in range(12))
        if candidate[0] == "0":
            continue
        if not db.scalar(select(Account.id).where(Account.account_number == candidate)):
            return candidate
    raise HTTPException(503, "Could not allocate an account number. Try again.")


def open_account(db: Session, user: User, name: str, opening_balance: Decimal, max_accounts: int) -> Account:
    count = len(list(db.scalars(select(Account.id).where(Account.owner_id == user.id))))
    if count >= max_accounts:
        raise HTTPException(400, f"You can have up to {max_accounts} accounts")

    account = Account(
        owner_id=user.id,
        account_number=generate_account_number(db),
        account_name=name,
        balance=opening_balance,
    )
    db.add(account)
    db.flush()
    if opening_balance > 0:
        db.add(
            LedgerEntry(
                account_id=account.id,
                entry_type="OPENING",
                direction="CREDIT",
                amount=opening_balance,
                balance_after=opening_balance,
                reference=new_reference("OP"),
            )
        )
    db.commit()
    db.refresh(account)
    return account


def _existing_transfer(db: Session, user_id: str, key: str) -> Transfer | None:
    return db.scalar(select(Transfer).where(Transfer.initiated_by == user_id, Transfer.idempotency_key == key))


def _same_request(prior: Transfer, sender_id: str, receiver_id: str, amount: Decimal) -> bool:
    return (
        prior.sender_account_id == sender_id
        and prior.receiver_account_id == receiver_id
        and prior.amount == amount
    )


def execute_transfer(
    db: Session,
    user: User,
    *,
    sender_account_id: str,
    receiver_account_number: str,
    amount: Decimal,
    note: str | None,
    idempotency_key: str,
) -> tuple[Transfer, bool]:
    """Move money atomically. Returns (transfer, created). created=False means an idempotent replay."""
    receiver_id = db.scalar(select(Account.id).where(Account.account_number == receiver_account_number))
    if receiver_id is None:
        raise HTTPException(404, "Recipient account not found")

    prior = _existing_transfer(db, user.id, idempotency_key)
    if prior:
        if not _same_request(prior, sender_account_id, receiver_id, amount):
            raise HTTPException(409, "This request key was already used for a different transfer")
        return prior, False

    if sender_account_id == receiver_id:
        raise HTTPException(422, "Choose a different recipient account")

    try:
        # Lock both rows in a fixed order so concurrent opposite transfers cannot deadlock.
        ids = sorted([sender_account_id, receiver_id])
        locked = {
            a.id: a
            for a in db.scalars(
                select(Account)
                .where(Account.id.in_(ids))
                .order_by(Account.id)
                .with_for_update()
                .execution_options(populate_existing=True)  # always read balances after the lock is held
            )
        }
        sender = locked.get(sender_account_id)
        receiver = locked.get(receiver_id)
        if sender is None or sender.owner_id != user.id:
            raise HTTPException(404, "Sender account not found")
        if receiver is None:
            raise HTTPException(404, "Recipient account not found")
        if sender.balance < amount:
            raise HTTPException(400, "Insufficient balance")

        sender.balance = sender.balance - amount
        receiver.balance = receiver.balance + amount

        transfer = Transfer(
            reference=new_reference("TX"),
            initiated_by=user.id,
            sender_account_id=sender.id,
            receiver_account_id=receiver.id,
            amount=amount,
            note=note,
            idempotency_key=idempotency_key,
            status="completed",
        )
        db.add(transfer)
        db.flush()
        db.add_all(
            [
                LedgerEntry(
                    account_id=sender.id,
                    transfer_id=transfer.id,
                    entry_type="TRANSFER",
                    direction="DEBIT",
                    amount=amount,
                    balance_after=sender.balance,
                    reference=transfer.reference,
                ),
                LedgerEntry(
                    account_id=receiver.id,
                    transfer_id=transfer.id,
                    entry_type="TRANSFER",
                    direction="CREDIT",
                    amount=amount,
                    balance_after=receiver.balance,
                    reference=transfer.reference,
                ),
            ]
        )
        db.commit()
        db.refresh(transfer)
        log.info("transfer completed", extra={"reference": transfer.reference, "user_id": user.id})
        return transfer, True
    except IntegrityError:
        # Two identical requests raced past the replay check; the unique key let exactly one win.
        db.rollback()
        prior = _existing_transfer(db, user.id, idempotency_key)
        if prior and _same_request(prior, sender_account_id, receiver_id, amount):
            return prior, False
        raise HTTPException(409, "Transfer could not be completed. Try again.")
    except Exception:
        db.rollback()
        raise
