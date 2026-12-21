"""Schemas for session logbook CRUD and set edits."""

from typing import List, Optional
from pydantic import BaseModel, Field


class SessionUpdateRequest(BaseModel):
    split_name: Optional[str] = Field(default=None, max_length=100)
    duration_minutes: Optional[int] = Field(default=None, ge=1, le=600)
    energy_score: Optional[int] = Field(default=None, ge=1, le=5)
    soreness_flags: Optional[List[str]] = Field(default=None, max_length=20)


class SetUpdateRequest(BaseModel):
    weight_kg: Optional[float] = Field(default=None, ge=0, le=1000)
    reps: Optional[int] = Field(default=None, ge=0, le=500)
    rpe: Optional[float] = Field(default=None, ge=1.0, le=10.0)
    set_number: Optional[int] = Field(default=None, ge=1, le=100)


class SetCreateRequest(BaseModel):
    exercise_id: Optional[str] = Field(default=None, max_length=80)
    set_number: int = Field(..., ge=1, le=100)
    weight_kg: float = Field(..., ge=0, le=1000)
    reps: int = Field(..., ge=0, le=500)
    rpe: Optional[float] = Field(default=8.0, ge=1.0, le=10.0)


class BatchSetItem(BaseModel):
    id: Optional[str] = Field(default=None, max_length=80)
    exercise_id: str = Field(..., min_length=1, max_length=80)
    set_number: int = Field(..., ge=1, le=100)
    weight_kg: float = Field(..., ge=0, le=1000)
    reps: int = Field(..., ge=0, le=500)
    rpe: Optional[float] = Field(default=8.0, ge=1.0, le=10.0)


class SessionFullUpdateRequest(BaseModel):
    split_name: Optional[str] = Field(default=None, max_length=100)
    duration_minutes: Optional[int] = Field(default=None, ge=1, le=600)
    energy_score: Optional[int] = Field(default=None, ge=1, le=5)
    soreness_flags: Optional[List[str]] = Field(default=None, max_length=20)
    sets: List[BatchSetItem] = Field(default_factory=list, max_length=300)
    deleted_set_ids: List[str] = Field(default_factory=list, max_length=300)
    deleted_exercise_ids: List[str] = Field(default_factory=list, max_length=100)
