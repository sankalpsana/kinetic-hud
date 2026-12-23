"""Custom 3D exercise GIF generation, two-frame Pillow stitching, and Supabase Storage upload pipeline."""

import asyncio
import base64
import io
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from google.genai import types
from PIL import Image, ImageChops, ImageStat
from supabase import Client

from config import GEMINI_IMAGE_MODEL, get_gemini_client, get_gemini_key, has_gemini_key

EXERCISE_MEDIA_BUCKET = "exercise-media"
TARGET_GIF_SIZE: Tuple[int, int] = (960, 540)
_PENDING_VISUAL_TASKS: set[asyncio.Task[Any]] = set()

_REAR_VIEW_MUSCLES = {
    "lats",
    "upper back",
    "traps",
    "rear delts",
    "triceps",
    "hamstrings",
    "glutes",
    "calves",
}


SPLIT_PROMPT_RULES: Dict[str, Dict[str, Any]] = {
    "PUSH": {
        "summary": "Chest, Upper Chest, Shoulders use 3/4 FRONT-SIDE; Triceps use 3/4 REAR-SIDE.",
        "example": {
            "canonical_name": "30° Incline Dumbbell Press",
            "primary_muscle": "Upper Chest",
            "movement_pattern": "Incline Press",
            "equipment_tag": "dumbbell",
            "primary_split": "PUSH",
            "biomechanical_cue": "Tuck elbows ~45°, lower dumbbells to upper chest with a 1-second stretch pause, press slightly inward.",
        },
    },
    "PULL": {
        "summary": "Lats, Upper Back, Traps, Rear Delts use 3/4 REAR-SIDE; Biceps use 3/4 FRONT-SIDE.",
        "example": {
            "canonical_name": "45° Chest-Supported T-Bar Row",
            "primary_muscle": "Upper Back",
            "movement_pattern": "Horizontal Row",
            "equipment_tag": "machine",
            "primary_split": "PULL",
            "biomechanical_cue": "Flare elbows 60–70°, drive shoulder blades together at the top, and allow full scapular protraction at the bottom.",
        },
    },
    "LEGS": {
        "summary": "Quads & Adductors use 3/4 FRONT-SIDE; Hamstrings, Glutes & Calves use 3/4 REAR-SIDE.",
        "example": {
            "canonical_name": "Seated Leg Curl",
            "primary_muscle": "Hamstrings",
            "movement_pattern": "Knee Flexion",
            "equipment_tag": "leg_extension_curl",
            "primary_split": "LEGS",
            "biomechanical_cue": "Lock lap pad down firmly, keep ankle roller behind ankles, squeeze knees down under hips and control 3s return.",
        },
    },
}


def resolve_camera_angle(exercise: Dict[str, Any], camera_override: str = "auto") -> str:
    """Resolve locked-off camera orientation ('auto' | 'front' | 'rear')."""
    override = (camera_override or "auto").strip().lower()
    if override == "rear":
        return "fixed locked-off 3/4 REAR-SIDE view"
    if override == "front":
        return "fixed locked-off 3/4 FRONT-SIDE view"
    name = str(exercise.get("canonical_name") or "").lower()
    muscle = str(exercise.get("primary_muscle") or "").lower()
    is_rear = muscle in _REAR_VIEW_MUSCLES or any(
        k in name for k in ("row", "pulldown", "face pull", "rdl", "romanian deadlift", "calf", "tricep")
    )
    return "fixed locked-off 3/4 REAR-SIDE view" if is_rear else "fixed locked-off 3/4 FRONT-SIDE view"


