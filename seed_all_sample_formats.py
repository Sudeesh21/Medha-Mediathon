import os
import io
import base64
import secrets
import hashlib
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from app.database import SessionLocal, migrate_db
from app import models

def create_sample_png():
    img = Image.new("RGB", (600, 500), color=(18, 24, 38))
    draw = ImageDraw.Draw(img)

    # Draw medical X-Ray visual mock
    draw.rectangle([20, 20, 580, 480], outline=(45, 120, 240), width=2)
    draw.text((40, 35), "HEALTHCHAIN MEDICAL IMAGING VAULT", fill=(255, 255, 255))
    draw.text((40, 55), "CHEST RADIOGRAPH (PA VIEW) - 100% BINARY PNG", fill=(100, 200, 255))
    draw.text((40, 80), "Patient: John Doe (ID #1)  |  DOB: 1990-05-15  |  Date: 2026-05-10", fill=(180, 200, 220))
    draw.line([40, 105, 560, 105], fill=(50, 80, 130), width=1)

    # Simulated lungs silhouette
    draw.ellipse([100, 140, 260, 380], fill=(30, 45, 75), outline=(70, 130, 210), width=2)
    draw.ellipse([340, 140, 500, 380], fill=(30, 45, 75), outline=(70, 130, 210), width=2)
    # Heart shadow
    draw.ellipse([230, 240, 370, 390], fill=(45, 60, 95), outline=(90, 150, 230), width=1)
    # Rib markers
    for y in range(170, 360, 35):
        draw.arc([110, y, 250, y + 40], 180, 360, fill=(80, 120, 180), width=1)
        draw.arc([350, y, 490, y + 40], 180, 360, fill=(80, 120, 180), width=1)

    draw.text((40, 420), "FINDINGS: Clear bilateral lung fields. Cardiothoracic ratio is normal (<0.50).", fill=(180, 220, 180))
    draw.text((40, 440), "IMPRESSION: No acute cardiopulmonary disease. Verified by Dr. Sarah Chen, MD", fill=(100, 240, 180))

    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()

def create_sample_pdf():
    # Construct a minimal valid PDF-1.4 standard document binary
    pdf_content = b"""%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>
endobj
4 0 obj
<< /Length 420 >>
stream
BT
/F1 18 Tf
50 720 Td
(HEALTHCHAIN MEDICAL VAULT - DISCHARGE SUMMARY) Tj
/F1 11 Tf
0 -30 Td
(Patient Name: John Doe                  Patient ID: #1) Tj
0 -18 Td
(Admission Date: 2026-05-01             Discharge Date: 2026-05-04) Tj
0 -18 Td
(Attending Physician: Dr. Sarah Chen, MD  Hospital: Mount Sinai Medical Center) Tj
0 -25 Td
(--------------------------------------------------------------------------------) Tj
0 -20 Td
(FINAL DIAGNOSIS: Atypical Chest Pain, Resolved. Normal Coronary Angiogram.) Tj
0 -20 Td
(HOSPITAL COURSE: Patient presented with exertional chest discomfort. EKG was) Tj
0 -16 Td
(normal without ST elevation. Serial Troponin-I biomarkers remained <0.01 ng/mL.) Tj
0 -16 Td
(Echocardiogram demonstrated normal LVEF (60-65%) with no wall motion abnormality.) Tj
0 -25 Td
(DISCHARGE MEDICATIONS: Aspirin 81mg daily, Atorvastatin 20mg daily at bedtime.) Tj
0 -20 Td
(FOLLOW-UP: Cardiology outpatient clinic in 4 weeks. Report verified on Blockchain.) Tj
ET
endstream
endobj
5 0 obj
<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>
endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000244 00000 n 
0000000717 00000 n 
trailer
<< /Size 6 /Root 1 0 R >>
startxref
786
%%EOF
"""
    return pdf_content

