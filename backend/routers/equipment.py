"""User equipment inventory and Gemini Flash visual machine disambiguation."""

import json
from fastapi import APIRouter, Depends, HTTPException

from auth import AuthenticatedUser, get_current_ai_user, get_current_user
from config import GEMINI_MODEL, get_gemini_client, get_supabase, has_gemini_key, raise_if_personal_key_error
from schemas.equipment import (
    EquipmentDisambiguateCandidate,
    EquipmentDisambiguateRequest,
    EquipmentDisambiguateResponse,
    EquipmentSaveRequest,
    EquipmentToggleRequest,
)
from services.visual_matcher import search_asset_catalog

router = APIRouter(prefix="/api/equipment", tags=["equipment"])

DEFAULT_EQUIPMENT_WITH_MEDIA = [
    {"equipment_tag": "barbell", "category": "free_weights", "display_name": "Barbell & Plates", "is_available": True, "fallback_recommendation": "Dumbbells / Smith Machine", "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0085.gif"},
    {"equipment_tag": "dumbbells", "category": "free_weights", "display_name": "Dumbbells", "is_available": True, "fallback_recommendation": "Cable Machine / Kettlebells", "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0313.gif"},
    {"equipment_tag": "squat_rack", "category": "free_weights", "display_name": "Squat Rack", "is_available": True, "fallback_recommendation": "Hack Squat / Leg Press", "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0085.gif"},
    {"equipment_tag": "adjustable_bench", "category": "free_weights", "display_name": "Bench (Flat / Incline)", "is_available": True, "fallback_recommendation": "Floor Press / Stability Ball", "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0314.gif"},
    {"equipment_tag": "preacher_bench", "category": "free_weights", "display_name": "Preacher Curl Bench", "is_available": False, "fallback_recommendation": "Incline DB Curl / Cable Spider Curl", "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0195.gif"},
    {"equipment_tag": "cable_crossover", "category": "cables", "display_name": "Cable Crossover Station", "is_available": True, "fallback_recommendation": "Resistance Bands / Dumbbell Flyes", "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0178.gif"},
    {"equipment_tag": "lat_pulldown", "category": "machines", "display_name": "Lat Pulldown Station", "is_available": True, "fallback_recommendation": "Pull-Up Bar / Inverted Row", "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/2330.gif"},
    {"equipment_tag": "cable_row", "category": "machines", "display_name": "Seated Cable Row", "is_available": True, "fallback_recommendation": "Dumbbell Row / Chest-Supported T-Bar", "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0214.gif"},
    {"equipment_tag": "hack_squat", "category": "machines", "display_name": "Hack Squat Machine", "is_available": False, "fallback_recommendation": "45° Leg Press / Belt Squat", "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0743.gif"},
    {"equipment_tag": "leg_press", "category": "machines", "display_name": "45° Leg Press", "is_available": True, "fallback_recommendation": "Bulgarian Split Squat / Goblet Squat", "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0739.gif"},
    {"equipment_tag": "leg_extension_curl", "category": "machines", "display_name": "Leg Curl & Extension", "is_available": True, "fallback_recommendation": "DB Romanian Deadlift / Nordic Curl", "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0585.gif"},
    {"equipment_tag": "machine", "category": "machines", "display_name": "Selectorized / Pin-Loaded Machines", "is_available": True, "fallback_recommendation": "Dumbbells / Cable Machine", "image_url": "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0577.gif"},
]


@router.get("")
def get_equipment(user: AuthenticatedUser = Depends(get_current_user)):
    """Fetch authenticated user's equipment inventory; auto-seeds defaults on first visit."""
    supabase = get_supabase()
    res = (
        supabase.table("user_equipment")
        .select("*")
        .eq("user_id", user.user_id)
        .order("category")
        .order("display_name")
        .execute()
    )
    items = res.data or []
    if not items:
        seeded = [{**row, "user_id": user.user_id} for row in DEFAULT_EQUIPMENT_WITH_MEDIA]
        supabase.table("user_equipment").upsert(seeded, on_conflict="user_id,equipment_tag").execute()
        items = seeded

    available = [i for i in items if i.get("is_available", True)]
    return {
        "user_id": user.user_id,
        "available_count": len(available),
        "excluded_count": len(items) - len(available),
        "equipment": items,
    }