def build_exercise_frame_prompts(
    exercise: Dict[str, Any],
    reviewer_notes: str = "",
    camera_override: str = "auto",
) -> Tuple[str, str]:
    """Build locked-off 16:9 2-step prompts tailored to muscle group, equipment, and cue."""
    name = str(exercise.get("canonical_name") or "Exercise").strip()
    muscle = str(exercise.get("primary_muscle") or "Target Muscle").strip()
    pattern = str(exercise.get("movement_pattern") or "").strip()
    equipment = str(exercise.get("equipment_tag") or "machine").replace("_", " ").strip()
    cue = str(exercise.get("biomechanical_cue") or "").strip()

    camera_angle = resolve_camera_angle(exercise, camera_override=camera_override)
    cue_clause = f" Form cue context: {cue}" if cue else ""
    extra_clause = f" Additional reviewer guidance: {reviewer_notes.strip()}" if reviewer_notes.strip() else ""

    frame_1_prompt = f"""Generate a single centered 16:9 dark-mode 3D fitness biomechanics illustration for "{name}" (START position).

- Background: solid uniform deep matte charcoal (#0e1116) with subtle studio floor shadow, NO text, NO arrows, NO watermarks, NO split-screen.
- Camera & framing: {camera_angle} centered in the frame, leaving ~15% empty dark space at the bottom.
- Subject & equipment: sleek matte dark-slate 3D anatomical athlete figure wearing minimalist charcoal compression shorts performing "{name}" ({pattern or 'resistance movement'}) using {equipment}.{cue_clause}
- Pose (START): full lengthened/starting joint position under light initial tension; weight stack (if cable/machine) resting at bottom.
- Muscle highlight: ONLY the {muscle} glow softly in semi-translucent emerald green (#10b981); all other muscles remain matte dark slate gray.{extra_clause}"""

    frame_2_prompt = f"""Edit the attached reference image to create Frame 2 (PEAK / end-range position) for "{name}" while keeping the camera angle, deep matte charcoal (#0e1116) background, studio lighting, {equipment} frame/bench, and non-working body posture 100% IDENTICAL.

Change ONLY the working limbs, moving handles/bar/sled/weight stack position, and target muscle intensity:
- Move cleanly into the full peak contraction (or deep bottom stretch for squats/presses/hinges) of "{name}".{cue_clause}
- If using a cable or selectorized weight stack, raise the weight plates cleanly up the column.
- Make ONLY the {muscle} glow brightly in emerald green (#10b981) at peak target stimulus; keep all other muscles neutral matte dark slate gray.{extra_clause}
- Zero text, zero arrows, zero watermarks."""

    return frame_1_prompt, frame_2_prompt


def _extract_image_bytes(resp: Any) -> Optional[bytes]:
    """Extract raw image bytes from google-genai generate_content or generate_images response."""
    parts: List[Any] = []
    if getattr(resp, "parts", None):
        parts = list(resp.parts)
    elif getattr(resp, "candidates", None):
        for cand in resp.candidates:
            content = getattr(cand, "content", None)
            if content and getattr(content, "parts", None):
                parts.extend(content.parts)

    for part in parts:
        inline = getattr(part, "inline_data", None)
        if inline is not None:
            data = getattr(inline, "data", None)
            if isinstance(data, (bytes, bytearray)) and len(data) > 0:
                return bytes(data)
            if isinstance(data, str) and data:
                return base64.b64decode(data)

    gen_images = getattr(resp, "generated_images", None) or []
    for item in gen_images:
        img_obj = getattr(item, "image", None)
        raw = getattr(img_obj, "image_bytes", None) if img_obj is not None else None
        if isinstance(raw, (bytes, bytearray)) and len(raw) > 0:
            return bytes(raw)
    return None


