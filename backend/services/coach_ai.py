"""Personalized Gemini Hypertrophy Coach: context assembly + structured plan generation."""

import asyncio
import json
from typing import Any, Dict, List
from supabase import Client

from config import GEMINI_MODEL, get_gemini_client, has_gemini_key, raise_if_personal_key_error
from schemas.routine import RoutineGenerateRequest, RoutineGenerateResponse
from services.plan_translator import translate_planned_exercises
from services.progression import CYCLE, build_history_context

DEFAULT_EQUIPMENT_TEMPLATE = [
    {"equipment_tag": "barbell", "category": "free_weights", "display_name": "Barbell & Plates", "is_available": True, "fallback_recommendation": "Dumbbells / Smith Machine"},
    {"equipment_tag": "dumbbells", "category": "free_weights", "display_name": "Dumbbells", "is_available": True, "fallback_recommendation": "Cable Machine / Kettlebells"},
    {"equipment_tag": "squat_rack", "category": "free_weights", "display_name": "Squat Rack", "is_available": True, "fallback_recommendation": "Hack Squat / Leg Press"},
    {"equipment_tag": "adjustable_bench", "category": "free_weights", "display_name": "Bench (Flat / Incline)", "is_available": True, "fallback_recommendation": "Floor Press / Stability Ball"},
    {"equipment_tag": "preacher_bench", "category": "free_weights", "display_name": "Preacher Curl Bench", "is_available": False, "fallback_recommendation": "Incline DB Curl / Cable Spider Curl"},
    {"equipment_tag": "cable_crossover", "category": "cables", "display_name": "Cable Crossover Station", "is_available": True, "fallback_recommendation": "Resistance Bands / Dumbbell Flyes"},
    {"equipment_tag": "lat_pulldown", "category": "machines", "display_name": "Lat Pulldown Station", "is_available": True, "fallback_recommendation": "Pull-Up Bar / Inverted Row"},
    {"equipment_tag": "cable_row", "category": "machines", "display_name": "Seated Cable Row", "is_available": True, "fallback_recommendation": "Dumbbell Row / Chest-Supported T-Bar"},
    {"equipment_tag": "hack_squat", "category": "machines", "display_name": "Hack Squat Machine", "is_available": False, "fallback_recommendation": "45° Leg Press / Belt Squat"},
    {"equipment_tag": "leg_press", "category": "machines", "display_name": "45° Leg Press", "is_available": True, "fallback_recommendation": "Bulgarian Split Squat / Goblet Squat"},
    {"equipment_tag": "leg_extension_curl", "category": "machines", "display_name": "Leg Curl & Extension", "is_available": True, "fallback_recommendation": "DB Romanian Deadlift / Nordic Curl"},
    {"equipment_tag": "machine", "category": "machines", "display_name": "Selectorized Machines", "is_available": True, "fallback_recommendation": "Dumbbells / Cables"},
]

SPLIT_NAMES = {
    "PULL_A": "Pull Day A (Lats & Deep Stretch)",
    "PUSH_A": "Push Day A (Sternal Chest & Long Head)",
    "LEGS_A": "Legs Day A (Quad Dominant)",
    "PULL_B": "Pull Day B (Upper Back & Traps)",
    "PUSH_B": "Push Day B (Clavicular Chest & Lateral Delts)",
    "LEGS_B": "Legs Day B (Posterior Chain & Glutes)",
}

FOCUS_MAP = {
    "PULL_A": "Iliac Lats & Deep Lengthened Stretch Focus",
    "PULL_B": "Upper Back, Rhomboids & Traps Hypertrophy",
    "PUSH_A": "Sternal Pecs & Triceps Long Head Lengthened Focus",
    "PUSH_B": "Clavicular Upper Chest & Lateral Delts Focus",
    "LEGS_A": "Quad Dominant (Vastus Lateralis & Rectus Femoris)",
    "LEGS_B": "Posterior Chain (Hamstrings Lengthened & Glutes)",
}


def _resolve_target_split(req: RoutineGenerateRequest, suggested_next: str) -> str:
    if req.split_type and req.split_type.upper() in CYCLE:
        return req.split_type.upper()
    if req.split_name:
        s_norm = req.split_name.upper().replace(" ", "_")
        for c in CYCLE:
            if c in s_norm:
                return c
        prefix = s_norm.split("_")[0]
        for c in CYCLE:
            if c.startswith(prefix):
                if "B" in s_norm and "_B" in c:
                    return c
                if "B" not in s_norm and "_A" in c:
                    return c
    return suggested_next if suggested_next in CYCLE else "PULL_A"


