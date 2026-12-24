"""Schemas for routine generation, plan translation, matching, and logging."""

from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field, field_validator

from services.security import sanitize_text


class RoutineGenerateRequest(BaseModel):
    split_name: Optional[str] = Field(default=None, max_length=100)
    split_type: Optional[str] = Field(default=None, max_length=32)
    time_minutes: int = Field(default=45, ge=15, le=120)
    energy_score: int = Field(default=4, ge=1, le=5)
    soreness_flags: List[str] = Field(default_factory=list, max_length=20)
    soreness_text: Optional[str] = Field(default="", max_length=500)

    @field_validator("split_name", "soreness_text")
    @classmethod
    def clean_single_line(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return sanitize_text(v, max_length=500)


class RoutineTranslateRequest(BaseModel):
    plan_text: str = Field(min_length=3, max_length=6000)
    time_minutes: Optional[int] = Field(default=60, ge=15, le=180)
    energy_score: Optional[int] = Field(default=4, ge=1, le=5)
    soreness_text: Optional[str] = Field(default="", max_length=500)

    @field_validator("plan_text")
    @classmethod
    def clean_plan(cls, v: str) -> str:
        return sanitize_text(v, max_length=6000, multiline=True)

    @field_validator("soreness_text")
    @classmethod
    def clean_soreness(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return sanitize_text(v, max_length=500)


class PrescribedExercise(BaseModel):
    exercise_id: str
    name: str
    primary_muscle: str
    movement_pattern: str
    movement_family: Optional[str] = None
    equipment_tag: str
    joint_stress_flags: List[str] = Field(default_factory=list)
    gif_url: str = ""
    video_url: Optional[str] = None
    poster_image_url: Optional[str] = None
    target_muscle_svg_tag: Optional[str] = "quads"
    tempo_recommendation: Optional[str] = "3s controlled eccentric, 1s stretch hold, explosive concentric"
    biomechanical_cue: str
    primary_split: str
    split_rotation: str
    target_division: str = "general_hypertrophy"
    resistance_profile: str = "lengthened"
    stability_tier: str = "S"
    sets: int = 3
    target_reps: str = "8–12"
    target_weight_kg: float = 20.0
    rest_seconds: int = 120
    substitution_applied: Optional[str] = None
    reasoning: Optional[str] = None
    verification_status: Optional[str] = "verified"
    created_by_ai: Optional[bool] = False
    match_source: Optional[str] = None


class RoutineGenerateResponse(BaseModel):
    split_type: str
    split_name: str
    focus_subtitle: str
    estimated_duration_min: int
    energy_score: int
    energy_mode: str
    adjustment_summary: str
    coach_rationale: str = ""
    raw_plan_text: Optional[str] = None
    exercises: List[PrescribedExercise]


class MediatorMatchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=120)
    allow_create: bool = True

    @field_validator("query")
    @classmethod
    def clean_query(cls, v: str) -> str:
        return sanitize_text(v, max_length=120)


class MediatorMatchResponse(BaseModel):
    query: str
    canonical_id: str
    canonical_name: str
    source: str
    latency_ms: float
    last_weight_kg: Optional[float] = None
    exercise: Dict[str, Any]


class SetLogItem(BaseModel):
    exercise_id: str = Field(..., min_length=1, max_length=80)
    set_number: int = Field(..., ge=1, le=100)
    weight_kg: float = Field(..., ge=0, le=1000)
    reps: int = Field(..., ge=0, le=500)
    rpe: float = Field(default=8.0, ge=1.0, le=10.0)


class SessionSwapItem(BaseModel):
    from_name: str = Field(..., max_length=120)
    to_name: str = Field(..., max_length=120)
    swapped_at: Optional[str] = Field(default=None, max_length=64)


class RoutineLogRequest(BaseModel):
    split_type: Optional[str] = Field(default="PULL_A", max_length=32)
    split_name: str = Field(default="Pull Day A", max_length=100)
    duration_minutes: int = Field(default=44, ge=1, le=600)
    energy_score: int = Field(default=4, ge=1, le=5)
    soreness_flags: List[str] = Field(default_factory=list, max_length=20)
    coach_rationale: Optional[str] = Field(default=None, max_length=2000)
    raw_plan_text: Optional[str] = Field(default=None, max_length=6000)
    session_notes: Optional[str] = Field(default="", max_length=400)
    swaps: List[SessionSwapItem] = Field(default_factory=list, max_length=30)
    sets: List[SetLogItem] = Field(..., max_length=300)


class ProgressionVerdict(BaseModel):
    exercise_name: str
    status: str
    verdict_badge: str
    recommendation: str


class RecoveryStatus(BaseModel):
    muscle_group: str
    readiness: str
    recovery_percent: int


class RoutineLogResponse(BaseModel):
    session_id: str
    split_type: str
    split_name: str
    duration_minutes: int
    total_volume_kg: float
    completed_sets: int
    volume_delta_kg: float
    progression_verdicts: List[ProgressionVerdict]
    recovery_statuses: List[RecoveryStatus]


class FlagExerciseRequest(BaseModel):
    reason: Optional[str] = Field(default="Visual GIF does not match exercise movement", max_length=300)
