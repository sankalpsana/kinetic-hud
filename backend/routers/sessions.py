"""Training Logbook & Session History CRUD endpoints strictly scoped to authenticated user_id."""

from datetime import datetime, timezone
from typing import Any, Dict, List
from fastapi import APIRouter, Depends, HTTPException

from auth import AuthenticatedUser, get_current_user
from config import get_supabase
from schemas.routine import RoutineLogResponse
from schemas.sessions import SessionUpdateRequest, SetCreateRequest, SetUpdateRequest
from services.coach_memory import rebuild_coach_memory_from_sessions
from services.progression import (
    audit_session_sets,
    compute_split_volume_delta,
    recompute_user_exercise_weights,
)

router = APIRouter(tags=["sessions"])


def _assert_session_owner(supabase, session_id: str, user_id: str) -> Dict[str, Any]:
    res = (
        supabase.table("workout_sessions")
        .select("*")
        .eq("id", session_id)
        .eq("user_id", user_id)
        .maybe_single()
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=404, detail="Session not found")
    return res.data


def _assert_set_owner(supabase, set_id: str, user_id: str) -> Dict[str, Any]:
    res = (
        supabase.table("set_logs")
        .select("id, session_id, exercise_id, workout_sessions!inner(user_id)")
        .eq("id", set_id)
        .eq("workout_sessions.user_id", user_id)
        .maybe_single()
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=404, detail="Set not found")
    return res.data


