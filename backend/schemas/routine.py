"""Schemas for routine generation, plan translation, matching, and logging."""

from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


class RoutineGenerateRequest(BaseModel):
    split_name: Optional[str] = None
    split_type: Optional[str] = None
    time_minutes: int = Field(default=45, ge=15, le=120)
    energy_score: int = Field(default=4, ge=1, le=5)
    soreness_flags: List[str] = Field(default_factory=list)
    soreness_text: Optional[str] = ""


class RoutineTranslateRequest(BaseModel):
    plan_text: str = Field(min_length=3)
    time_minutes: Optional[int] = Field(default=60, ge=15, le=180)
    energy_score: Optional[int] = Field(default=4, ge=1, le=5)
    soreness_text: Optional[str] = ""


class PrescribedExercise(BaseModel):
    exercise_id: str
    name: str
    primary_muscle: str
    movement_pattern: str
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
    query: str
    allow_create: bool = True


class MediatorMatchResponse(BaseModel):
    query: str
    canonical_id: str
    canonical_name: str
    source: str
    latency_ms: float
    last_weight_kg: Optional[float] = None
    exercise: Dict[str, Any]


class SetLogItem(BaseModel):
    exercise_id: str
    set_number: int
    weight_kg: float
    reps: int
    rpe: float = 8.0


class SessionSwapItem(BaseModel):
    from_name: str
    to_name: str
    swapped_at: Optional[str] = None


class RoutineLogRequest(BaseModel):
    split_type: Optional[str] = "PULL_A"
    split_name: str = "Pull Day A"
    duration_minutes: int = 44
    energy_score: int = 4
    soreness_flags: List[str] = Field(default_factory=list)
    coach_rationale: Optional[str] = None
    raw_plan_text: Optional[str] = None
    session_notes: Optional[str] = ""
    swaps: List[SessionSwapItem] = Field(default_factory=list)
    sets: List[SetLogItem]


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
    reason: Optional[str] = "Visual GIF does not match exercise movement"
