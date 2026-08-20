from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, declarative_base
import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env.local")
load_dotenv(BASE_DIR / ".env")
load_dotenv(".env.local")
load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./healthblocks.db")

# connect_args only needed for SQLite
connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(DATABASE_URL, connect_args=connect_args)

SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)

Base = declarative_base()


def migrate_db():
    """Ensure all required tables and columns exist in SQLite database."""
    Base.metadata.create_all(bind=engine)
    
    if DATABASE_URL.startswith("sqlite"):
        with engine.connect() as conn:
            # 1. Users table columns
            try:
                res = conn.execute(text("PRAGMA table_info(users)"))
                existing_cols = {row[1] for row in res.fetchall()}
                needed_user_cols = {
                    "phone": "TEXT DEFAULT ''",
                    "date_of_birth": "TEXT DEFAULT ''",
                    "gender": "TEXT DEFAULT ''",
                    "blood_group": "TEXT DEFAULT ''",
                    "address": "TEXT DEFAULT ''",
                    "emergency_contact": "TEXT DEFAULT ''",
                    "emergency_phone": "TEXT DEFAULT ''",
                    "allergies": "TEXT DEFAULT ''",
                    "medical_conditions": "TEXT DEFAULT ''",
                    "current_medications": "TEXT DEFAULT ''",
                    "insurance_provider": "TEXT DEFAULT ''",
                    "insurance_id": "TEXT DEFAULT ''",
                    "specialty": "TEXT DEFAULT ''",
                    "hospital": "TEXT DEFAULT ''",
                    "license_id": "TEXT DEFAULT ''",
                    "experience_years": "TEXT DEFAULT ''",
                }
                for col_name, col_type in needed_user_cols.items():
                    if col_name not in existing_cols:
                        conn.execute(text(f"ALTER TABLE users ADD COLUMN {col_name} {col_type}"))
                conn.commit()
            except Exception as e:
                print(f"[db migration users] {e}")

            # 2. Records table columns
            try:
                res = conn.execute(text("PRAGMA table_info(records)"))
                existing_cols = {row[1] for row in res.fetchall()}
                needed_record_cols = {
                    "file_hash": "TEXT DEFAULT ''",
                    "blockchain_tx_hash": "TEXT DEFAULT ''",
                    "is_verified": "BOOLEAN DEFAULT 1",
                    "encryption_key": "TEXT DEFAULT ''",
                }
                for col_name, col_type in needed_record_cols.items():
                    if col_name not in existing_cols:
                        conn.execute(text(f"ALTER TABLE records ADD COLUMN {col_name} {col_type}"))
                conn.commit()
            except Exception as e:
                print(f"[db migration records] {e}")


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()