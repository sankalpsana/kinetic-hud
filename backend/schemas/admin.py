"""Schemas for human reviewer verification portal (/admin/verify)."""

from typing import Optional
from pydantic import BaseModel, Field, field_validator

from services.security import is_safe_media_url, sanitize_text


class AdminExerciseVerifyRequest(BaseModel):
    gif_url: str = Field(..., min_length=1, max_length=500)
    poster_image_url: Optional[str] = Field(default=None, max_length=500)
    canonical_name: Optional[str] = Field(default=None, max_length=120)
    primary_muscle: Optional[str] = Field(default=None, max_length=60)
    equipment_tag: Optional[str] = Field(default=None, max_length=64)
    biomechanical_cue: Optional[str] = Field(default=None, max_length=500)
    tempo_recommendation: Optional[str] = Field(default=None, max_length=160)
    target_muscle_svg_tag: Optional[str] = Field(default=None, max_length=50)
    resistance_profile: Optional[str] = Field(default=None, max_length=40)
    stability_tier: Optional[str] = Field(default=None, max_length=10)

    @field_validator("gif_url", "poster_image_url")
    @classmethod
    def validate_media_urls(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        if not is_safe_media_url(v, allow_relative=True):
            raise ValueError("Media URL must be a valid https:// URL or /exercises/ path")
        return str(v).strip()

    @field_validator("canonical_name", "biomechanical_cue", "tempo_recommendation")
    @classmethod
    def clean_text(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return sanitize_text(v, max_length=500)


class AdminExerciseMergeRequest(BaseModel):
    merge_into_id: Optional[str] = Field(default=None, max_length=64)


class AdminRegenerateVisualRequest(BaseModel):
    reviewer_notes: Optional[str] = Field(default="", max_length=400)

    @field_validator("reviewer_notes")
    @classmethod
    def clean_notes(cls, v: Optional[str]) -> str:
        return sanitize_text(v, max_length=400)


class AdminPromptPreviewRequest(BaseModel):
    reviewer_notes: Optional[str] = Field(default="", max_length=400)
    biomechanical_cue: Optional[str] = Field(default=None, max_length=500)
    camera_override: Optional[str] = Field(default="auto", max_length=16)

    @field_validator("reviewer_notes")
    @classmethod
    def clean_notes(cls, v: Optional[str]) -> str:
        return sanitize_text(v, max_length=400)

    @field_validator("biomechanical_cue")
    @classmethod
    def clean_cue(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return sanitize_text(v, max_length=500)

    @field_validator("camera_override")
    @classmethod
    def clean_camera(cls, v: Optional[str]) -> str:
        clean = (v or "auto").strip().lower()
        return clean if clean in {"auto", "front", "rear"} else "auto"


class AdminExerciseCreateRequest(BaseModel):
    canonical_name: str = Field(..., min_length=2, max_length=120)
    primary_muscle: str = Field(default="Chest", max_length=60)
    movement_pattern: str = Field(default="Horizontal Press", max_length=60)
    movement_family: Optional[str] = Field(default=None, max_length=40)
    equipment_tag: str = Field(default="machine", max_length=64)
    primary_split: str = Field(default="PUSH", max_length=10)
    split_rotation: str = Field(default="A", max_length=4)
    biomechanical_cue: str = Field(
        default="Control 3-second eccentric and pause briefly in the deep lengthened stretch.",
        max_length=500,
    )
    auto_generate_gif: bool = False

    @field_validator("canonical_name", "biomechanical_cue")
    @classmethod
    def clean_create_text(cls, v: str) -> str:
        return sanitize_text(v, max_length=500)
