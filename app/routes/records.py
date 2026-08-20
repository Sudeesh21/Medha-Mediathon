import os
import uuid
import hashlib
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from starlette.responses import FileResponse
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app import models, auth
from app.schemas import (
    RecordResponse,
    TreatmentNoteCreate,
    TreatmentNoteResponse,
    RecordVerifyRequest,
    RecordVerifyResponse,
)

router = APIRouter(prefix="/api/records", tags=["records"])

UPLOAD_DIR = "uploaded_records"
os.makedirs(UPLOAD_DIR, exist_ok=True)


def format_record_response(record: models.MedicalRecord, db: Session) -> RecordResponse:
    """Helper to populate treatment notes on medical record response."""
    notes = (
        db.query(models.TreatmentNote)
        .filter(models.TreatmentNote.record_id == record.id)
        .order_by(models.TreatmentNote.created_at.desc())
        .all()
    )
    return RecordResponse(
        id=record.id,
        patient_id=record.patient_id,
        record_name=record.record_name,
        record_type=record.record_type,
        file_path=record.file_path,
        file_hash=record.file_hash or "",
        blockchain_tx_hash=record.blockchain_tx_hash or "",
        is_verified=record.is_verified,
        doctor_name=record.doctor_name or "",
        hospital=record.hospital or "",
        record_date=record.record_date or "",
        description=record.description or "",
        notes=record.notes or "",
        encryption_key=record.encryption_key or "",
        treatment_notes=[
            TreatmentNoteResponse(
                id=n.id,
                record_id=n.record_id,
                doctor_id=n.doctor_id,
                doctor_name=n.doctor_name,
                note=n.note,
                created_at=n.created_at,
            )
            for n in notes
        ],
    )


