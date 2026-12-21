"""Gemini Vision parser for BIA/InBody/ACCUNIQ/DEXA scan photos and profile snapshot sync."""

import asyncio
import base64
import io
import json
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from fastapi import HTTPException
from PIL import Image, ImageOps
from google.genai import types
from supabase import Client

from config import GEMINI_MODEL, build_json_config, get_gemini_client, has_gemini_key, raise_if_personal_key_error

SYNCED_SCAN_FIELDS = [
    "weight_kg",
    "smm_kg",
    "fat_mass_kg",
    "body_fat_pct",
    "bmi",
    "bmr_kcal",
    "waist_hip_ratio",
    "tbw_liters",
    "ecw_liters",
    "icw_liters",
    "ecw_ratio",
    "target_weight_kg",
    "fat_control_kg",
    "muscle_control_kg",
    "segmental_muscle_kg",
    "body_type",
    "impedance_ohm",
]


def _to_float(val: Any) -> Optional[float]:
    if val is None or val == "":
        return None
    try:
        return round(float(val), 3)
    except (TypeError, ValueError):
        return None


def _to_int(val: Any) -> Optional[int]:
    if val is None or val == "":
        return None
    try:
        return int(round(float(val)))
    except (TypeError, ValueError):
        return None


def sanitize_parsed_scan(parsed: Dict[str, Any]) -> Dict[str, Any]:
    """Normalize raw Gemini JSON scan output into typed body composition fields."""
    seg_raw = parsed.get("segmental_muscle_kg") or {}
    segmental: Dict[str, float] = {}
    for key in ["left_arm", "right_arm", "trunk", "left_leg", "right_leg"]:
        num = _to_float(seg_raw.get(key))
        if num is not None and num > 0:
            segmental[key] = round(num, 2)

    return {
        "source": str(parsed.get("source") or "BIA Scan").strip()[:40],
        "measured_at": parsed.get("measured_at") or None,
        "height_cm": _to_float(parsed.get("height_cm")),
        "age": _to_int(parsed.get("age")),
        "sex": str(parsed.get("sex")).strip().lower() if parsed.get("sex") else None,
        "weight_kg": _to_float(parsed.get("weight_kg")),
        "smm_kg": _to_float(parsed.get("smm_kg")),
        "fat_mass_kg": _to_float(parsed.get("fat_mass_kg")),
        "body_fat_pct": _to_float(parsed.get("body_fat_pct")),
        "bmi": _to_float(parsed.get("bmi")),
        "bmr_kcal": _to_int(parsed.get("bmr_kcal")),
        "waist_hip_ratio": _to_float(parsed.get("waist_hip_ratio")),
        "tbw_liters": _to_float(parsed.get("tbw_liters")),
        "ecw_liters": _to_float(parsed.get("ecw_liters")),
        "icw_liters": _to_float(parsed.get("icw_liters")),
        "ecw_ratio": _to_float(parsed.get("ecw_ratio")),
        "target_weight_kg": _to_float(parsed.get("target_weight_kg")),
        "fat_control_kg": _to_float(parsed.get("fat_control_kg")),
        "muscle_control_kg": _to_float(parsed.get("muscle_control_kg")),
        "segmental_muscle_kg": segmental or None,
        "body_type": str(parsed.get("body_type")).strip()[:50] if parsed.get("body_type") else None,
        "impedance_ohm": _to_int(parsed.get("impedance_ohm")),
        "notes": str(parsed.get("notes") or "").strip()[:300],
    }


