from pathlib import Path
import sys
import hashlib
from datetime import datetime

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.database import SessionLocal, Base, engine, migrate_db
from app import models, auth


def seed_test_users() -> None:
    """Seed test accounts, records, access requests, and appointments (idempotent)."""
    migrate_db()

    db = SessionLocal()
    try:
        # 1. Seed Users
        test_users = [
            {
                "name": "John Doe",
                "email": "patient@example.com",
                "password": "password",
                "role": "patient",
                "phone": "+1 (555) 234-5678",
                "date_of_birth": "1988-06-15",
                "gender": "male",
                "blood_group": "O+",
                "address": "742 Evergreen Terrace, Springfield, OR",
                "emergency_contact": "Jane Doe (Spouse)",
                "emergency_phone": "+1 (555) 876-5432",
                "allergies": "Penicillin, Peanuts",
                "medical_conditions": "Mild Hypertension",
                "current_medications": "Lisinopril 10mg daily",
                "insurance_provider": "BlueCross BlueShield",
                "insurance_id": "BCBS-9823412",
            },
            {
                "name": "Dr. Sarah Chen",
                "email": "doctor@example.com",
                "password": "password",
                "role": "doctor",
                "phone": "+1 (555) 987-6543",
                "specialty": "Cardiology & Internal Medicine",
                "hospital": "Mount Sinai Medical Center",
                "license_id": "MD-NY-84920",
                "experience_years": "14",
            },
            {
                "name": "Dr. Michael Patel",
                "email": "patel@example.com",
                "password": "password",
                "role": "doctor",
                "phone": "+1 (555) 345-6789",
                "specialty": "Endocrinology",
                "hospital": "Cleveland Clinic",
                "license_id": "MD-OH-52119",
                "experience_years": "11",
            },
            {
                "name": "Admin User",
                "email": "admin@example.com",
                "password": "password",
                "role": "admin",
                "phone": "+1 (555) 000-1111",
            },
        ]

        for user_data in test_users:
            user = db.query(models.User).filter(models.User.email == user_data["email"]).first()
            if not user:
                user = models.User(
                    name=user_data["name"],
                    email=user_data["email"],
                    password=auth.hash_password(user_data["password"]),
                    role=user_data["role"],
                    phone=user_data.get("phone", ""),
                    date_of_birth=user_data.get("date_of_birth", ""),
                    gender=user_data.get("gender", ""),
                    blood_group=user_data.get("blood_group", ""),
                    address=user_data.get("address", ""),
                    emergency_contact=user_data.get("emergency_contact", ""),
                    emergency_phone=user_data.get("emergency_phone", ""),
                    allergies=user_data.get("allergies", ""),
                    medical_conditions=user_data.get("medical_conditions", ""),
                    current_medications=user_data.get("current_medications", ""),
                    insurance_provider=user_data.get("insurance_provider", ""),
                    insurance_id=user_data.get("insurance_id", ""),
                    specialty=user_data.get("specialty", ""),
                    hospital=user_data.get("hospital", ""),
                    license_id=user_data.get("license_id", ""),
                    experience_years=user_data.get("experience_years", ""),
                )
                db.add(user)
                print(f"[seed] Created user: {user_data['email']}")
            else:
                # Update any missing profile attributes
                for k, v in user_data.items():
                    if k != "password" and hasattr(user, k) and not getattr(user, k):
                        setattr(user, k, v)

        db.commit()

        # 2. Get created patient & doctor
        patient = db.query(models.User).filter(models.User.email == "patient@example.com").first()
        doctor = db.query(models.User).filter(models.User.email == "doctor@example.com").first()

        if patient and doctor:
            # 3. Seed Access Request (Approved)
            existing_req = db.query(models.AccessRequest).filter(
                models.AccessRequest.patient_id == patient.id,
                models.AccessRequest.doctor_id == doctor.id,
            ).first()
            if not existing_req:
                db.add(
                    models.AccessRequest(
                        patient_id=patient.id,
                        doctor_id=doctor.id,
                        status="approved",
                    )
                )
                print("[seed] Created approved access request for Dr. Sarah Chen and John Doe")

            # 4. Seed sample records if patient has none
            record_count = db.query(models.MedicalRecord).filter(models.MedicalRecord.patient_id == patient.id).count()
            if record_count == 0:
                upload_dir = Path("uploaded_records")
                upload_dir.mkdir(exist_ok=True)
                sample_file = upload_dir / "sample_cbc.bin"
                if not sample_file.exists():
                    sample_file.write_bytes(b"ENC_PAYLOAD_SAMPLE_CBC_REPORT_AES_GCM_HEALTHCHAIN")

                raw_bytes = sample_file.read_bytes()
                f_hash = hashlib.sha256(raw_bytes).hexdigest()
                tx_hash = "0x" + hashlib.sha256(f"{f_hash}:sample".encode()).hexdigest()

                sample_record = models.MedicalRecord(
                    patient_id=patient.id,
                    record_name="Complete Blood Count (CBC)",
                    record_type="Lab Report",
                    file_path=str(sample_file),
                    file_hash=f_hash,
                    blockchain_tx_hash=tx_hash,
                    is_verified=True,
                    doctor_name="Dr. Sarah Chen",
                    hospital="Mount Sinai Medical Center",
                    record_date="2026-04-12",
                    description="Routine blood count with platelet & white blood cell analysis.",
                    notes="File hash: " + f_hash + ", IV: 8q3v1f6n2p8=",
                    encryption_key="8q3v1f6n2p8=",
                )
                db.add(sample_record)
                db.commit()
                db.refresh(sample_record)

                # Add sample treatment note
                db.add(
                    models.TreatmentNote(
                        record_id=sample_record.id,
                        doctor_id=doctor.id,
                        doctor_name=doctor.name,
                        note="Patient shows excellent recovery. White blood cell counts normalized after short course.",
                    )
                )
                print("[seed] Created sample medical record & treatment note")

            # 5. Seed sample appointments
            appt_count = db.query(models.Appointment).filter(models.Appointment.patient_id == patient.id).count()
            if appt_count == 0:
                db.add(
                    models.Appointment(
                        patient_id=patient.id,
                        doctor_id=doctor.id,
                        doctor_name=doctor.name,
                        patient_name=patient.name,
                        appointment_date="2026-08-28",
                        appointment_time="10:30 AM",
                        reason="Cardiology Follow-up & BP Monitoring",
                        status="confirmed",
                        notes="Please bring recent blood pressure readings log.",
                    )
                )
                db.add(
                    models.Appointment(
                        patient_id=patient.id,
                        doctor_id=doctor.id,
                        doctor_name=doctor.name,
                        patient_name=patient.name,
                        appointment_date="2026-09-15",
                        appointment_time="02:00 PM",
                        reason="Routine Annual Physical Review",
                        status="pending",
                        notes="Comprehensive health review and prescription renewals.",
                    )
                )
                print("[seed] Created sample appointments")

    finally:
        db.commit()
        db.close()


if __name__ == "__main__":
    seed_test_users()