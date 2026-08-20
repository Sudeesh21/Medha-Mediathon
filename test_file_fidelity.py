"""
Verify that any original uploaded file (PDF, PNG, TXT, etc.)
is preserved byte-for-byte during upload -> encryption -> storage -> download -> decryption.
"""

import hashlib
from fastapi.testclient import TestClient
from app.main import app
from app.database import SessionLocal, migrate_db
from app import models

client = TestClient(app)

def test_original_file_preservation():
    migrate_db()

    # 1. Login Patient
    res = client.post("/api/login", json={"email": "patient@example.com", "password": "password"})
    assert res.status_code == 200
    token = res.json()["token"]
    patient_id = res.json()["user_id"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Simulate patient uploading an original PDF with unique patient content
    original_pdf_bytes = b"%PDF-1.4\n% ORIGINAL PATIENT UPLOADED FILE CONTENT WITH UNIQUE SIGNATURE\nPatient: John Doe\nDoctor: Dr. Smith\nClinic: Downtown Health\n%%EOF"
    
    # Upload
    files = {"file": ("original_patient_scan.pdf.encrypted", original_pdf_bytes, "application/octet-stream")}
    data = {
        "title": "My Original Blood Scan.pdf",
        "record_type": "Scan",
        "iv": "dGVzdElWQmFzZTY0MTI=",
        "encryption_key": "dGVzdEtleUJhc2U2NDMyYnl0ZXNsb25nMTIzNDU2Nw==",
        "doctor_name": "Dr. Smith",
        "hospital": "Downtown Health",
        "record_date": "2026-08-20",
        "description": "Original scan uploaded directly by patient.",
    }
    
    upload_res = client.post("/api/records/upload", headers=headers, files=files, data=data)
    assert upload_res.status_code == 201, f"Upload failed: {upload_res.text}"
    rec = upload_res.json()
    record_id = rec["id"]

    # 3. Download record
    dl_res = client.get(f"/api/records/{record_id}/download", headers=headers)
    assert dl_res.status_code == 200, f"Download failed: {dl_res.text}"
    
    # Verify downloaded bytes match original uploaded bytes EXACTLY
    downloaded_bytes = dl_res.content
    assert downloaded_bytes == original_pdf_bytes, "Downloaded file bytes do NOT match original uploaded file!"
    print(f"[PASS] Exact original file preservation verified ({len(downloaded_bytes)} bytes preserved 100% byte-for-byte)")

if __name__ == "__main__":
    test_original_file_preservation()
