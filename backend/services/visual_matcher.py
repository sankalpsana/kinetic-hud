"""Grounded ExerciseDB GIF catalog lookup + Gemini Vision GIF scorer."""

import asyncio
import io
import json
import re
from functools import lru_cache
from typing import Any, Dict, List

import httpx
from PIL import Image
from google.genai import types

from config import DATA_DIR, GEMINI_FAST_MODEL, build_json_config, get_gemini_client, has_gemini_key

MUSCLE_SYNONYMS: Dict[str, List[str]] = {
    "chest": ["chest", "pectorals", "pec", "upper chest", "sternal"],
    "lats": ["lats", "latissimus", "back", "pulldown", "pullover"],
    "upper back": ["upper back", "rhomboids", "traps", "mid back", "back"],
    "traps": ["traps", "trapezius", "shrug", "upper back"],
    "shoulders": ["shoulders", "delts", "deltoids", "lateral", "overhead"],
    "rear delts": ["rear delts", "delts", "deltoids", "reverse", "face pull"],
    "biceps": ["biceps", "bicep", "curl", "brachialis"],
    "triceps": ["triceps", "tricep", "pushdown", "extension", "dip"],
    "quadriceps": ["quads", "quadriceps", "squat", "leg press", "leg extension", "lunge"],
    "hamstrings": ["hamstrings", "leg curl", "rdl", "romanian deadlift", "hinge"],
    "glutes": ["glutes", "glute", "hip thrust", "lunge", "pull-through"],
    "adductors": ["adductors", "adductor", "inner thigh"],
    "calves": ["calves", "calf", "gastrocnemius", "soleus"],
    "abs": ["abs", "abdominals", "core", "crunch", "leg raise"],
}

EQUIPMENT_SYNONYMS: Dict[str, List[str]] = {
    "barbell": ["barbell", "ez barbell", "olympic"],
    "dumbbells": ["dumbbell", "dumbbells"],
    "cable_crossover": ["cable"],
    "cable_row": ["cable", "leverage machine"],
    "lat_pulldown": ["cable", "leverage machine"],
    "machine": ["leverage machine", "sled machine", "smith machine", "cable"],
    "hack_squat": ["sled machine", "leverage machine", "smith machine"],
    "leg_press": ["sled machine", "leverage machine"],
    "leg_extension_curl": ["leverage machine", "sled machine"],
    "squat_rack": ["barbell", "smith machine"],
    "adjustable_bench": ["dumbbell", "barbell", "body weight"],
    "preacher_bench": ["ez barbell", "dumbbell", "barbell", "cable"],
}


@lru_cache(maxsize=1)
def load_asset_catalog() -> List[Dict[str, str]]:
    catalog_path = DATA_DIR / "exercise_assets.json"
    if not catalog_path.exists():
        return []
    with open(catalog_path, "r", encoding="utf-8") as f:
        return json.load(f)


SHORTHAND_TOKEN_EXPANSIONS: Dict[str, str] = {
    "db": "dumbbell",
    "dbs": "dumbbell",
    "bb": "barbell",
    "inc": "incline",
    "incl": "incline",
    "rdl": "romanian",
    "ohp": "overhead",
    "ext": "extension",
    "lat": "lat",
    "pulldown": "pulldown",
}


def _tokenize(text: str) -> set[str]:
    raw_tokens = re.split(r"[^a-z0-9]+", (text or "").lower())
    out: set[str] = set()
    for t in raw_tokens:
        if len(t) <= 1 or t in {"deg", "degree", "degrees"}:
            continue
        out.add(SHORTHAND_TOKEN_EXPANSIONS.get(t, t))
    return out


