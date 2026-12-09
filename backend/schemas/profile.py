"""Schemas for athlete biometrics, goals, and notes."""

from typing import Optional
from pydantic import BaseModel, Field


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
    extra_notes: Optional[str] = None
