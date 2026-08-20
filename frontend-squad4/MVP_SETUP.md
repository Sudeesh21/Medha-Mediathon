# HealthChain MVP - Setup & Deployment Guide

## 🚀 Quick Start (2-Hour Hackathon MVP)

This document covers the complete setup for the HealthChain end-to-end encrypted medical records system with blockchain-backed access control.

---

## **1. Backend Setup (FastAPI)**

### Prerequisites
- Python 3.10+
- PostgreSQL or SQLite (SQLite for MVP)

### Install & Run

```bash
# Navigate to project root
cd d:\Squad4

# Activate virtual environment (Windows)
.\.venv\Scripts\Activate.ps1

# Install dependencies
pip install -r app/requirements.txt

# Create .env file from example
copy .env.example .env

# Update DATABASE_URL and GOOGLE_API_KEY in .env
```

### `.env` Configuration

Create `.env` in project root:

```env
# Database (SQLite for MVP, PostgreSQL for production)
DATABASE_URL=sqlite:///./healthblocks.db

# JWT & Security
SECRET_KEY=your-random-secret-key-change-in-production
ALLOWED_ORIGINS=http://localhost:3000,http://localhost:5173,http://127.0.0.1:5173

# Google Gemini API (for AI chat proxy)
GOOGLE_API_KEY=your-google-api-key-here
```

### Run Backend

```bash
# From d:\Squad4 with .venv activated
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

**Backend API runs at:** `http://localhost:8000`
**API Docs:** `http://localhost:8000/docs` (Swagger UI)

---

## **2. Frontend Setup (React/Vite)**

### Install Dependencies

```bash
cd d:\Squad4

# Using npm
npm install

# OR using bun (recommended for faster builds)
bun install
```

### Frontend Environment

Create `src/.env.local` or `.env.local` at project root:

```env
VITE_API_URL=http://127.0.0.1:8000
VITE_GEMINI_API_KEY=YOUR_GEMINI_API_KEY  # Used in browser for demo; moved to backend for production
```

### Run Frontend Dev Server

```bash
# From d:\Squad4
npm run dev

# OR
bun run dev
```

**Frontend runs at:** `http://localhost:3000` or `http://localhost:5173`

---

## **3. Key Features & Encryption Flow**

### Client-Side Encryption (`src/lib/crypto.ts`)

**File Upload Flow:**
1. User selects file in `/upload` page
2. Browser generates random AES-256-GCM key
3. File encrypted locally before upload
4. Encrypted blob + IV sent to backend
5. Encryption key stored in `localStorage` for later decryption
6. Backend stores encrypted file, never sees plaintext

**File Download Flow (Doctor):**
1. Doctor searches for patient and requests access
2. Patient approves access
3. Doctor fetches encrypted file from backend
4. Browser retrieves stored key from `localStorage`
5. File decrypted in-browser using Web Crypto API
6. Decrypted file available for download or preview

### API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/records/upload` | Upload encrypted record + metadata |
| GET | `/api/records/{patient_id}` | List all records for patient (with role check) |
| GET | `/api/records/{record_id}/download` | Download encrypted file + IV in headers |
| POST | `/api/request-access` | Doctor: Request access to patient records |
| POST | `/api/approve/{request_id}` | Patient: Approve access request |
| POST | `/api/reject/{request_id}` | Patient: Reject access request |
| GET | `/api/my-requests` | List pending access requests |
| GET | `/api/search-patients?q=...` | Doctor: Search for patients |
| POST | `/api/ai/chat` | Backend proxy for Google Gemini API |

---

## **4. Smart Contract Deployment (Optional)**

### Files
- Smart Contract: `contracts/MedicalAccessRegistry.sol`
- Solidity Version: ^0.8.20
- Functions:
  - `grantAccess(doctor, recordHash, encryptedKey)` - Patient grants access
  - `revokeAccess(doctor, recordHash)` - Patient revokes access
  - `getEncryptedKey(patient, recordHash)` - Doctor retrieves encrypted key
  - `hasAccess(patient, doctor, recordHash)` - Check if access granted

### Local Deployment (Hardhat)

```bash
# Install Hardhat
npm install --save-dev hardhat

# Initialize Hardhat project
npx hardhat

# Deploy to local network
npx hardhat run scripts/deploy.js --network localhost
```

For MVP, contract deployment is **optional** — backend manages access control via database.

---

## **5. Test Users (Pre-seeded)**

The system auto-creates three test users on first run:

| Email | Password | Role |
|-------|----------|------|
| patient@example.com | password | Patient |
| doctor@example.com | password | Doctor |
| admin@example.com | password | Admin |

**To re-seed:** Delete `healthblocks.db` and restart backend.

---

## **6. Architecture Overview**

