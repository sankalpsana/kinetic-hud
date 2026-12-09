"""Shared double-progression evaluator, recovery decay calculator, and athlete history context builder."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from supabase import Client

from schemas.routine import ProgressionVerdict, RecoveryStatus

RECOVERY_HOURS: Dict[str, int] = {
    "Chest": 48,
    "Upper Chest": 48,
    "Lats": 48,
    "Upper Back": 48,
    "Traps": 36,
    "Deltoids": 36,
    "Shoulders": 36,
    "Rear Delts": 36,
    "Biceps": 36,
    "Triceps": 36,
    "Quadriceps": 72,
    "Hamstrings": 72,
    "Glutes": 72,
    "Adductors": 48,
    "Calves": 36,
    "Abs": 24,
}

CYCLE = ["PULL_A", "PUSH_A", "LEGS_A", "PULL_B", "PUSH_B", "LEGS_B"]


def _get_field(item: Any, key: str, default: Any = None) -> Any:
    if isinstance(item, dict):
        return item.get(key, default)
    return getattr(item, key, default)


def evaluate_exercise_progression(
    ex_name: str,
    sets_list: List[Any],
    prior_sets: List[Dict[str, Any]],
) -> ProgressionVerdict:
    """Evaluate Double Progression verdict for a single exercise's working sets."""
    if not sets_list:
        return ProgressionVerdict(
            exercise_name=ex_name,
            status="Hold Load",
            verdict_badge="HOLD AT 0.0 KG",
            recommendation="No completed sets recorded yet.",
        )

    avg_reps = sum(int(_get_field(s, "reps", 0)) for s in sets_list) / len(sets_list)
    max_weight = max((float(_get_field(s, "weight_kg", 0)) for s in sets_list), default=20.0)
    all_hit_ceiling = all(
        int(_get_field(s, "reps", 0)) >= 10 and float(_get_field(s, "rpe", 8.0) or 8.0) <= 8.5
        for s in sets_list
    )

    is_plateaued = False
    if len(prior_sets) >= 4:
        prev_weights = [float(h.get("weight_kg", 0)) for h in prior_sets[:4]]
        prev_rpes = [float(h.get("rpe", 8.0) or 8.0) for h in prior_sets[:4]]
        if all(w == max_weight for w in prev_weights) and all(r >= 9.0 for r in prev_rpes):
            is_plateaued = True

    is_compound = any(
        kw in ex_name.lower() for kw in ["press", "squat", "row", "deadlift", "rdl", "lunge", "pulldown"]
    )
    bump = 2.5 if is_compound else 1.25

    if is_plateaued:
        return ProgressionVerdict(
            exercise_name=ex_name,
            status="Plateau Detected",
            verdict_badge="ROTATE VARIATION",
            recommendation=(
                f"Stalled at {max_weight} kg for 2 consecutive cycles at RPE 9+. "
                "Rotate to a biomechanical alternative next rotation."
            ),
        )
    if all_hit_ceiling:
        next_weight = round(max_weight + bump, 2)
        return ProgressionVerdict(
            exercise_name=ex_name,
            status="Progression Approved",
            verdict_badge=f"+{bump} KG ({next_weight} KG)",
            recommendation=(
                f"All sets completed at ceiling ({round(avg_reps, 1)} reps avg @ RPE <= 8.5). "
                f"Increase load to {next_weight} kg next session."
            ),
        )
    return ProgressionVerdict(
        exercise_name=ex_name,
        status="Hold Load",
        verdict_badge=f"HOLD AT {round(max_weight, 1)} KG",
        recommendation=(
            f"Maintain {max_weight} kg. Target 10 clean reps across all working sets "
            f"(currently {round(avg_reps, 1)} avg) before overloading."
        ),
    )


def compute_recovery_statuses(trained_muscles: set[str]) -> List[RecoveryStatus]:
    """Compute supercompensation recovery windows for trained muscles + CNS."""
    recovery_statuses: List[RecoveryStatus] = []
    for m in sorted(trained_muscles):
        hours = RECOVERY_HOURS.get(m, 48)
        recovery_statuses.append(
            RecoveryStatus(
                muscle_group=m,
                readiness=f"Ready in {hours}h (Supercompensation Window)",
                recovery_percent=int(round(max(25, 100 - (hours * 1.0)))),
            )
        )
    if not recovery_statuses:
        recovery_statuses.append(
            RecoveryStatus(
                muscle_group="Prime Movers",
                readiness="Ready in 48h (Adaptive Rest)",
                recovery_percent=35,
            )
        )
    recovery_statuses.append(
        RecoveryStatus(
            muscle_group="Central Nervous System",
            readiness="Supercompensated in 24–36h",
            recovery_percent=85,
        )
    )
    return recovery_statuses


