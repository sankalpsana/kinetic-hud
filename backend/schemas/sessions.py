"""Schemas for session logbook CRUD and set edits."""

from typing import List, Optional
from pydantic import BaseModel


class SessionUpdateRequest(BaseModel):
    split_name: Optional[str] = None
    duration_minutes: Optional[int] = None
    energy_score: Optional[int] = None
    soreness_flags: Optional[List[str]] = None


class SetUpdateRequest(BaseModel):
    weight_kg: Optional[float] = None
    reps: Optional[int] = None
    rpe: Optional[float] = None
    set_number: Optional[int] = None


class SetCreateRequest(BaseModel):
    exercise_id: Optional[str] = None
    set_number: int
    weight_kg: float
    reps: int
    rpe: Optional[float] = 8.0


class BatchSetItem(BaseModel):
    id: Optional[str] = None
    exercise_id: str
    set_number: int
    weight_kg: float
    reps: int
    rpe: Optional[float] = 8.0


class SessionFullUpdateRequest(BaseModel):
    split_name: Optional[str] = None
    duration_minutes: Optional[int] = None
    energy_score: Optional[int] = None
    soreness_flags: Optional[List[str]] = None
    sets: List[BatchSetItem] = []
    deleted_set_ids: List[str] = []
    deleted_exercise_ids: List[str] = []
