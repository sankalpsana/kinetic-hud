"""Shared universal equipment catalog & per-user gym selection service."""

import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from supabase import Client

from services.security import is_safe_media_url

VALID_EQUIPMENT_CATEGORIES = {"free_weights", "cables", "machines", "accessories"}

STARTER_EQUIPMENT_CATALOG: List[Dict[str, Any]] = [
    {
        "equipment_tag": "barbell",
        "category": "free_weights",
        "display_name": "Barbell & Plates",
        "is_starter_available": True,
        "fallback_recommendation": "Dumbbells / Smith Machine",
        "resistance_curve": "Gravity-loaded constant external resistance",
        "common_gym_brands": "Rogue / Eleiko / Ivanko",
        "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0085.gif",
    },
    {
        "equipment_tag": "dumbbells",
        "category": "free_weights",
        "display_name": "Dumbbells",
        "is_starter_available": True,
        "fallback_recommendation": "Cable Machine / Kettlebells",
        "resistance_curve": "Unrestricted multi-planar hypertrophy loading",
        "common_gym_brands": "Rogue / Ironmaster / Commercial Dumbbell Rack",
        "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0313.gif",
    },
    {
        "equipment_tag": "squat_rack",
        "category": "free_weights",
        "display_name": "Squat Rack",
        "is_starter_available": True,
        "fallback_recommendation": "Hack Squat / Leg Press",
        "resistance_curve": "Peak bottom tension with barbell free-weight bracing",
        "common_gym_brands": "Rogue / Sorinex / Matrix Power Rack",
        "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0085.gif",
    },
    {
        "equipment_tag": "adjustable_bench",
        "category": "free_weights",
        "display_name": "Bench (Flat / Incline)",
        "is_starter_available": True,
        "fallback_recommendation": "Floor Press / Stability Ball",
        "resistance_curve": "Adjustable incline angles for clavicular/sternal bias",
        "common_gym_brands": "REP Fitness / Rogue / Life Fitness",
        "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0314.gif",
    },
    {
        "equipment_tag": "preacher_bench",
        "category": "free_weights",
        "display_name": "Preacher Curl Bench",
        "is_starter_available": False,
        "fallback_recommendation": "Incline DB Curl / Cable Spider Curl",
        "resistance_curve": "Peak tension in lengthened bottom bicep range",
        "common_gym_brands": "Cybex / Life Fitness / Hammer Strength",
        "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0195.gif",
    },
    {
        "equipment_tag": "cable_crossover",
        "category": "cables",
        "display_name": "Cable Crossover Station",
        "is_starter_available": True,
        "fallback_recommendation": "Resistance Bands / Dumbbell Flyes",
        "resistance_curve": "Constant cable tension through full shortened-to-lengthened arc",
        "common_gym_brands": "Life Fitness / Prime / Matrix Dual Pulley",
        "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0178.gif",
    },
    {
        "equipment_tag": "lat_pulldown",
        "category": "machines",
        "display_name": "Lat Pulldown Station",
        "is_starter_available": True,
        "fallback_recommendation": "Pull-Up Bar / Inverted Row",
        "resistance_curve": "Constant vertical pulley tension with thigh stabilization",
        "common_gym_brands": "Hammer Strength / Cybex / Life Fitness",
        "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/2330.gif",
    },
    {
        "equipment_tag": "cable_row",
        "category": "machines",
        "display_name": "Seated Cable Row",
        "is_starter_available": True,
        "fallback_recommendation": "Dumbbell Row / Chest-Supported T-Bar",
        "resistance_curve": "Uniform horizontal cable resistance across scapular protraction/retraction",
        "common_gym_brands": "Life Fitness / Matrix / Arsenal",
        "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0214.gif",
    },
    {
        "equipment_tag": "hack_squat",
        "category": "machines",
        "display_name": "Hack Squat Machine",
        "is_starter_available": False,
        "fallback_recommendation": "45° Leg Press / Belt Squat",
        "resistance_curve": "Peak knee-flexion quad overload with lumbar support",
        "common_gym_brands": "Cybex / Arsenal / Panatta",
        "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0743.gif",
    },
    {
        "equipment_tag": "leg_press",
        "category": "machines",
        "display_name": "45° Leg Press",
        "is_starter_available": True,
        "fallback_recommendation": "Bulgarian Split Squat / Goblet Squat",
        "resistance_curve": "High-stability sled compression sparing spinal axial load",
        "common_gym_brands": "Hammer Strength / Cybex / Rogers",
        "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0739.gif",
    },
    {
        "equipment_tag": "leg_extension_curl",
        "category": "machines",
        "display_name": "Leg Curl & Extension",
        "is_starter_available": True,
        "fallback_recommendation": "DB Romanian Deadlift / Nordic Curl",
        "resistance_curve": "Cam-profiled lengthened-to-shortened quad and hamstring isolation",
        "common_gym_brands": "Prime / Atlantis / Life Fitness",
        "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0585.gif",
    },
    {
        "equipment_tag": "machine",
        "category": "machines",
        "display_name": "Selectorized / Pin-Loaded Machines",
        "is_starter_available": True,
        "fallback_recommendation": "Dumbbells / Cable Machine",
        "resistance_curve": "Guided fixed-path resistance with pin-loaded progression",
        "common_gym_brands": "Matrix / Life Fitness / Technogym",
        "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0577.gif",
    },
]

