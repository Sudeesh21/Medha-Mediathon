from sqlalchemy import Column, Integer, String, ForeignKey, DateTime, Boolean, Text
from sqlalchemy.sql import func
from app.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=False)
    password = Column(String, nullable=False)
    role = Column(String, nullable=False)  # patient / doctor / admin
    
    # Extended Profile Fields (Patient & Doctor)
    phone = Column(String, default="")
    date_of_birth = Column(String, default="")
    gender = Column(String, default="")
    blood_group = Column(String, default="")
    address = Column(String, default="")
    
    # Medical & Emergency Info (Patient)
    emergency_contact = Column(String, default="")
    emergency_phone = Column(String, default="")
    allergies = Column(Text, default="")
    medical_conditions = Column(Text, default="")
    current_medications = Column(Text, default="")
    insurance_provider = Column(String, default="")
    insurance_id = Column(String, default="")
    
    # Professional Info (Doctor)
    specialty = Column(String, default="")
    hospital = Column(String, default="")
    license_id = Column(String, default="")
    experience_years = Column(String, default="")
    
    created_at = Column(DateTime, server_default=func.now())


class MedicalRecord(Base):
    __tablename__ = "records"

    id = Column(Integer, primary_key=True)
    patient_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    record_name = Column(String, nullable=False)
    record_type = Column(String, default="Lab Report")   # Lab Report / Prescription / Scan / Discharge Summary
    file_path = Column(String, nullable=False)
    file_hash = Column(String, default="")               # SHA-256 integrity hash
    blockchain_tx_hash = Column(String, default="")      # Blockchain registry reference
    is_verified = Column(Boolean, default=True)
    doctor_name = Column(String, default="")
    hospital = Column(String, default="")
    record_date = Column(String, default="")             # ISO date string YYYY-MM-DD
    description = Column(Text, default="")
    notes = Column(Text, default="")
    encryption_key = Column(String, default="")          # AES-256 base64 encryption key for authorized access
    uploaded_at = Column(DateTime, server_default=func.now())


class TreatmentNote(Base):
    __tablename__ = "treatment_notes"

    id = Column(Integer, primary_key=True)
    record_id = Column(Integer, ForeignKey("records.id"), nullable=False)
    doctor_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    doctor_name = Column(String, default="")
    note = Column(Text, nullable=False)
    created_at = Column(DateTime, server_default=func.now())


class AccessRequest(Base):
    __tablename__ = "access_requests"

    id = Column(Integer, primary_key=True)
    patient_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    doctor_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    status = Column(String, default="pending")           # pending / approved / rejected / revoked
    requested_at = Column(DateTime, server_default=func.now())


class Appointment(Base):
    __tablename__ = "appointments"

    id = Column(Integer, primary_key=True)
    patient_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    doctor_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    doctor_name = Column(String, default="")
    patient_name = Column(String, default="")
    appointment_date = Column(String, nullable=False)    # YYYY-MM-DD
    appointment_time = Column(String, nullable=False)    # HH:MM AM/PM
    reason = Column(String, default="General Consultation")
    status = Column(String, default="pending")           # pending / confirmed / completed / cancelled
    notes = Column(Text, default="")
    created_at = Column(DateTime, server_default=func.now())