def audit_session_sets(
    supabase: Client,
    user_id: str,
    session_id: str,
    sets_list: List[Any],
) -> Tuple[List[ProgressionVerdict], List[RecoveryStatus], float, int]:
    """Audit all sets in a session for progression verdicts, recovery statuses, volume, and hard sets."""
    completed = [s for s in sets_list if int(_get_field(s, "reps", 0)) > 0]
    total_hard_sets = len(completed)
    total_volume = sum(
        float(_get_field(s, "weight_kg", 0)) * int(_get_field(s, "reps", 0)) for s in completed
    )

    exercise_sets: Dict[str, List[Any]] = {}
    for s in completed:
        eid = str(_get_field(s, "exercise_id") or "default")
        exercise_sets.setdefault(eid, []).append(s)

    ex_res = (
        supabase.table("exercises")
        .select("id, canonical_name, primary_muscle, stability_tier, resistance_profile")
        .execute()
    )
    ex_meta = {str(e["id"]): e for e in (ex_res.data or [])}

    progression_verdicts: List[ProgressionVerdict] = []
    trained_muscles: set[str] = set()

    for eid, ex_sets in exercise_sets.items():
        meta = ex_meta.get(eid, {})
        ex_name = meta.get("canonical_name", "Exercise")
        primary_muscle = meta.get("primary_muscle", "Muscle")
        trained_muscles.add(primary_muscle)

        prior_sets: List[Dict[str, Any]] = []
        if "-" in eid:
            try:
                hist_res = (
                    supabase.table("set_logs")
                    .select("weight_kg, reps, rpe, session_id, created_at, workout_sessions!inner(user_id)")
                    .eq("exercise_id", eid)
                    .eq("workout_sessions.user_id", user_id)
                    .neq("session_id", session_id)
                    .order("created_at", desc=True)
                    .limit(6)
                    .execute()
                )
                prior_sets = hist_res.data or []
            except Exception as exc:
                print(f"Plateau history query note: {exc}")

        progression_verdicts.append(
            evaluate_exercise_progression(ex_name, ex_sets, prior_sets)
        )

    recovery_statuses = compute_recovery_statuses(trained_muscles)
    return progression_verdicts, recovery_statuses, round(total_volume, 1), total_hard_sets


def build_history_context(supabase: Client, user_id: str, limit: int = 7) -> Dict[str, Any]:
    """Assemble recent sessions, progression readiness, and live muscle recovery windows for Gemini Coach."""
    res = (
        supabase.table("workout_sessions")
        .select(
            "id, split_name, split_type, duration_minutes, energy_score, total_volume_kg, created_at, "
            "set_logs(id, exercise_id, set_number, weight_kg, reps, rpe, created_at, exercises(id, canonical_name, primary_muscle))"
        )
        .eq("user_id", user_id)
        .order("created_at", desc=True)
        .limit(limit)
        .execute()
    )
    sessions = res.data or []

    suggested_next_split = "PULL_A"
    if sessions and sessions[0].get("split_type"):
        last_type = str(sessions[0]["split_type"]).upper()
        if last_type in CYCLE:
            suggested_next_split = CYCLE[(CYCLE.index(last_type) + 1) % len(CYCLE)]

    now = datetime.now(timezone.utc)
    exercise_history: Dict[str, Dict[str, Any]] = {}
    muscle_last_trained: Dict[str, float] = {}
    recent_summaries: List[Dict[str, Any]] = []

    for sess in sessions:
        created_str = sess.get("created_at")
        hours_ago = 72.0
        if created_str:
            try:
                dt = datetime.fromisoformat(str(created_str).replace("Z", "+00:00"))
                hours_ago = round(max(0.0, (now - dt).total_seconds() / 3600.0), 1)
            except Exception:
                pass

        sess_ex_groups: Dict[str, Dict[str, Any]] = {}
        for st in sess.get("set_logs") or []:
            eid = str(st.get("exercise_id") or "")
            ex_info = st.get("exercises") or {}
            cname = ex_info.get("canonical_name") or "Exercise"
            pmuscle = ex_info.get("primary_muscle") or "Muscle"

            if pmuscle not in muscle_last_trained or hours_ago < muscle_last_trained[pmuscle]:
                muscle_last_trained[pmuscle] = hours_ago

            if eid:
                sess_ex_groups.setdefault(eid, {"name": cname, "muscle": pmuscle, "sets": []})["sets"].append(st)
                if eid not in exercise_history:
                    exercise_history[eid] = {
                        "exercise_id": eid,
                        "name": cname,
                        "primary_muscle": pmuscle,
                        "latest_sets": [],
                        "prior_sets": [],
                    }
                if len(exercise_history[eid]["latest_sets"]) == 0 or hours_ago == exercise_history[eid].get("latest_hours_ago"):
                    exercise_history[eid]["latest_hours_ago"] = hours_ago
                    exercise_history[eid]["latest_sets"].append(st)
                else:
                    exercise_history[eid]["prior_sets"].append(st)

        recent_summaries.append(
            {
                "split_type": sess.get("split_type"),
                "split_name": sess.get("split_name"),
                "hours_ago": hours_ago,
                "duration_minutes": sess.get("duration_minutes"),
                "energy_score": sess.get("energy_score"),
                "total_volume_kg": float(sess.get("total_volume_kg") or 0),
                "exercises": [g["name"] for g in sess_ex_groups.values()],
            }
        )

    progression_hints: Dict[str, Dict[str, Any]] = {}
    for eid, hist in exercise_history.items():
        verdict = evaluate_exercise_progression(
            hist["name"], hist["latest_sets"], hist["prior_sets"]
        )
        max_w = max((float(s.get("weight_kg", 0)) for s in hist["latest_sets"]), default=0.0)
        progression_hints[eid] = {
            "exercise_id": eid,
            "name": hist["name"],
            "last_weight_kg": max_w,
            "status": verdict.status,
            "verdict_badge": verdict.verdict_badge,
            "recommendation": verdict.recommendation,
        }

    muscle_recovery = {}
    for muscle, hours_since in muscle_last_trained.items():
        required_h = RECOVERY_HOURS.get(muscle, 48)
        remaining_h = max(0.0, round(required_h - hours_since, 1))
        muscle_recovery[muscle] = {
            "hours_since_trained": hours_since,
            "recovery_window_hours": required_h,
            "remaining_hours": remaining_h,
            "ready": remaining_h <= 0,
        }

    return {
        "suggested_next_split": suggested_next_split,
        "recent_sessions": recent_summaries,
        "progression_hints": list(progression_hints.values()),
        "last_weights_by_id": {eid: h["last_weight_kg"] for eid, h in progression_hints.items()},
        "muscle_recovery": muscle_recovery,
    }
