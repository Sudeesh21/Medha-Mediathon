from fastapi import APIRouter, Depends, HTTPException, Body
from sqlalchemy.orm import Session
from typing import List, Optional
from app.database import get_db
from app import models, auth
from app.schemas import AccessRequestResponse, PatientResponse, AccessRequestBody

router = APIRouter(prefix="/api", tags=["access"])


def format_access_request(req: models.AccessRequest, db: Session) -> AccessRequestResponse:
    """Helper to populate doctor and patient details on an access request."""
    doctor = db.query(models.User).filter(models.User.id == req.doctor_id).first()
    patient = db.query(models.User).filter(models.User.id == req.patient_id).first()
    return AccessRequestResponse(
        id=req.id,
        patient_id=req.patient_id,
        doctor_id=req.doctor_id,
        doctor_name=doctor.name if doctor else f"Doctor #{req.doctor_id}",
        doctor_email=doctor.email if doctor else "",
        patient_name=patient.name if patient else f"Patient #{req.patient_id}",
        patient_email=patient.email if patient else "",
        status=req.status,
        requested_at=req.requested_at,
    )


@router.post("/request-access", response_model=AccessRequestResponse, status_code=201)
def request_access(
    payload: Optional[AccessRequestBody] = None,
    patient_id: Optional[int] = None,
    current_user: dict = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """
    Doctor requests access to a patient's records.
    Accepts patient_id in JSON body or as query parameter.
    """
    if current_user.get("role") != "doctor":
        raise HTTPException(status_code=403, detail="Only doctors can request access")

    target_patient_id = None
    if payload and payload.patient_id:
        target_patient_id = payload.patient_id
    elif patient_id:
        target_patient_id = patient_id

    if not target_patient_id:
        raise HTTPException(status_code=400, detail="patient_id is required")

    doctor_id = int(current_user["sub"])

    # Verify patient exists
    patient = db.query(models.User).filter(models.User.id == target_patient_id, models.User.role == "patient").first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")

    # Check for existing request
    existing = (
        db.query(models.AccessRequest)
        .filter(
            models.AccessRequest.doctor_id == doctor_id,
            models.AccessRequest.patient_id == target_patient_id,
        )
        .order_by(models.AccessRequest.id.desc())
        .first()
    )

    if existing and existing.status == "pending":
        return format_access_request(existing, db)

    access_req = models.AccessRequest(
        patient_id=target_patient_id,
        doctor_id=doctor_id,
        status="pending",
    )
    db.add(access_req)
    db.commit()
    db.refresh(access_req)
    return format_access_request(access_req, db)


@router.post("/approve/{request_id}", response_model=AccessRequestResponse)
def approve_access(
    request_id: int,
    current_user: dict = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """Patient approves a doctor's access request."""
    patient_id = int(current_user["sub"])
    req = db.query(models.AccessRequest).filter(models.AccessRequest.id == request_id).first()

    if not req:
        raise HTTPException(status_code=404, detail="Request not found")
    if req.patient_id != patient_id:
        raise HTTPException(status_code=403, detail="Not your request to approve")

    req.status = "approved"
    db.commit()
    db.refresh(req)
    return format_access_request(req, db)


@router.post("/reject/{request_id}", response_model=AccessRequestResponse)
def reject_access(
    request_id: int,
    current_user: dict = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """Patient rejects a doctor's access request."""
    patient_id = int(current_user["sub"])
    req = db.query(models.AccessRequest).filter(models.AccessRequest.id == request_id).first()

    if not req:
        raise HTTPException(status_code=404, detail="Request not found")
    if req.patient_id != patient_id:
        raise HTTPException(status_code=403, detail="Not your request to reject")

    req.status = "rejected"
    db.commit()
    db.refresh(req)
    return format_access_request(req, db)


@router.post("/revoke/{request_id}", response_model=AccessRequestResponse)
def revoke_access(
    request_id: int,
    current_user: dict = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """Patient revokes a previously granted doctor's access."""
    patient_id = int(current_user["sub"])
    req = db.query(models.AccessRequest).filter(models.AccessRequest.id == request_id).first()

    if not req:
        raise HTTPException(status_code=404, detail="Request not found")
    if req.patient_id != patient_id:
        raise HTTPException(status_code=403, detail="Not your request to revoke")

    req.status = "revoked"
    db.commit()
    db.refresh(req)
    return format_access_request(req, db)


@router.get("/my-requests", response_model=List[AccessRequestResponse])
def get_my_requests(
    current_user: dict = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """Patient: list all access requests made to them. Doctor: list requests they made."""
    user_id = int(current_user["sub"])
    role = current_user.get("role", "")

    if role == "patient":
        requests = (
            db.query(models.AccessRequest)
            .filter(models.AccessRequest.patient_id == user_id)
            .order_by(models.AccessRequest.id.desc())
            .all()
        )
    elif role == "doctor":
        requests = (
            db.query(models.AccessRequest)
            .filter(models.AccessRequest.doctor_id == user_id)
            .order_by(models.AccessRequest.id.desc())
            .all()
        )
    else:
        raise HTTPException(status_code=403, detail="Not authorized")

    return [format_access_request(r, db) for r in requests]


@router.get("/search-patients", response_model=List[PatientResponse])
def search_patients(
    q: str = "",
    current_user: dict = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """Search for patients by name or email (for doctors)."""
    if current_user.get("role") != "doctor":
        raise HTTPException(status_code=403, detail="Only doctors can search patients")

    if not q or len(q) < 2:
        return []

    search_term = f"%{q}%"
    patients = (
        db.query(models.User)
        .filter(
            models.User.role == "patient",
            (models.User.name.ilike(search_term) | models.User.email.ilike(search_term)),
        )
        .limit(10)
        .all()
    )

    return patients


@router.get("/my-patients", response_model=List[PatientResponse])
def get_my_patients(
    current_user: dict = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """Doctor: list all patients who have approved access."""
    if current_user.get("role") != "doctor":
        raise HTTPException(status_code=403, detail="Only doctors can view their patients")

    doctor_id = int(current_user["sub"])

    approved = (
        db.query(models.AccessRequest)
        .filter(
            models.AccessRequest.doctor_id == doctor_id,
            models.AccessRequest.status == "approved",
        )
        .all()
    )

    patient_ids = [r.patient_id for r in approved]
    if not patient_ids:
        return []

    patients = db.query(models.User).filter(models.User.id.in_(patient_ids)).all()
    return patients