@router.post("")
def save_equipment(
    req: EquipmentSaveRequest,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Upsert single equipment item or batch preset list strictly scoped to user_id."""
    supabase = get_supabase()
    if req.items:
        rows = [
            {
                "user_id": user.user_id,
                "equipment_tag": it.equipment_tag,
                "category": it.category or "machines",
                "display_name": it.display_name or it.equipment_tag.replace("_", " ").title(),
                "image_url": it.image_url,
                "is_available": it.is_available,
                "fallback_recommendation": it.fallback_recommendation or "Alternative Free Weight / Cable equivalent",
                "resistance_curve": it.resistance_curve,
                "common_gym_brands": it.common_gym_brands,
            }
            for it in req.items
        ]
        supabase.table("user_equipment").upsert(rows, on_conflict="user_id,equipment_tag").execute()
        return {"success": True, "count": len(rows)}

    if not req.equipment_tag:
        raise HTTPException(status_code=400, detail="equipment_tag is required")

    row = {
        "user_id": user.user_id,
        "equipment_tag": req.equipment_tag,
        "category": req.category or "machines",
        "display_name": req.display_name or req.equipment_tag.replace("_", " ").title(),
        "image_url": req.image_url,
        "is_available": req.is_available,
        "fallback_recommendation": req.fallback_recommendation or "Alternative Free Weight / Cable equivalent",
        "resistance_curve": req.resistance_curve,
        "common_gym_brands": req.common_gym_brands,
    }
    supabase.table("user_equipment").upsert(row, on_conflict="user_id,equipment_tag").execute()
    return {"success": True, "item": row}


@router.post("/toggle")
def toggle_equipment(
    payload: EquipmentToggleRequest,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Toggle equipment availability for the authenticated user."""
    supabase = get_supabase()
    supabase.table("user_equipment").update({"is_available": payload.is_available}).eq(
        "user_id", user.user_id
    ).eq("equipment_tag", payload.equipment_tag).execute()
    return {"success": True, "tag": payload.equipment_tag, "is_available": payload.is_available}


@router.post("/search-disambiguate", response_model=EquipmentDisambiguateResponse)
def disambiguate_equipment(
    req: EquipmentDisambiguateRequest,
    user: AuthenticatedUser = Depends(get_current_ai_user),
):
    """Use Gemini Flash + grounded exercise_assets.json catalog to return 2-4 visual machine variants."""
    clean_query = req.query.strip()
    if not clean_query:
        raise HTTPException(status_code=400, detail="Search query is required")

    catalog_hits = search_asset_catalog(query=clean_query, equipment="machine", limit=8)
    allowed_gifs = [
        {"name": h["name"], "equipment": h["equipment"], "gif_url": h["gif_url"]}
        for h in catalog_hits
    ]
    default_gif = catalog_hits[0]["gif_url"] if catalog_hits else "https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0577.gif"

    if has_gemini_key():
        prompt = f"""You are a gym biomechanics equipment mediator.
An athlete is configuring their gym inventory and searched for: "{clean_query}".

Grounded visual assets matching this search:
{json.dumps(allowed_gifs, indent=2)}

Identify 2 to 4 distinct, real gym machine or equipment variants matching "{clean_query}".
Choose image_url ONLY from the grounded list above (or default to "{default_gif}").
Return a valid JSON array:
[
  {{
    "id": "machine_slug_name",
    "display_name": "Full Descriptive Name (e.g. Incline Plate-Loaded Chest Press (Converging))",
    "category": "machines",
    "image_url": "{default_gif}",
    "resistance_curve": "Biomechanical tension curve across range of motion",
    "common_gym_brands": "Hammer Strength / Matrix / Life Fitness / Cybex",
    "fallback_recommendation": "Alternative free weight or cable movement if unavailable"
  }}
]"""
        try:
            client = get_gemini_client()
            resp = client.models.generate_content(
                model=GEMINI_MODEL,
                contents=prompt,
                config={"response_mime_type": "application/json"},
            )
            parsed = json.loads(resp.text)
            if isinstance(parsed, list) and parsed:
                candidates = [
                    EquipmentDisambiguateCandidate(
                        id=str(c.get("id", clean_query)).lower().replace(" ", "_"),
                        display_name=str(c.get("display_name", clean_query)),
                        category=str(c.get("category") if c.get("category") in {"free_weights", "cables", "machines", "accessories"} else "machines"),
                        image_url=str(c.get("image_url") or default_gif),
                        resistance_curve=str(c.get("resistance_curve") or "Peak tension in lengthened range"),
                        common_gym_brands=str(c.get("common_gym_brands") or "Hammer Strength / Life Fitness"),
                        fallback_recommendation=str(c.get("fallback_recommendation") or "Free Weight / Cable Equivalent"),
                    )
                    for c in parsed[:4]
                ]
                return EquipmentDisambiguateResponse(
                    query=clean_query,
                    source="gemini_flash",
                    candidates=candidates,
                )
        except Exception as exc:
            raise_if_personal_key_error(exc)
            print(f"Gemini disambiguation fallback: {exc}")

    fallback_candidates = [
        EquipmentDisambiguateCandidate(
            id=f"{clean_query.lower().replace(' ', '_')}_{idx + 1}",
            display_name=hit["name"].title(),
            category="machines",
            image_url=hit["gif_url"],
            resistance_curve=f"Guided resistance targeting {hit.get('target_muscle', 'prime movers')}",
            common_gym_brands="Hammer Strength / Cybex / Life Fitness",
            fallback_recommendation="Dumbbell / Cable Equivalent",
        )
        for idx, hit in enumerate(catalog_hits[:3])
    ]
    if not fallback_candidates:
        fallback_candidates = [
            EquipmentDisambiguateCandidate(
                id=clean_query.lower().replace(" ", "_"),
                display_name=f"{clean_query.title()} Machine",
                category="machines",
                image_url=default_gif,
                resistance_curve="Cam-guided progressive resistance curve",
                common_gym_brands="Life Fitness / Matrix / Hammer Strength",
                fallback_recommendation="Free Weight / Cable Equivalent",
            )
        ]

    return EquipmentDisambiguateResponse(
        query=clean_query,
        source="curated_catalog",
        candidates=fallback_candidates,
    )
