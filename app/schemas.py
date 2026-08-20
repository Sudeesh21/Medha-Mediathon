from pydantic import BaseModel, EmailStr
from typing import Optional, List
from datetime import datetime


# ── Auth ──────────────────────────────────────────────────────────────────────

class UserCreate(BaseModel):
    name: str
    email: str
    password: str
    role: str  # patient / doctor / admin
    phone: Optional[str] = ""
    date_of_birth: Optional[str] = ""
    gender: Optional[str] = ""
    blood_group: Optional[str] = ""
    address: Optional[str] = ""
    specialty: Optional[str] = ""
    hospital: Optional[str] = ""
    license_id: Optional[str] = ""


class LoginSchema(BaseModel):
    email: str
    password: str


class TokenResponse(BaseModel):
    token: str
    role: str
    user_id: int


# ── Users / Profile ───────────────────────────────────────────────────────────

class UserProfileUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    date_of_birth: Optional[str] = None
    gender: Optional[str] = None
    blood_group: Optional[str] = None
    address: Optional[str] = None
    emergency_contact: Optional[str] = None
    emergency_phone: Optional[str] = None
    allergies: Optional[str] = None
    medical_conditions: Optional[str] = None
    current_medications: Optional[str] = None
    insurance_provider: Optional[str] = None
    insurance_id: Optional[str] = None
    specialty: Optional[str] = None
    hospital: Optional[str] = None
    license_id: Optional[str] = None
    experience_years: Optional[str] = None


class UserResponse(BaseModel):
    id: int
    name: str
    email: str
    role: str
    phone: Optional[str] = ""
    date_of_birth: Optional[str] = ""
    gender: Optional[str] = ""
    blood_group: Optional[str] = ""
    address: Optional[str] = ""
    emergency_contact: Optional[str] = ""
    emergency_phone: Optional[str] = ""
    allergies: Optional[str] = ""
    medical_conditions: Optional[str] = ""
    current_medications: Optional[str] = ""
    insurance_provider: Optional[str] = ""
    insurance_id: Optional[str] = ""
    specialty: Optional[str] = ""
    hospital: Optional[str] = ""
    license_id: Optional[str] = ""
    experience_years: Optional[str] = ""

    class Config:
        from_attributes = True


# ── Treatment Notes ───────────────────────────────────────────────────────────

class TreatmentNoteCreate(BaseModel):
    note: str


class TreatmentNoteResponse(BaseModel):
    id: int
    record_id: int
    doctor_id: int
    doctor_name: str
    note: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# ── Records ───────────────────────────────────────────────────────────────────

class RecordResponse(BaseModel):
    id: int
    patient_id: int
    record_name: str
    record_type: str
    file_path: str
    file_hash: Optional[str] = ""
    blockchain_tx_hash: Optional[str] = ""
    is_verified: Optional[bool] = True
    doctor_name: Optional[str] = ""
    hospital: Optional[str] = ""
    record_date: Optional[str] = ""
    description: Optional[str] = ""
    notes: Optional[str] = ""
    encryption_key: Optional[str] = ""
    treatment_notes: Optional[List[TreatmentNoteResponse]] = []

    class Config:
        from_attributes = True


class RecordVerifyRequest(BaseModel):
    client_hash: str


class RecordVerifyResponse(BaseModel):
    record_id: int
    is_valid: bool
    server_hash: str
    client_hash: str
    message: str


# ── AI Analysis ───────────────────────────────────────────────────────────────

class RecordAnalysisRequest(BaseModel):
    record_id: Optional[int] = None
    record_name: str
    record_type: str
    content_text: Optional[str] = ""
    patient_info: Optional[str] = ""


class RecordAnalysisResponse(BaseModel):
    title: str
    summary: str
    risk_level: str               # "normal" | "attention" | "critical"
    key_findings: List[str]
    clinical_metrics: List[dict]  # [{"label": "...", "value": "...", "status": "normal"|"abnormal"}]
    recommendations: List[str]
    voice_script: str             # Conversational text optimized for speech synthesis audio


# ── Access ────────────────────────────────────────────────────────────────────

class AccessRequestBody(BaseModel):
    patient_id: int


class AccessRequestResponse(BaseModel):
    id: int
    patient_id: int
    doctor_id: int
    doctor_name: Optional[str] = ""
    doctor_email: Optional[str] = ""
    patient_name: Optional[str] = ""
    patient_email: Optional[str] = ""
    status: str
    requested_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class PatientResponse(BaseModel):
    id: int
    name: str
    email: str
    phone: Optional[str] = ""
    blood_group: Optional[str] = ""
    allergies: Optional[str] = ""
    medical_conditions: Optional[str] = ""

    class Config:
        from_attributes = True


# ── Appointments ──────────────────────────────────────────────────────────────

class AppointmentCreate(BaseModel):
    doctor_id: int
    appointment_date: str  # YYYY-MM-DD
    appointment_time: str  # e.g., "10:00 AM"
    reason: Optional[str] = "General Consultation"
    notes: Optional[str] = ""


class AppointmentStatusUpdate(BaseModel):
    status: str  # pending / confirmed / completed / cancelled


class AppointmentResponse(BaseModel):
    id: int
    patient_id: int
    doctor_id: int
    doctor_name: str
    patient_name: str
    appointment_date: str
    appointment_time: str
    reason: str
    status: str
    notes: Optional[str] = ""
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True