def search_asset_catalog(
    query: str,
    muscle: str = "",
    equipment: str = "",
    limit: int = 20,
) -> List[Dict[str, Any]]:
    """Rank grounded ExerciseDB GIFs from exercise_assets.json by text, muscle, and equipment overlap."""
    catalog = load_asset_catalog()
    if not catalog:
        return []

    q_tokens = _tokenize(query)
    muscle_lower = (muscle or "").lower()
    muscle_terms = set(MUSCLE_SYNONYMS.get(muscle_lower, [])) | _tokenize(muscle_lower)
    eq_terms = set(EQUIPMENT_SYNONYMS.get((equipment or "").lower(), [])) | _tokenize(equipment)

    scored: List[tuple[float, Dict[str, Any]]] = []
    for entry in catalog:
        name_lower = entry["name"].lower()
        name_tokens = _tokenize(name_lower)
        target_lower = entry.get("target_muscle", "").lower()
        body_lower = entry.get("body_part", "").lower()
        eq_lower = entry.get("equipment", "").lower()

        score = 0.0
        if q_tokens:
            overlap = q_tokens & name_tokens
            score += len(overlap) * 4.0
            if query.lower().strip() in name_lower:
                score += 6.0

        if muscle_terms:
            if any(m in target_lower or m in body_lower for m in muscle_terms):
                score += 3.5
            elif any(m in name_lower for m in muscle_terms):
                score += 2.0

        if eq_terms and any(eq in eq_lower for eq in eq_terms):
            score += 2.0

        if score > 0:
            item = dict(entry)
            item["catalog_score"] = round(score, 2)
            scored.append((score, item))

    scored.sort(key=lambda pair: pair[0], reverse=True)
    return [item for _, item in scored[:limit]]


def find_top_candidate_gifs(
    exercise_name: str,
    primary_muscle: str = "",
    movement_pattern: str = "",
    equipment_tag: str = "",
    k: int = 4,
) -> List[Dict[str, Any]]:
    """Return top k (3-4) verified candidate GIF records for an exercise."""
    combined_query = f"{exercise_name} {movement_pattern}".strip()
    hits = search_asset_catalog(
        query=combined_query,
        muscle=primary_muscle,
        equipment=equipment_tag,
        limit=k * 2,
    )
    if len(hits) < k:
        fallback_hits = search_asset_catalog(
            query=primary_muscle or "dumbbell",
            muscle=primary_muscle,
            equipment=equipment_tag,
            limit=k,
        )
        seen_ids = {h["asset_id"] for h in hits}
        for fh in fallback_hits:
            if fh["asset_id"] not in seen_ids:
                hits.append(fh)
                seen_ids.add(fh["asset_id"])
    return hits[:k]


async def _fetch_gif_first_frame_jpeg(client: httpx.AsyncClient, url: str) -> bytes | None:
    """Download GIF and convert frame 0 to compact JPEG bytes for Gemini Vision scoring."""
    from services.security import is_allowed_fetch_url

    if not is_allowed_fetch_url(url):
        return None
    try:
        resp = await client.get(url, timeout=3.5)
        if resp.status_code != 200 or not resp.content:
            return None
        img = Image.open(io.BytesIO(resp.content))
        img.seek(0)
        rgb = img.convert("RGB")
        rgb.thumbnail((320, 320))
        out = io.BytesIO()
        rgb.save(out, format="JPEG", quality=80)
        return out.getvalue()
    except Exception:
        return None


def _is_high_confidence_gif_match(
    exercise_name: str,
    primary_muscle: str,
    candidates: List[Dict[str, Any]],
) -> bool:
    """Return True when top catalog candidate already matches unambiguously without Vision API round-trips."""
    if not candidates:
        return False
    top = candidates[0]
    q_tokens = _tokenize(exercise_name)
    name_l = str(top.get("name") or "").lower()
    cand_tokens = _tokenize(name_l)
    if not q_tokens or not cand_tokens:
        return False

    q_norm = " ".join(sorted(q_tokens))
    c_norm = " ".join(sorted(cand_tokens))
    exact_token_match = q_tokens.issubset(cand_tokens) or q_norm == c_norm
    overlap_ratio = len(q_tokens & cand_tokens) / max(1, len(q_tokens))
    top_score = float(top.get("catalog_score") or 0.0)
    second_score = float(candidates[1].get("catalog_score") or 0.0) if len(candidates) > 1 else 0.0

    muscle_l = (primary_muscle or "").lower()
    muscle_terms = set(MUSCLE_SYNONYMS.get(muscle_l, [])) | _tokenize(muscle_l)
    target_l = f"{top.get('target_muscle', '')} {top.get('body_part', '')}".lower()
    muscle_matches = not muscle_terms or any(m in target_l for m in muscle_terms)

    if exact_token_match and muscle_matches and top_score >= 10.0:
        return True
    if overlap_ratio >= 0.75 and muscle_matches and top_score >= 12.0 and (top_score - second_score) >= 3.0:
        return True
    return False


