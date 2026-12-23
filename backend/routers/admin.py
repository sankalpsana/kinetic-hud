"""Dedicated Human Reviewer Portal endpoints (/admin/verify)."""

from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, BackgroundTasks, Body, Depends, File, Form, HTTPException, Query, UploadFile

from auth import AuthenticatedUser, require_reviewer, resolve_user_key_status
from config import get_gemini_key, get_supabase, has_gemini_key, reset_request_gemini_key
from schemas.admin import (
    AdminExerciseCreateRequest,
    AdminExerciseMergeRequest,
    AdminExerciseVerifyRequest,
    AdminRegenerateVisualRequest,
)
from services.equipment_service import normalize_equipment_tag
from services.plan_translator import (
    VALID_ROTATIONS,
    VALID_SPLITS,
    _normalize_movement_pattern,
    _normalize_primary_muscle,
    _normalize_svg_tag,
    _safe_choice,
)
from services.security import sanitize_text
from services.visual_generator import (
    EXERCISE_MEDIA_BUCKET,
    _safe_background_generate,
    extract_gif_poster,
    generate_and_store_exercise_visual,
    stitch_two_frames_to_gif,
    upload_exercise_visual_to_supabase,
)
from services.visual_matcher import search_asset_catalog

MAX_VISUAL_UPLOAD_BYTES = 10 * 1024 * 1024

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/exercises")
def list_review_queue(
    status: str = Query(default="auto_unverified,flagged"),
    missing_custom_gif: bool = Query(default=False),
    user: AuthenticatedUser = Depends(require_reviewer),
):
    """List exercises for reviewer audit or manual custom GIF upload."""
    supabase = get_supabase()
    clean_status = (status or "").strip().lower()
    query = supabase.table("exercises").select("*").order("canonical_name")
    if clean_status and clean_status != "all":
        statuses = [s.strip() for s in status.split(",") if s.strip()]
        if statuses:
            query = query.in_("verification_status", statuses)
    res = query.execute()
    rows = res.data or []
    if missing_custom_gif:
        rows = [r for r in rows if f"/{EXERCISE_MEDIA_BUCKET}/" not in str(r.get("gif_url") or "")]
    return {"exercises": rows, "count": len(rows)}


@router.post("/exercises")
def create_exercise(
    req: AdminExerciseCreateRequest,
    background_tasks: BackgroundTasks,
    user: AuthenticatedUser = Depends(require_reviewer),
):
    """Create a canonical exercise manually in /admin/verify with optional background 3D GIF generation."""
    supabase = get_supabase()
    safe_split = _safe_choice(req.primary_split.upper(), VALID_SPLITS, "PUSH")
    safe_rotation = _safe_choice(req.split_rotation.upper(), VALID_ROTATIONS, "A")
    norm_muscle = _normalize_primary_muscle(req.primary_muscle, query=req.canonical_name, split_hint=safe_split)
    norm_pattern = _normalize_movement_pattern(req.movement_pattern, query=req.canonical_name, muscle=norm_muscle)
    norm_eq = normalize_equipment_tag(req.equipment_tag) or "machine"
    svg_tag = _normalize_svg_tag("", norm_muscle)

    payload = {
        "canonical_name": req.canonical_name.strip(),
        "primary_muscle": norm_muscle,
        "movement_pattern": norm_pattern,
        "equipment_tag": norm_eq,
        "primary_split": safe_split,
        "split_rotation": safe_rotation,
        "target_division": norm_muscle.lower().replace(" ", "_"),
        "resistance_profile": "lengthened",
        "stability_tier": "A",
        "joint_stress_flags": [],
        "biomechanical_cue": req.biomechanical_cue.strip(),
        "tempo_recommendation": "3s controlled eccentric, 1s stretch hold, explosive concentric",
        "rest_default_seconds": 120,
        "target_muscle_svg_tag": svg_tag,
        "gif_url": "",
        "video_url": "",
        "poster_image_url": "",
        "verification_status": "auto_unverified",
        "created_by_ai": False,
        "candidate_gifs": [],
    }
    try:
        res = supabase.table("exercises").insert(payload).execute()
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not create exercise: {exc}") from exc

    created = res.data[0] if res.data else payload
    if req.auto_generate_gif and created.get("id"):
        resolve_user_key_status(user, bind_to_request=True)
        try:
            if has_gemini_key():
                background_tasks.add_task(_safe_background_generate, supabase, dict(created), get_gemini_key())
        finally:
            reset_request_gemini_key()
    return {"success": True, "exercise": created}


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


