"""Bounded, auto-expiring qualitative Coach Memory helper backed by user_profiles.coach_memory."""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from supabase import Client

SORENESS_TTL_DAYS = 18
MAX_SORENESS_TRIGGERS = 8
MAX_PREFERRED_SWAPS = 10
MAX_RECENT_NOTES = 5
MAX_SUMMARY_CHARS = 360


def _parse_iso(ts: Optional[str]) -> Optional[datetime]:
    if not ts:
        return None
    try:
        dt = datetime.fromisoformat(str(ts).replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except Exception:
        return None


def _build_summary(
    triggers: List[Dict[str, Any]],
    swaps: List[Dict[str, Any]],
    notes: List[Dict[str, Any]],
) -> str:
    parts: List[str] = []
    if triggers:
        tags_str = ", ".join(str(t.get("tag") or t.get("note") or "") for t in triggers[:3] if t.get("tag") or t.get("note"))
        if tags_str:
            parts.append(f"Recent soreness watch: {tags_str}")
    if swaps:
        top = swaps[0]
        parts.append(f"Frequent swap: {top.get('avoided')} -> {top.get('preferred')}")
    if notes:
        parts.append(f"Latest note: {notes[0].get('note')}")
    summary = " • ".join(p for p in parts if p).strip()
    return summary[:MAX_SUMMARY_CHARS]


def prune_coach_memory(raw_memory: Any, now: Optional[datetime] = None) -> Dict[str, Any]:
    """Filter expired soreness triggers, bound swap/note lists, and return compact qualitative memory."""
    now_dt = now or datetime.now(timezone.utc)
    if not isinstance(raw_memory, dict):
        raw_memory = {}

    raw_triggers = raw_memory.get("active_soreness_triggers") or []
    valid_triggers: List[Dict[str, Any]] = []
    seen_tags: set[str] = set()
    # Keep latest first
    for item in raw_triggers:
        if not isinstance(item, dict):
            continue
        tag = str(item.get("tag") or "").strip()
        note = str(item.get("note") or tag).strip()
        if not tag and not note:
            continue
        exp_dt = _parse_iso(item.get("expires_at"))
        if exp_dt and exp_dt <= now_dt:
            continue
        key = (tag or note).lower()
        if key in seen_tags:
            continue
        seen_tags.add(key)
        reported_at = str(item.get("reported_at") or now_dt.isoformat())
        expires_at = str(
            item.get("expires_at")
            or (now_dt + timedelta(days=SORENESS_TTL_DAYS)).isoformat()
        )
        valid_triggers.append(
            {
                "tag": tag or note[:40],
                "note": note[:140],
                "reported_at": reported_at,
                "expires_at": expires_at,
            }
        )
    valid_triggers.sort(key=lambda x: str(x.get("reported_at") or ""), reverse=True)
    valid_triggers = valid_triggers[:MAX_SORENESS_TRIGGERS]

    raw_swaps = raw_memory.get("preferred_swaps") or []
    valid_swaps: List[Dict[str, Any]] = []
    for sw in raw_swaps:
        if not isinstance(sw, dict):
            continue
        avoided = str(sw.get("avoided") or "").strip()
        preferred = str(sw.get("preferred") or "").strip()
        if not avoided or not preferred or avoided.lower() == preferred.lower():
            continue
        valid_swaps.append(
            {
                "avoided": avoided[:80],
                "preferred": preferred[:80],
                "count": max(1, int(sw.get("count") or 1)),
                "last_swapped_at": str(sw.get("last_swapped_at") or now_dt.isoformat()),
            }
        )
    valid_swaps.sort(
        key=lambda x: (int(x.get("count") or 1), str(x.get("last_swapped_at") or "")),
        reverse=True,
    )
    valid_swaps = valid_swaps[:MAX_PREFERRED_SWAPS]

    raw_notes = raw_memory.get("recent_notes") or []
    valid_notes: List[Dict[str, Any]] = []
    for n in raw_notes:
        if not isinstance(n, dict):
            continue
        txt = str(n.get("note") or "").strip()
        if not txt:
            continue
        valid_notes.append(
            {
                "note": txt[:240],
                "split_type": str(n.get("split_type") or ""),
                "logged_at": str(n.get("logged_at") or now_dt.isoformat()),
            }
        )
    valid_notes.sort(key=lambda x: str(x.get("logged_at") or ""), reverse=True)
    valid_notes = valid_notes[:MAX_RECENT_NOTES]

    return {
        "active_soreness_triggers": valid_triggers,
        "preferred_swaps": valid_swaps,
        "recent_notes": valid_notes,
        "coach_summary": _build_summary(valid_triggers, valid_swaps, valid_notes),
    }


def merge_session_into_memory_dict(
    existing_memory: Any,
    soreness_flags: Optional[List[str]] = None,
    swaps: Optional[List[Dict[str, Any]]] = None,
    session_notes: Optional[str] = None,
    split_type: Optional[str] = None,
    now: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Deterministically fold a single logged workout into pruned coach_memory JSONB."""
    now_dt = now or datetime.now(timezone.utc)
    now_iso = now_dt.isoformat()
    exp_iso = (now_dt + timedelta(days=SORENESS_TTL_DAYS)).isoformat()

    pruned = prune_coach_memory(existing_memory, now=now_dt)
    triggers_by_key: Dict[str, Dict[str, Any]] = {
        str(t.get("tag") or t.get("note") or "").lower(): t
        for t in pruned["active_soreness_triggers"]
    }

    for raw_flag in soreness_flags or []:
        text = str(raw_flag or "").strip()
        if not text:
            continue
        # Handle comma-separated free-form soreness phrases cleanly
        parts = [p.strip() for p in text.split(",") if p.strip()]
        for part in parts:
            key = part.lower()[:40]
            triggers_by_key[key] = {
                "tag": part[:40],
                "note": part[:140],
                "reported_at": now_iso,
                "expires_at": exp_iso,
            }

    swaps_by_pair: Dict[tuple[str, str], Dict[str, Any]] = {
        (str(s["avoided"]).lower(), str(s["preferred"]).lower()): dict(s)
        for s in pruned["preferred_swaps"]
    }
    for sw in swaps or []:
        avoided = str(sw.get("from_name") or sw.get("avoided") or "").strip()
        preferred = str(sw.get("to_name") or sw.get("preferred") or "").strip()
        if not avoided or not preferred or avoided.lower() == preferred.lower():
            continue
        pair_key = (avoided.lower(), preferred.lower())
        swapped_at = str(sw.get("swapped_at") or now_iso)
        if pair_key in swaps_by_pair:
            swaps_by_pair[pair_key]["count"] = int(swaps_by_pair[pair_key].get("count") or 1) + 1
            swaps_by_pair[pair_key]["last_swapped_at"] = swapped_at
        else:
            swaps_by_pair[pair_key] = {
                "avoided": avoided[:80],
                "preferred": preferred[:80],
                "count": 1,
                "last_swapped_at": swapped_at,
            }

    notes = list(pruned["recent_notes"])
    clean_note = (session_notes or "").strip()
    if clean_note:
        notes.insert(
            0,
            {
                "note": clean_note[:240],
                "split_type": str(split_type or ""),
                "logged_at": now_iso,
            },
        )

    return prune_coach_memory(
        {
            "active_soreness_triggers": list(triggers_by_key.values()),
            "preferred_swaps": list(swaps_by_pair.values()),
            "recent_notes": notes,
        },
        now=now_dt,
    )


def update_coach_memory_on_log(
    supabase: Client,
    user_id: str,
    soreness_flags: Optional[List[str]] = None,
    swaps: Optional[List[Dict[str, Any]]] = None,
    session_notes: Optional[str] = None,
    split_type: Optional[str] = None,
) -> Dict[str, Any]:
    """Read-merge-write user_profiles.coach_memory after logging a workout."""
    existing_mem: Dict[str, Any] = {}
    try:
        res = (
            supabase.table("user_profiles")
            .select("coach_memory")
            .eq("user_id", user_id)
            .maybe_single()
            .execute()
        )
        if res and isinstance(res.data, dict) and isinstance(res.data.get("coach_memory"), dict):
            existing_mem = res.data["coach_memory"]
    except Exception as exc:
        print(f"Coach memory read note for {user_id}: {exc}")

    merged = merge_session_into_memory_dict(
        existing_memory=existing_mem,
        soreness_flags=soreness_flags,
        swaps=swaps,
        session_notes=session_notes,
        split_type=split_type,
    )
    try:
        supabase.table("user_profiles").update(
            {
                "coach_memory": merged,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }
        ).eq("user_id", user_id).execute()
    except Exception as exc:
        print(f"Coach memory write note for {user_id}: {exc}")
    return merged


def rebuild_coach_memory_from_sessions(supabase: Client, user_id: str) -> Dict[str, Any]:
    """Recompute user_profiles.coach_memory cleanly from remaining workout_sessions after edit/delete."""
    now_dt = datetime.now(timezone.utc)
    cutoff_iso = (now_dt - timedelta(days=SORENESS_TTL_DAYS)).isoformat()

    rows: List[Dict[str, Any]] = []
    try:
        res = (
            supabase.table("workout_sessions")
            .select("split_type, soreness_flags, session_notes, swaps, created_at")
            .eq("user_id", user_id)
            .order("created_at", desc=False)
            .limit(25)
            .execute()
        )
        if isinstance(res.data, list):
            rows = res.data
    except Exception as exc:
        print(f"Coach memory rebuild query note: {exc}")
        return prune_coach_memory({})

    memory: Dict[str, Any] = {}
    for sess in rows:
        created_dt = _parse_iso(sess.get("created_at")) or now_dt
        # Only re-activate soreness triggers within active TTL window
        soreness = (
            sess.get("soreness_flags")
            if (sess.get("created_at") or "") >= cutoff_iso
            else []
        )
        memory = merge_session_into_memory_dict(
            existing_memory=memory,
            soreness_flags=soreness or [],
            swaps=sess.get("swaps") or [],
            session_notes=sess.get("session_notes") or "",
            split_type=sess.get("split_type") or "",
            now=created_dt,
        )

    final_memory = prune_coach_memory(memory, now=now_dt)
    try:
        supabase.table("user_profiles").update(
            {
                "coach_memory": final_memory,
                "updated_at": now_dt.isoformat(),
            }
        ).eq("user_id", user_id).execute()
    except Exception as exc:
        print(f"Coach memory rebuild persist note: {exc}")
    return final_memory
