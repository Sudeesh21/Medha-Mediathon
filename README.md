# Squad4 - HealthChain (Medha Mediathon)

A secure, intelligent Medical Record Management System with Client-Side Encryption, Role-Based Access Control, and AI-assisted health document analysis.

---

## 🌟 Key Features
- **Client-Side AES-GCM / Web Crypto Encryption**: Medical records are encrypted in the browser before reaching the server.
- **Dual Role Dashboards**: Separate specialized portals for **Patients** and **Doctors**.
- **Permissioned Access Control**: Doctors must request access to records; patients can approve, reject, or revoke access at any time.
- **AI Health Assistant & Document Analyzer**: Built-in summaries, anomaly flags, and intelligent medical inquiry using Google Gemini.
- **Audit Logging & Tamper-evident History**: Track who accessed which record and when.

---

## 📁 Project Structure

```text
├── .env.example             # Backend environment template
├── README.md                # Project documentation & setup guide
├── agents.md                # Architecture guidelines & schemas
├── app/                     # FastAPI Backend
│   ├── main.py              # Entry point, middleware, CORS
│   ├── auth.py              # JWT authentication & password hashing
│   ├── database.py          # SQLAlchemy SQLite / PostgreSQL engine
│   ├── models.py            # User, MedicalRecord, AccessRequest models
│   ├── schemas.py           # Pydantic validation schemas
│   ├── requirements.txt     # Python backend dependencies
│   ├── create_test_users.py # Database seeder script
│   └── routes/              # API endpoints
│       ├── user.py          # Authentication & profile routes
│       ├── records.py       # Encrypted record upload & download
│       ├── access.py        # Doctor request & patient approval flow
│       └── ai.py            # AI document analysis & Gemini proxy
└── frontend-squad4/         # React + Vite + TypeScript Frontend
    ├── .env.example         # Frontend environment template
    ├── package.json         # Node dependencies
    ├── vite.config.ts       # Vite build config & proxy
    └── src/
        ├── components/      # UI components & layouts
        ├── lib/             # API client, auth state, encryption engine
        ├── routes/          # TanStack Router pages
        └── services/        # Auth & Record service providers
```

---

## 🛠️ Prerequisites

Before you start, make sure you have the following installed on your machine:
- **Python 3.10+** ([Download Python](https://www.python.org/downloads/))
- **Node.js 18+ & npm** ([Download Node.js](https://nodejs.org/))
- **Git** ([Download Git](https://git-scm.com/))

---

## 🚀 Getting Started & Installation

### 1. Clone the Repository

```bash
git clone https://github.com/<YOUR_USERNAME>/<YOUR_REPOSITORY_NAME>.git
cd <YOUR_REPOSITORY_NAME>
```

---

### 2. Backend Setup (FastAPI)

1. **Open a terminal in the project root directory**.
2. **Create and activate a virtual environment**:
   - **Windows (Command Prompt / PowerShell)**:
     ```powershell
     python -m venv .venv
     .venv\Scripts\activate
     ```
   - **macOS / Linux**:
     ```bash
     python3 -m venv .venv
     source .venv/bin/activate
     ```
3. **Install dependencies**:
   ```bash
   pip install -r app/requirements.txt
   ```
4. **Set up environment variables**:
   - Copy `.env.example` to `.env`:
     - **Windows**: `copy .env.example .env`
     - **macOS / Linux**: `cp .env.example .env`
   - *(Optional)* Add your `GEMINI_API_KEY` in `.env` if you want live AI analysis.
5. **Seed the database with test users & sample data**:
   ```bash
   python app/create_test_users.py
   python seed_all_sample_formats.py
   ```
6. **Start the backend server**:
   ```bash
   uvicorn app.main:app --reload --port 8000
   ```
   - **Backend API**: `http://127.0.0.1:8000`
   - **Interactive Swagger Docs**: `http://127.0.0.1:8000/docs`

---

### 3. Frontend Setup (React + Vite)

1. **Open a new terminal window** and navigate to the frontend folder:
   ```bash
   cd frontend-squad4
   ```
2. **Install Node dependencies**:
   ```bash
   npm install
   ```
3. **Configure environment variables**:
   - Copy `.env.example` to `.env.local`:
     - **Windows**: `copy .env.example .env.local`
     - **macOS / Linux**: `cp .env.example .env.local`
4. **Start the frontend development server**:
   ```bash
   npm run dev
   ```
   - **Web App URL**: `http://localhost:3000`

---

## 🔑 Default Demo Accounts

Once seeded, you can log in directly with these pre-configured accounts:

| Role | Email | Password |
| :--- | :--- | :--- |
| **Patient** | `patient@example.com` | `password` |
| **Doctor** | `doctor@example.com` | `password` |
| **Admin** | `admin@example.com` | `password` |

---

## 🔒 Security & Privacy Notice
All `.env` configuration files containing sensitive secrets, local SQLite `.db` databases, and encrypted file upload folders are excluded via `.gitignore` to prevent secret leakage on public repositories. Ensure you create your own `.env` and `.env.local` files using the provided templates when setting up the project.
