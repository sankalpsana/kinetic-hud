"""Dedicated Human Reviewer Portal endpoints (/admin/verify)."""

from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Body, Depends, HTTPException, Query

from auth import AuthenticatedUser, require_reviewer
from config import get_supabase
from schemas.admin import AdminExerciseMergeRequest, AdminExerciseVerifyRequest
from services.visual_matcher import search_asset_catalog

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/exercises")
def list_review_queue(
    status: str = Query(default="auto_unverified,flagged"),
    user: AuthenticatedUser = Depends(require_reviewer),
):
    """List exercises pending visual review along with candidate_gifs."""
    supabase = get_supabase()
    statuses = [s.strip() for s in status.split(",") if s.strip()]
    query = supabase.table("exercises").select("*").order("canonical_name")
    if statuses:
        query = query.in_("verification_status", statuses)
    res = query.execute()
    return {"exercises": res.data or [], "count": len(res.data or [])}


@router.get("/catalog-search")
def search_gif_catalog(
    q: str = Query(default=""),
    muscle: str = Query(default=""),
    limit: int = Query(default=12, ge=1, le=40),
    user: AuthenticatedUser = Depends(require_reviewer),
):
    """Search grounded exercise_assets.json catalog for verified ExerciseDB GIFs."""
    hits = search_asset_catalog(query=q, muscle=muscle, limit=limit)
    return {"results": hits, "count": len(hits)}


@router.post("/exercises/{exercise_id}/verify")
def verify_exercise(
    exercise_id: str,
    req: AdminExerciseVerifyRequest,
    user: AuthenticatedUser = Depends(require_reviewer),
):
    """Approve exercise with selected verified GIF and optional biomechanical metadata edits."""
    supabase = get_supabase()
    updates = {
        "gif_url": req.gif_url,
        "video_url": req.gif_url,
        "poster_image_url": req.poster_image_url or req.gif_url,
        "verification_status": "verified",
        "verified_by": user.user_id,
        "verified_at": datetime.now(timezone.utc).isoformat(),
    }
    optional_fields = [
        "canonical_name",
        "primary_muscle",
        "equipment_tag",
        "biomechanical_cue",
        "tempo_recommendation",
        "target_muscle_svg_tag",
        "resistance_profile",
        "stability_tier",
    ]
    for field in optional_fields:
        val = getattr(req, field, None)
        if val is not None and str(val).strip():
            updates[field] = str(val).strip()

    res = supabase.table("exercises").update(updates).eq("id", exercise_id).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Exercise not found")
    return {"success": True, "exercise": res.data[0]}


def _merge_user_exercise_weights(supabase, source_id: str, target_id: str) -> None:
    """Preserve highest PRs and most recent logged session weights when merging two exercises."""
    src_rows = (
        supabase.table("user_exercise_weights")
        .select("*")
        .eq("exercise_id", source_id)
        .execute()
        .data
        or []
    )
    if not src_rows:
        return

    tgt_rows = (
        supabase.table("user_exercise_weights")
        .select("*")
        .eq("exercise_id", target_id)
        .execute()
        .data
        or []
    )
    tgt_by_user = {str(r["user_id"]): r for r in tgt_rows if r.get("user_id")}

    for src in src_rows:
        uid = str(src.get("user_id") or "")
        if not uid:
            continue
        tgt = tgt_by_user.get(uid)
        if not tgt:
            payload = {**src, "exercise_id": target_id}
            supabase.table("user_exercise_weights").upsert(payload, on_conflict="user_id,exercise_id").execute()
            continue

        src_perf = str(src.get("last_performed_at") or "")
        tgt_perf = str(tgt.get("last_performed_at") or "")
        newer = src if src_perf > tgt_perf else tgt
        merged = {
            "user_id": uid,
            "exercise_id": target_id,
            "best_weight_kg": max(float(src.get("best_weight_kg") or 0), float(tgt.get("best_weight_kg") or 0)),
            "last_weight_kg": newer.get("last_weight_kg"),
            "last_reps": newer.get("last_reps"),
            "last_rpe": newer.get("last_rpe"),
            "recommended_weight_kg": newer.get("recommended_weight_kg"),
            "last_session_id": newer.get("last_session_id"),
            "last_performed_at": max(src_perf, tgt_perf) or newer.get("last_performed_at"),
        }
        supabase.table("user_exercise_weights").upsert(merged, on_conflict="user_id,exercise_id").execute()

    supabase.table("user_exercise_weights").delete().eq("exercise_id", source_id).execute()


@router.delete("/exercises/{exercise_id}")
def delete_or_merge_exercise(
    exercise_id: str,
    merge_into_id: Optional[str] = Query(default=None),
    body: Optional[AdminExerciseMergeRequest] = Body(default=None),
    user: AuthenticatedUser = Depends(require_reviewer),
):
    """Delete an AI-created duplicate exercise, optionally merging logs, weights & aliases into an existing canonical row."""
    supabase = get_supabase()
    target_id = merge_into_id or (body.merge_into_id if body else None)

    ex_res = supabase.table("exercises").select("id, canonical_name").eq("id", exercise_id).maybe_single().execute()
    if not ex_res.data:
        raise HTTPException(status_code=404, detail="Exercise not found")

    old_name = str(ex_res.data["canonical_name"]).strip().lower()

    if target_id and target_id != exercise_id:
        # Verify merge target exists
        target_res = supabase.table("exercises").select("id").eq("id", target_id).maybe_single().execute()
        if not target_res.data:
            raise HTTPException(status_code=404, detail="Merge target exercise not found")

        # Rewire historical set_logs, tracked weights, and aliases
        supabase.table("set_logs").update({"exercise_id": target_id}).eq("exercise_id", exercise_id).execute()
        _merge_user_exercise_weights(supabase, exercise_id, target_id)
        supabase.table("exercise_aliases").update({"canonical_id": target_id}).eq("canonical_id", exercise_id).execute()
        try:
            supabase.table("exercise_aliases").insert(
                {"alias_name": old_name, "canonical_id": target_id}
            ).execute()
        except Exception:
            pass
    else:
        # Clean up any set_logs referencing this exercise if hard deleting
        supabase.table("set_logs").update({"exercise_id": None}).eq("exercise_id", exercise_id).execute()

    supabase.table("exercises").delete().eq("id", exercise_id).execute()
    return {
        "success": True,
        "deleted_exercise_id": exercise_id,
        "merged_into_id": target_id,
    }