```
┌─────────────────────────────────────────────────────────────┐
│                      BROWSER (React)                        │
│  ┌─────────────────────────────────────────────────────────┐│
│  │ Upload Page (upload.tsx)                                ││
│  │ • File selection                                         ││
│  │ • Client-side AES-256-GCM encryption (crypto.ts)        ││
│  │ • IV generation                                          ││
│  │ • Key export to localStorage                            ││
│  └─────────────────────────────────────────────────────────┘│
│  ┌─────────────────────────────────────────────────────────┐│
│  │ Doctor Portal (doctor.tsx)                              ││
│  │ • Patient search (api.ts)                               ││
│  │ • View approved records                                 ││
│  │ • Download & in-browser decryption                      ││
│  └─────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────┘
           ↓↑ HTTPS/REST API (Axios: src/lib/api.ts)
┌─────────────────────────────────────────────────────────────┐
│                   BACKEND (FastAPI)                         │
│  ┌─────────────────────────────────────────────────────────┐│
│  │ Routes:                                                 ││
│  │ • POST /api/records/upload → uploaded_records/         ││
│  │ • GET /api/records/{patient_id}  → metadata from DB    ││
│  │ • GET /api/records/{record_id}/download → encrypted    ││
│  │ • POST /api/request-access → access_requests table     ││
│  │ • POST /api/approve|reject → update access status      ││
│  │ • GET /api/search-patients → find patients by query    ││
│  │ • POST /api/ai/chat → proxy to Google Gemini API       ││
│  └─────────────────────────────────────────────────────────┘│
│  ┌─────────────────────────────────────────────────────────┐│
│  │ Database (SQLite/PostgreSQL):                           ││
│  │ • users (id, name, email, password_hash, role)          ││
│  │ • records (id, patient_id, file_path, encrypted...)    ││
│  │ • access_requests (id, patient_id, doctor_id, status)  ││
│  └─────────────────────────────────────────────────────────┘│
│  ┌─────────────────────────────────────────────────────────┐│
│  │ File Storage:                                           ││
│  │ • uploaded_records/ → encrypted binary files            ││
│  │ • No plaintext files stored                             ││
│  └─────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────┘
           ↓↑ (Optional) Blockchain
┌─────────────────────────────────────────────────────────────┐
│            Smart Contract (MedicalAccessRegistry)           │
│  • Store access grants (patient → doctor → record)          │
│  • Event-based audit log                                    │
│  • Immutable access history                                 │
└─────────────────────────────────────────────────────────────┘
```

---

## **7. Files Modified/Created**

### New Files
- `src/lib/crypto.ts` — Web Crypto API utilities for encryption/decryption
- `app/routes/ai.py` — Backend proxy for Gemini API
- `contracts/MedicalAccessRegistry.sol` — Solidity smart contract
- `.env.example` — Environment variable template

### Modified Files
- `src/lib/api.ts` — Unified Axios-based API client (consolidated from `services/api.ts`)
- `src/routes/upload.tsx` — Integrated client-side encryption
- `src/routes/doctor.tsx` — Connected to real API endpoints, removed mock data
- `app/routes/records.py` — Added `/download` endpoint + encryption support
- `app/routes/access.py` — Added `/my-requests` and `/search-patients` endpoints
- `app/main.py` — Included new `ai` router

---

## **8. Testing the MVP**

### Test Flow

**1. Register/Login**
```
Navigate to http://localhost:3000
Login as: patient@example.com / password
```

**2. Upload Encrypted Record**
```
Click "Upload Medical Records" (or navigate to /upload)
Select PDF/JPG/PNG file
Add title and record type
Click "Upload" → File encrypted client-side → Sent to server
```

**3. Doctor Access**
```
Login as: doctor@example.com / password
Navigate to Doctor Portal (/doctor)
Search for patient by name: "John Doe"
Click "View Records"
For each record: Click Download/Preview to decrypt in-browser
```

**4. Test Access Control**
```
Patient (/access) → See pending requests from doctors
Patient (/access) → Approve/Reject requests
Doctor cannot view records until approved
```

---

## **9. Troubleshooting**

### "API Key must be set when running in a browser"
- ✅ **Fixed**: AI endpoint now server-side proxy (`/api/ai/chat`)
- Gemini API key never exposed to browser

### "Failed to decrypt file"
- Check localStorage has `medical_key_{recordId}` entry
- Verify IV matches what was stored during upload

### 401 Unauthorized errors
- JWT token expired → Login again
- Check `Authorization: Bearer {token}` header in requests

### Port 8000 already in use
```bash
# Kill process on port 8000 (Windows PowerShell)
Get-Process | Where-Object {$_.MainWindowTitle -like "*8000*"} | Stop-Process
```

---

## **10. Production Considerations**

For production deployment:

1. **Database**: Switch to PostgreSQL
   ```env
   DATABASE_URL=postgresql://user:password@localhost:5432/healthchain
   ```

2. **API Keys**: Use environment secrets (AWS Secrets Manager, etc.)

3. **HTTPS**: Enable SSL/TLS certificates

4. **Rate Limiting**: Add Redis-based rate limiter

5. **Blockchain**: Deploy to Ethereum Sepolia testnet or mainnet

6. **File Storage**: Migrate from local filesystem to S3/GCS

7. **CI/CD**: Set up GitHub Actions or similar

---

## **11. Dependencies Summary**

### Backend
- FastAPI, Uvicorn
- SQLAlchemy, psycopg2
- python-jose, passlib (JWT & password hashing)
- python-dotenv
- httpx (for async Gemini API calls)

### Frontend
- React 19, Vite
- TanStack Router, React Query
- Axios
- Tailwind CSS, Radix UI
- Framer Motion (animations)
- Sonner (toast notifications)
- Web Crypto API (native browser API)

---

## **Support & Documentation**

- **Frontend Components**: `src/components/ui/` (Radix UI-based)
- **API Client**: `src/lib/api.ts` (Axios singleton with JWT injection)
- **Encryption**: `src/lib/crypto.ts` (Web Crypto API wrapper)
- **Backend Routes**: `app/routes/*.py` (FastAPI router modules)

---

**🎉 MVP Ready for Hackathon Demo!**
