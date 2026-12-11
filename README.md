# Kinetic HUD — Adaptive Hypertrophy Engine

[![Live App](https://img.shields.io/badge/Live-kinetic--hud.vercel.app-4edea3?style=flat-square&logo=vercel&logoColor=0f131c)](https://kinetic-hud.vercel.app)
[![Next.js](https://img.shields.io/badge/Next.js-16.5.1-0f131c?style=flat-square&logo=nextdotjs)](https://nextjs.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-v5.0.0-10b981?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Modal](https://img.shields.io/badge/Serverless-Modal-ffb95f?style=flat-square)](https://modal.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Auth%20%2B%20RLS-3ecf8e?style=flat-square&logo=supabase)](https://supabase.com/)

**Kinetic HUD** is a multi-tenant adaptive hypertrophy coaching platform, custom workout plan translator, and real-time training cockpit built around evidence-based biomechanics (lengthened stretch bias, stability-tiered movement selection, strict split hygiene, and Double Progression telemetry).

---

## Core Capabilities

### 1. Personalized Gemini Hypertrophy Coach (`POST /api/routine/generate`)
- **Full Athlete Context Packet:** Combines profile biometrics, coaching notes, available gym inventory, the last 7 sessions with Double Progression hints & muscle recovery windows, and the last 5 BIA/DEXA body-composition scans.
- **Dynamic Time & Energy Volume Scaling:** Scales sessions across `<= 35m` (`3–4` exercises, 2 sets), `40–50m` (`4–5` exercises), `55–70m` (`5–6` exercises), and `>= 75m` (`7` exercises), adjusting working sets for readiness (`1–5` energy scale).
- **Natural-Language Soreness Auto-Regulation:** Parses free-form soreness descriptions into joint-stress exclusion tags (`axial_spine`, `anterior_delt_shear`, `patellar_tendon`, `knee_shear`, `elbow_flexor`, `biceps_tendon`, `groin`) with deterministic database fallback if Gemini is unavailable.
- **6-Day Split Rotation:** Tracks `PULL_A → PUSH_A → LEGS_A → PULL_B → PUSH_B → LEGS_B`.

### 2. Concurrent "Match-or-Create" Visual Translator (`POST /api/routine/translate` & `/match`)
Paste any free-form workout plan and resolve exercises concurrently via `asyncio.gather` through a 3-tier pipeline:
1. **Alias Cache Hit:** Exact match against canonical movements and `exercise_aliases`.
2. **Confidence-Gated Semantic Match (`>= 0.8`):** Gemini evaluates biomechanical equivalence and compatible equipment before aliasing.
3. **AI Synthesis + Gemini Vision GIF Scoring:** Synthesizes canonical metadata, ranks top-4 matches from a **1,324-entry ExerciseDB CDN catalog** (`backend/data/exercise_assets.json`), extracts frame-0 JPEG previews via Pillow, and scores visual accuracy with **Gemini Vision**. Unseen movements are persisted immediately with `verification_status = 'auto_unverified'` and queued for human verification.

### 3. Live Workout Cockpit & Persistent Session Continuity (`/workout`)
- **Stage 1 (Staging Overview):** Displays `coach_rationale`, `adjustment_summary`, stability/bias badges, movement reordering, live exercise swapping, looping movement visuals (with anatomical silhouette fallback), and one-tap **Report Wrong GIF** flagging.
- **Stage 2 (Active Set HUD):** Locks out bottom navigation to prevent mid-set mis-taps, enforces client + server deduplication against duplicate final-set logging, and maintains a timestamp-backed rest timer across reloads/tab switches via user-scoped `localStorage` and a floating `ActiveWorkoutBar` (`Resume →` / `Discard`).

### 4. Double Progression & Recovery Engine (`POST /api/routine/log` & `/recalculate`)
- **Overload Verdicts:** Approves `+2.5 kg` (compound) or `+1.25 kg` (isolation) when all working sets hit `reps >= 10` at `RPE <= 8.5`.
- **Plateau Detection:** Flags `ROTATE VARIATION` when `>= 4` prior sets stall at identical load with `RPE >= 9.0`.
- **Supercompensation Windows:** Tracks muscle-group readiness (`24h` Abs, `36h` Traps/Delts/Arms/Calves, `48h` Chest/Back/Adductors, `72h` Quads/Hamstrings/Glutes, `24–36h` CNS).

### 5. Hybrid BYOK Key Vault & BIA Photo Scanner (`/profile`)
- **Encrypted Personal Gemini Key Vault:** Athletes can connect their own Gemini API key (`PUT /api/profile/gemini-key`), validated live, Fernet-encrypted via `KEY_ENCRYPTION_SECRET`, stored in a `service_role`-only table (`user_api_keys`), and bound per request using a reset-guarded Python `ContextVar` (reverting cleanly to the shared server key when unset).
- **BIA / InBody / ACCUNIQ / DEXA Photo Scanner:** Normalizes EXIF rotation and parses body-composition printouts via Gemini Vision (`POST /api/profile/scan-body-comp`), tracking `body_scans` history in an interactive multi-series SVG trend chart and syncing the newest snapshot to `user_profiles`.

### 6. Gym Gear Disambiguation, Logbook CRUD & Reviewer Portal
- **Gear Inventory (`/equipment`):** Categorized gear (`free_weights`, `cables`, `machines`, `accessories`), gym presets, and Gemini Flash visual machine disambiguation (`POST /api/equipment/search-disambiguate`).
- **Training Logbook (`/summary`):** Context-aware post-workout recap (`/summary?completed=1`) and chronological session history with full CRUD (edit sets, append retrospective exercises, delete sessions/sets, recalculate progression).
- **Human Visual Reviewer Portal (`/admin/verify`):** Protected by JWT verification, `require_reviewer` RBAC, and DB-level `prevent_role_self_escalation()` triggers to approve GIFs, search the asset catalog, or merge AI-created duplicates cleanly.

---

## System Architecture

```text
Next.js 16.5.1 App Router (Vercel PWA)
  ├── Supabase Auth Session + User-Scoped localStorage (activeWorkout, equipment cache)
  └── Catch-All Proxy: frontend/app/api/[...path]/route.ts (forwards JWT + raw ArrayBuffer)
        │
        ▼
FastAPI v5.0.0 on Modal (backend/app.py -> kinetic-hud-api)
  ├── auth.py        Supabase JWT check + role resolution + ContextVar BYOK key binding
  ├── routers/       profile, routine, equipment, sessions, admin
  └── services/      coach_ai, plan_translator, visual_matcher, progression, body_scan, crypto
        │
        ├──► Google Gemini API (Coach, Plan Parser, Semantic Mediator, Vision GIF & BIA Scanner)
        └──► Supabase PostgreSQL + RLS + SECURITY DEFINER / Anti-Escalation Triggers
```

---

## Repository Structure

```text
.
├── .github/workflows/ci.yml            # Frontend build/lint + path-filtered Modal backend deploy
├── DESIGN.md                           # Kinetic HUD design tokens & typography scale
├── WORKOUT_APP_PRD.md                  # Full v5.0 product & engineering specification
├── package.json                        # Root npm workspace ("frontend")
├── vercel.json                         # Canonical Vercel build & install configuration
├── supabase/migrations/
│   ├── 20261209_master_overhaul.sql    # Profiles, verification columns, triggers & RLS
│   ├── 20261209_rls_hardening.sql      # Legacy policy cleanup & anti-role-escalation hardening
│   └── 20261210_byok_and_body_comp.sql # Encrypted BYOK vault (user_api_keys) & body_scans
├── backend/
│   ├── app.py                          # FastAPI app + CORS + ContextVar reset middleware + Modal ASGI
│   ├── auth.py                         # Supabase JWT verification, RBAC & personal Gemini key binding
│   ├── config.py                       # Env validation, ContextVar key precedence, Supabase/Gemini clients
│   ├── routers/                        # profile.py, routine.py, equipment.py, sessions.py, admin.py
│   ├── schemas/                        # Pydantic request/response contracts
│   ├── services/                       # coach_ai, plan_translator, visual_matcher, progression, body_scan, crypto
│   ├── data/exercise_assets.json       # 1,324 grounded ExerciseDB GIF records
│   └── tests/test_smoke.py             # Modular backend unit & smoke tests
└── frontend/
    ├── app/                            # readiness, workout, summary, equipment, profile, login, admin/verify
    ├── app/api/[...path]/route.ts      # Binary-safe catch-all proxy to Modal backend
    ├── components/                     # layout/, workout/, equipment/, summary/, profile/
    ├── lib/                            # api.ts, auth.tsx, supabase.ts, activeWorkout.ts
    └── types/workout.ts                # Shared TypeScript interfaces
```

---

## Local Development & Setup

### 1. Database Migrations (Supabase)
Apply the SQL migrations in chronological order inside your Supabase SQL Editor (or via Supabase CLI / MCP):
1. `supabase/migrations/20261209_master_overhaul.sql`
2. `supabase/migrations/20261209_rls_hardening.sql`
3. `supabase/migrations/20261210_byok_and_body_comp.sql`

### 2. Backend (FastAPI + Modal)
```bash
cd backend
pip install -r requirements.txt
cp .env.example .env
```

Configure `backend/.env` (and your Modal secret `kinetic-hud-secrets`):
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `GEMINI_API_KEY`
- `GEMINI_MODEL` (e.g., `gemini-3.5-flash-lite`)
- `KEY_ENCRYPTION_SECRET` (Fernet key for BYOK vault encryption)

Run locally or execute smoke tests:
```bash
# Run backend test suite from repo root
python backend/tests/test_smoke.py

# Start local API server from backend/
uvicorn app:web_app --host 0.0.0.0 --port 8000 --reload
```

### 3. Frontend (Next.js)
```bash
# From repo root (installs workspace + optional lightningcss binaries)
npm install --include=optional
cp frontend/.env.example frontend/.env.local
```

Configure `frontend/.env.local`:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `MODAL_API_URL` (e.g., `http://localhost:8000` locally or your Modal endpoint URL)

Run checks or dev server:
```bash
npm run dev
npm --workspace=frontend run typecheck
npm --workspace=frontend run lint
npm --workspace=frontend run build
```

---

## CI/CD Pipeline

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) automates verification and deployment on pushes/PRs to `main` and supports manual `workflow_dispatch` (`all` | `backend` | `frontend`):
- **Frontend (`frontend-build`):** Runs `npm run typecheck`, `npm run lint`, and `npm run build` (plus optional `VERCEL_DEPLOY_HOOK_URL` trigger on manual dispatch; pushes to `main` auto-deploy via Vercel Git integration).
- **Backend (`backend-test-and-deploy`):** Runs `python backend/tests/test_smoke.py` and deploys `python -m modal deploy backend/app.py` whenever `backend/` changes on `main` or manual dispatch targets `backend`/`all`.
