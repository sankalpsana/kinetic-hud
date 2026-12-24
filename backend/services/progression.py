"""Shared double-progression evaluator, recovery decay calculator, and athlete history context builder."""

import re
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
HEAVY_COMPOUND_TAGS = {"barbell", "squat_rack", "hack_squat", "leg_press"}
SMALL_ISOLATION_TAGS = {"cable_crossover", "preacher_bench"}
COMPOUND_KEYWORDS = ["press", "squat", "row", "deadlift", "rdl", "lunge", "pulldown", "thrust"]


def _get_field(item: Any, key: str, default: Any = None) -> Any:
    if isinstance(item, dict):
        return item.get(key, default)
    return getattr(item, key, default)


def _parse_rep_ceiling(target_reps: Optional[str]) -> int:
    """Extract the upper rep target (e.g. '8–10' -> 10, '12-15' -> 15), defaulting to 10."""
    if not target_reps:
        return 10
    nums = [int(n) for n in re.findall(r"\d+", str(target_reps))]
    if not nums:
        return 10
    return max(1, max(nums))


def _equipment_increment(ex_name: str, equipment_tag: Optional[str] = None) -> float:
    """Select progression load increment based on equipment type and movement pattern."""
    name_l = (ex_name or "").lower()
    tag_l = (equipment_tag or "").lower()
    is_compound_name = any(kw in name_l for kw in COMPOUND_KEYWORDS)
    is_explicit_isolation = any(
        kw in name_l for kw in ["curl", "raise", "extension", "fly", "shrug", "calf", "crunch", "adductor"]
    )
    if is_explicit_isolation or tag_l in SMALL_ISOLATION_TAGS:
        return 1.25
    if tag_l in HEAVY_COMPOUND_TAGS or is_compound_name:
        return 2.5
    return 1.25


def _estimate_1rm(weight_kg: float, reps: int) -> float:
    """Epley estimated 1RM: w * (1 + r / 30)."""
    if weight_kg <= 0 or reps <= 0:
        return max(0.0, weight_kg)
    return weight_kg * (1.0 + reps / 30.0)


def _group_sets_by_session(prior_sets: List[Dict[str, Any]]) -> List[List[Dict[str, Any]]]:
    """Group prior sets chronologically by session_id (most recent sessions first)."""
    buckets: List[List[Dict[str, Any]]] = []
    idx_by_sid: Dict[str, int] = {}
    for row in prior_sets:
        sid = row.get("session_id")
        if sid is None:
            continue
        sid_str = str(sid)
        if sid_str not in idx_by_sid:
            idx_by_sid[sid_str] = len(buckets)
            buckets.append([])
        buckets[idx_by_sid[sid_str]].append(row)
    return buckets


