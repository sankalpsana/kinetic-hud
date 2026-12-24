"""Routine generation, text-plan translation, exercise matching, logging, and GIF flagging."""

import time
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException

from auth import AuthenticatedUser, get_current_ai_user, get_current_user, resolve_user_key_status
from config import get_gemini_key, get_supabase, has_gemini_key
from schemas.routine import (
    FlagExerciseRequest,
    MediatorMatchRequest,
    MediatorMatchResponse,
    RoutineGenerateRequest,
    RoutineGenerateResponse,
    RoutineLogRequest,
    RoutineLogResponse,
    RoutineTranslateRequest,
    SetLogItem,
)
from services.coach_ai import generate_personalized_routine
from services.coach_memory import update_coach_memory_on_log
from services.plan_translator import resolve_single_exercise, translate_raw_plan
from services.progression import (
    audit_session_sets_with_counts,
    build_summary_snapshot,
    compute_split_volume_delta,
    recompute_user_exercise_weights,
)
from services.security import check_ai_rate_limit, sanitize_text
from services.visual_generator import _safe_background_generate

router = APIRouter(tags=["routine"])


@router.get("/api/readiness/bootstrap")
def readiness_bootstrap(user: AuthenticatedUser = Depends(get_current_user)):
    """Single-shot bootstrap for /readiness: latest session split + BYOK key status."""
    supabase = get_supabase()
    res = (
        supabase.table("workout_sessions")
        .select("id, split_type, split_name, created_at")
        .eq("user_id", user.user_id)
        .order("created_at", desc=True)
        .limit(1)
        .execute()
    )
    latest = res.data[0] if res.data else None
    resolved = resolve_user_key_status(user, bind_to_request=False)
    return {
        "status": "online",
        "latest_session": latest,
        "has_gemini_key": resolved.has_personal_gemini_key,
    }


@router.get("/api/exercises")
def list_exercises(user: AuthenticatedUser = Depends(get_current_user)):
    """List canonical exercises (used by workout editor retrospective exercise picker)."""
    supabase = get_supabase()
    res = (
        supabase.table("exercises")
        .select("id, canonical_name, primary_muscle, movement_pattern, movement_family, equipment_tag, verification_status")
        .order("canonical_name")
        .execute()
    )
    return {"exercises": res.data or []}


@router.post("/api/routine/generate", response_model=RoutineGenerateResponse)
async def generate_routine(
    req: RoutineGenerateRequest,
    background_tasks: BackgroundTasks,
    user: AuthenticatedUser = Depends(get_current_ai_user),
):
    """Personalized Gemini Coach workout generator scoped to the authenticated user."""
    supabase = get_supabase()
    check_ai_rate_limit(
        user_id=user.user_id,
        scope="routine_generate",
        per_minute=15,
        per_day=120,
        supabase=supabase,
    )
    resp = await generate_personalized_routine(supabase=supabase, user_id=user.user_id, req=req)
    _queue_synthesized_visuals(background_tasks, supabase, resp.exercises)
    return resp


@router.post("/api/routine/translate", response_model=RoutineGenerateResponse)
async def translate_routine(
    req: RoutineTranslateRequest,
    background_tasks: BackgroundTasks,
    user: AuthenticatedUser = Depends(get_current_ai_user),
):
    """Parse pasted workout plan text and translate via Match-or-Create into visual workout cards."""
    supabase = get_supabase()
    check_ai_rate_limit(
        user_id=user.user_id,
        scope="routine_translate",
        per_minute=15,
        per_day=120,
        supabase=supabase,
    )
    resp = await translate_raw_plan(
        supabase=supabase,
        user_id=user.user_id,
        plan_text=req.plan_text,
        time_minutes=req.time_minutes or 60,
        energy_score=req.energy_score or 4,
        soreness_text=req.soreness_text or "",
    )
    _queue_synthesized_visuals(background_tasks, supabase, resp.exercises)
    return resp