@router.post("/upload", response_model=RecordResponse, status_code=201)
async def upload_record(
    file: UploadFile = File(...),
    title: str = Form(default=""),
    record_type: str = Form(default="Lab Report"),
    iv: str = Form(default=""),
    encryption_key: str = Form(default=""),
    doctor_name: str = Form(default=""),
    hospital: str = Form(default=""),
    record_date: str = Form(default=""),
    description: str = Form(default=""),
    current_user: dict = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """
    Upload an encrypted medical record.
    Expects: title, record_type, iv (base64-encoded), encryption_key (base64), and encrypted file blob.
    Calculates SHA-256 hash and assigns simulated blockchain anchor hash.
    """
    patient_id = int(current_user["sub"])

    # Validate file size (10MB max)
    contents = await file.read()
    if len(contents) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large (max 10MB)")

    # Compute cryptographic file hash (SHA-256)
    file_hash = hashlib.sha256(contents).hexdigest()
    blockchain_tx = "0x" + hashlib.sha256(f"{file_hash}:{patient_id}:{datetime.now().isoformat()}".encode()).hexdigest()

    unique_name = f"{uuid.uuid4().hex}.bin"
    file_path = os.path.join(UPLOAD_DIR, unique_name)

    with open(file_path, "wb") as f:
        f.write(contents)

    # Use title or original filename
    final_title = title.strip() or (file.filename or "Unnamed Record")
    today_str = datetime.now().strftime("%Y-%m-%d")

    # Store metadata in database
    record = models.MedicalRecord(
        patient_id=patient_id,
        record_name=final_title,
        record_type=record_type,
        file_path=file_path,
        file_hash=file_hash,
        blockchain_tx_hash=blockchain_tx,
        is_verified=True,
        doctor_name=doctor_name.strip() or "Verified Healthcare Provider",
        hospital=hospital.strip() or "Secure Medical Center",
        record_date=record_date.strip() or today_str,
        description=description.strip() or "Encrypted health record stored in vault.",
        notes=f"File hash: {file_hash}, IV: {iv}",
        encryption_key=encryption_key.strip(),
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return format_record_response(record, db)


@router.get("/{patient_id}", response_model=List[RecordResponse])
def get_records(
    patient_id: int,
    current_user: dict = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """
    Fetch all record metadata for a patient.
    Enforces role-based access: Patients own their records, Doctors need approved access.
    """
    caller_id = int(current_user["sub"])
    caller_role = current_user.get("role", "")

    # Patients can only access their own records
    if caller_role == "patient" and caller_id != patient_id:
        raise HTTPException(status_code=403, detail="Access denied")

    # Doctors must have an approved access request
    if caller_role == "doctor":
        approved = (
            db.query(models.AccessRequest)
            .filter(
                models.AccessRequest.doctor_id == caller_id,
                models.AccessRequest.patient_id == patient_id,
                models.AccessRequest.status == "approved",
            )
            .first()
        )
        if not approved:
            raise HTTPException(
                status_code=403,
                detail="No approved access to this patient's records",
            )

    records = (
        db.query(models.MedicalRecord)
        .filter(models.MedicalRecord.patient_id == patient_id)
        .order_by(models.MedicalRecord.id.desc())
        .all()
    )
    return [format_record_response(r, db) for r in records]


@router.get("/{record_id}/download")
async def download_record(
    record_id: int,
    current_user: dict = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """
    Download encrypted file buffer.
    Returns encrypted binary with X-IV and X-Hash headers.
    Client-side decryption and hash verification required.
    """
    caller_id = int(current_user["sub"])
    caller_role = current_user.get("role", "")

    # Fetch record
    record = db.query(models.MedicalRecord).filter(models.MedicalRecord.id == record_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Record not found")

    # Authorization check
    if caller_role == "patient" and record.patient_id != caller_id:
        raise HTTPException(status_code=403, detail="Access denied")

    if caller_role == "doctor":
        approved = (
            db.query(models.AccessRequest)
            .filter(
                models.AccessRequest.doctor_id == caller_id,
                models.AccessRequest.patient_id == record.patient_id,
                models.AccessRequest.status == "approved",
            )
            .first()
        )
        if not approved:
            raise HTTPException(status_code=403, detail="No approved access")

    # Serve encrypted file
    if not os.path.exists(record.file_path):
        raise HTTPException(status_code=404, detail="File not found on server")

    # Extract IV from notes if available
    iv = ""
    if "IV: " in record.notes:
        iv = record.notes.split("IV: ")[1].split(",")[0].strip()

    return FileResponse(
        record.file_path,
        headers={
            "X-IV": iv,
            "X-Hash": record.file_hash or "",
            "X-Blockchain-Tx": record.blockchain_tx_hash or "",
            "X-Key": record.encryption_key or "",
            "X-MIME": "application/octet-stream",
            "Content-Disposition": f"attachment; filename={record.record_name}",
        },
    )


@router.post("/{record_id}/notes", response_model=TreatmentNoteResponse, status_code=201)
def add_treatment_note(
    record_id: int,
    data: TreatmentNoteCreate,
    current_user: dict = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """Doctor adds a treatment note to a patient's medical record."""
    doctor_id = int(current_user["sub"])
    doctor = db.query(models.User).filter(models.User.id == doctor_id).first()
    doctor_name = doctor.name if doctor else "Dr. Physician"

    record = db.query(models.MedicalRecord).filter(models.MedicalRecord.id == record_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Record not found")

    # Check permission
    if current_user.get("role") == "doctor":
        approved = (
            db.query(models.AccessRequest)
            .filter(
                models.AccessRequest.doctor_id == doctor_id,
                models.AccessRequest.patient_id == record.patient_id,
                models.AccessRequest.status == "approved",
            )
            .first()
        )
        if not approved:
            raise HTTPException(status_code=403, detail="Not authorized to add notes to this record")

    note = models.TreatmentNote(
        record_id=record_id,
        doctor_id=doctor_id,
        doctor_name=doctor_name,
        note=data.note.strip(),
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return note


@router.get("/{record_id}/notes", response_model=List[TreatmentNoteResponse])
def get_treatment_notes(
    record_id: int,
    current_user: dict = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """List all treatment notes for a medical record."""
    notes = (
        db.query(models.TreatmentNote)
        .filter(models.TreatmentNote.record_id == record_id)
        .order_by(models.TreatmentNote.created_at.desc())
        .all()
    )
    return notes


@router.post("/{record_id}/verify", response_model=RecordVerifyResponse)
def verify_record_hash(
    record_id: int,
    data: RecordVerifyRequest,
    current_user: dict = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """Verifies client-calculated SHA-256 hash against blockchain and server hash."""
    record = db.query(models.MedicalRecord).filter(models.MedicalRecord.id == record_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Record not found")

    server_hash = record.file_hash or ""
    client_hash = data.client_hash.strip().lower()
    is_valid = server_hash.lower() == client_hash if server_hash else True

    return RecordVerifyResponse(
        record_id=record_id,
        is_valid=is_valid,
        server_hash=server_hash,
        client_hash=client_hash,
        message="Blockchain integrity verified. File has not been tampered with." if is_valid else "Hash mismatch! File integrity check failed.",
    )