def _volume_targets(time_minutes: int, energy_score: int) -> tuple[int, int]:
    if time_minutes <= 35:
        return (3 if time_minutes < 30 else 4), 2
    if time_minutes <= 50:
        return (4 if time_minutes <= 45 else 5), (2 if energy_score <= 2 else 3)
    if time_minutes <= 70:
        return (5 if time_minutes <= 60 else 6), (2 if energy_score <= 2 else 3)
    return 7, (2 if energy_score <= 2 else 3)


def _deterministic_soreness_tags(req: RoutineGenerateRequest) -> tuple[List[str], List[str]]:
    exclusion_tags = [f.lower().strip() for f in req.soreness_flags if f]
    notes: List[str] = []
    text_lower = (req.soreness_text or "").strip().lower()
    if not text_lower:
        return exclusion_tags, notes

    rules = [
        (["back", "lumbar", "spine", "l5", "s1", "deadlift", "erector", "lower back"], ["axial_spine"], "Lumbar spine / axial loading protection"),
        (["front delt", "anterior delt"], ["anterior_delt_shear"], "Anterior delt shear offloaded"),
        (["shoulder", "rotator", "ac joint", "overhead", "clicks"], ["shoulder"], "Shoulder impingement protection"),
        (["knee", "patella", "tendonitis", "quad tendon"], ["patellar_tendon", "knee_shear"], "Patellar tendon & knee shearing offloaded"),
        (["elbow", "triceps tendon", "golfer", "tennis"], ["elbow_flexor"], "Elbow tendon offloaded"),
        (["biceps", "bicep tendon"], ["biceps_tendon"], "Biceps tendon offloaded"),
        (["groin", "adductor", "hip pinch", "hip impingement"], ["groin"], "Groin/hip impingement protection"),
    ]
    for keywords, flags, label in rules:
        if any(w in text_lower for w in keywords):
            for fl in flags:
                if fl not in exclusion_tags:
                    exclusion_tags.append(fl)
            notes.append(label)
    return exclusion_tags, notes