async def _read_bounded_upload(upload: UploadFile) -> bytes:
    raw = await upload.read(MAX_VISUAL_UPLOAD_BYTES + 1)
    if not raw:
        raise HTTPException(status_code=400, detail=f"Empty upload: {upload.filename}")
    if len(raw) > MAX_VISUAL_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail=f"File exceeds 10 MB limit: {upload.filename}")
    return raw


@router.post("/exercises/{exercise_id}/upload-visual")
async def upload_exercise_visual(
    exercise_id: str,
    gif_file: Optional[UploadFile] = File(default=None),
    frame_1: Optional[UploadFile] = File(default=None),
    frame_2: Optional[UploadFile] = File(default=None),
    verify_now: bool = Form(default=True),
    biomechanical_cue: Optional[str] = Form(default=None),
    user: AuthenticatedUser = Depends(require_reviewer),
):
    """Upload a finished .gif OR a 2-frame start/end pair (auto-stitched) to Supabase Storage."""
    supabase = get_supabase()
    ex_res = supabase.table("exercises").select("*").eq("id", exercise_id).maybe_single().execute()
    if not ex_res or not ex_res.data:
        raise HTTPException(status_code=404, detail="Exercise not found")

    top_bg_mse: Optional[float] = None
    try:
        if gif_file is not None:
            gif_bytes = await _read_bounded_upload(gif_file)
            poster_bytes = extract_gif_poster(gif_bytes)
        elif frame_1 is not None and frame_2 is not None:
            f1_bytes = await _read_bounded_upload(frame_1)
            f2_bytes = await _read_bounded_upload(frame_2)
            gif_bytes, poster_bytes, top_bg_mse = stitch_two_frames_to_gif(f1_bytes, f2_bytes)
        else:
            raise HTTPException(
                status_code=400,
                detail="Provide either gif_file or both frame_1 and frame_2 images.",
            )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid visual asset: {exc}") from exc

    gif_url, poster_url = upload_exercise_visual_to_supabase(supabase, exercise_id, gif_bytes, poster_bytes)

    updates = {
        "gif_url": gif_url,
        "video_url": gif_url,
        "poster_image_url": poster_url,
    }
    if biomechanical_cue is not None and biomechanical_cue.strip():
        updates["biomechanical_cue"] = sanitize_text(biomechanical_cue, max_length=500)
    if verify_now:
        updates["verification_status"] = "verified"
        updates["verified_by"] = user.user_id
        updates["verified_at"] = datetime.now(timezone.utc).isoformat()

    upd_res = supabase.table("exercises").update(updates).eq("id", exercise_id).execute()
    if not upd_res or not upd_res.data:
        raise HTTPException(status_code=404, detail="Exercise not found")

    return {
        "success": True,
        "gif_url": gif_url,
        "poster_image_url": poster_url,
        "gif_size_kb": round(len(gif_bytes) / 1024, 1),
        "top_bg_mse": top_bg_mse,
        "exercise": upd_res.data[0],
    }


@router.post("/exercises/{exercise_id}/regenerate-visual")
def regenerate_exercise_visual(
    exercise_id: str,
    req: Optional[AdminRegenerateVisualRequest] = Body(default=None),
    user: AuthenticatedUser = Depends(require_reviewer),
):
    """Regenerate a 2-frame 3D looping GIF for an exercise using Gemini and upload to Supabase Storage."""
    supabase = get_supabase()
    ex_res = supabase.table("exercises").select("*").eq("id", exercise_id).maybe_single().execute()
    if not ex_res or not ex_res.data:
        raise HTTPException(status_code=404, detail="Exercise not found")

    resolve_user_key_status(user, bind_to_request=True)
    try:
        if not has_gemini_key():
            raise HTTPException(status_code=400, detail="GEMINI_API_KEY is not configured for image generation.")
        result = generate_and_store_exercise_visual(
            supabase=supabase,
            exercise=ex_res.data,
            reviewer_notes=(req.reviewer_notes if req else "") or "",
            force=True,
            api_key=get_gemini_key(),
        )
        return {"success": True, **result}
    except HTTPException:
        raise
    except Exception as exc:
        msg = str(exc)
        status_code = 429 if "429" in msg or "RESOURCE_EXHAUSTED" in msg else 502
        raise HTTPException(status_code=status_code, detail=f"Image generation failed: {msg}") from exc
    finally:
        reset_request_gemini_key()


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
