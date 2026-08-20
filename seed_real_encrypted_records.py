import os
import base64
import secrets
import hashlib
from pathlib import Path
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from app.database import SessionLocal, migrate_db
from app import models

def seed_encrypted_records():
    migrate_db()
    db = SessionLocal()
    upload_dir = Path("uploaded_records")
    upload_dir.mkdir(exist_ok=True)

    # 1. Complete Blood Count (CBC) Lab Report
    cbc_text = """================================================================================
                    HEALTHCHAIN MEDICAL VAULT - LAB REPORT
                         COMPLETE BLOOD COUNT (CBC)
================================================================================
Patient Name: John Doe                  Patient ID: #1
Date of Birth: 1990-05-15               Gender: Male
Collection Date: 2026-04-12             Report ID: CBC-948201
Ordering Doctor: Dr. Sarah Chen         Hospital: Mount Sinai Medical Center
Specimen: Whole Blood (EDTA)            Status: Final Verified
--------------------------------------------------------------------------------
TEST PARAMETER              RESULT       REFERENCE INTERVAL    STATUS
--------------------------------------------------------------------------------
White Blood Cells (WBC)     6.8 k/uL     4.5 - 11.0 k/uL       NORMAL
Red Blood Cells (RBC)       4.85 M/uL    4.30 - 5.90 M/uL      NORMAL
Hemoglobin (Hgb)            15.2 g/dL    13.5 - 17.5 g/dL      NORMAL
Hematocrit (Hct)            45.1 %       41.0 - 50.0 %         NORMAL
Mean Corpuscular Vol (MCV)  89.2 fL      80.0 - 100.0 fL       NORMAL
Platelet Count              265 k/uL     150 - 450 k/uL        NORMAL
Neutrophils                 58.2 %       40.0 - 70.0 %         NORMAL
Lymphocytes                 32.1 %       20.0 - 40.0 %         NORMAL
Monocytes                    6.4 %        2.0 - 8.0 %          NORMAL
Eosinophils                  2.8 %        1.0 - 4.0 %          NORMAL
Basophils                    0.5 %        0.0 - 1.0 %          NORMAL
--------------------------------------------------------------------------------
CLINICAL NOTES & INTERPRETATION:
All primary hematological indicators are within normal physiological thresholds.
Normocytic, normochromic RBC morphology. No evidence of anemia or leukocytosis.

Attending Physician: Dr. Sarah Chen, MD (Cardiology & Internal Medicine)
Blockchain Integrity Hash: 0x7f4e92a81c00984f1837d92f581e64901
================================================================================
"""
    cbc_key_bytes = secrets.token_bytes(32)
    cbc_iv_bytes = secrets.token_bytes(12)
    cbc_key_b64 = base64.b64encode(cbc_key_bytes).decode("utf-8")
    cbc_iv_b64 = base64.b64encode(cbc_iv_bytes).decode("utf-8")

    aesgcm = AESGCM(cbc_key_bytes)
    cbc_cipher = aesgcm.encrypt(cbc_iv_bytes, cbc_text.encode("utf-8"), None)

    cbc_file = upload_dir / "sample_cbc.bin"
    cbc_file.write_bytes(cbc_cipher)
    cbc_hash = hashlib.sha256(cbc_cipher).hexdigest()
    cbc_tx = "0x" + hashlib.sha256(f"{cbc_hash}:1:sample_cbc".encode()).hexdigest()

    # Update or insert CBC record in db
    cbc_rec = db.query(models.MedicalRecord).filter(models.MedicalRecord.record_name.like("%Blood Count%")).first()
    if not cbc_rec:
        cbc_rec = models.MedicalRecord(
            patient_id=1,
            record_name="Complete Blood Count (CBC).txt",
            record_type="Lab Report",
            file_path=str(cbc_file),
            file_hash=cbc_hash,
            blockchain_tx_hash=cbc_tx,
            is_verified=True,
            doctor_name="Dr. Sarah Chen",
            hospital="Mount Sinai Medical Center",
            record_date="2026-04-12",
            description="Routine complete blood count with white blood cell and platelet differential.",
            notes=f"File hash: {cbc_hash}, IV: {cbc_iv_b64}",
            encryption_key=cbc_key_b64,
        )
        db.add(cbc_rec)
    else:
        cbc_rec.record_name = "Complete Blood Count (CBC).txt"
        cbc_rec.file_path = str(cbc_file)
        cbc_rec.file_hash = cbc_hash
        cbc_rec.blockchain_tx_hash = cbc_tx
        cbc_rec.notes = f"File hash: {cbc_hash}, IV: {cbc_iv_b64}"
        cbc_rec.encryption_key = cbc_key_b64

    # 2. Add Prescription Record
    rx_text = """================================================================================
                    HEALTHCHAIN MEDICAL VAULT - PRESCRIPTION
================================================================================
Patient: John Doe (ID #1)               Date: 2026-06-15
Prescribing Doctor: Dr. Sarah Chen      License: MD-NY-84920
Clinic: Mount Sinai Heart Center        Rx ID: RX-2026-88192
--------------------------------------------------------------------------------
MEDICATIONS PRESCRIBED:

1. Atorvastatin 20mg Tablet
   - Sig: Take 1 tablet by mouth daily at bedtime
   - Quantity: 30 tablets (3 refills)
   - Indication: Cardiovascular prevention & lipid management

2. CoQ10 100mg Capsule
   - Sig: Take 1 capsule daily with morning meal
   - Quantity: 60 capsules (OTC dietary supplement)

--------------------------------------------------------------------------------
SPECIAL INSTRUCTIONS:
- Monitor periodic lipid profile and liver enzymes in 6 months.
- Avoid grapefruit juice with Atorvastatin.
- Contact clinic immediately if muscle pain or dark urine occurs.

Electronic Signature: Dr. Sarah Chen, MD
Cryptographic Blockchain Anchor: 0x9a842bfe44129948cd
================================================================================
"""
    rx_key_bytes = secrets.token_bytes(32)
    rx_iv_bytes = secrets.token_bytes(12)
    rx_key_b64 = base64.b64encode(rx_key_bytes).decode("utf-8")
    rx_iv_b64 = base64.b64encode(rx_iv_bytes).decode("utf-8")

    aesgcm_rx = AESGCM(rx_key_bytes)
    rx_cipher = aesgcm_rx.encrypt(rx_iv_bytes, rx_text.encode("utf-8"), None)

    rx_file = upload_dir / "sample_rx.bin"
    rx_file.write_bytes(rx_cipher)
    rx_hash = hashlib.sha256(rx_cipher).hexdigest()
    rx_tx = "0x" + hashlib.sha256(f"{rx_hash}:1:sample_rx".encode()).hexdigest()

    rx_rec = db.query(models.MedicalRecord).filter(models.MedicalRecord.record_name.like("%Cardiovascular%")).first()
    if not rx_rec:
        rx_rec = models.MedicalRecord(
            patient_id=1,
            record_name="Cardiovascular Prescription.txt",
            record_type="Prescription",
            file_path=str(rx_file),
            file_hash=rx_hash,
            blockchain_tx_hash=rx_tx,
            is_verified=True,
            doctor_name="Dr. Sarah Chen",
            hospital="Mount Sinai Medical Center",
            record_date="2026-06-15",
            description="Cardiovascular medication regimen with cholesterol management instructions.",
            notes=f"File hash: {rx_hash}, IV: {rx_iv_b64}",
            encryption_key=rx_key_b64,
        )
        db.add(rx_rec)
    else:
        rx_rec.record_name = "Cardiovascular Prescription.txt"
        rx_rec.file_path = str(rx_file)
        rx_rec.file_hash = rx_hash
        rx_rec.blockchain_tx_hash = rx_tx
        rx_rec.notes = f"File hash: {rx_hash}, IV: {rx_iv_b64}"
        rx_rec.encryption_key = rx_key_b64

    db.commit()
    print("[PASS] Seeded real AES-256-GCM encrypted medical records with proper text formatting")

if __name__ == "__main__":
    seed_encrypted_records()