def evaluate_exercise_progression(
    ex_name: str,
    sets_list: List[Any],
    prior_sets: List[Dict[str, Any]],
    target_reps: Optional[str] = None,
    equipment_tag: Optional[str] = None,
) -> ProgressionVerdict:
    """Evaluate Double Progression verdict using prescribed rep ceilings, equipment steps, and e1RM trends."""
    if not sets_list:
        return ProgressionVerdict(
            exercise_name=ex_name,
            status="Hold Load",
            verdict_badge="HOLD AT 0.0 KG",
            recommendation="No completed sets recorded yet.",
        )

    rep_ceiling = _parse_rep_ceiling(target_reps)
    avg_reps = sum(int(_get_field(s, "reps", 0)) for s in sets_list) / len(sets_list)
    max_weight = max((float(_get_field(s, "weight_kg", 0)) for s in sets_list), default=20.0)
    cur_best_e1rm = max(
        (_estimate_1rm(float(_get_field(s, "weight_kg", 0)), int(_get_field(s, "reps", 0))) for s in sets_list),
        default=0.0,
    )
    all_hit_ceiling = all(
        int(_get_field(s, "reps", 0)) >= rep_ceiling and float(_get_field(s, "rpe", 8.0) or 8.0) <= 8.5
        for s in sets_list
    )

    is_plateaued = False
    session_buckets = _group_sets_by_session(prior_sets)
    if len(session_buckets) >= 2:
        prev_1, prev_2 = session_buckets[0], session_buckets[1]
        max_w1 = max((float(_get_field(s, "weight_kg", 0)) for s in prev_1), default=0.0)
        max_w2 = max((float(_get_field(s, "weight_kg", 0)) for s in prev_2), default=0.0)
        e1rm_1 = max(
            (_estimate_1rm(float(_get_field(s, "weight_kg", 0)), int(_get_field(s, "reps", 0))) for s in prev_1),
            default=0.0,
        )
        e1rm_2 = max(
            (_estimate_1rm(float(_get_field(s, "weight_kg", 0)), int(_get_field(s, "reps", 0))) for s in prev_2),
            default=0.0,
        )
        avg_rpe_1 = sum(float(_get_field(s, "rpe", 8.0) or 8.0) for s in prev_1) / len(prev_1)
        avg_rpe_2 = sum(float(_get_field(s, "rpe", 8.0) or 8.0) for s in prev_2) / len(prev_2)
        prior_best_e1rm = max(e1rm_1, e1rm_2)
        if (
            max_w1 >= max_weight
            and max_w2 >= max_weight
            and avg_rpe_1 >= 9.0
            and avg_rpe_2 >= 9.0
            and cur_best_e1rm <= prior_best_e1rm + 0.5
        ):
            is_plateaued = True
    elif not session_buckets and len(prior_sets) >= 4:
        # Backward-compatible flat prior_sets handling when callers omit session_id
        prev_weights = [float(h.get("weight_kg", 0)) for h in prior_sets[:4]]
        prev_rpes = [float(h.get("rpe", 8.0) or 8.0) for h in prior_sets[:4]]
        if all(w == max_weight for w in prev_weights) and all(r >= 9.0 for r in prev_rpes):
            is_plateaued = True

    bump = _equipment_increment(ex_name, equipment_tag=equipment_tag)

    if is_plateaued:
        return ProgressionVerdict(
            exercise_name=ex_name,
            status="Plateau Detected",
            verdict_badge="ROTATE VARIATION",
            recommendation=(
                f"Strength has stayed flat around {round(cur_best_e1rm, 1)} kg across 2+ recent sessions at All-Out effort. "
                "Try swapping to a similar exercise next time to keep progressing."
            ),
        )
    if all_hit_ceiling:
        next_weight = round(max_weight + bump, 2)
        return ProgressionVerdict(
            exercise_name=ex_name,
            status="Progression Approved",
            verdict_badge=f"+{bump} KG ({next_weight} KG)",
            recommendation=(
                f"Hit {rep_ceiling}+ reps on every set (avg {round(avg_reps, 1)} reps with solid control). "
                f"Increase weight to {next_weight} kg next session."
            ),
        )
    return ProgressionVerdict(
        exercise_name=ex_name,
        status="Hold Load",
        verdict_badge=f"HOLD AT {round(max_weight, 1)} KG",
        recommendation=(
            f"Keep {max_weight} kg. Aim for {rep_ceiling} clean reps on every working set "
            f"(currently {round(avg_reps, 1)} avg) before adding weight."
        ),
    )


