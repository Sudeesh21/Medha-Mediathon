import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.database import Base, engine, SessionLocal, migrate_db
from app.routes import user, records, access, ai, appointments
from app import models, auth
from app.create_test_users import seed_test_users

app = FastAPI(title="HealthBlocks API", version="1.0.0")

# ── CORS ──────────────────────────────────────────────────────────────────────
ALLOWED_ORIGINS = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:3000,http://localhost:5173,http://127.0.0.1:5173,http://localhost:8000,http://127.0.0.1:8000",
).split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Database ──────────────────────────────────────────────────────────────────
migrate_db()
seed_test_users()

# ── Static file serving ───────────────────────────────────────────────────────
os.makedirs("uploads", exist_ok=True)
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

# ── Routers ───────────────────────────────────────────────────────────────────
app.include_router(user.router)
app.include_router(records.router)
app.include_router(access.router)
app.include_router(ai.router)
app.include_router(appointments.router)


@app.get("/")
def home():
    return {"message": "HealthBlocks API running"}


@app.get("/health")
def health():
    return {"status": "ok"}