STARTER_AVAILABILITY_BY_TAG = {
    item["equipment_tag"]: bool(item["is_starter_available"])
    for item in STARTER_EQUIPMENT_CATALOG
}


def normalize_equipment_tag(raw: str) -> str:
    """Normalize an equipment identifier into a canonical snake_case tag (max 50 chars)."""
    cleaned = re.sub(r"[^a-z0-9]+", "_", (raw or "").strip().lower()).strip("_")
    return cleaned[:50]


def sanitize_category(category: Optional[str]) -> str:
    cat = (category or "machines").strip().lower()
    return cat if cat in VALID_EQUIPMENT_CATEGORIES else "machines"


def ensure_catalog_entry(
    supabase: Client,
    equipment_tag: str,
    category: Optional[str] = None,
    display_name: Optional[str] = None,
    image_url: Optional[str] = None,
    resistance_curve: Optional[str] = None,
    common_gym_brands: Optional[str] = None,
    fallback_recommendation: Optional[str] = None,
    created_by_ai: bool = False,
    created_by: Optional[str] = None,
    verification_status: str = "verified",
) -> Dict[str, Any]:
    """Ensure a canonical row exists in shared equipment_catalog without overwriting curated metadata."""
    tag = normalize_equipment_tag(equipment_tag)
    if not tag:
        raise ValueError("Invalid equipment_tag")

    existing_row: Optional[Dict[str, Any]] = None
    try:
        res = (
            supabase.table("equipment_catalog")
            .select("*")
            .eq("equipment_tag", tag)
            .maybe_single()
            .execute()
        )
        if res and isinstance(res.data, dict):
            existing_row = res.data
    except Exception:
        existing_row = None

    safe_image_url = image_url if is_safe_media_url(image_url, allow_relative=True) else None

    if existing_row:
        updates: Dict[str, Any] = {}
        if display_name and not existing_row.get("display_name"):
            updates["display_name"] = display_name[:100]
        if safe_image_url and not existing_row.get("image_url"):
            updates["image_url"] = safe_image_url
        if resistance_curve and not existing_row.get("resistance_curve"):
            updates["resistance_curve"] = resistance_curve[:100]
        if common_gym_brands and not existing_row.get("common_gym_brands"):
            updates["common_gym_brands"] = common_gym_brands[:100]
        if fallback_recommendation and not existing_row.get("fallback_recommendation"):
            updates["fallback_recommendation"] = fallback_recommendation[:100]
        if updates:
            try:
                upd_res = (
                    supabase.table("equipment_catalog")
                    .update(updates)
                    .eq("equipment_tag", tag)
                    .execute()
                )
                if upd_res and isinstance(upd_res.data, list) and upd_res.data:
                    return upd_res.data[0]
            except Exception:
                pass
        return existing_row

    payload: Dict[str, Any] = {
        "equipment_tag": tag,
        "category": sanitize_category(category),
        "display_name": (display_name or tag.replace("_", " ").title())[:100],
        "image_url": safe_image_url,
        "resistance_curve": resistance_curve[:100] if resistance_curve else None,
        "common_gym_brands": common_gym_brands[:100] if common_gym_brands else None,
        "fallback_recommendation": (
            fallback_recommendation or "Alternative Free Weight / Cable equivalent"
        )[:100],
        "created_by_ai": created_by_ai,
        "verification_status": verification_status,
    }
    if created_by:
        payload["created_by"] = created_by

    try:
        ins_res = (
            supabase.table("equipment_catalog")
            .upsert(payload, on_conflict="equipment_tag")
            .execute()
        )
        if ins_res and isinstance(ins_res.data, list) and ins_res.data:
            return ins_res.data[0]
    except Exception as exc:
        print(f"equipment_catalog upsert note for {tag}: {exc}")
    return payload


