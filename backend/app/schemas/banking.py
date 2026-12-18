import re
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

ACCOUNT_NUMBER_RE = re.compile(r"^\d{12}$")


class AccountCreate(BaseModel):
    account_name: str = Field(min_length=2, max_length=60)
    opening_balance: Decimal = Field(default=Decimal("0.00"), ge=0, max_digits=15, decimal_places=2)

    @field_validator("account_name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        v = " ".join(v.split())
        if len(v) < 2:
            raise ValueError("Enter an account name")
        return v


class AccountOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    account_number: str
    account_name: str
    balance: Decimal
    currency: str
    created_at: datetime


class AccountLookupOut(BaseModel):
    account_number: str
    holder_name: str
    is_own: bool


class TransferCreate(BaseModel):
    sender_account_id: str
    receiver_account_number: str
    amount: Decimal = Field(gt=0, max_digits=15, decimal_places=2)
    note: str | None = Field(default=None, max_length=140)

    @field_validator("receiver_account_number")
    @classmethod
    def normalise_number(cls, v: str) -> str:
        v = re.sub(r"[\s-]", "", v)
        if not ACCOUNT_NUMBER_RE.match(v):
            raise ValueError("Account number must be 12 digits")
        return v

    @field_validator("note")
    @classmethod
    def clean_note(cls, v: str | None) -> str | None:
        v = (v or "").strip()
        return v or None


class TransferOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    reference: str
    sender_account_id: str
    receiver_account_id: str
    amount: Decimal
    note: str | None
    status: str
    created_at: datetime


class TransactionOut(BaseModel):
    id: str
    reference: str
    entry_type: Literal["OPENING", "TRANSFER"]
    direction: Literal["DEBIT", "CREDIT"]
    amount: Decimal
    balance_after: Decimal
    status: str
    note: str | None
    created_at: datetime
    account_id: str
    account_name: str
    account_number: str
    counterparty_name: str | None
    counterparty_account_number: str | None


class TransactionPage(BaseModel):
    items: list[TransactionOut]
    total: int
    limit: int
    offset: int
