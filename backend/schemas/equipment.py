"""Schemas for gym equipment inventory and visual machine disambiguation."""

from typing import List, Optional
from pydantic import BaseModel


class EquipmentItemPayload(BaseModel):
    equipment_tag: str
    category: Optional[str] = "machines"
    display_name: Optional[str] = None
    image_url: Optional[str] = None
    is_available: bool = True
    fallback_recommendation: Optional[str] = None
    resistance_curve: Optional[str] = None
    common_gym_brands: Optional[str] = None


class EquipmentSaveRequest(BaseModel):
    equipment_tag: Optional[str] = None
    category: Optional[str] = "machines"
    display_name: Optional[str] = None
    image_url: Optional[str] = None
    is_available: bool = True
    fallback_recommendation: Optional[str] = None
    resistance_curve: Optional[str] = None
    common_gym_brands: Optional[str] = None
    items: Optional[List[EquipmentItemPayload]] = None


class EquipmentToggleRequest(BaseModel):
    equipment_tag: str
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
    query: str


class EquipmentDisambiguateResponse(BaseModel):
    query: str
    source: str
    candidates: List[EquipmentDisambiguateCandidate]