def _queue_synthesized_visuals(background_tasks: BackgroundTasks, supabase, exercises) -> None:
    """Queue non-blocking 3D GIF generation for newly AI-synthesized exercises."""
    if not has_gemini_key():
        return
    captured_key = get_gemini_key()
    for ex in exercises or []:
        if getattr(ex, "match_source", None) == "ai_synthesized" and getattr(ex, "exercise_id", None):
            payload = {
                "id": ex.exercise_id,
                "canonical_name": ex.name,
                "primary_muscle": ex.primary_muscle,
                "movement_pattern": ex.movement_pattern,
                "equipment_tag": ex.equipment_tag,
                "biomechanical_cue": ex.biomechanical_cue,
                "gif_url": ex.gif_url,
            }
            background_tasks.add_task(_safe_background_generate, supabase, payload, captured_key)


@router.post("/api/routine/match", response_model=MediatorMatchResponse)
async def match_exercise(
    req: MediatorMatchRequest,
    background_tasks: BackgroundTasks,
    user: AuthenticatedUser = Depends(get_current_ai_user),
):
    """Match-or-Create Mediator: alias cache -> >=0.8 semantic match -> synthesize new exercise + Vision GIF."""
    start_time = time.perf_counter()
    clean_query = req.query.strip()
    if not clean_query:
        raise HTTPException(status_code=400, detail="Query is required")

    supabase = get_supabase()
    check_ai_rate_limit(
        user_id=user.user_id,
        scope="routine_match",
        per_minute=30,
        per_day=240,
        supabase=supabase,
    )
    matched_row, source = await resolve_single_exercise(
        supabase=supabase,
        query=clean_query,
        allow_create=req.allow_create,
    )
    if source == "ai_synthesized" and matched_row.get("id") and has_gemini_key():
        background_tasks.add_task(_safe_background_generate, supabase, dict(matched_row), get_gemini_key())
    canonical_id = str(matched_row.get("id") or "")
    last_weight_kg = None
    if "-" in canonical_id:
        try:
            uew_res = (
                supabase.table("user_exercise_weights")
                .select("recommended_weight_kg, last_weight_kg")
                .eq("user_id", user.user_id)
                .eq("exercise_id", canonical_id)
                .maybe_single()
                .execute()
            )
            if uew_res and isinstance(uew_res.data, dict):
                rec = uew_res.data.get("recommended_weight_kg")
                last = uew_res.data.get("last_weight_kg")
                candidate_w = float(rec if rec is not None and float(rec) > 0 else (last or 0.0))
                if candidate_w > 0:
                    last_weight_kg = candidate_w
        except Exception as exc:
            print(f"Match user_exercise_weights lookup note: {exc}")

        if last_weight_kg is None:
            try:
                w_res = (
                    supabase.table("set_logs")
                    .select("weight_kg, workout_sessions!inner(user_id)")
                    .eq("exercise_id", canonical_id)
                    .eq("workout_sessions.user_id", user.user_id)
                    .order("created_at", desc=True)
                    .limit(1)
                    .execute()
                )
                if w_res.data and float(w_res.data[0].get("weight_kg") or 0) > 0:
                    last_weight_kg = float(w_res.data[0]["weight_kg"])
            except Exception as exc:
                print(f"Match last_weight lookup note: {exc}")

    latency = (time.perf_counter() - start_time) * 1000
    return MediatorMatchResponse(
        query=req.query,
        canonical_id=canonical_id,
        canonical_name=str(matched_row.get("canonical_name") or clean_query),
        source=source,
        latency_ms=round(latency, 2),
        last_weight_kg=last_weight_kg,
        exercise=matched_row,
    )