def _is_equipment_initialized(supabase: Client, user_id: str) -> Optional[bool]:
    """Return True/False when user_profiles.equipment_initialized is readable, else None."""
    try:
        res = (
            supabase.table("user_profiles")
            .select("equipment_initialized")
            .eq("user_id", user_id)
            .maybe_single()
            .execute()
        )
        if res and isinstance(res.data, dict) and "equipment_initialized" in res.data:
            return bool(res.data["equipment_initialized"])
    except Exception:
        return None
    return None


def mark_equipment_initialized(supabase: Client, user_id: str) -> None:
    """Persist equipment_initialized=True on user_profiles so empty gyms aren't re-seeded."""
    try:
        upd = (
            supabase.table("user_profiles")
            .update({"equipment_initialized": True})
            .eq("user_id", user_id)
            .execute()
        )
        if not getattr(upd, "data", None):
            supabase.table("user_profiles").upsert(
                {"user_id": user_id, "equipment_initialized": True},
                on_conflict="user_id",
            ).execute()
    except Exception:
        # Safe no-op if migration 20261214_equipment_initialized_flag hasn't been applied yet
        pass


def _seed_starter_catalog_and_user(supabase: Client, user_id: str) -> List[Dict[str, Any]]:
    now_iso = datetime.now(timezone.utc).isoformat()
    catalog_rows = [
        {
            "equipment_tag": row["equipment_tag"],
            "category": row["category"],
            "display_name": row["display_name"],
            "image_url": row["image_url"],
            "resistance_curve": row["resistance_curve"],
            "common_gym_brands": row["common_gym_brands"],
            "fallback_recommendation": row["fallback_recommendation"],
            "created_by_ai": False,
            "verification_status": "verified",
        }
        for row in STARTER_EQUIPMENT_CATALOG
    ]
    try:
        supabase.table("equipment_catalog").upsert(
            catalog_rows,
            on_conflict="equipment_tag",
            ignore_duplicates=True,
        ).execute()
    except Exception as exc:
        print(f"Starter catalog seed note: {exc}")

    starter_selections = [
        {
            "user_id": user_id,
            "equipment_tag": row["equipment_tag"],
            "is_available": row["is_starter_available"],
            "updated_at": now_iso,
        }
        for row in STARTER_EQUIPMENT_CATALOG
    ]
    try:
        supabase.table("user_equipment").upsert(
            starter_selections,
            on_conflict="user_id,equipment_tag",
        ).execute()
    except Exception as exc:
        print(f"User starter equipment seed note for {user_id}: {exc}")
    mark_equipment_initialized(supabase, user_id)
    return starter_selections


