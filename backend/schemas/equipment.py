"""Schemas for gym equipment inventory and visual machine disambiguation."""

from typing import List, Optional
from pydantic import BaseModel, Field, field_validator

from services.security import is_safe_media_url, sanitize_text


class EquipmentItemPayload(BaseModel):
    equipment_tag: str = Field(..., min_length=1, max_length=64)
    category: Optional[str] = Field(default="machines", max_length=32)
    display_name: Optional[str] = Field(default=None, max_length=100)
    image_url: Optional[str] = Field(default=None, max_length=500)
    is_available: bool = True
    fallback_recommendation: Optional[str] = Field(default=None, max_length=120)
    resistance_curve: Optional[str] = Field(default=None, max_length=120)
    common_gym_brands: Optional[str] = Field(default=None, max_length=120)

    @field_validator("image_url")
    @classmethod
    def validate_image_url(cls, v: Optional[str]) -> Optional[str]:
        if v is None or not str(v).strip():
            return None
        if not is_safe_media_url(v, allow_relative=True):
            raise ValueError("image_url must be a valid https:// URL")
        return str(v).strip()

    @field_validator("display_name", "fallback_recommendation", "resistance_curve", "common_gym_brands")
    @classmethod
    def clean_text_fields(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return sanitize_text(v, max_length=120)


class EquipmentSaveRequest(BaseModel):
    equipment_tag: Optional[str] = Field(default=None, max_length=64)
    category: Optional[str] = Field(default="machines", max_length=32)
    display_name: Optional[str] = Field(default=None, max_length=100)
    image_url: Optional[str] = Field(default=None, max_length=500)
    is_available: bool = True
    fallback_recommendation: Optional[str] = Field(default=None, max_length=120)
    resistance_curve: Optional[str] = Field(default=None, max_length=120)
    common_gym_brands: Optional[str] = Field(default=None, max_length=120)
    items: Optional[List[EquipmentItemPayload]] = Field(default=None, max_length=100)

    @field_validator("image_url")
    @classmethod
    def validate_image_url(cls, v: Optional[str]) -> Optional[str]:
        if v is None or not str(v).strip():
            return None
        if not is_safe_media_url(v, allow_relative=True):
            raise ValueError("image_url must be a valid https:// URL")
        return str(v).strip()

    @field_validator("display_name", "fallback_recommendation", "resistance_curve", "common_gym_brands")
    @classmethod
    def clean_text_fields(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return sanitize_text(v, max_length=120)


class EquipmentToggleRequest(BaseModel):
    equipment_tag: str = Field(..., min_length=1, max_length=64)
    is_available: bool


class EquipmentDisambiguateCandidate(BaseModel):
    id: str
    display_name: str
    category: str = "machines"
    image_url: str
    resistance_curve: str
    common_gym_brands: str
    fallback_recommendation: str


class EquipmentDisambiguateRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=120)

    @field_validator("query")
    @classmethod
    def clean_query(cls, v: str) -> str:
        return sanitize_text(v, max_length=120)


class EquipmentDisambiguateResponse(BaseModel):
    query: str
    source: str
    candidates: List[EquipmentDisambiguateCandidate]
