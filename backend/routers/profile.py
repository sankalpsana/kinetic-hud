"""Athlete profile endpoints (biometrics, training goal, experience, extra notes)."""

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException

from auth import AuthenticatedUser, get_current_user
from config import get_supabase
from schemas.profile import UserProfileResponse, UserProfileUpdateRequest

router = APIRouter(prefix="/api/profile", tags=["profile"])


@router.get("", response_model=UserProfileResponse)
def get_profile(user: AuthenticatedUser = Depends(get_current_user)):
    """Return authenticated athlete's profile, auto-creating on first visit."""
    supabase = get_supabase()
    res = (
        supabase.table("user_profiles")
        .select("*")
        .eq("user_id", user.user_id)
        .maybe_single()
        .execute()
    )
    if res.data:
        return res.data

    default_profile = {
        "user_id": user.user_id,
        "role": user.role,
        "display_name": user.email.split("@")[0] if user.email else "Athlete",
        "training_goal": "hypertrophy",
        "experience_level": "intermediate",
        "weekly_days": 4,
        "extra_notes": "",
    }
    ins = supabase.table("user_profiles").upsert(default_profile, on_conflict="user_id").execute()
    return ins.data[0] if ins.data else default_profile


@router.put("", response_model=UserProfileResponse)
def update_profile(
    req: UserProfileUpdateRequest,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Update athlete biometrics, goals, and persistent coach notes."""
    supabase = get_supabase()
    updates = {k: v for k, v in req.model_dump().items() if v is not None}
    updates["user_id"] = user.user_id
    updates["updated_at"] = datetime.now(timezone.utc).isoformat()

    res = supabase.table("user_profiles").upsert(updates, on_conflict="user_id").execute()
    if not res.data:
        raise HTTPException(status_code=500, detail="Failed to update profile")
    return res.data[0]