def generate_two_frames_with_gemini(
    exercise: Dict[str, Any],
    reviewer_notes: str = "",
    api_key: Optional[str] = None,
) -> Tuple[bytes, bytes]:
    """Generate Frame 1 and pixel-locked Frame 2 image bytes using GEMINI_IMAGE_MODEL."""
    client = get_gemini_client(api_key=api_key)
    p1, p2 = build_exercise_frame_prompts(exercise, reviewer_notes=reviewer_notes)

    config_16_9 = types.GenerateContentConfig(
        response_modalities=["IMAGE"],
        image_config=types.ImageConfig(aspect_ratio="16:9"),
    )

    resp1 = client.models.generate_content(
        model=GEMINI_IMAGE_MODEL,
        contents=p1,
        config=config_16_9,
    )
    frame1_bytes = _extract_image_bytes(resp1)
    if not frame1_bytes:
        raise RuntimeError(f"Model {GEMINI_IMAGE_MODEL} returned no image bytes for Frame 1")

    frame1_pil = Image.open(io.BytesIO(frame1_bytes)).convert("RGB")
    resp2 = client.models.generate_content(
        model=GEMINI_IMAGE_MODEL,
        contents=[p2, frame1_pil],
        config=config_16_9,
    )
    frame2_bytes = _extract_image_bytes(resp2)
    if not frame2_bytes:
        raise RuntimeError(f"Model {GEMINI_IMAGE_MODEL} returned no image bytes for Frame 2")

    return frame1_bytes, frame2_bytes


def stitch_two_frames_to_gif(
    frame1_bytes: bytes,
    frame2_bytes: bytes,
    size: Tuple[int, int] = TARGET_GIF_SIZE,
) -> Tuple[bytes, bytes, float]:
    """Resize 2 still images to 960x540, compute border alignment MSE, and stitch a looping GIF + poster JPG."""
    im1 = Image.open(io.BytesIO(frame1_bytes)).convert("RGB")
    im2 = Image.open(io.BytesIO(frame2_bytes)).convert("RGB")
    if im1.size != im2.size:
        im2 = im2.resize(im1.size, Image.Resampling.LANCZOS)

    a1 = im1.crop((0, 0, im1.width, max(1, int(im1.height * 0.12))))
    a2 = im2.crop((0, 0, im2.width, max(1, int(im2.height * 0.12))))
    diff_rms = ImageStat.Stat(ImageChops.difference(a1, a2)).rms
    top_bg_mse = float(sum(r * r for r in diff_rms) / max(1, len(diff_rms)))

    r1 = im1.resize(size, Image.Resampling.LANCZOS)
    r2 = im2.resize(size, Image.Resampling.LANCZOS)
    p1 = r1.quantize(colors=256, method=Image.Quantize.MEDIANCUT)
    p2 = r2.quantize(colors=256, method=Image.Quantize.MEDIANCUT)

    gif_buf = io.BytesIO()
    p1.save(
        gif_buf,
        format="GIF",
        save_all=True,
        append_images=[p2],
        duration=[900, 1000],
        loop=0,
        optimize=True,
    )

    poster_buf = io.BytesIO()
    r2.save(poster_buf, format="JPEG", quality=88, optimize=True)

    return gif_buf.getvalue(), poster_buf.getvalue(), round(top_bg_mse, 2)


def extract_gif_poster(gif_bytes: bytes, size: Tuple[int, int] = TARGET_GIF_SIZE) -> bytes:
    """Validate an uploaded GIF/image and extract its peak frame as a crisp JPEG poster."""
    img = Image.open(io.BytesIO(gif_bytes))
    n_frames = getattr(img, "n_frames", 1)
    if n_frames > 1:
        img.seek(n_frames - 1)
    rgb = img.convert("RGB").resize(size, Image.Resampling.LANCZOS)
    out = io.BytesIO()
    rgb.save(out, format="JPEG", quality=88, optimize=True)
    return out.getvalue()


def upload_exercise_visual_to_supabase(
    supabase: Client,
    exercise_id: str,
    gif_bytes: bytes,
    poster_bytes: bytes,
) -> Tuple[str, str]:
    """Upload demo.gif and poster.jpg to public Supabase Storage and return cache-busted CDN URLs."""
    bucket = supabase.storage.from_(EXERCISE_MEDIA_BUCKET)
    gif_path = f"{exercise_id}/demo.gif"
    poster_path = f"{exercise_id}/poster.jpg"

    bucket.upload(
        path=gif_path,
        file=gif_bytes,
        file_options={"content-type": "image/gif", "upsert": "true", "cache-control": "31536000"},
    )
    bucket.upload(
        path=poster_path,
        file=poster_bytes,
        file_options={"content-type": "image/jpeg", "upsert": "true", "cache-control": "31536000"},
    )

    version = int(time.time())
    gif_url = f"{bucket.get_public_url(gif_path)}?v={version}"
    poster_url = f"{bucket.get_public_url(poster_path)}?v={version}"
    return gif_url, poster_url


