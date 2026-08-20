from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app import models, auth
from app.schemas import (
    UserCreate,
    LoginSchema,
    TokenResponse,
    UserResponse,
    UserProfileUpdate,
)

router = APIRouter(prefix="/api", tags=["auth"])


@router.post("/register", response_model=UserResponse, status_code=201)
def register(data: UserCreate, db: Session = Depends(get_db)):
    existing = db.query(models.User).filter(models.User.email == data.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    user = models.User(
        name=data.name,
        email=data.email,
        password=auth.hash_password(data.password),
        role=data.role,
        phone=data.phone or "",
        date_of_birth=data.date_of_birth or "",
        gender=data.gender or "",
        blood_group=data.blood_group or "",
        address=data.address or "",
        specialty=data.specialty or "",
        hospital=data.hospital or "",
        license_id=data.license_id or "",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.post("/login", response_model=TokenResponse)
def login(data: LoginSchema, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == data.email).first()
    if not user or not auth.verify_password(data.password, user.password):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    token = auth.create_token({"sub": str(user.id), "role": user.role, "name": user.name})
    return {"token": token, "role": user.role, "user_id": user.id}


@router.get("/profile", response_model=UserResponse)
@router.get("/me", response_model=UserResponse)
def get_profile(
    current_user: dict = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    user = db.query(models.User).filter(models.User.id == int(current_user["sub"])).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


@router.put("/profile", response_model=UserResponse)
@router.patch("/profile", response_model=UserResponse)
def update_profile(
    data: UserProfileUpdate,
    current_user: dict = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    user = db.query(models.User).filter(models.User.id == int(current_user["sub"])).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    # Update only provided fields
    update_data = data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        if value is not None and hasattr(user, field):
            setattr(user, field, value)

    db.commit()
    db.refresh(user)
    return user


@router.get("/doctors", response_model=List[UserResponse])
def get_doctors(
    current_user: dict = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """List all certified doctors available in the network."""
    doctors = db.query(models.User).filter(models.User.role == "doctor").all()
    return doctors