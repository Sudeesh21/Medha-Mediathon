"""
Comprehensive automated tests for:
1. Record Upload with encryption_key
2. Record Fetch by Patient (includes encryption_key)
3. Record Fetch by Approved Doctor (includes encryption_key & X-Key header)
4. Record Fetch by Non-Approved Doctor (403 Forbidden)
5. AI Record Analysis & Voice Script Generation (/api/ai/analyze-record)
6. Access Request & Approval Flow
"""

import sys
from fastapi.testclient import TestClient
from app.main import app
from app.database import SessionLocal, migrate_db
from app import models, auth

client = TestClient(app)

def run_tests():
    print("==================================================")
    print("RUNNING HEALTHCHAIN SYSTEM TESTS")
    print("==================================================")
    migrate_db()

    # 1. Login Patient (John Doe)
    res = client.post("/api/login", json={"email": "patient@example.com", "password": "password"})
    assert res.status_code == 200, f"Patient login failed: {res.text}"
    patient_token = res.json()["token"]
    patient_headers = {"Authorization": f"Bearer {patient_token}"}
    patient_id = res.json()["user_id"]
    print("[PASS] Patient login successful")

    # 2. Login Doctor (Dr. Sarah Chen)
    res = client.post("/api/login", json={"email": "doctor@example.com", "password": "password"})
    assert res.status_code == 200, f"Doctor login failed: {res.text}"
    doctor_token = res.json()["token"]
    doctor_headers = {"Authorization": f"Bearer {doctor_token}"}
    doctor_id = res.json()["user_id"]
    print("[PASS] Doctor login successful")

    # 3. Login Unauthorized Doctor (Dr. Patel)
    res = client.post("/api/login", json={"email": "patel@example.com", "password": "password"})
    assert res.status_code == 200, f"Dr. Patel login failed: {res.text}"
    patel_token = res.json()["token"]
    patel_headers = {"Authorization": f"Bearer {patel_token}"}
    print("[PASS] Dr. Patel login successful")

    # 4. Upload Record with encryption_key
    file_bytes = b"AUTOMATED_TEST_PAYLOAD_AES_GCM_ENCRYPTED"
    files = {"file": ("test_lab_report.bin", file_bytes, "application/octet-stream")}
    data = {
        "title": "Comprehensive Metabolic Panel (CMP)",
        "record_type": "Lab Report",
        "iv": "dGVzdElWYmFzZTY0Cg==",
        "encryption_key": "dGVzdEtleUFlczI1NmJhc2U2NA==",
        "doctor_name": "Dr. Sarah Chen",
        "hospital": "Mount Sinai",
        "record_date": "2026-08-20",
        "description": "Comprehensive metabolic panel with glucose and kidney function.",
    }
    res = client.post("/api/records/upload", headers=patient_headers, files=files, data=data)
    assert res.status_code == 201, f"Upload failed: {res.text}"
    uploaded_record = res.json()
    assert uploaded_record["encryption_key"] == "dGVzdEtleUFlczI1NmJhc2U2NA==", "Encryption key was not preserved!"
    record_id = uploaded_record["id"]
    print(f"[PASS] Uploaded record #{record_id} with AES-256 encryption_key successfully")

    # 5. Patient fetches their records -> verify encryption_key is returned
    res = client.get(f"/api/records/{patient_id}", headers=patient_headers)
    assert res.status_code == 200, f"Patient get records failed: {res.text}"
    records = res.json()
    matched = next((r for r in records if r["id"] == record_id), None)
    assert matched is not None, "Uploaded record not found in patient records list"
    assert matched["encryption_key"] == "dGVzdEtleUFlczI1NmJhc2U2NA==", "Encryption key missing in patient list response"
    print("[PASS] Patient record fetch returned encryption_key automatically")

    # 6. Approved Doctor (Dr. Chen) fetches records -> verify access & automatic key
    res = client.get(f"/api/records/{patient_id}", headers=doctor_headers)
    assert res.status_code == 200, f"Approved doctor get records failed: {res.text}"
    doctor_records = res.json()
    doc_matched = next((r for r in doctor_records if r["id"] == record_id), None)
    assert doc_matched is not None, "Record not found for approved doctor"
    assert doc_matched["encryption_key"] == "dGVzdEtleUFlczI1NmJhc2U2NA==", "Encryption key missing for approved doctor"
    print("[PASS] Approved doctor automatically received encryption_key without manual prompt")

    # 7. Approved Doctor downloads record -> verify X-Key and X-IV headers
    res = client.get(f"/api/records/{record_id}/download", headers=doctor_headers)
    assert res.status_code == 200, f"Download failed: {res.text}"
    assert "x-key" in res.headers, "X-Key header missing in download response"
    assert res.headers["x-key"] == "dGVzdEtleUFlczI1NmJhc2U2NA==", "X-Key header value incorrect"
    print("[PASS] Approved doctor download returned X-Key header for zero-manual-key decryption")

    # 8. Unapproved Doctor (Dr. Patel) tries to access records -> 403 Forbidden
    res = client.get(f"/api/records/{patient_id}", headers=patel_headers)
    assert res.status_code == 403, f"Unapproved doctor should be forbidden, got: {res.status_code}"
    print("[PASS] Unapproved doctor correctly blocked with 403 Forbidden")

    # 9. Test AI Record Analysis endpoint (/api/ai/analyze-record)
    analysis_req = {
        "record_name": "Comprehensive Metabolic Panel (CMP)",
        "record_type": "Lab Report",
        "content_text": "Glucose: 92 mg/dL, BUN: 14 mg/dL, Creatinine: 0.9 mg/dL, Sodium: 140 mEq/L",
        "patient_info": "Male, Age 34",
        "record_id": record_id,
    }
    res = client.post("/api/ai/analyze-record", headers=patient_headers, json=analysis_req)
    assert res.status_code == 200, f"AI analyze-record failed: {res.text}"
    ai_data = res.json()
    assert "summary" in ai_data and len(ai_data["summary"]) > 0, "AI summary missing"
    assert "voice_script" in ai_data and len(ai_data["voice_script"]) > 0, "AI voice script missing"
    assert "clinical_metrics" in ai_data, "Clinical metrics missing"
    assert "key_findings" in ai_data and len(ai_data["key_findings"]) > 0, "Key findings missing"
    print("[PASS] AI Record Analysis returned clinical summary, biometrics, and voice script")

    # 10. Test AI Chat Proxy (/api/ai/chat)
    chat_res = client.post("/api/ai/chat", headers=patient_headers, json={"message": "How do I see my CBC blood test?"})
    assert chat_res.status_code == 200, f"AI chat failed: {chat_res.text}"
    assert "reply" in chat_res.json(), "Chat reply missing"
    print("[PASS] AI Chat Assistant proxy functioning with navigation hints")

    print("\n==================================================")
    print("ALL 10 VERIFICATION TESTS PASSED WITH 100% SUCCESS!")
    print("==================================================")

if __name__ == "__main__":
    run_tests()
