"""Athlete profile, encrypted personal Gemini key vault, and body-composition scan history endpoints."""

from datetime import datetime, timezone
from typing import Any, Dict
from fastapi import APIRouter, Depends, HTTPException

from auth import (
    AuthenticatedUser,
    get_current_ai_user,
    get_current_user,
    invalidate_user_auth_cache,
    resolve_user_key_status,
)
from config import GEMINI_MODEL, get_gemini_client, get_supabase
from schemas.profile import (
    BodyCompPhotoScanRequest,
    BodyScanCreateRequest,
    GeminiKeySaveRequest,
    UserProfileResponse,
    UserProfileUpdateRequest,
)
from services.body_scan import parse_body_comp_photo, sync_latest_scan_to_profile
from services.coach_memory import prune_coach_memory
from services.crypto import encrypt_secret, has_encryption_secret

router = APIRouter(prefix="/api/profile", tags=["profile"])


def _with_key_status(row: Dict[str, Any], user: AuthenticatedUser) -> Dict[str, Any]:
    resolved = resolve_user_key_status(user, bind_to_request=False)
    return {
        **row,
        "onboarding_completed": bool(row.get("onboarding_completed", False)),
        "coach_memory": prune_coach_memory(row.get("coach_memory")),
        "has_gemini_key": resolved.has_personal_gemini_key,
        "gemini_key_last4": resolved.gemini_key_last4,
    }


@router.get("", response_model=UserProfileResponse)
def get_profile(user: AuthenticatedUser = Depends(get_current_user)):
    """Return authenticated athlete's profile and BYOK status, auto-creating on first visit."""
    supabase = get_supabase()
    res = (
        supabase.table("user_profiles")
        .select("*")
        .eq("user_id", user.user_id)
        .maybe_single()
        .execute()
    )
    if res.data:
        return _with_key_status(res.data, user)

    default_profile = {
        "user_id": user.user_id,
        "role": user.role,
        "display_name": user.email.split("@")[0] if user.email else "Athlete",
        "training_goal": "hypertrophy",
        "experience_level": "intermediate",
        "weekly_days": 4,
        "extra_notes": "",
        "onboarding_completed": False,
    }
    ins = supabase.table("user_profiles").upsert(default_profile, on_conflict="user_id").execute()
    row = ins.data[0] if ins.data else default_profile
    return _with_key_status(row, user)