def compute_recovery_statuses(
    trained_muscles: set[str],
    muscle_set_counts: Optional[Dict[str, int]] = None,
    elapsed_hours_by_muscle: Optional[Dict[str, float]] = None,
) -> List[RecoveryStatus]:
    """Compute time-decayed and set-volume-scaled recovery readiness for trained muscles + CNS."""
    set_counts = muscle_set_counts or {}
    elapsed_map = elapsed_hours_by_muscle or {}
    recovery_statuses: List[RecoveryStatus] = []

    for m in sorted(trained_muscles):
        base_hours = RECOVERY_HOURS.get(m, 48)
        sets_n = max(1, int(set_counts.get(m, 3)))
        # Higher working-set volume modestly extends recovery window
        volume_factor = 0.85 if sets_n <= 2 else min(1.3, 1.0 + max(0, sets_n - 4) * 0.05)
        effective_hours = max(24.0, round(base_hours * volume_factor, 1))
        elapsed_h = max(0.0, float(elapsed_map.get(m, 0.0)))
        remaining_h = max(0, int(round(effective_hours - elapsed_h)))

        post_workout_floor = max(15.0, min(65.0, 56.0 - effective_hours * 0.4 - sets_n * 2.5))
        progress = min(1.0, elapsed_h / effective_hours) if effective_hours > 0 else 1.0
        pct = int(round(min(100.0, post_workout_floor + (100.0 - post_workout_floor) * progress)))

        if remaining_h <= 0:
            readiness_str = "Recovered • Ready to Train"
            pct = 100
        else:
            readiness_str = f"Recovered in {remaining_h}h ({sets_n} sets)"

        recovery_statuses.append(
            RecoveryStatus(
                muscle_group=m,
                readiness=readiness_str,
                recovery_percent=pct,
            )
        )

    if not recovery_statuses:
        recovery_statuses.append(
            RecoveryStatus(
                muscle_group="Prime Movers",
                readiness="Recovered in 48h (Rest Window)",
                recovery_percent=35,
            )
        )

    total_sets = sum(set_counts.values()) if set_counts else len(recovery_statuses) * 3
    cns_window = 36.0 if total_sets >= 14 else 24.0
    min_elapsed = min((float(elapsed_map.get(m, 0.0)) for m in trained_muscles), default=0.0) if trained_muscles else 0.0
    cns_rem = max(0, int(round(cns_window - min_elapsed)))
    cns_floor = max(45.0, 82.0 - total_sets * 1.2)
    cns_pct = int(round(min(100.0, cns_floor + (100.0 - cns_floor) * min(1.0, min_elapsed / cns_window))))
    recovery_statuses.append(
        RecoveryStatus(
            muscle_group="Central Nervous System",
            readiness="Recovered • Full Body Primed" if cns_rem <= 0 else f"Full recovery in {cns_rem}h",
            recovery_percent=100 if cns_rem <= 0 else cns_pct,
        )
    )
    return recovery_statuses


def compute_split_volume_delta(
    supabase: Client,
    user_id: str,
    split_type: Optional[str],
    current_session_id: str,
    current_volume_kg: float,
    current_created_at: Optional[str] = None,
) -> float:
    """Compare session total volume against the athlete's previous session of the same split_type."""
    if not split_type:
        return 0.0
    try:
        query = (
            supabase.table("workout_sessions")
            .select("id, total_volume_kg, created_at")
            .eq("user_id", user_id)
            .eq("split_type", split_type)
            .neq("id", current_session_id)
        )
        if current_created_at:
            query = query.lt("created_at", current_created_at)
        res = query.order("created_at", desc=True).limit(1).execute()
        if res.data:
            prev_volume = float(res.data[0].get("total_volume_kg") or 0.0)
            if prev_volume > 0:
                return round(current_volume_kg - prev_volume, 1)
    except Exception as exc:
        print(f"Split volume delta lookup note: {exc}")
    return 0.0


def fetch_user_exercise_weights_map(supabase: Client, user_id: str) -> Dict[str, float]:
    """Return {exercise_id: preferred_weight_kg} from user_exercise_weights beyond recent session window."""
    weight_map: Dict[str, float] = {}
    try:
        res = (
            supabase.table("user_exercise_weights")
            .select("exercise_id, recommended_weight_kg, last_weight_kg")
            .eq("user_id", user_id)
            .execute()
        )
        rows = res.data if isinstance(res.data, list) else []
        for row in rows:
            eid = str(row.get("exercise_id") or "")
            rec = row.get("recommended_weight_kg")
            last = row.get("last_weight_kg")
            val = float(rec if rec is not None and float(rec) > 0 else (last or 0.0))
            if eid and val > 0:
                weight_map[eid] = round(val, 2)
    except Exception as exc:
        print(f"user_exercise_weights fetch note for {user_id}: {exc}")
    return weight_map


def fetch_user_last_performed_map(supabase: Client, user_id: str) -> Dict[str, str]:
    """Return {exercise_id: last_performed_at_iso} from user_exercise_weights for variety tie-breaking."""
    performed_map: Dict[str, str] = {}
    try:
        res = (
            supabase.table("user_exercise_weights")
            .select("exercise_id, last_performed_at")
            .eq("user_id", user_id)
            .execute()
        )
        rows = res.data if isinstance(res.data, list) else []
        for row in rows:
            eid = str(row.get("exercise_id") or "")
            ts = row.get("last_performed_at")
            if eid and ts:
                performed_map[eid] = str(ts)
    except Exception as exc:
        print(f"user_exercise_weights last_performed fetch note for {user_id}: {exc}")
    return performed_map