async def parse_body_comp_photo(image_base64: str, mime_type: str = "image/jpeg") -> Dict[str, Any]:
    """Extract structured BIA / InBody / ACCUNIQ / DEXA metrics from an uploaded image."""
    if not has_gemini_key():
        raise HTTPException(
            status_code=400,
            detail="Gemini API key is required to scan photos. Add one in Profile first.",
        )

    b64_payload = image_base64.strip()
    if "," in b64_payload and b64_payload.lower().startswith("data:"):
        b64_payload = b64_payload.split(",", 1)[1]

    try:
        raw_bytes = base64.b64decode(b64_payload, validate=True)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid base64 image payload") from exc

    if len(raw_bytes) > 8 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image exceeds 8MB limit")

    # Normalize EXIF orientation & compress to clean JPEG bytes
    allowed_formats = {"JPEG", "PNG", "WEBP", "HEIC", "HEIF"}
    Image.MAX_IMAGE_PIXELS = 25_000_000
    try:
        img = Image.open(io.BytesIO(raw_bytes))
        if (img.format or "").upper() not in allowed_formats:
            raise HTTPException(status_code=400, detail="Unsupported image format")
        img = ImageOps.exif_transpose(img).convert("RGB")
        img.thumbnail((1600, 1600))
        out = io.BytesIO()
        img.save(out, format="JPEG", quality=88)
        jpeg_bytes = out.getvalue()
    except HTTPException:
        raise
    except Exception as exc:
        print(f"Body scan image decode error: {exc}")
        raise HTTPException(status_code=400, detail="Could not read image file") from exc

    prompt = """You are reading a body-composition printout or DEXA/InBody/ACCUNIQ/Tanita scan report photo.
Note: The thermal slip or report may be rotated sideways (90 degrees). Read all labels and numbers carefully.
Return ONLY valid JSON matching this schema (use null if a field is missing/unreadable):
{
  "source": "Scanner brand e.g. ACCUNIQ, InBody, DEXA, Tanita, or BIA Scan",
  "measured_at": "ISO-8601 date YYYY-MM-DD if visible on slip, else null",
  "height_cm": <float or null>,
  "age": <int or null>,
  "sex": "male or female or null",
  "weight_kg": <float or null>,
  "smm_kg": <float (Skeletal Muscle Mass) or null>,
  "fat_mass_kg": <float or null>,
  "body_fat_pct": <float (PBF / Percentage of Body Fat) or null>,
  "bmi": <float or null>,
  "bmr_kcal": <int (Basal Metabolic Rate kcal) or null>,
  "waist_hip_ratio": <float or null>,
  "tbw_liters": <float (Total Body Water L) or null>,
  "ecw_liters": <float (Extracellular Water L) or null>,
  "icw_liters": <float (Intracellular Water L) or null>,
  "ecw_ratio": <float (ECW ratio) or null>,
  "target_weight_kg": <float or null>,
  "fat_control_kg": <float (signed e.g. -17.4) or null>,
  "muscle_control_kg": <float (signed e.g. +0.0) or null>,
  "segmental_muscle_kg": {
    "left_arm": <float or null>,
    "right_arm": <float or null>,
    "trunk": <float or null>,
    "left_leg": <float or null>,
    "right_leg": <float or null>
  },
  "body_type": "<string e.g. Obese, Muscular, Standard, or null>",
  "impedance_ohm": <int or null>,
  "notes": "<short summary of scan quality or any unclear fields>"
}"""

    try:
        client = get_gemini_client()

        def _call():
            return client.models.generate_content(
                model=GEMINI_MODEL,
                contents=[
                    prompt,
                    types.Part.from_bytes(data=jpeg_bytes, mime_type="image/jpeg"),
                ],
                config=build_json_config(
                    model_name=GEMINI_MODEL,
                    max_output_tokens=750,
                    temperature=0.1,
                ),
            )

        resp = await asyncio.to_thread(_call)
        parsed = json.loads(resp.text)
        if not isinstance(parsed, dict):
            raise ValueError("Non-object JSON response from Gemini")
        return sanitize_parsed_scan(parsed)
    except HTTPException:
        raise
    except Exception as exc:
        raise_if_personal_key_error(exc)
        raise HTTPException(
            status_code=422,
            detail=f"Failed to parse body composition report from image: {exc}",
        ) from exc


def sync_latest_scan_to_profile(supabase: Client, user_id: str) -> Optional[Dict[str, Any]]:
    """Sync the newest body_scans entry onto user_profiles snapshot columns."""
    latest_res = (
        supabase.table("body_scans")
        .select("*")
        .eq("user_id", user_id)
        .order("measured_at", desc=True)
        .order("created_at", desc=True)
        .limit(1)
        .execute()
    )
    now_iso = datetime.now(timezone.utc).isoformat()

    if latest_res.data:
        latest = latest_res.data[0]
        profile_updates: Dict[str, Any] = {
            "user_id": user_id,
            "scan_provider": latest.get("source") or "Manual",
            "latest_scan_at": latest.get("measured_at") or now_iso,
            "updated_at": now_iso,
        }
        for col in SYNCED_SCAN_FIELDS:
            val = latest.get(col)
            if val is not None:
                profile_updates[col] = val
    else:
        profile_updates = {
            "user_id": user_id,
            "scan_provider": None,
            "latest_scan_at": None,
            "updated_at": now_iso,
        }

    up_res = supabase.table("user_profiles").upsert(profile_updates, on_conflict="user_id").execute()
    return up_res.data[0] if up_res.data else None