async def generate_personalized_routine(
    supabase: Client,
    user_id: str,
    req: RoutineGenerateRequest,
) -> RoutineGenerateResponse:
    """Assemble full athlete context packet, run personalized Gemini Coach, and translate into visual cards."""

    def _fetch_context():
        prof_res = supabase.table("user_profiles").select("*").eq("user_id", user_id).maybe_single().execute()
        profile = prof_res.data or {}

        eq_res = supabase.table("user_equipment").select("*").eq("user_id", user_id).execute()
        equipment_rows = eq_res.data or []
        if not equipment_rows:
            seeded = [{**row, "user_id": user_id} for row in DEFAULT_EQUIPMENT_TEMPLATE]
            try:
                supabase.table("user_equipment").upsert(seeded, on_conflict="user_id,equipment_tag").execute()
            except Exception as exc:
                print(f"Equipment seed note: {exc}")
            equipment_rows = seeded

        history_ctx = build_history_context(supabase, user_id=user_id, limit=7)

        scan_rows = []
        try:
            scans_res = (
                supabase.table("body_scans")
                .select("measured_at, source, weight_kg, smm_kg, fat_mass_kg, body_fat_pct")
                .eq("user_id", user_id)
                .order("measured_at", desc=True)
                .limit(5)
                .execute()
            )
            scan_rows = scans_res.data or []
        except Exception as exc:
            print(f"Body scans context note: {exc}")

        return profile, equipment_rows, history_ctx, scan_rows

    profile, equipment_rows, history_ctx, scan_rows = await asyncio.to_thread(_fetch_context)

    target_split_type = _resolve_target_split(req, history_ctx["suggested_next_split"])
    primary_split, split_rotation = target_split_type.split("_")
    display_split_name = SPLIT_NAMES.get(target_split_type, f"{primary_split.capitalize()} Day {split_rotation}")

    available_gear = [e for e in equipment_rows if e.get("is_available", True)]
    available_tags = {str(e["equipment_tag"]).lower() for e in available_gear if e.get("equipment_tag")}
    if not available_tags:
        available_tags = {"dumbbells", "adjustable_bench", "bodyweight"}

    max_exercises, default_sets = _volume_targets(req.time_minutes, req.energy_score)
    exclusion_tags, soreness_notes = _deterministic_soreness_tags(req)

    # Energy Mode descriptor
    if req.energy_score <= 2:
        energy_mode = f"Deload Protocol (1–2 RIR reserve, {default_sets} sets prescribed)"
    elif req.energy_score >= 4:
        energy_mode = f"High Output Intensity (0–1 RIR, {default_sets} working sets)"
    else:
        energy_mode = f"Standard Hypertrophy Target (1–2 RIR, {default_sets} sets)"

    # Build AI Coach Prompt with full context packet
    ai_plan = None
    if has_gemini_key():
        equipment_packet = [
            {
                "equipment_tag": e.get("equipment_tag"),
                "display_name": e.get("display_name") or e.get("equipment_tag"),
                "category": e.get("category"),
                "resistance_curve": e.get("resistance_curve"),
                "common_gym_brands": e.get("common_gym_brands"),
            }
            for e in available_gear
        ]
        biometrics_packet = {
            "display_name": profile.get("display_name"),
            "height_cm": profile.get("height_cm"),
            "weight_kg": profile.get("weight_kg"),
            "body_fat_pct": profile.get("body_fat_pct"),
            "smm_kg": profile.get("smm_kg"),
            "fat_mass_kg": profile.get("fat_mass_kg"),
            "bmi": profile.get("bmi"),
            "bmr_kcal": profile.get("bmr_kcal"),
            "waist_hip_ratio": profile.get("waist_hip_ratio"),
            "ecw_ratio": profile.get("ecw_ratio"),
            "target_weight_kg": profile.get("target_weight_kg"),
            "fat_control_kg": profile.get("fat_control_kg"),
            "muscle_control_kg": profile.get("muscle_control_kg"),
            "segmental_muscle_kg": profile.get("segmental_muscle_kg") or {},
            "body_type": profile.get("body_type"),
            "scan_provider": profile.get("scan_provider"),
            "latest_scan_at": profile.get("latest_scan_at"),
            "recent_body_comp_trend": scan_rows,
            "age": profile.get("age"),
            "sex": profile.get("sex"),
            "training_goal": profile.get("training_goal") or "hypertrophy",
            "experience_level": profile.get("experience_level") or "intermediate",
            "weekly_days": profile.get("weekly_days") or 4,
            "extra_notes": profile.get("extra_notes") or "",
        }
        coach_prompt = f"""You are an elite evidence-based hypertrophy coach (Jeff Nippard methodology: lengthened stretch bias, high stability S/A-tier movements, zero junk volume).
Design today's personalized workout using this athlete's complete telemetry packet:

1. ATHLETE BIOMETRICS, BODY COMPOSITION & EXTRA NOTES:
{json.dumps(biometrics_packet, indent=2)}
BODY COMPOSITION RULE: Consider SMM, fat mass, BMR, ECW ratio, target weight, trend history, and segmental distribution holistically for overall training density, muscle preservation, and recovery. DO NOT diagnose left-vs-right muscle imbalances or prescribe unilateral asymmetry-correction exercises based on segmental numbers.

2. AVAILABLE GYM EQUIPMENT (STRICT CONSTRAINT):
{json.dumps(equipment_packet, indent=2)}
CRITICAL RULE: ONLY prescribe exercises performable with the available equipment list above! Never prescribe a machine or bar not in this list.

3. TRAINING HISTORY, DOUBLE-PROGRESSION VERDICTS & RECOVERY:
{json.dumps({
    "recent_sessions": history_ctx["recent_sessions"],
    "progression_hints": history_ctx["progression_hints"],
    "muscle_recovery": history_ctx["muscle_recovery"],
}, indent=2)}

4. TODAY'S READINESS & CONSTRAINTS:
- Requested Split: {target_split_type} ({display_split_name})
- Strict Split Rule: ONLY prescribe exercises belonging to {primary_split} muscles (never put legs in Push/Pull, never put upper body in Legs).
- Time Budget: {req.time_minutes} minutes -> prescribe EXACTLY {max_exercises} distinct exercises with {default_sets} working sets each.
- Energy Score: {req.energy_score}/5 ({energy_mode})
- Reported Soreness / Fatigue: "{req.soreness_text or 'None'}" (auto-excluded biomechanical stress flags: {exclusion_tags})

Return strict JSON:
{{
  "split_name": "{display_split_name}",
  "focus_subtitle": "Concise biomechanical subtitle for today's focus",
  "coach_rationale": "2-3 sentences explaining specifically WHY you chose these movements & weights based on the athlete's profile notes, progression verdicts, recovery status, available gear, and soreness.",
  "adjustment_summary": "1 concise bullet summary of soreness/energy/equipment adaptations",
  "exercises": [
    {{
      "name": "Specific Exercise Name",
      "primary_muscle": "Target muscle",
      "equipment_tag": "Exact matching equipment_tag from available gear list",
      "sets": {default_sets},
      "target_reps": "8–10 or 10–12",
      "target_weight_kg": 40.0,
      "rest_seconds": 120,
      "reasoning": "Why this movement fits today's session"
    }}
  ]
}}"""

        try:
            gemini = get_gemini_client()

            def _call_coach():
                return gemini.models.generate_content(
                    model=GEMINI_MODEL,
                    contents=coach_prompt,
                    config={"response_mime_type": "application/json"},
                )

            resp = await asyncio.to_thread(_call_coach)
            parsed = json.loads(resp.text)
            if isinstance(parsed, dict) and parsed.get("exercises"):
                ai_plan = parsed
        except Exception as exc:
            raise_if_personal_key_error(exc)
            print(f"Gemini Coach fallback to deterministic DB engine: {exc}")

    # Deterministic fallback if Gemini is unavailable or fails
    if not ai_plan:
        def _fetch_db_candidates():
            return (
                supabase.table("exercises")
                .select("*")
                .eq("primary_split", primary_split)
                .execute()
                .data
                or []
            )

        all_split_ex = await asyncio.to_thread(_fetch_db_candidates)
        preferred = [e for e in all_split_ex if e.get("split_rotation") == split_rotation]
        secondary = [e for e in all_split_ex if e.get("split_rotation") != split_rotation]
        ordered = preferred + secondary

        planned_fallback = []
        seen_names: set[str] = set()
        for ex in ordered:
            eq_tag = str(ex.get("equipment_tag") or "").lower()
            stress = [str(s).lower() for s in (ex.get("joint_stress_flags") or [])]
            if any(f in exclusion_tags for f in stress):
                continue
            if eq_tag and eq_tag not in available_tags and eq_tag != "bodyweight":
                continue
            cname = ex["canonical_name"].strip().lower()
            if cname in seen_names:
                continue
            seen_names.add(cname)
            planned_fallback.append(
                {
                    "name": ex["canonical_name"],
                    "primary_muscle": ex.get("primary_muscle", ""),
                    "equipment_tag": eq_tag,
                    "sets": default_sets,
                    "target_reps": "8–10" if ex.get("stability_tier") in ["S", "A"] else "10–12",
                    "target_weight_kg": history_ctx["last_weights_by_id"].get(str(ex["id"]), 0),
                    "rest_seconds": int(ex.get("rest_default_seconds") or 120),
                }
            )
            if len(planned_fallback) >= max_exercises:
                break

        rationale_parts = [
            f"Built {display_split_name} using your {len(available_gear)} active equipment items"
        ]
        if profile.get("training_goal"):
            rationale_parts.append(f"tailored for your {profile['training_goal']} goal")
        if soreness_notes:
            rationale_parts.append(f"with {', '.join(soreness_notes).lower()}")
        if profile.get("extra_notes"):
            rationale_parts.append(f"respecting profile notes")

        ai_plan = {
            "split_name": display_split_name,
            "focus_subtitle": FOCUS_MAP.get(target_split_type, "Scientific Hypertrophy Prescription"),
            "coach_rationale": " ".join(rationale_parts) + ".",
            "adjustment_summary": " • ".join(soreness_notes) if soreness_notes else f"Tailored {display_split_name} within available gear.",
            "exercises": planned_fallback,
        }

    raw_planned = (ai_plan.get("exercises") or [])[:max_exercises]
    prescribed = await translate_planned_exercises(
        supabase=supabase,
        planned_items=raw_planned,
        available_equipment_tags=available_tags,
        last_weights_by_id=history_ctx["last_weights_by_id"],
        split_hint=primary_split,
        rotation_hint=split_rotation,
    )

    return RoutineGenerateResponse(
        split_type=target_split_type,
        split_name=str(ai_plan.get("split_name") or display_split_name),
        focus_subtitle=str(ai_plan.get("focus_subtitle") or FOCUS_MAP.get(target_split_type, "Scientific Hypertrophy")),
        estimated_duration_min=req.time_minutes,
        energy_score=req.energy_score,
        energy_mode=energy_mode,
        adjustment_summary=str(ai_plan.get("adjustment_summary") or "Personalized coach auto-regulation active."),
        coach_rationale=str(ai_plan.get("coach_rationale") or ""),
        raw_plan_text=json.dumps(ai_plan),
        exercises=prescribed,
    )