def _recommended_weight_from_verdict(
    verdict: ProgressionVerdict,
    fallback_weight: float,
    ex_name: str,
    equipment_tag: Optional[str] = None,
) -> float:
    if verdict.status == "Progression Approved":
        bump = _equipment_increment(ex_name, equipment_tag=equipment_tag)
        return round(fallback_weight + bump, 2)
    return round(fallback_weight, 2)


def recompute_user_exercise_weights(
    supabase: Client,
    user_id: str,
    exercise_ids: List[str],
) -> None:
    """Recompute last/best/recommended weights in user_exercise_weights after log, edit, or delete."""
    uuid_eids = sorted({str(eid) for eid in exercise_ids if eid and "-" in str(eid)})
    if not uuid_eids:
        return

    ex_meta: Dict[str, Dict[str, Any]] = {}
    try:
        ex_res = (
            supabase.table("exercises")
            .select("id, canonical_name, equipment_tag, stability_tier")
            .in_("id", uuid_eids)
            .execute()
        )
        if isinstance(ex_res.data, list):
            ex_meta = {str(e["id"]): e for e in ex_res.data}
    except Exception:
        ex_meta = {}

    now_iso = datetime.now(timezone.utc).isoformat()
    for eid in uuid_eids:
        try:
            hist_res = (
                supabase.table("set_logs")
                .select(
                    "weight_kg, reps, rpe, set_number, session_id, created_at, "
                    "workout_sessions!inner(id, user_id, created_at)"
                )
                .eq("exercise_id", eid)
                .eq("workout_sessions.user_id", user_id)
                .order("created_at", desc=True)
                .limit(30)
                .execute()
            )
            rows = [
                r for r in (hist_res.data if isinstance(hist_res.data, list) else [])
                if int(r.get("reps") or 0) > 0 and float(r.get("weight_kg") or 0) > 0
            ]
        except Exception as exc:
            print(f"recompute_user_exercise_weights query note ({eid}): {exc}")
            continue

        if not rows:
            try:
                (
                    supabase.table("user_exercise_weights")
                    .delete()
                    .eq("user_id", user_id)
                    .eq("exercise_id", eid)
                    .execute()
                )
            except Exception as exc:
                print(f"user_exercise_weights delete note ({eid}): {exc}")
            continue

        def _row_sort_key(r: Dict[str, Any]) -> tuple[str, str, int]:
            ws = r.get("workout_sessions") or {}
            sess_ts = str((ws.get("created_at") if isinstance(ws, dict) else "") or r.get("created_at") or "")
            set_ts = str(r.get("created_at") or "")
            return (sess_ts, set_ts, int(r.get("set_number") or 0))

        rows.sort(key=_row_sort_key, reverse=True)
        buckets = _group_sets_by_session(rows)
        latest_sets = buckets[0] if buckets else rows
        prior_sets = [s for b in buckets[1:] for s in b] if len(buckets) > 1 else []

        top_latest = max(
            latest_sets,
            key=lambda s: (float(s.get("weight_kg") or 0), int(s.get("reps") or 0)),
        )
        last_weight = float(top_latest.get("weight_kg") or 0)
        last_reps = int(top_latest.get("reps") or 0)
        last_rpe = float(top_latest.get("rpe") or 8.5)
        best_weight = max(float(r.get("weight_kg") or 0) for r in rows)
        last_session_id = str(latest_sets[0].get("session_id") or "") or None
        ws_meta = latest_sets[0].get("workout_sessions") or {}
        last_performed_at = str(
            (ws_meta.get("created_at") if isinstance(ws_meta, dict) else "")
            or latest_sets[0].get("created_at")
            or now_iso
        )

        meta = ex_meta.get(eid, {})
        ex_name = meta.get("canonical_name") or "Exercise"
        eq_tag = meta.get("equipment_tag")
        rep_target = "10–12" if meta.get("stability_tier") in {"B", "C"} else "8–10"
        verdict = evaluate_exercise_progression(
            ex_name=ex_name,
            sets_list=latest_sets,
            prior_sets=prior_sets,
            target_reps=rep_target,
            equipment_tag=eq_tag,
        )
        recommended_weight = _recommended_weight_from_verdict(
            verdict=verdict,
            fallback_weight=last_weight,
            ex_name=ex_name,
            equipment_tag=eq_tag,
        )

        payload: Dict[str, Any] = {
            "user_id": user_id,
            "exercise_id": eid,
            "last_weight_kg": round(last_weight, 2),
            "last_reps": last_reps,
            "last_rpe": round(last_rpe, 1),
            "best_weight_kg": round(best_weight, 2),
            "recommended_weight_kg": round(recommended_weight, 2),
            "last_performed_at": last_performed_at,
            "updated_at": now_iso,
        }
        if last_session_id:
            payload["last_session_id"] = last_session_id

        try:
            supabase.table("user_exercise_weights").upsert(
                payload,
                on_conflict="user_id,exercise_id",
            ).execute()
        except Exception as exc:
            print(f"user_exercise_weights upsert note ({eid}): {exc}")


