# Squad4 - HealthChain

WitchHunt Hackathon Prototype Development - HealthChain

This project presents a secure and intelligent Medical Record Management System designed to help patients and healthcare providers manage medical data efficiently. The platform allows patients to store and organize their medical documents such as lab reports, prescriptions, and scan results in a centralized digital system. Doctors can securely access these records with patient permission, enabling faster and more informed medical decisions. The system integrates Artificial Intelligence to classify medical documents, summarize patient history, and detect anomalies in health data. Additionally, modern security techniques are implemented to ensure patient privacy and data integrity.

---

## 📁 Project Structure

```text
squad4/
├── .env.example             # Backend environment template
├── .env                     # Backend environment configuration
├── README.md                # Project documentation
├── agents.md                # Project architecture & engineering guidelines
├── app/                     # FastAPI Backend
│   ├── __init__.py
│   ├── main.py              # FastAPI entry point & CORS
│   ├── auth.py              # JWT authentication & password hashing
│   ├── database.py          # SQLAlchemy SQLite / PostgreSQL setup
│   ├── models.py            # Database models (User, MedicalRecord, AccessRequest)
│   ├── schemas.py           # Pydantic schemas
│   ├── requirements.txt     # Python dependencies
│   ├── create_test_users.py # Seeding script for test accounts
│   └── routes/              # API route controllers
│       ├── user.py          # /api/register, /api/login, /api/profile
│       ├── records.py       # /api/records/upload, /api/records/{id}, download
│       ├── access.py        # /api/request-access, /api/approve, /api/my-patients
│       └── ai.py            # /api/ai/chat (Gemini API proxy)
└── frontend-squad4/         # React + Vite + TanStack Router Frontend
    ├── .env.example         # Frontend environment template
    ├── .env.local           # Frontend environment configuration
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── components/      # UI components & layout
        ├── lib/             # API client, auth state, encryption utils
        ├── routes/          # TanStack file-based routes
        └── services/        # Service layer & Auth context
```

---

## 🚀 Running the Project

### 1. Backend (FastAPI)

```bash
# 1. Install dependencies
pip install -r app/requirements.txt

# 2. Seed test accounts (optional, auto-seeded on startup)
python app/create_test_users.py

# 3. Start the backend server (from project root)
uvicorn app.main:app --reload --port 8000
```

- API Base URL: `http://127.0.0.1:8000`
- Interactive Swagger Docs: `http://127.0.0.1:8000/docs`

#### Default Test Accounts:
- **Patient**: `patient@example.com` / `password`
- **Doctor**: `doctor@example.com` / `password`
- **Admin**: `admin@example.com` / `password`

---

### 2. Frontend (React + Vite)

```bash
# Navigate to frontend folder
cd frontend-squad4

# Install dependencies
npm install

# Start Vite development server
npm run dev
```

- Frontend URL: `http://localhost:3000`