def generate_and_store_exercise_visual(
    supabase: Client,
    exercise: Dict[str, Any],
    reviewer_notes: str = "",
    force: bool = False,
    api_key: Optional[str] = None,
) -> Dict[str, Any]:
    """Synchronously generate 2 frames -> stitch GIF -> upload to Supabase Storage -> update exercise row."""
    ex_id = str(exercise.get("id") or "").strip()
    if not ex_id:
        raise ValueError("Exercise id is required for visual generation")

    existing_url = str(exercise.get("gif_url") or "")
    if not force and f"/{EXERCISE_MEDIA_BUCKET}/{ex_id}/" in existing_url:
        return {"skipped": True, "reason": "already_in_storage", "exercise": exercise}

    f1_bytes, f2_bytes = generate_two_frames_with_gemini(
        exercise=exercise,
        reviewer_notes=reviewer_notes,
        api_key=api_key,
    )
    gif_bytes, poster_bytes, top_bg_mse = stitch_two_frames_to_gif(f1_bytes, f2_bytes)
    gif_url, poster_url = upload_exercise_visual_to_supabase(supabase, ex_id, gif_bytes, poster_bytes)

    existing_cands = list(exercise.get("candidate_gifs") or [])
    pipeline_cand = {
        "asset_id": f"ai-3d-{ex_id[:8]}",
        "name": f"{exercise.get('canonical_name', 'Exercise')} (3D AI GIF)",
        "gif_url": gif_url,
        "vision_score": 1.0,
        "vision_reason": f"Generated with {GEMINI_IMAGE_MODEL} (border MSE {top_bg_mse})",
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }
    merged_cands = [pipeline_cand] + [c for c in existing_cands if c.get("asset_id") != pipeline_cand["asset_id"]]

    updates = {
        "gif_url": gif_url,
        "video_url": gif_url,
        "poster_image_url": poster_url,
        "candidate_gifs": merged_cands[:6],
    }
    res = supabase.table("exercises").update(updates).eq("id", ex_id).execute()
    updated_row = res.data[0] if res and res.data else {**exercise, **updates}
    return {
        "skipped": False,
        "gif_url": gif_url,
        "poster_image_url": poster_url,
        "top_bg_mse": top_bg_mse,
        "gif_size_kb": round(len(gif_bytes) / 1024, 1),
        "exercise": updated_row,
    }


def _safe_background_generate(
    supabase: Client,
    exercise: Dict[str, Any],
    api_key: Optional[str] = None,
) -> None:
    """Best-effort background visual generator that never raises on 429/503 quota errors."""
    ex_id = str(exercise.get("id") or "")
    name = str(exercise.get("canonical_name") or "")
    try:
        result = generate_and_store_exercise_visual(
            supabase=supabase,
            exercise=exercise,
            force=False,
            api_key=api_key,
        )
        print(f"Background 3D GIF ready for '{name}' ({ex_id}): {result.get('gif_url')}")
    except Exception as exc:
        print(f"Background 3D GIF skipped/deferred for '{name}' ({ex_id}): {exc}")


def schedule_background_visual_generation(
    supabase: Client,
    exercise: Dict[str, Any],
) -> None:
    """Capture current Gemini key synchronously and schedule async background 3D GIF generation."""
    if not exercise.get("id") or not has_gemini_key():
        return
    captured_key = get_gemini_key()

    async def _runner():
        await asyncio.to_thread(_safe_background_generate, supabase, dict(exercise), captured_key)

    try:
        loop = asyncio.get_running_loop()
        task = loop.create_task(_runner())
        _PENDING_VISUAL_TASKS.add(task)
        task.add_done_callback(_PENDING_VISUAL_TASKS.discard)
    except RuntimeError:
        _safe_background_generate(supabase, dict(exercise), captured_key)
