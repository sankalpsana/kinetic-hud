"""Schemas for athlete biometrics, personal Gemini key vault, and body composition scan history."""

from typing import Any, Dict, Optional
from pydantic import BaseModel, Field, field_validator

from services.security import sanitize_text


class UserProfileResponse(BaseModel):
    user_id: str
    role: str = "athlete"
    display_name: Optional[str] = None
    height_cm: Optional[float] = None
    weight_kg: Optional[float] = None
    body_fat_pct: Optional[float] = None
    age: Optional[int] = None
    sex: Optional[str] = None
    training_goal: Optional[str] = "hypertrophy"
    experience_level: Optional[str] = "intermediate"
    weekly_days: Optional[int] = 4
    extra_notes: Optional[str] = ""
    # Expanded BIA / DEXA body-composition snapshot
    smm_kg: Optional[float] = None
    fat_mass_kg: Optional[float] = None
    bmi: Optional[float] = None
    bmr_kcal: Optional[int] = None
    waist_hip_ratio: Optional[float] = None
    tbw_liters: Optional[float] = None
    ecw_liters: Optional[float] = None
    icw_liters: Optional[float] = None
    ecw_ratio: Optional[float] = None
    target_weight_kg: Optional[float] = None
    fat_control_kg: Optional[float] = None
    muscle_control_kg: Optional[float] = None
    segmental_muscle_kg: Optional[Dict[str, Any]] = None
    body_type: Optional[str] = None
    impedance_ohm: Optional[int] = None
    scan_provider: Optional[str] = None
    latest_scan_at: Optional[str] = None
    # Hybrid BYOK status (never exposes actual key)
    has_gemini_key: bool = False
    gemini_key_last4: Optional[str] = None
    onboarding_completed: bool = False
    coach_memory: Dict[str, Any] = Field(default_factory=dict)
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


class UserProfileUpdateRequest(BaseModel):
    display_name: Optional[str] = Field(default=None, max_length=100)
    height_cm: Optional[float] = Field(default=None, ge=50, le=280)
    weight_kg: Optional[float] = Field(default=None, ge=25, le=350)
    body_fat_pct: Optional[float] = Field(default=None, ge=2, le=70)
    age: Optional[int] = Field(default=None, ge=13, le=110)
    sex: Optional[str] = Field(default=None, max_length=20)
    training_goal: Optional[str] = Field(default=None, max_length=50)
    experience_level: Optional[str] = Field(default=None, max_length=30)
    weekly_days: Optional[int] = Field(default=None, ge=1, le=7)
    extra_notes: Optional[str] = Field(default=None, max_length=2000)

    @field_validator("display_name")
    @classmethod
    def clean_display_name(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return sanitize_text(v, max_length=100)

    @field_validator("extra_notes")
    @classmethod
    def clean_extra_notes(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return sanitize_text(v, max_length=2000, multiline=True)
    smm_kg: Optional[float] = Field(default=None, ge=5, le=150)
    fat_mass_kg: Optional[float] = Field(default=None, ge=1, le=250)
    bmi: Optional[float] = Field(default=None, ge=10, le=80)
    bmr_kcal: Optional[int] = Field(default=None, ge=500, le=6000)
    waist_hip_ratio: Optional[float] = Field(default=None, ge=0.4, le=2.0)
    tbw_liters: Optional[float] = Field(default=None, ge=10, le=150)
    ecw_liters: Optional[float] = Field(default=None, ge=3, le=80)
    icw_liters: Optional[float] = Field(default=None, ge=5, le=100)
    ecw_ratio: Optional[float] = Field(default=None, ge=0.2, le=0.7)
    target_weight_kg: Optional[float] = Field(default=None, ge=25, le=300)
    fat_control_kg: Optional[float] = Field(default=None, ge=-150, le=150)
    muscle_control_kg: Optional[float] = Field(default=None, ge=-100, le=100)
    segmental_muscle_kg: Optional[Dict[str, Any]] = None
    body_type: Optional[str] = Field(default=None, max_length=50)
    impedance_ohm: Optional[int] = Field(default=None, ge=50, le=2000)
    scan_provider: Optional[str] = Field(default=None, max_length=50)
    latest_scan_at: Optional[str] = None
    onboarding_completed: Optional[bool] = None


class GeminiKeySaveRequest(BaseModel):
    api_key: str = Field(..., min_length=10, max_length=300)


class BodyScanCreateRequest(BaseModel):
    measured_at: Optional[str] = None
    source: str = Field(default="Manual", max_length=40)
    weight_kg: Optional[float] = Field(default=None, ge=25, le=350)
    smm_kg: Optional[float] = Field(default=None, ge=5, le=150)
    fat_mass_kg: Optional[float] = Field(default=None, ge=1, le=250)
    body_fat_pct: Optional[float] = Field(default=None, ge=2, le=70)
    bmi: Optional[float] = Field(default=None, ge=10, le=80)
    bmr_kcal: Optional[int] = Field(default=None, ge=500, le=6000)
    waist_hip_ratio: Optional[float] = Field(default=None, ge=0.4, le=2.0)
    tbw_liters: Optional[float] = Field(default=None, ge=10, le=150)
    ecw_liters: Optional[float] = Field(default=None, ge=3, le=80)
    icw_liters: Optional[float] = Field(default=None, ge=5, le=100)
    ecw_ratio: Optional[float] = Field(default=None, ge=0.2, le=0.7)
    target_weight_kg: Optional[float] = Field(default=None, ge=25, le=300)
    fat_control_kg: Optional[float] = Field(default=None, ge=-150, le=150)
    muscle_control_kg: Optional[float] = Field(default=None, ge=-100, le=100)
    segmental_muscle_kg: Optional[Dict[str, float]] = None
    body_type: Optional[str] = Field(default=None, max_length=50)
    impedance_ohm: Optional[int] = Field(default=None, ge=50, le=2000)
    notes: str = Field(default="", max_length=500)


class BodyCompPhotoScanRequest(BaseModel):
    image_base64: str = Field(..., min_length=32, max_length=12_000_000)
    mime_type: str = Field(default="image/jpeg", max_length=50)
