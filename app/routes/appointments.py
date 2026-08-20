from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app import models, auth
from app.schemas import (
    AppointmentCreate,
    AppointmentResponse,
    AppointmentStatusUpdate,
)

router = APIRouter(prefix="/api/appointments", tags=["appointments"])


@router.post("", response_model=AppointmentResponse, status_code=201)
def create_appointment(
    data: AppointmentCreate,
    current_user: dict = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """Patient or Doctor creates an appointment."""
    patient_id = int(current_user["sub"])
    role = current_user.get("role", "")

    # Look up doctor
    doctor = db.query(models.User).filter(models.User.id == data.doctor_id, models.User.role == "doctor").first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")

    patient = db.query(models.User).filter(models.User.id == patient_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")

    appointment = models.Appointment(
        patient_id=patient_id,
        doctor_id=data.doctor_id,
        doctor_name=doctor.name,
        patient_name=patient.name,
        appointment_date=data.appointment_date,
        appointment_time=data.appointment_time,
        reason=data.reason or "General Consultation",
        status="pending",
        notes=data.notes or "",
    )
    db.add(appointment)
    db.commit()
    db.refresh(appointment)
    return appointment


@router.get("", response_model=List[AppointmentResponse])
def get_appointments(
    current_user: dict = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """List appointments for current user."""
    user_id = int(current_user["sub"])
    role = current_user.get("role", "")

    if role == "patient":
        appointments = (
            db.query(models.Appointment)
            .filter(models.Appointment.patient_id == user_id)
            .order_by(models.Appointment.appointment_date.asc())
            .all()
        )
    elif role == "doctor":
        appointments = (
            db.query(models.Appointment)
            .filter(models.Appointment.doctor_id == user_id)
            .order_by(models.Appointment.appointment_date.asc())
            .all()
        )
    else:  # Admin
        appointments = (
            db.query(models.Appointment)
            .order_by(models.Appointment.created_at.desc())
            .all()
        )

    return appointments


@router.patch("/{appointment_id}/status", response_model=AppointmentResponse)
def update_appointment_status(
    appointment_id: int,
    data: AppointmentStatusUpdate,
    current_user: dict = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """Doctor or patient updates appointment status (confirmed / completed / cancelled)."""
    user_id = int(current_user["sub"])
    role = current_user.get("role", "")

    appointment = db.query(models.Appointment).filter(models.Appointment.id == appointment_id).first()
    if not appointment:
        raise HTTPException(status_code=404, detail="Appointment not found")

    # Authorization
    if role == "patient" and appointment.patient_id != user_id:
        raise HTTPException(status_code=403, detail="Not authorized to update this appointment")
    if role == "doctor" and appointment.doctor_id != user_id:
        raise HTTPException(status_code=403, detail="Not authorized to update this appointment")

    appointment.status = data.status
    db.commit()
    db.refresh(appointment)
    return appointment