@router.get("/api/sessions")
def get_sessions(
    limit: int = 30,
    offset: int = 0,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Return paginated workout sessions with nested exercises, sets, and coach rationale."""
    supabase = get_supabase()
    res = (
        supabase.table("workout_sessions")
        .select(
            "*, set_logs(*, exercises(id, canonical_name, primary_muscle, stability_tier, resistance_profile, gif_url))"
        )
        .eq("user_id", user.user_id)
        .order("created_at", desc=True)
        .range(offset, offset + limit - 1)
        .execute()
    )

    raw_sessions = res.data or []
    formatted = []
    for s in raw_sessions:
        raw_sets = s.get("set_logs") or []
        sorted_sets = sorted(raw_sets, key=lambda x: (x.get("created_at") or "", x.get("set_number", 0)))

        exercise_map: Dict[str, Dict[str, Any]] = {}
        for st in sorted_sets:
            ex = st.get("exercises") or {}
            eid = st.get("exercise_id") or "unassigned"
            if eid not in exercise_map:
                exercise_map[eid] = {
                    "exercise_id": eid,
                    "canonical_name": ex.get("canonical_name") or "Logged Movement",
                    "primary_muscle": ex.get("primary_muscle") or "Target Muscle",
                    "stability_tier": ex.get("stability_tier"),
                    "resistance_profile": ex.get("resistance_profile"),
                    "gif_url": ex.get("gif_url"),
                    "sets": [],
                }
            exercise_map[eid]["sets"].append(
                {
                    "id": st.get("id"),
                    "set_number": st.get("set_number"),
                    "weight_kg": float(st.get("weight_kg", 0)),
                    "reps": st.get("reps", 0),
                    "rpe": float(st.get("rpe", 8.0)) if st.get("rpe") is not None else 8.0,
                    "created_at": st.get("created_at"),
                    "updated_at": st.get("updated_at"),
                }
            )

        formatted.append(
            {
                "id": s.get("id"),
                "user_id": s.get("user_id"),
                "split_name": s.get("split_name"),
                "split_type": s.get("split_type"),
                "duration_minutes": s.get("duration_minutes", 0),
                "energy_score": s.get("energy_score", 4),
                "soreness_flags": s.get("soreness_flags") or [],
                "total_volume_kg": float(s.get("total_volume_kg", 0)) if s.get("total_volume_kg") else 0.0,
                "coach_rationale": s.get("coach_rationale"),
                "raw_plan_text": s.get("raw_plan_text"),
                "created_at": s.get("created_at"),
                "updated_at": s.get("updated_at"),
                "exercises": list(exercise_map.values()),
                "total_sets": len(sorted_sets),
            }
        )

    return {"sessions": formatted, "total": len(formatted), "limit": limit, "offset": offset}


@router.delete("/api/sessions/{session_id}")
def delete_session(
    session_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Delete a workout session (FK ON DELETE CASCADE wipes linked set_logs) & resync weights/memory."""
    supabase = get_supabase()
    _assert_session_owner(supabase, session_id, user.user_id)

    affected_eids: List[str] = []
    try:
        sl_res = supabase.table("set_logs").select("exercise_id").eq("session_id", session_id).execute()
        if isinstance(sl_res.data, list):
            affected_eids = [str(r["exercise_id"]) for r in sl_res.data if r.get("exercise_id")]
    except Exception:
        affected_eids = []

    supabase.table("workout_sessions").delete().eq("id", session_id).eq("user_id", user.user_id).execute()
    if affected_eids:
        recompute_user_exercise_weights(supabase, user.user_id, affected_eids)
    rebuild_coach_memory_from_sessions(supabase, user.user_id)
    return {"success": True, "deleted_session_id": session_id}


@router.put("/api/sessions/{session_id}")
def update_session(
    session_id: str,
    req: SessionUpdateRequest,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Update session-level metadata."""
    supabase = get_supabase()
    _assert_session_owner(supabase, session_id, user.user_id)

    updates: Dict[str, Any] = {}
    if req.split_name is not None:
        updates["split_name"] = req.split_name
    if req.duration_minutes is not None:
        updates["duration_minutes"] = req.duration_minutes
    if req.energy_score is not None:
        updates["energy_score"] = req.energy_score
    if req.soreness_flags is not None:
        updates["soreness_flags"] = req.soreness_flags

    if not updates:
        return {"success": True, "message": "No fields to update"}

    updates["updated_at"] = datetime.now(timezone.utc).isoformat()
    res = (
        supabase.table("workout_sessions")
        .update(updates)
        .eq("id", session_id)
        .eq("user_id", user.user_id)
        .execute()
    )
    if req.soreness_flags is not None:
        rebuild_coach_memory_from_sessions(supabase, user.user_id)
    return {"success": True, "session": res.data[0] if res.data else None}


@router.put("/api/sets/{set_id}")
def update_set(
    set_id: str,
    req: SetUpdateRequest,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Update weight, reps, or RPE for an individual set."""
    supabase = get_supabase()
    _assert_set_owner(supabase, set_id, user.user_id)

    updates: Dict[str, Any] = {}
    if req.weight_kg is not None:
        updates["weight_kg"] = req.weight_kg
    if req.reps is not None:
        updates["reps"] = req.reps
    if req.rpe is not None:
        updates["rpe"] = req.rpe
    if req.set_number is not None:
        updates["set_number"] = req.set_number

    if not updates:
        return {"success": True, "message": "No changes requested"}

    updates["updated_at"] = datetime.now(timezone.utc).isoformat()
    res = supabase.table("set_logs").update(updates).eq("id", set_id).execute()
    if set_row := res.data[0] if res.data else None:
        if set_row.get("exercise_id"):
            recompute_user_exercise_weights(supabase, user.user_id, [str(set_row["exercise_id"])])
    return {"success": True, "set": res.data[0] if res.data else None}


@router.delete("/api/sets/{set_id}")
def delete_set(
    set_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Remove a single set from a session owned by the current user."""
    supabase = get_supabase()
    existing = _assert_set_owner(supabase, set_id, user.user_id)
    supabase.table("set_logs").delete().eq("id", set_id).execute()
    if existing.get("exercise_id"):
        recompute_user_exercise_weights(supabase, user.user_id, [str(existing["exercise_id"])])
    return {"success": True, "deleted_set_id": set_id}


@router.post("/api/sessions/{session_id}/sets")
def add_set_to_session(
    session_id: str,
    req: SetCreateRequest,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Append a new set to an exercise within a user's session."""
    supabase = get_supabase()
    _assert_session_owner(supabase, session_id, user.user_id)
    record = {
        "session_id": session_id,
        "exercise_id": req.exercise_id,
        "set_number": req.set_number,
        "weight_kg": req.weight_kg,
        "reps": req.reps,
        "rpe": req.rpe or 8.0,
    }
    res = supabase.table("set_logs").insert(record).execute()
    if req.exercise_id:
        recompute_user_exercise_weights(supabase, user.user_id, [req.exercise_id])
    return {"success": True, "set": res.data[0] if res.data else record}


@router.delete("/api/sessions/{session_id}/exercises/{exercise_id}")
def delete_session_exercise(
    session_id: str,
    exercise_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Delete all sets for a given exercise within a user's session."""
    supabase = get_supabase()
    _assert_session_owner(supabase, session_id, user.user_id)
    supabase.table("set_logs").delete().eq("session_id", session_id).eq("exercise_id", exercise_id).execute()
    recompute_user_exercise_weights(supabase, user.user_id, [exercise_id])
    return {"success": True, "session_id": session_id, "deleted_exercise_id": exercise_id}


@router.post("/api/sessions/{session_id}/recalculate", response_model=RoutineLogResponse)
def recalculate_session(
    session_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Re-evaluate Double Progression verdicts and total volume after retrospective edits."""
    supabase = get_supabase()
    session = _assert_session_owner(supabase, session_id, user.user_id)

    sets_res = (
        supabase.table("set_logs")
        .select("*")
        .eq("session_id", session_id)
        .order("set_number")
        .execute()
    )
    sets = sets_res.data or []

    elapsed_hours = 0.0
    if session.get("created_at"):
        try:
            dt = datetime.fromisoformat(str(session["created_at"]).replace("Z", "+00:00"))
            elapsed_hours = max(0.0, (datetime.now(timezone.utc) - dt).total_seconds() / 3600.0)
        except Exception:
            elapsed_hours = 0.0

    verdicts, recovery_statuses, total_volume, hard_sets = audit_session_sets(
        supabase=supabase,
        user_id=user.user_id,
        session_id=session_id,
        sets_list=sets,
        session_elapsed_hours=elapsed_hours,
    )
    split_type_val = session.get("split_type") or "PULL_A"
    volume_delta = compute_split_volume_delta(
        supabase=supabase,
        user_id=user.user_id,
        split_type=split_type_val,
        current_session_id=str(session_id),
        current_volume_kg=total_volume,
        current_created_at=session.get("created_at"),
    )

    supabase.table("workout_sessions").update(
        {
            "total_volume_kg": round(total_volume, 2),
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }
    ).eq("id", session_id).eq("user_id", user.user_id).execute()

    recompute_user_exercise_weights(
        supabase,
        user.user_id,
        [str(s["exercise_id"]) for s in sets if s.get("exercise_id")],
    )

    return RoutineLogResponse(
        session_id=str(session_id),
        split_type=split_type_val,
        split_name=session.get("split_name") or "Workout",
        duration_minutes=session.get("duration_minutes", 0),
        total_volume_kg=total_volume,
        completed_sets=hard_sets,
        volume_delta_kg=volume_delta,
        progression_verdicts=verdicts,
        recovery_statuses=recovery_statuses,
    )