@router.post("/api/routine/log", response_model=RoutineLogResponse)
def log_routine(
    req: RoutineLogRequest,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Log completed session & sets for the authenticated athlete and calculate Double Progression verdicts."""
    supabase = get_supabase()

    # Deduplicate by (exercise_id, set_number) so rapid double-taps or stale clients
    # cannot save duplicate entries for the same set number.
    deduped_sets: dict[tuple[str, int], SetLogItem] = {}
    for s in req.sets:
        if s.reps > 0:
            deduped_sets[(s.exercise_id, s.set_number)] = s
    completed_sets = list(deduped_sets.values())
    total_volume = sum(s.weight_kg * s.reps for s in completed_sets)

    swaps_payload = [
        {"from_name": s.from_name, "to_name": s.to_name, "swapped_at": s.swapped_at}
        for s in req.swaps
        if s.from_name and s.to_name
    ]
    clean_notes = (req.session_notes or "").strip()[:400]

    session_row = {
        "user_id": user.user_id,
        "split_name": req.split_name,
        "split_type": req.split_type or "PULL_A",
        "duration_minutes": req.duration_minutes,
        "energy_score": req.energy_score,
        "soreness_flags": req.soreness_flags,
        "total_volume_kg": float(total_volume),
        "coach_rationale": req.coach_rationale,
        "raw_plan_text": req.raw_plan_text,
        "session_notes": clean_notes,
        "swaps": swaps_payload,
    }
    s_res = supabase.table("workout_sessions").insert(session_row).execute()
    if not s_res.data:
        raise HTTPException(status_code=500, detail="Failed to insert workout session")
    session_id = str(s_res.data[0]["id"])

    set_records = [
        {
            "session_id": session_id,
            "exercise_id": s.exercise_id if "-" in s.exercise_id else None,
            "set_number": s.set_number,
            "weight_kg": float(s.weight_kg),
            "reps": s.reps,
            "rpe": float(s.rpe),
        }
        for s in completed_sets
    ]
    if set_records:
        supabase.table("set_logs").insert(set_records).execute()

    verdicts, recovery_statuses, volume_kg, hard_sets, muscle_set_counts = audit_session_sets_with_counts(
        supabase=supabase,
        user_id=user.user_id,
        session_id=session_id,
        sets_list=completed_sets,
    )
    split_type_val = req.split_type or "PULL_A"
    recompute_user_exercise_weights(
        supabase=supabase,
        user_id=user.user_id,
        exercise_ids=[s.exercise_id for s in completed_sets],
    )
    update_coach_memory_on_log(
        supabase=supabase,
        user_id=user.user_id,
        soreness_flags=req.soreness_flags,
        swaps=swaps_payload,
        session_notes=clean_notes,
        split_type=split_type_val,
    )

    volume_delta = compute_split_volume_delta(
        supabase=supabase,
        user_id=user.user_id,
        split_type=split_type_val,
        current_session_id=session_id,
        current_volume_kg=volume_kg,
    )

    snapshot = build_summary_snapshot(
        progression_verdicts=verdicts,
        volume_delta_kg=volume_delta,
        completed_sets=hard_sets,
        total_volume_kg=volume_kg,
        muscle_set_counts=muscle_set_counts,
    )
    try:
        supabase.table("workout_sessions").update(
            {"summary_snapshot": snapshot}
        ).eq("id", session_id).eq("user_id", user.user_id).execute()
    except Exception as exc:
        print(f"summary_snapshot persist note ({session_id}): {exc}")

    return RoutineLogResponse(
        session_id=session_id,
        split_type=split_type_val,
        split_name=req.split_name,
        duration_minutes=req.duration_minutes,
        total_volume_kg=volume_kg,
        completed_sets=hard_sets,
        volume_delta_kg=volume_delta,
        progression_verdicts=verdicts,
        recovery_statuses=recovery_statuses,
    )


@router.post("/api/exercises/{exercise_id}/flag")
def flag_exercise_gif(
    exercise_id: str,
    req: FlagExerciseRequest | None = None,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Record a per-user mismatched GIF report; only auto-flag unverified exercises."""
    supabase = get_supabase()
    existing_res = (
        supabase.table("exercises")
        .select("id, verification_status")
        .eq("id", exercise_id)
        .maybe_single()
        .execute()
    )
    if not existing_res or not existing_res.data:
        raise HTTPException(status_code=404, detail="Exercise not found")

    current_status = str(existing_res.data.get("verification_status") or "verified")
    clean_reason = sanitize_text(req.reason if req else None, max_length=300) or "Visual GIF does not match exercise movement"

    # Best-effort per-user flag report (never allow a single athlete to un-verify a verified global exercise)
    try:
        supabase.table("exercise_flags").upsert(
            {
                "exercise_id": exercise_id,
                "user_id": user.user_id,
                "reason": clean_reason,
            },
            on_conflict="exercise_id,user_id",
        ).execute()
    except Exception as exc:
        print(f"exercise_flags record note ({exercise_id}): {exc}")

    next_status = current_status
    if current_status == "auto_unverified":
        upd = (
            supabase.table("exercises")
            .update({"verification_status": "flagged"})
            .eq("id", exercise_id)
            .execute()
        )
        if upd.data:
            next_status = "flagged"

    return {
        "success": True,
        "exercise_id": exercise_id,
        "verification_status": next_status,
        "report_recorded": True,
        "reason": clean_reason,
    }