def get_merged_user_equipment(supabase: Client, user_id: str) -> List[Dict[str, Any]]:
    """Return all shared equipment_catalog rows merged with the user's selections."""
    sel_res = (
        supabase.table("user_equipment")
        .select("equipment_tag, is_available, updated_at")
        .eq("user_id", user_id)
        .execute()
    )
    selections = sel_res.data if isinstance(sel_res.data, list) else []
    initialized = _is_equipment_initialized(supabase, user_id)
    if not selections and initialized is not True:
        selections = _seed_starter_catalog_and_user(supabase, user_id)
    elif selections and initialized is False:
        mark_equipment_initialized(supabase, user_id)

    sel_map = {
        str(s["equipment_tag"]).lower(): s
        for s in selections
        if s.get("equipment_tag")
    }

    cat_res = (
        supabase.table("equipment_catalog")
        .select("*")
        .order("category")
        .order("display_name")
        .execute()
    )
    catalog_rows = cat_res.data if isinstance(cat_res.data, list) else []

    if not catalog_rows:
        # Defensive fallback if test mocks omit equipment_catalog rows
        catalog_rows = [
            {k: v for k, v in row.items() if k != "is_starter_available"}
            for row in STARTER_EQUIPMENT_CATALOG
        ]

    merged: List[Dict[str, Any]] = []
    for cat in catalog_rows:
        tag = str(cat.get("equipment_tag") or "").lower()
        if not tag:
            continue
        user_sel = sel_map.get(tag)
        ver_status = str(cat.get("verification_status") or "verified").lower()
        creator_id = str(cat.get("created_by") or "")
        # Prevent unverified custom equipment created by other athletes from leaking globally.
        if ver_status != "verified" and creator_id and creator_id != user_id and user_sel is None:
            continue
        merged.append(
            {
                "user_id": user_id,
                "equipment_tag": tag,
                "category": cat.get("category") or "machines",
                "display_name": cat.get("display_name") or tag.replace("_", " ").title(),
                "image_url": cat.get("image_url"),
                "is_available": bool(user_sel["is_available"]) if user_sel else False,
                "in_user_gym": bool(user_sel is not None),
                "fallback_recommendation": cat.get("fallback_recommendation"),
                "resistance_curve": cat.get("resistance_curve"),
                "common_gym_brands": cat.get("common_gym_brands"),
                "created_by_ai": bool(cat.get("created_by_ai", False)),
                "verification_status": cat.get("verification_status") or "verified",
            }
        )
    return merged


def get_user_enabled_equipment(supabase: Client, user_id: str) -> List[Dict[str, Any]]:
    """Return strictly enabled equipment items for user_id joined with equipment_catalog."""
    check_res = (
        supabase.table("user_equipment")
        .select("equipment_tag")
        .eq("user_id", user_id)
        .limit(1)
        .execute()
    )
    has_any_rows = isinstance(check_res.data, list) and len(check_res.data) > 0
    initialized = _is_equipment_initialized(supabase, user_id)
    if not has_any_rows and isinstance(check_res.data, list) and initialized is not True:
        _seed_starter_catalog_and_user(supabase, user_id)
    elif has_any_rows and initialized is False:
        mark_equipment_initialized(supabase, user_id)

    try:
        eq_res = (
            supabase.table("user_equipment")
            .select("equipment_tag, is_available, equipment_catalog(*)")
            .eq("user_id", user_id)
            .eq("is_available", True)
            .execute()
        )
        raw_rows = eq_res.data if isinstance(eq_res.data, list) else None
    except Exception:
        raw_rows = None

    if raw_rows is None:
        # Compatible fallback when mocked client does not support nested FK joins
        eq_res = supabase.table("user_equipment").select("*").eq("user_id", user_id).execute()
        raw_rows = [
            r for r in (eq_res.data if isinstance(eq_res.data, list) else [])
            if r.get("is_available", True)
        ]

    enabled: List[Dict[str, Any]] = []
    for row in raw_rows:
        if not row.get("is_available", True):
            continue
        cat_meta = row.get("equipment_catalog")
        if isinstance(cat_meta, list):
            cat_meta = cat_meta[0] if cat_meta else {}
        if not isinstance(cat_meta, dict):
            cat_meta = {}
        tag = str(row.get("equipment_tag") or cat_meta.get("equipment_tag") or "").lower()
        if not tag:
            continue
        enabled.append(
            {
                "equipment_tag": tag,
                "display_name": cat_meta.get("display_name") or row.get("display_name") or tag.replace("_", " ").title(),
                "category": cat_meta.get("category") or row.get("category") or "machines",
                "image_url": cat_meta.get("image_url") or row.get("image_url"),
                "resistance_curve": cat_meta.get("resistance_curve") or row.get("resistance_curve"),
                "common_gym_brands": cat_meta.get("common_gym_brands") or row.get("common_gym_brands"),
                "fallback_recommendation": cat_meta.get("fallback_recommendation") or row.get("fallback_recommendation"),
                "is_available": True,
            }
        )
    return enabled


def remove_user_equipment_item(supabase: Client, user_id: str, equipment_tag: str) -> str:
    """Delete (user_id, equipment_tag) from user_equipment without removing shared catalog entry."""
    tag = normalize_equipment_tag(equipment_tag)
    if not tag:
        raise ValueError("Invalid equipment_tag")
    mark_equipment_initialized(supabase, user_id)
    (
        supabase.table("user_equipment")
        .delete()
        .eq("user_id", user_id)
        .eq("equipment_tag", tag)
        .execute()
    )
    return tag
