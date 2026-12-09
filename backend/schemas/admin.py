"""Schemas for human reviewer verification portal (/admin/verify)."""

from typing import Optional
from pydantic import BaseModel


class AdminExerciseVerifyRequest(BaseModel):
    gif_url: str
    poster_image_url: Optional[str] = None
    canonical_name: Optional[str] = None
    primary_muscle: Optional[str] = None
    equipment_tag: Optional[str] = None
    biomechanical_cue: Optional[str] = None
    tempo_recommendation: Optional[str] = None
    target_muscle_svg_tag: Optional[str] = None
    resistance_profile: Optional[str] = None
    stability_tier: Optional[str] = None


class AdminExerciseMergeRequest(BaseModel):
    merge_into_id: Optional[str] = None