def seed_all():
    migrate_db()
    db = SessionLocal()
    upload_dir = Path("uploaded_records")
    upload_dir.mkdir(exist_ok=True)

    # 1. Chest X-Ray Scan (PNG)
    png_bytes = create_sample_png()
    png_key_bytes = secrets.token_bytes(32)
    png_iv_bytes = secrets.token_bytes(12)
    png_key_b64 = base64.b64encode(png_key_bytes).decode("utf-8")
    png_iv_b64 = base64.b64encode(png_iv_bytes).decode("utf-8")

    aesgcm_png = AESGCM(png_key_bytes)
    png_cipher = aesgcm_png.encrypt(png_iv_bytes, png_bytes, None)

    png_file = upload_dir / "sample_chest_xray.png.bin"
    png_file.write_bytes(png_cipher)
    png_hash = hashlib.sha256(png_cipher).hexdigest()
    png_tx = "0x" + hashlib.sha256(f"{png_hash}:1:sample_png".encode()).hexdigest()

    png_rec = db.query(models.MedicalRecord).filter(models.MedicalRecord.record_name.like("%Chest X-Ray%")).first()
    if not png_rec:
        png_rec = models.MedicalRecord(
            patient_id=1,
            record_name="Chest X-Ray Scan.png",
            record_type="Scan",
            file_path=str(png_file),
            file_hash=png_hash,
            blockchain_tx_hash=png_tx,
            is_verified=True,
            doctor_name="Dr. Sarah Chen",
            hospital="Mount Sinai Medical Center",
            record_date="2026-05-10",
            description="Posterior-Anterior chest radiograph scan showing normal bilateral lung fields and cardiac silhouette.",
            notes=f"File hash: {png_hash}, IV: {png_iv_b64}",
            encryption_key=png_key_b64,
        )
        db.add(png_rec)
    else:
        png_rec.record_name = "Chest X-Ray Scan.png"
        png_rec.file_path = str(png_file)
        png_rec.file_hash = png_hash
        png_rec.blockchain_tx_hash = png_tx
        png_rec.notes = f"File hash: {png_hash}, IV: {png_iv_b64}"
        png_rec.encryption_key = png_key_b64

    # 2. Discharge Summary Report (PDF)
    pdf_bytes = create_sample_pdf()
    pdf_key_bytes = secrets.token_bytes(32)
    pdf_iv_bytes = secrets.token_bytes(12)
    pdf_key_b64 = base64.b64encode(pdf_key_bytes).decode("utf-8")
    pdf_iv_b64 = base64.b64encode(pdf_iv_bytes).decode("utf-8")

    aesgcm_pdf = AESGCM(pdf_key_bytes)
    pdf_cipher = aesgcm_pdf.encrypt(pdf_iv_bytes, pdf_bytes, None)

    pdf_file = upload_dir / "sample_discharge_summary.pdf.bin"
    pdf_file.write_bytes(pdf_cipher)
    pdf_hash = hashlib.sha256(pdf_cipher).hexdigest()
    pdf_tx = "0x" + hashlib.sha256(f"{pdf_hash}:1:sample_pdf".encode()).hexdigest()

    pdf_rec = db.query(models.MedicalRecord).filter(models.MedicalRecord.record_name.like("%Discharge Summary%")).first()
    if not pdf_rec:
        pdf_rec = models.MedicalRecord(
            patient_id=1,
            record_name="Cardiology Discharge Summary.pdf",
            record_type="Discharge Summary",
            file_path=str(pdf_file),
            file_hash=pdf_hash,
            blockchain_tx_hash=pdf_tx,
            is_verified=True,
            doctor_name="Dr. Sarah Chen",
            hospital="Mount Sinai Medical Center",
            record_date="2026-05-04",
            description="Official hospital discharge summary report with cardiac diagnostics and medication regimen.",
            notes=f"File hash: {pdf_hash}, IV: {pdf_iv_b64}",
            encryption_key=pdf_key_b64,
        )
        db.add(pdf_rec)
    else:
        pdf_rec.record_name = "Cardiology Discharge Summary.pdf"
        pdf_rec.file_path = str(pdf_file)
        pdf_rec.file_hash = pdf_hash
        pdf_rec.blockchain_tx_hash = pdf_tx
        pdf_rec.notes = f"File hash: {pdf_hash}, IV: {pdf_iv_b64}"
        pdf_rec.encryption_key = pdf_key_b64

    db.commit()
    print("[PASS] Seeded real AES-256-GCM encrypted PNG image and PDF document records!")

if __name__ == "__main__":
    seed_all()