@router.put("", response_model=UserProfileResponse)
def update_profile(
    req: UserProfileUpdateRequest,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Update athlete settings, coaching notes, and optional composition snapshot fields."""
    supabase = get_supabase()
    updates = {k: v for k, v in req.model_dump().items() if v is not None}
    updates["user_id"] = user.user_id
    updates["updated_at"] = datetime.now(timezone.utc).isoformat()

    res = supabase.table("user_profiles").upsert(updates, on_conflict="user_id").execute()
    if not res.data:
        raise HTTPException(status_code=500, detail="Failed to update profile")
    return _with_key_status(res.data[0], user)


@router.put("/gemini-key")
def save_personal_gemini_key(
    req: GeminiKeySaveRequest,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Verify a user's personal Gemini API key and store it encrypted in user_api_keys."""
    clean_key = req.api_key.strip()
    if not has_encryption_secret():
        raise HTTPException(
            status_code=500,
            detail="Server encryption secret (KEY_ENCRYPTION_SECRET) is not configured yet.",
        )

    # Verify key works with Gemini before encrypting and persisting
    try:
        client = get_gemini_client(api_key_override=clean_key)
        client.models.generate_content(
            model=GEMINI_MODEL,
            contents="Reply OK",
            config={"max_output_tokens": 8},
        )
    except Exception as exc:
        print(f"Gemini API key validation failed for {user.user_id}: {exc}")
        raise HTTPException(
            status_code=400,
            detail="Gemini API key validation failed. Please verify the key and try again.",
        ) from exc

    encrypted = encrypt_secret(clean_key)
    last4 = clean_key[-4:]
    now_iso = datetime.now(timezone.utc).isoformat()

    supabase = get_supabase()
    supabase.table("user_api_keys").upsert(
        {
            "user_id": user.user_id,
            "gemini_api_key_encrypted": encrypted,
            "key_last4": last4,
            "updated_at": now_iso,
        },
        on_conflict="user_id",
    ).execute()
    invalidate_user_auth_cache(user.user_id)

    return {"success": True, "has_gemini_key": True, "gemini_key_last4": last4}


@router.delete("/gemini-key")
def delete_personal_gemini_key(user: AuthenticatedUser = Depends(get_current_user)):
    """Remove the user's personal Gemini API key so the account reverts to shared fallback."""
    supabase = get_supabase()
    supabase.table("user_api_keys").delete().eq("user_id", user.user_id).execute()
    invalidate_user_auth_cache(user.user_id)
    return {"success": True, "has_gemini_key": False, "gemini_key_last4": None}


@router.delete("/coach-memory")
def clear_coach_memory(
    kind: str = "all",
    key: str = "",
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Dismiss a single coach_memory trigger/swap/note or clear all stored memory items."""
    supabase = get_supabase()
    res = (
        supabase.table("user_profiles")
        .select("coach_memory")
        .eq("user_id", user.user_id)
        .maybe_single()
        .execute()
    )
    current = prune_coach_memory(res.data.get("coach_memory") if res and res.data else {})

    clean_kind = (kind or "all").strip().lower()
    clean_key = (key or "").strip().lower()

    if clean_kind == "all" or not clean_key:
        if clean_kind == "soreness":
            current["active_soreness_triggers"] = []
        elif clean_kind == "swap":
            current["preferred_swaps"] = []
        elif clean_kind == "note":
            current["recent_notes"] = []
        else:
            current = {
                "active_soreness_triggers": [],
                "preferred_swaps": [],
                "recent_notes": [],
            }
    elif clean_kind == "soreness":
        current["active_soreness_triggers"] = [
            t for t in current["active_soreness_triggers"]
            if str(t.get("tag") or t.get("note") or "").strip().lower() != clean_key
        ]
    elif clean_kind == "swap":
        current["preferred_swaps"] = [
            s for s in current["preferred_swaps"]
            if f"{s.get('avoided', '')}->{s.get('preferred', '')}".strip().lower() != clean_key
        ]
    elif clean_kind == "note":
        current["recent_notes"] = [
            n for n in current["recent_notes"]
            if str(n.get("logged_at") or n.get("note") or "").strip().lower() != clean_key
        ]

    updated = prune_coach_memory(current)
    supabase.table("user_profiles").update(
        {
            "coach_memory": updated,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }
    ).eq("user_id", user.user_id).execute()

    return {"success": True, "coach_memory": updated}


@router.post("/scan-body-comp")
async def scan_body_composition_photo(
    req: BodyCompPhotoScanRequest,
    user: AuthenticatedUser = Depends(get_current_ai_user),
):
    """Parse an uploaded ACCUNIQ / InBody / DEXA report photo into structured draft metrics."""
    from services.security import check_ai_rate_limit

    check_ai_rate_limit(
        user_id=user.user_id,
        scope="scan_body_comp",
        per_minute=10,
        per_day=50,
        supabase=get_supabase(),
    )
    extracted = await parse_body_comp_photo(
        image_base64=req.image_base64,
        mime_type=req.mime_type,
    )
    return {"success": True, "extracted": extracted}


@router.get("/body-scans")
def list_body_scans(
    limit: int = 50,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Return chronological body-composition scan history scoped to authenticated athlete."""
    supabase = get_supabase()
    res = (
        supabase.table("body_scans")
        .select("*")
        .eq("user_id", user.user_id)
        .order("measured_at", desc=True)
        .order("created_at", desc=True)
        .limit(limit)
        .execute()
    )
    rows = res.data or []
    return {"scans": rows, "total": len(rows)}


@router.post("/body-scans")
def log_body_scan(
    req: BodyScanCreateRequest,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Append a body-composition check-in and sync the newest entry onto user_profiles."""
    supabase = get_supabase()
    data = {k: v for k, v in req.model_dump().items() if v is not None}

    weight = data.get("weight_kg")
    fat_mass = data.get("fat_mass_kg")
    pbf = data.get("body_fat_pct")
    if weight and weight > 0:
        if fat_mass is None and pbf is not None:
            data["fat_mass_kg"] = round(weight * (pbf / 100.0), 1)
        elif pbf is None and fat_mass is not None:
            data["body_fat_pct"] = round((fat_mass / weight) * 100.0, 1)

    if data.get("bmi") is None and weight:
        prof_res = (
            supabase.table("user_profiles")
            .select("height_cm")
            .eq("user_id", user.user_id)
            .maybe_single()
            .execute()
        )
        height_cm = prof_res.data.get("height_cm") if prof_res.data else None
        if height_cm and float(height_cm) > 0:
            hm = float(height_cm) / 100.0
            data["bmi"] = round(float(weight) / (hm * hm), 1)

    measured_raw = data.get("measured_at")
    if measured_raw and len(str(measured_raw)) == 10:
        # Normalize plain YYYY-MM-DD date strings to ISO UTC timestamp
        data["measured_at"] = f"{measured_raw}T08:00:00+00:00"
    elif not measured_raw:
        data["measured_at"] = datetime.now(timezone.utc).isoformat()

    data["user_id"] = user.user_id
    ins = supabase.table("body_scans").insert(data).execute()
    if not ins.data:
        raise HTTPException(status_code=500, detail="Failed to record body scan")

    updated_profile = sync_latest_scan_to_profile(supabase, user.user_id)
    return {
        "success": True,
        "scan": ins.data[0],
        "profile": _with_key_status(updated_profile, user) if updated_profile else None,
    }


@router.delete("/body-scans/{scan_id}")
def delete_body_scan(
    scan_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Delete a body-composition check-in owned by the user and resync profile snapshot."""
    supabase = get_supabase()
    existing = (
        supabase.table("body_scans")
        .select("id")
        .eq("id", scan_id)
        .eq("user_id", user.user_id)
        .maybe_single()
        .execute()
    )
    if not existing.data:
        raise HTTPException(status_code=404, detail="Body scan entry not found")

    supabase.table("body_scans").delete().eq("id", scan_id).eq("user_id", user.user_id).execute()
    updated_profile = sync_latest_scan_to_profile(supabase, user.user_id)
    return {
        "success": True,
        "deleted_scan_id": scan_id,
        "profile": _with_key_status(updated_profile, user) if updated_profile else None,
    }