def audit_session_sets_with_counts(
    supabase: Client,
    user_id: str,
    session_id: str,
    sets_list: List[Any],
    target_reps_by_id: Optional[Dict[str, str]] = None,
    session_elapsed_hours: float = 0.0,
) -> Tuple[List[ProgressionVerdict], List[RecoveryStatus], float, int, Dict[str, int]]:
    """Audit all sets in a session and also return per-muscle working-set counts for snapshots."""
    completed = [s for s in sets_list if int(_get_field(s, "reps", 0)) > 0]
    total_hard_sets = len(completed)
    total_volume = sum(
        float(_get_field(s, "weight_kg", 0)) * int(_get_field(s, "reps", 0)) for s in completed
    )

    exercise_sets: Dict[str, List[Any]] = {}
    for s in completed:
        eid = str(_get_field(s, "exercise_id") or "default")
        exercise_sets.setdefault(eid, []).append(s)

    ex_meta: Dict[str, Dict[str, Any]] = {}
    uuid_eids = [eid for eid in exercise_sets.keys() if "-" in eid]
    if uuid_eids:
        ex_res = (
            supabase.table("exercises")
            .select("id, canonical_name, primary_muscle, stability_tier, resistance_profile, equipment_tag")
            .in_("id", uuid_eids)
            .execute()
        )
        ex_meta = {str(e["id"]): e for e in (ex_res.data or [])}

    progression_verdicts: List[ProgressionVerdict] = []
    trained_muscles: set[str] = set()
    muscle_set_counts: Dict[str, int] = {}
    elapsed_by_muscle: Dict[str, float] = {}
    reps_override = target_reps_by_id or {}

    for eid, ex_sets in exercise_sets.items():
        meta = ex_meta.get(eid, {})
        ex_name = meta.get("canonical_name", "Exercise")
        primary_muscle = meta.get("primary_muscle", "Muscle")
        trained_muscles.add(primary_muscle)
        muscle_set_counts[primary_muscle] = muscle_set_counts.get(primary_muscle, 0) + len(ex_sets)
        elapsed_by_muscle[primary_muscle] = max(0.0, float(session_elapsed_hours))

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
                    .limit(12)
                    .execute()
                )
                prior_sets = hist_res.data or []
            except Exception as exc:
                print(f"Plateau history query note: {exc}")

        rep_target = reps_override.get(eid)
        if not rep_target and meta.get("stability_tier") in {"B", "C"}:
            rep_target = "10–12"

        progression_verdicts.append(
            evaluate_exercise_progression(
                ex_name=ex_name,
                sets_list=ex_sets,
                prior_sets=prior_sets,
                target_reps=rep_target,
                equipment_tag=meta.get("equipment_tag"),
            )
        )

    recovery_statuses = compute_recovery_statuses(
        trained_muscles=trained_muscles,
        muscle_set_counts=muscle_set_counts,
        elapsed_hours_by_muscle=elapsed_by_muscle,
    )
    return progression_verdicts, recovery_statuses, round(total_volume, 1), total_hard_sets, muscle_set_counts


def audit_session_sets(
    supabase: Client,
    user_id: str,
    session_id: str,
    sets_list: List[Any],
    target_reps_by_id: Optional[Dict[str, str]] = None,
    session_elapsed_hours: float = 0.0,
) -> Tuple[List[ProgressionVerdict], List[RecoveryStatus], float, int]:
    """Audit all sets in a session for progression verdicts, live recovery statuses, volume, and hard sets."""
    verdicts, recovery_statuses, volume, hard_sets, _ = audit_session_sets_with_counts(
        supabase=supabase,
        user_id=user_id,
        session_id=session_id,
        sets_list=sets_list,
        target_reps_by_id=target_reps_by_id,
        session_elapsed_hours=session_elapsed_hours,
    )
    return verdicts, recovery_statuses, volume, hard_sets


