"""Dedicated Human Reviewer Portal endpoints (/admin/verify)."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, BackgroundTasks, Body, Depends, File, Form, HTTPException, Query, UploadFile

from auth import AuthenticatedUser, require_reviewer, resolve_user_key_status
from config import get_gemini_key, get_supabase, has_gemini_key, reset_request_gemini_key
from schemas.admin import (
    AdminExerciseCreateRequest,
    AdminExerciseMergeRequest,
    AdminExerciseVerifyRequest,
    AdminPromptPreviewRequest,
    AdminRegenerateVisualRequest,
)
from services.equipment_service import normalize_equipment_tag
from services.plan_translator import (
    VALID_ROTATIONS,
    VALID_SPLITS,
    _normalize_movement_family,
    _normalize_movement_pattern,
    _normalize_primary_muscle,
    _normalize_svg_tag,
    _safe_choice,
)
from services.security import sanitize_text
from services.visual_generator import (
    EXERCISE_MEDIA_BUCKET,
    SPLIT_PROMPT_RULES,
    _safe_background_generate,
    build_exercise_frame_prompts,
    extract_gif_poster,
    generate_and_store_exercise_visual,
    resolve_camera_angle,
    stitch_two_frames_to_gif,
    upload_exercise_visual_to_supabase,
)
from services.visual_matcher import search_asset_catalog

MAX_VISUAL_UPLOAD_BYTES = 10 * 1024 * 1024

router = APIRouter(prefix="/api/admin", tags=["admin"])


def _parse_iso_dt(value: Any) -> datetime:
    """Parse ISO-8601 timestamp safely to UTC datetime for reliable ordering."""
    if not value:
        return datetime.min.replace(tzinfo=timezone.utc)
    try:
        dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except Exception:
        return datetime.min.replace(tzinfo=timezone.utc)


def _derive_visual_source(gif_url: Any) -> str:
    url = str(gif_url or "").strip()
    if not url:
        return "missing"
    if f"/{EXERCISE_MEDIA_BUCKET}/" in url or url.startswith("/exercises/"):
        return "custom_3d"
    return "external"


def _fetch_reviewer_enrichment(supabase) -> Dict[str, Dict[str, Any]]:
    """Bulk-load log counts, user counts, athlete flags, and aliases without N+1 queries."""
    log_counts: Dict[str, int] = {}
    user_sets: Dict[str, set[str]] = {}
    flag_reports: Dict[str, List[Dict[str, Any]]] = {}
    aliases_by_ex: Dict[str, List[Dict[str, Any]]] = {}

    try:
        sl_res = supabase.table("set_logs").select("exercise_id").execute()
        if isinstance(sl_res.data, list):
            for row in sl_res.data:
                eid = str(row.get("exercise_id") or "")
                if eid:
                    log_counts[eid] = log_counts.get(eid, 0) + 1
    except Exception:
        pass

    try:
        uw_res = supabase.table("user_exercise_weights").select("exercise_id, user_id").execute()
        if isinstance(uw_res.data, list):
            for row in uw_res.data:
                eid = str(row.get("exercise_id") or "")
                uid = str(row.get("user_id") or "")
                if eid and uid:
                    user_sets.setdefault(eid, set()).add(uid)
    except Exception:
        pass

    try:
        fl_res = (
            supabase.table("exercise_flags")
            .select("exercise_id, user_id, reason, created_at")
            .order("created_at", desc=True)
            .execute()
        )
        if isinstance(fl_res.data, list):
            for row in fl_res.data:
                eid = str(row.get("exercise_id") or "")
                if eid:
                    flag_reports.setdefault(eid, []).append(
                        {
                            "user_id": str(row.get("user_id") or ""),
                            "reason": str(row.get("reason") or ""),
                            "created_at": str(row.get("created_at") or ""),
                        }
                    )
    except Exception:
        pass

    try:
        al_res = supabase.table("exercise_aliases").select("id, alias_name, canonical_id").execute()
        if isinstance(al_res.data, list):
            for row in al_res.data:
                cid = str(row.get("canonical_id") or "")
                if cid and row.get("alias_name"):
                    aliases_by_ex.setdefault(cid, []).append(
                        {
                            "id": str(row.get("id") or ""),
                            "alias_name": str(row.get("alias_name") or ""),
                        }
                    )
    except Exception:
        pass

    return {
        "log_counts": log_counts,
        "user_sets": user_sets,
        "flag_reports": flag_reports,
        "aliases_by_ex": aliases_by_ex,
    }


@router.get("/exercises")
def list_review_queue(
    status: str = Query(default="auto_unverified,flagged"),
    missing_custom_gif: bool = Query(default=False),
    has_flags: bool = Query(default=False),
    user: AuthenticatedUser = Depends(require_reviewer),
):
    """List exercises with live counts, visual source, log impact, athlete flags, and aliases."""
    supabase = get_supabase()
    res = supabase.table("exercises").select("*").order("canonical_name").execute()
    all_rows = res.data if isinstance(res.data, list) else []
    enriched_meta = _fetch_reviewer_enrichment(supabase)

    log_counts = enriched_meta["log_counts"]
    user_sets = enriched_meta["user_sets"]
    flag_reports = enriched_meta["flag_reports"]
    aliases_by_ex = enriched_meta["aliases_by_ex"]

    enriched_all: List[Dict[str, Any]] = []
    for r in all_rows:
        eid = str(r.get("id") or "")
        visual_source = _derive_visual_source(r.get("gif_url"))
        flags = flag_reports.get(eid, [])
        enriched_all.append(
            {
                **r,
                "visual_source": visual_source,
                "log_count": log_counts.get(eid, 0),
                "user_count": len(user_sets.get(eid, set())),
                "flag_count": len(flags),
                "flag_reports": flags,
                "aliases": aliases_by_ex.get(eid, []),
            }
        )

    counts = {
        "needs_review": sum(
            1
            for r in enriched_all
            if r.get("verification_status") in ("auto_unverified", "flagged") or r.get("flag_count", 0) > 0
        ),
        "flagged": sum(
            1 for r in enriched_all if r.get("verification_status") == "flagged" or r.get("flag_count", 0) > 0
        ),
        "needs_custom_gif": sum(1 for r in enriched_all if r.get("visual_source") != "custom_3d"),
        "verified": sum(1 for r in enriched_all if r.get("verification_status") == "verified"),
        "with_user_flags": sum(1 for r in enriched_all if r.get("flag_count", 0) > 0),
        "total": len(enriched_all),
    }

    clean_status = (status or "").strip().lower()
    rows = enriched_all
    if clean_status and clean_status != "all":
        statuses = {s.strip() for s in clean_status.split(",") if s.strip()}
        rows = [
            r
            for r in rows
            if str(r.get("verification_status") or "") in statuses
            or ("flagged" in statuses and r.get("flag_count", 0) > 0)
        ]
    if missing_custom_gif:
        rows = [r for r in rows if r.get("visual_source") != "custom_3d"]
    if has_flags:
        rows = [r for r in rows if r.get("flag_count", 0) > 0]

    return {"exercises": rows, "count": len(rows), "counts": counts}


@router.get("/prompt-rules")
def get_split_prompt_rules(
    user: AuthenticatedUser = Depends(require_reviewer),
):
    """Return PUSH, PULL, and LEGS visual generation prompt templates built from the live prompt generator."""
    rules: Dict[str, Dict[str, Any]] = {}
    for split_key, cfg in SPLIT_PROMPT_RULES.items():
        example = cfg["example"]
        p1, p2 = build_exercise_frame_prompts(example, reviewer_notes="", camera_override="auto")
        rules[split_key] = {
            "split": split_key,
            "summary": cfg["summary"],
            "example_name": example["canonical_name"],
            "example_muscle": example["primary_muscle"],
            "camera_angle": resolve_camera_angle(example, camera_override="auto"),
            "frame_1_prompt": p1,
            "frame_2_prompt": p2,
        }
    return {"rules": rules}


@router.post("/exercises/{exercise_id}/prompt-preview")
def preview_exercise_prompts(
    exercise_id: str,
    req: Optional[AdminPromptPreviewRequest] = Body(default=None),
    user: AuthenticatedUser = Depends(require_reviewer),
):
    """Build exact Frame 1 & Frame 2 generation prompts using the live backend prompt builder."""
    supabase = get_supabase()
    ex_res = supabase.table("exercises").select("*").eq("id", exercise_id).maybe_single().execute()
    if not ex_res or not ex_res.data:
        raise HTTPException(status_code=404, detail="Exercise not found")

    ex = dict(ex_res.data)
    if req and req.biomechanical_cue is not None:
        ex["biomechanical_cue"] = req.biomechanical_cue
    camera_override = (req.camera_override if req else "auto") or "auto"
    notes = (req.reviewer_notes if req else "") or ""

    p1, p2 = build_exercise_frame_prompts(
        ex,
        reviewer_notes=notes,
        camera_override=camera_override,
    )
    return {
        "exercise_id": exercise_id,
        "split": ex.get("primary_split") or "PUSH",
        "camera_angle": resolve_camera_angle(ex, camera_override=camera_override),
        "frame_1_prompt": p1,
        "frame_2_prompt": p2,
    }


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
    norm_family = _normalize_movement_family(
        req.movement_family,
        pattern=norm_pattern,
        muscle=norm_muscle,
        query=req.canonical_name,
        split_hint=safe_split,
    )
    norm_eq = normalize_equipment_tag(req.equipment_tag) or "machine"
    svg_tag = _normalize_svg_tag("", norm_muscle)

    payload = {
        "canonical_name": req.canonical_name.strip(),
        "primary_muscle": norm_muscle,
        "movement_pattern": norm_pattern,
        "movement_family": norm_family,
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
    gif_generation_status = "disabled"
    if req.auto_generate_gif and created.get("id"):
        resolve_user_key_status(user, bind_to_request=True)
        try:
            if has_gemini_key():
                background_tasks.add_task(_safe_background_generate, supabase, dict(created), get_gemini_key())
                gif_generation_status = "queued"
            else:
                gif_generation_status = "skipped_no_key"
        finally:
            reset_request_gemini_key()
    return {"success": True, "exercise": created, "gif_generation_status": gif_generation_status}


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
    """Approve exercise with selected verified GIF while preserving existing JPEG posters."""
    supabase = get_supabase()
    existing_poster = ""
    try:
        ex_res = (
            supabase.table("exercises")
            .select("poster_image_url")
            .eq("id", exercise_id)
            .maybe_single()
            .execute()
        )
        if ex_res and isinstance(ex_res.data, dict):
            existing_poster = str(ex_res.data.get("poster_image_url") or "").strip()
    except Exception:
        existing_poster = ""

    next_poster = str(req.poster_image_url or "").strip()
    # Preserve generated lightweight poster.jpg unless caller explicitly chose a non-GIF poster
    if existing_poster and f"/{EXERCISE_MEDIA_BUCKET}/" in existing_poster and "poster.jpg" in existing_poster:
        if not next_poster or next_poster == req.gif_url or ".gif" in next_poster.lower():
            next_poster = existing_poster
    if not next_poster:
        next_poster = existing_poster or req.gif_url

    updates = {
        "gif_url": req.gif_url,
        "video_url": req.gif_url,
        "poster_image_url": next_poster,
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


@router.post("/exercises/{exercise_id}/dismiss-flags")
def dismiss_exercise_flags(
    exercise_id: str,
    user: AuthenticatedUser = Depends(require_reviewer),
):
    """Clear athlete-reported flag rows for an exercise and restore status to verified if a GIF exists."""
    supabase = get_supabase()
    ex_res = (
        supabase.table("exercises")
        .select("id, gif_url, verification_status")
        .eq("id", exercise_id)
        .maybe_single()
        .execute()
    )
    if not ex_res or not ex_res.data:
        raise HTTPException(status_code=404, detail="Exercise not found")

    try:
        supabase.table("exercise_flags").delete().eq("exercise_id", exercise_id).execute()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Could not clear flags: {exc}") from exc

    updated = ex_res.data
    if updated.get("verification_status") == "flagged" and str(updated.get("gif_url") or "").strip():
        upd_res = (
            supabase.table("exercises")
            .update({"verification_status": "verified"})
            .eq("id", exercise_id)
            .execute()
        )
        if upd_res and upd_res.data:
            updated = upd_res.data[0]
    return {"success": True, "exercise_id": exercise_id, "exercise": updated}


@router.delete("/aliases/{alias_id}")
def delete_exercise_alias(
    alias_id: str,
    user: AuthenticatedUser = Depends(require_reviewer),
):
    """Remove an incorrect exercise alias mapping from exercise_aliases."""
    supabase = get_supabase()
    res = supabase.table("exercise_aliases").delete().eq("id", alias_id).execute()
    if hasattr(res, "data") and isinstance(res.data, list) and len(res.data) == 0:
        raise HTTPException(status_code=404, detail="Alias not found")
    return {"success": True, "deleted_alias_id": alias_id}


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


def _merge_user_exercise_weights(supabase, source_id: str, target_id: str) -> int:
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
        return 0

    tgt_rows = (
        supabase.table("user_exercise_weights")
        .select("*")
        .eq("exercise_id", target_id)
        .execute()
        .data
        or []
    )
    tgt_by_user = {str(r["user_id"]): r for r in tgt_rows if r.get("user_id")}
    merged_count = 0

    for src in src_rows:
        uid = str(src.get("user_id") or "")
        if not uid:
            continue
        merged_count += 1
        tgt = tgt_by_user.get(uid)
        if not tgt:
            payload = {**src, "exercise_id": target_id}
            supabase.table("user_exercise_weights").upsert(payload, on_conflict="user_id,exercise_id").execute()
            continue

        src_dt = _parse_iso_dt(src.get("last_performed_at"))
        tgt_dt = _parse_iso_dt(tgt.get("last_performed_at"))
        newer = src if src_dt >= tgt_dt else tgt
        merged = {
            "user_id": uid,
            "exercise_id": target_id,
            "best_weight_kg": max(float(src.get("best_weight_kg") or 0), float(tgt.get("best_weight_kg") or 0)),
            "last_weight_kg": newer.get("last_weight_kg"),
            "last_reps": newer.get("last_reps"),
            "last_rpe": newer.get("last_rpe"),
            "recommended_weight_kg": newer.get("recommended_weight_kg"),
            "last_session_id": newer.get("last_session_id"),
            "last_performed_at": newer.get("last_performed_at"),
        }
        supabase.table("user_exercise_weights").upsert(merged, on_conflict="user_id,exercise_id").execute()

    supabase.table("user_exercise_weights").delete().eq("exercise_id", source_id).execute()
    return merged_count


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
    if not ex_res or not ex_res.data:
        raise HTTPException(status_code=404, detail="Exercise not found")

    old_name = str(ex_res.data["canonical_name"]).strip().lower()
    moved_set_logs = 0
    merged_weight_records = 0
    alias_added: Optional[str] = None

    if target_id and target_id != exercise_id:
        # Verify merge target exists
        target_res = supabase.table("exercises").select("id").eq("id", target_id).maybe_single().execute()
        if not target_res or not target_res.data:
            raise HTTPException(status_code=404, detail="Merge target exercise not found")

        # Rewire historical set_logs, tracked weights, and aliases
        sl_upd = supabase.table("set_logs").update({"exercise_id": target_id}).eq("exercise_id", exercise_id).execute()
        if hasattr(sl_upd, "data") and isinstance(sl_upd.data, list):
            moved_set_logs = len(sl_upd.data)
        merged_weight_records = _merge_user_exercise_weights(supabase, exercise_id, target_id)
        supabase.table("exercise_aliases").update({"canonical_id": target_id}).eq("canonical_id", exercise_id).execute()
        try:
            supabase.table("exercise_aliases").upsert(
                {"alias_name": old_name, "canonical_id": target_id},
                on_conflict="alias_name",
            ).execute()
            alias_added = old_name
        except Exception:
            pass
    else:
        # Clean up any set_logs referencing this exercise if hard deleting
        sl_upd = supabase.table("set_logs").update({"exercise_id": None}).eq("exercise_id", exercise_id).execute()
        if hasattr(sl_upd, "data") and isinstance(sl_upd.data, list):
            moved_set_logs = len(sl_upd.data)

    supabase.table("exercises").delete().eq("id", exercise_id).execute()
    return {
        "success": True,
        "deleted_exercise_id": exercise_id,
        "merged_into_id": target_id,
        "moved_set_logs": moved_set_logs,
        "merged_weight_records": merged_weight_records,
        "alias_added": alias_added,
    }