async def score_gifs_with_gemini_vision(
    exercise_name: str,
    movement_pattern: str,
    primary_muscle: str,
    candidates: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Use fast deterministic catalog gate first; invoke Gemini Vision only for ambiguous matches."""
    if not candidates:
        return []
    if _is_high_confidence_gif_match(exercise_name, primary_muscle, candidates):
        fast_ranked = [dict(c) for c in candidates]
        fast_ranked[0]["vision_score"] = 0.95
        fast_ranked[0]["vision_reason"] = "High-confidence deterministic catalog match"
        return fast_ranked
    if len(candidates) == 1 or not has_gemini_key():
        return candidates

    async with httpx.AsyncClient(follow_redirects=False) as http_client:
        frames = await asyncio.gather(
            *[_fetch_gif_first_frame_jpeg(http_client, c["gif_url"]) for c in candidates]
        )

    valid_pairs = [(idx, candidates[idx], frame) for idx, frame in enumerate(frames) if frame]
    if not valid_pairs:
        return candidates

    try:
        gemini = get_gemini_client()
        candidate_lines = [
            f"Candidate #{idx}: name='{cand['name']}', target='{cand.get('target_muscle')}', equipment='{cand.get('equipment')}'"
            for idx, cand, _ in valid_pairs
        ]
        prompt = (
            f"You are verifying an exercise demonstration GIF for '{exercise_name}' "
            f"(movement pattern: {movement_pattern}, target muscle: {primary_muscle}).\n"
            f"Inspect the attached preview frames in order:\n"
            + "\n".join(candidate_lines)
            + "\n\nReturn strict JSON: "
            '{"best_index": <int>, "scores": [{"index": <int>, "score": <float 0..1>, "reason": "<short reason>"}]}'
        )

        contents: List[Any] = [prompt]
        for idx, _, frame_bytes in valid_pairs:
            contents.append(f"Frame for Candidate #{idx}:")
            contents.append(types.Part.from_bytes(data=frame_bytes, mime_type="image/jpeg"))

        def _call_vision():
            return gemini.models.generate_content(
                model=GEMINI_FAST_MODEL,
                contents=contents,
                config=build_json_config(
                    model_name=GEMINI_FAST_MODEL,
                    max_output_tokens=320,
                    temperature=0.1,
                    disable_thinking=True,
                ),
            )

        resp = await asyncio.to_thread(_call_vision)
        parsed = json.loads(resp.text)

        score_map: Dict[int, tuple[float, str]] = {}
        for item in parsed.get("scores", []):
            i = int(item.get("index", -1))
            sc = float(item.get("score", 0.5))
            reason = str(item.get("reason", ""))
            score_map[i] = (sc, reason)

        best_idx = parsed.get("best_index")
        enriched: List[Dict[str, Any]] = []
        for idx, cand in enumerate(candidates):
            sc, reason = score_map.get(idx, (0.5, ""))
            if best_idx is not None and idx == int(best_idx):
                sc = max(sc, 0.99)
            cand_copy = dict(cand)
            cand_copy["vision_score"] = round(sc, 3)
            if reason:
                cand_copy["vision_reason"] = reason
            enriched.append(cand_copy)

        enriched.sort(key=lambda c: c.get("vision_score", 0.0), reverse=True)
        return enriched
    except Exception as exc:
        print(f"Gemini Vision GIF scoring fallback: {exc}")
        return candidates