def build_summary_snapshot(
    progression_verdicts: List[ProgressionVerdict],
    volume_delta_kg: float,
    completed_sets: int,
    total_volume_kg: float,
    muscle_set_counts: Dict[str, int],
) -> Dict[str, Any]:
    """Build immutable session-scoped recap snapshot (never stores static recovery percentages)."""
    return {
        "progression_verdicts": [
            v.model_dump() if hasattr(v, "model_dump") else dict(v)
            for v in progression_verdicts
        ],
        "volume_delta_kg": round(float(volume_delta_kg or 0.0), 1),
        "completed_sets": int(completed_sets or 0),
        "total_volume_kg": round(float(total_volume_kg or 0.0), 1),
        "muscle_set_counts": {str(k): int(v) for k, v in (muscle_set_counts or {}).items()},
    }


def hydrate_recap_from_snapshot(
    session_row: Dict[str, Any],
    snapshot: Any,
    now: Optional[datetime] = None,
) -> Optional[Dict[str, Any]]:
    """Return read-only recap payload combining stored verdicts with live time-decayed recovery."""
    if not isinstance(snapshot, dict) or not snapshot:
        return None
    muscle_counts_raw = snapshot.get("muscle_set_counts")
    muscle_set_counts: Dict[str, int] = (
        {str(k): int(v) for k, v in muscle_counts_raw.items()}
        if isinstance(muscle_counts_raw, dict)
        else {}
    )
    trained_muscles = set(muscle_set_counts.keys())

    elapsed_hours = 0.0
    created_str = session_row.get("created_at")
    if created_str:
        try:
            ref_now = now or datetime.now(timezone.utc)
            dt = datetime.fromisoformat(str(created_str).replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            elapsed_hours = max(0.0, (ref_now - dt).total_seconds() / 3600.0)
        except Exception:
            elapsed_hours = 0.0

    elapsed_map = {m: elapsed_hours for m in trained_muscles}
    recovery_statuses = compute_recovery_statuses(
        trained_muscles=trained_muscles,
        muscle_set_counts=muscle_set_counts,
        elapsed_hours_by_muscle=elapsed_map,
    )
    return {
        "session_id": str(session_row.get("id") or ""),
        "split_type": session_row.get("split_type") or "PULL_A",
        "split_name": session_row.get("split_name") or "Workout",
        "duration_minutes": int(session_row.get("duration_minutes") or 0),
        "total_volume_kg": float(snapshot.get("total_volume_kg") or session_row.get("total_volume_kg") or 0.0),
        "completed_sets": int(snapshot.get("completed_sets") or 0),
        "volume_delta_kg": float(snapshot.get("volume_delta_kg") or 0.0),
        "progression_verdicts": snapshot.get("progression_verdicts") or [],
        "recovery_statuses": [r.model_dump() for r in recovery_statuses],
    }


def build_history_context(supabase: Client, user_id: str, limit: int = 7) -> Dict[str, Any]:
    """Assemble recent sessions, progression readiness, and live muscle recovery windows for Gemini Coach."""
    res = (
        supabase.table("workout_sessions")
        .select(
            "id, split_name, split_type, duration_minutes, energy_score, total_volume_kg, "
            "soreness_flags, session_notes, swaps, created_at, "
            "set_logs(id, exercise_id, set_number, weight_kg, reps, rpe, created_at, "
            "exercises(id, canonical_name, primary_muscle, stability_tier, equipment_tag))"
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
    muscle_latest_sets: Dict[str, int] = {}
    recent_summaries: List[Dict[str, Any]] = []

    for sess_idx, sess in enumerate(sessions):
        sess_id = str(sess.get("id") or f"session_{sess_idx}")
        created_str = sess.get("created_at")
        hours_ago = 72.0
        if created_str:
            try:
                dt = datetime.fromisoformat(str(created_str).replace("Z", "+00:00"))
                hours_ago = round(max(0.0, (now - dt).total_seconds() / 3600.0), 1)
            except Exception:
                pass

        sess_ex_groups: Dict[str, Dict[str, Any]] = {}
        sess_muscle_counts: Dict[str, int] = {}
        for st in sess.get("set_logs") or []:
            eid = str(st.get("exercise_id") or "")
            ex_info = st.get("exercises") or {}
            cname = ex_info.get("canonical_name") or "Exercise"
            pmuscle = ex_info.get("primary_muscle") or "Muscle"

            sess_muscle_counts[pmuscle] = sess_muscle_counts.get(pmuscle, 0) + 1
            if pmuscle not in muscle_last_trained or hours_ago < muscle_last_trained[pmuscle]:
                muscle_last_trained[pmuscle] = hours_ago

            if eid:
                sess_ex_groups.setdefault(eid, {"name": cname, "muscle": pmuscle, "sets": []})["sets"].append(st)
                if eid not in exercise_history:
                    exercise_history[eid] = {
                        "exercise_id": eid,
                        "name": cname,
                        "primary_muscle": pmuscle,
                        "equipment_tag": ex_info.get("equipment_tag"),
                        "stability_tier": ex_info.get("stability_tier"),
                        "latest_session_id": sess_id,
                        "latest_sets": [],
                        "prior_sets": [],
                    }
                st_with_sid = dict(st)
                st_with_sid.setdefault("session_id", sess_id)
                if exercise_history[eid]["latest_session_id"] == sess_id:
                    exercise_history[eid]["latest_sets"].append(st_with_sid)
                else:
                    exercise_history[eid]["prior_sets"].append(st_with_sid)

        for pmuscle, cnt in sess_muscle_counts.items():
            if muscle_last_trained.get(pmuscle) == hours_ago:
                muscle_latest_sets[pmuscle] = cnt

        recent_summaries.append(
            {
                "split_type": sess.get("split_type"),
                "split_name": sess.get("split_name"),
                "hours_ago": hours_ago,
                "duration_minutes": sess.get("duration_minutes"),
                "energy_score": sess.get("energy_score"),
                "total_volume_kg": float(sess.get("total_volume_kg") or 0),
                "soreness_flags": sess.get("soreness_flags") or [],
                "session_notes": sess.get("session_notes") or "",
                "swaps": sess.get("swaps") or [],
                "exercises": [g["name"] for g in sess_ex_groups.values()],
            }
        )

    progression_hints: Dict[str, Dict[str, Any]] = {}
    for eid, hist in exercise_history.items():
        rep_target = "10–12" if hist.get("stability_tier") in {"B", "C"} else "8–10"
        verdict = evaluate_exercise_progression(
            ex_name=hist["name"],
            sets_list=hist["latest_sets"],
            prior_sets=hist["prior_sets"],
            target_reps=rep_target,
            equipment_tag=hist.get("equipment_tag"),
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

    computed_recovery = compute_recovery_statuses(
        trained_muscles=set(muscle_last_trained.keys()),
        muscle_set_counts=muscle_latest_sets,
        elapsed_hours_by_muscle=muscle_last_trained,
    )
    recovery_pct_by_muscle = {r.muscle_group: r.recovery_percent for r in computed_recovery}

    muscle_recovery = {}
    for muscle, hours_since in muscle_last_trained.items():
        required_h = RECOVERY_HOURS.get(muscle, 48)
        remaining_h = max(0.0, round(required_h - hours_since, 1))
        muscle_recovery[muscle] = {
            "hours_since_trained": hours_since,
            "recovery_window_hours": required_h,
            "remaining_hours": remaining_h,
            "recovery_percent": recovery_pct_by_muscle.get(muscle, 100 if remaining_h <= 0 else 50),
            "ready": remaining_h <= 0,
        }

    tracked_weights = fetch_user_exercise_weights_map(supabase, user_id)
    merged_weights = {eid: h["last_weight_kg"] for eid, h in progression_hints.items()}
    for eid, w in tracked_weights.items():
        if w > 0:
            merged_weights[eid] = w

    return {
        "suggested_next_split": suggested_next_split,
        "recent_sessions": recent_summaries,
        "progression_hints": list(progression_hints.values()),
        "last_weights_by_id": merged_weights,
        "muscle_recovery": muscle_recovery,
    }
