"""Create a demo user with two funded accounts. Usage: python -m app.scripts_seed"""
from decimal import Decimal

from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models.entities import User
from app.services.transfers import open_account

DEMO_EMAIL = "demo@vaultbank.app"
DEMO_PASSWORD = "DemoPassword123"


def main() -> None:
    with SessionLocal() as db:
        if db.scalar(select(User.id).where(User.email == DEMO_EMAIL)):
            print("Demo user already exists")
            return
        user = User(full_name="Demo User", email=DEMO_EMAIL, password_hash=hash_password(DEMO_PASSWORD))
        db.add(user)
        db.commit()
        open_account(db, user, "Salary", Decimal("50000.00"), 10)
        open_account(db, user, "Savings", Decimal("10000.00"), 10)
        print(f"Created {DEMO_EMAIL} / {DEMO_PASSWORD}")


if __name__ == "__main__":
    main()
