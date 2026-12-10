# Adaptive Hypertrophy & Auto-Regulation Workout App — Master PRD

**Version:** 5.0 (Kinetic HUD Overhaul & Personalized Gemini Coach)  
**Target Stack:** Next.js 16 (Vercel) + Thin API Proxy -> FastAPI v5.0.0 on Modal -> Supabase (Auth + PostgreSQL/RLS) + Google Gemini (`gemini-3.5-flash-lite`)  
**UI Concept:** "Kinetic HUD" — Industrial Telemetry Dark-Mode Cockpit  

---

## 1. Executive Summary & Core Philosophy
This application is a context-aware hypertrophy coach, custom-plan visual translator, and progressive-overload training cockpit built around evidence-based biomechanics (lengthened stretch bias, S/A-tier movement stability, strict split hygiene, and zero junk volume).

It integrates end-to-end personalization across database, backend, and UI:
1. **Authenticated Athlete Context:** Every routine, equipment setup, profile note, and set log is scoped per authenticated user via Supabase JWT verification and PostgreSQL Row-Level Security (RLS).
2. **Dynamic Readiness & Coach AI (`POST /api/routine/generate`):** Combines athlete biometrics/extra notes (`user_profiles`), active gym inventory (`user_equipment`), last 7 logged sessions + Double Progression verdicts (`workout_sessions`/`set_logs`), daily energy score, time budget, and free-form natural-language soreness text.
3. **Custom Plan Translator & Match-or-Create (`POST /api/routine/translate` & `POST /api/routine/match`):** Athletes can paste any free-form workout plan and resolve exercises concurrently through a 3-tier **Match-or-Create** pipeline (Alias Cache -> `>= 0.8` Semantic Match -> Gemini Metadata Synthesis + Grounded Asset Lookup + Gemini Vision GIF Frame Scoring).
4. **Persistent Mid-Workout Cockpit & Logbook CRUD:** Active sessions persist cleanly per user in `localStorage` with a floating `ActiveWorkoutBar` resume banner across tabs, live rest countdown timers, visual form modals, GIF error reporting, full retrospective session/set editing, and a protected `/admin/verify` reviewer portal.

---

## 2. Visual Design System & Color Tokens ("Kinetic HUD")

### 2.1 Color Palette (`frontend/app/globals.css`)
- **Canvas Background (`--surface`):** `#0f131c` (deep slate cockpit base)
- **Lowest Container (`--surface-container-lowest`):** `#0a0e17`
- **Low Container (`--surface-container-low`):** `#181b25` (recessed controls, check-in sections)
- **Card Surface (`--surface-container`):** `#1c1f29`
- **Elevated Surface (`--surface-container-high`):** `#262a34`
- **Highest Surface / Popovers (`--surface-container-highest`):** `#31353f`
- **Primary Kinetic Emerald (`--primary` / `--primary-container`):** `#4edea3` / `#10b981`
- **Secondary Recovery Amber (`--secondary` / `--secondary-container`):** `#ffb95f` / `#ee9800`
- **Tertiary Alert Crimson (`--tertiary`):** `#ff7a73`
- **Text Hierarchy (`--on-surface`, `--on-surface-variant`, `--outline`):** `#dfe2ef`, `#bbcabf`, `#86948a`

### 2.2 Typography & Iconography (`frontend/app/layout.tsx`)
- **Display / Headers (`.font-headline`):** `Space Grotesk` (weights 600–700)
- **Telemetry / Numbers (`.font-metric`):** `JetBrains Mono` (`tabular-nums`) for timers, weights, reps, RPE, volume, and status badges
- **Body / Copy (`.font-body`):** `Inter` (weights 400–700)
- **Icons:** Google Material Symbols Outlined

---

## 3. System Architecture & Information Hierarchy

### 3.1 Layered Service Architecture
```text
[Next.js App Router (Vercel)]
  ├── Auth & Client State: @supabase/supabase-js JWT + user-scoped localStorage (activeWorkout, equipment cache)
  ├── Thin Proxy: frontend/app/api/[...path]/route.ts  ──(forwards Authorization: Bearer <JWT>)──▶ [MODAL_API_URL]
  └── Zero business logic duplicated in Next.js routes

[FastAPI v5.0.0 on Modal (backend/app.py -> kinetic-hud-api)]
  ├── auth.py: Verifies Supabase JWT via supabase.auth.get_user(token); resolves role ('athlete' | 'reviewer')
  ├── routers/: profile.py, routine.py, equipment.py, sessions.py, admin.py
  ├── services/:
  │     ├── coach_ai.py         (Biometrics + Gear + History + Readiness -> Structured Gemini Plan)
  │     ├── plan_translator.py  (Multi-exercise parser + concurrent Match-or-Create pipeline)
  │     ├── visual_matcher.py   (exercise_assets.json catalog + PIL JPEG frame + Gemini Vision scoring)
  │     └── progression.py      (Double Progression math, plateau check, muscle recovery windows)
  └── data/exercise_assets.json (Grounded ExerciseDB CDN GIF index)

[Supabase (Auth + PostgreSQL + RLS)]
  └── user_profiles, exercises, exercise_aliases, user_equipment, workout_sessions, set_logs
```

### 3.2 3-Tab Navigation Dock & Guarded Routes
- **Bottom `NavigationDock` (`frontend/components/layout/NavigationDock.tsx`):**
  1. **Train (`/readiness`)**: Home cockpit for pre-workout check-in, custom plan paste, and launching sessions (also mapped from `/`).
  2. **Logbook (`/summary`)**: Training history timeline, retrospective workout editor, and post-workout recap.
  3. **Gear (`/equipment`)**: Persistent gym inventory presets, toggles, and visual machine disambiguation.
- **Navigation Guards:**
  - `NavigationDock` is hidden on `/login` and during **Stage 2 (`stage === 'active'`)** of `/workout` so athletes cannot accidentally tap away mid-set.
  - `/admin/verify` (Human Visual Reviewer Portal) is omitted from the athlete dock and protected server-side via `require_reviewer`.
- **Floating `ActiveWorkoutBar` (`frontend/components/layout/ActiveWorkoutBar.tsx`):**
  - Rendered above `NavigationDock` whenever `kinetic_hud_active_workout_${userId}` contains a staged or active workout and the current route is not `/workout` or `/login`.
  - Displays `Workout in Progress • <splitName> (Ex X/Y • Z sets)` with **`Resume →`** (navigates to `/workout` without re-calling Gemini) and **`Discard`** (with confirmation).

---

## 4. Screen & Flow Specifications

### 4.1 Authentication (`/login`) & Athlete Profile (`/profile`)
- **Sign In / Sign Up / Magic Link (`/login`):**
  - Supports Email + Password sign-in, Sign-up (passing `display_name` metadata consumed by the `handle_new_auth_user()` Postgres trigger), and OTP Magic Link redirecting to `/readiness`.
- **Athlete Profile (`/profile`):**
  - Linked directly from the clickable initials/person avatar in `HUDHeader.tsx`.
  - **Personal Gemini API Key Vault (Hybrid BYOK):** Encrypted server-side storage (`user_api_keys`), allowing athletes to verify, save, or delete a personal Gemini key anytime (falls back to shared key when unset).
  - **Latest Body Composition Snapshot & Progress Graph (`body_scans`):** Read-only KPI tiles (`Weight`, `SMM`, `Fat Mass`, `Body Fat %` + previous check-in deltas, `BMI`, `BMR`, `WHR`, `ECW Ratio`, `Target Weight / Fat Control`, and expandable Segmental Muscle summary) paired with a multi-series SVG trend chart and check-in history.
  - **Unified Update Stats / Check-In Section:** Dedicated drawer below the snapshot/graph for logging manual entries or uploading **ACCUNIQ / InBody / DEXA** photos parsed via Gemini Vision (`POST /api/profile/scan-body-comp`) before confirming & syncing to `user_profiles`.
  - **Coaching Profile & Constraints:** Reads and updates (`GET / PUT /api/profile`) static coaching context (`display_name`, `height_cm`, `age`, `sex`, `training_goal`, `experience_level`, `weekly_days`, `extra_notes`), plus sign-out.

### 4.2 Train Cockpit (`/readiness`)
- Pings `/api/health` on mount to warm the Modal container and shows a dismissible optional prompt linking to `/profile` when no personal Gemini key is connected.
- Fetches latest session (`GET /api/sessions?limit=1`) to display last logged split and suggest the next rotation (`PULL_A -> PUSH_A -> LEGS_A -> PULL_B -> PUSH_B -> LEGS_B`).
- **Two Planning Modes:**
  1. **Coach Mode (`coach`):**
     - Split selector (`Pull Day A/B`, `Push Day A/B`, `Legs Day A/B`).
     - Dynamic Time Budget slider with live exercise-count indicator (`<=35 min` = 3–4 exercises, `40–50 min` = 4–5 exercises, `55–70 min` = 5–6 exercises, `>=75 min` = 6–7 exercises) and projected finish clock.
     - Energy Readiness selector (`1–5`), switching intensity between Deload (`1–2`, 2 sets, 1–2 RIR), Standard (`3`, 1–2 RIR), and High Output (`4–5`, 0–1 RIR).
     - Free-form natural-language **Soreness & Joint Fatigue** `<textarea>` (`e.g., "Lower back tight from deadlifts, right shoulder clicks on overhead press"`) with one-tap quick-append tags (`+ Lower Back`, `+ Right Shoulder`, `+ Knees / Patella`, `+ Elbows`, `+ Biceps Tendon`, `+ Tight Hamstrings`, `+ Groin / Adductors`).
     - Live Auto-Regulation Preview banner summarizing expected volume/soreness adjustments.
  2. **Translate Mode (`translate`):**
     - Paste or type any custom text workout routine (stored transiently in `sessionStorage` key `custom_plan_translate`) to convert directly into visual Kinetic HUD cards via `/api/routine/translate`.
- **Active Session Conflict Guard:** Checks `getActiveWorkout(user.id)` before launching so the athlete explicitly confirms before overwriting an unfinished workout.

### 4.3 Live Workout Cockpit (`/workout`)
- **Strict Entry & Regeneration Logic:**
  - Calls `api.generateRoutine` or `api.translatePlan` **only** when explicitly launched via `?launch=1` or `?mode=translate`, then replaces the URL to `/workout` so browser refreshes restore from `localStorage` without re-invoking Gemini.
  - Visiting `/workout` directly with no stored workout renders a **No Active Workout** empty state with a primary CTA to `/readiness`.
- **Stage 1 — Hypertrophy Staging (`StagingList.tsx`):**
  - Displays `coach_rationale` and `adjustment_summary` banners explaining why movements and loads were selected.
  - Renders all prescribed movements dynamically (zero hardcoded 4-exercise cap) with set/rep/weight/rest prescriptions, `TIER S/A/B/C` stability and `lengthened/shortened/even` bias badges, reorder up/down controls, **`Swap`** (`SwapExerciseModal.tsx` -> `POST /api/routine/match`), and **`ExerciseMediaVisual.tsx`**.
  - Clicking an exercise visual opens `ExerciseDetailModal.tsx` with full form media (or `AnatomicalSilhouette.tsx` fallback), tempo recommendation, cue, and a **`Report Wrong GIF`** button (`POST /api/exercises/{id}/flag`).
- **Stage 2 — Active Set HUD (`ActiveSetHUD.tsx`):**
  - Locks out `NavigationDock`, logs completed sets (`weight_kg`, `reps`, `rpe`), tracks elapsed duration, and runs a timestamp-backed rest timer (`restEndTime`) that stays accurate across reloads or tab switches.
  - Tapping **Save & Finish Workout** submits `POST /api/routine/log`, clears `activeWorkout` storage, caches summary in `sessionStorage`, and routes to `/summary?completed=1`.

### 4.4 Gear Inventory (`/equipment`)
- Categorized into strictly typed sections (`EquipmentCategorySection.tsx`): `free_weights`, `cables`, `machines`, and `accessories`.
- Syncs via `GET/POST /api/equipment` and `POST /api/equipment/toggle` alongside a user-scoped `localStorage` cache (`kinetic_hud_equipment_${userId}`), without dual-writing directly from the browser to Supabase.
- Supports quick gym profile presets (`Commercial`, `Home`, `Hotel`), manual custom gear entry, and **Visual Machine Disambiguation** (`MachineDisambiguateModal.tsx` calling `POST /api/equipment/search-disambiguate`): returns 2–4 machine variants with grounded thumbnail GIFs, resistance curve descriptions, common gym brands, and fallback equivalents.

### 4.5 Logbook & Post-Workout Recap (`/summary`)
- **Context-Aware Default Tab:**
  - Navigating via `/summary?completed=1` opens **`Today's Recap`** (`RecapView.tsx`) with session length, total volume, completed hard sets, Double Progression badges, and muscle supercompensation timers.
  - Navigating via the **`Logbook`** bottom tab (`/summary`) defaults to **`History Logbook`** (`HistoryTimeline.tsx`).
- **Full History CRUD & Retrospective Editor:**
  - Lists paginated past workouts (`GET /api/sessions`) with split title, coach rationale, duration, volume, and exercise chips.
  - **`DeleteSessionDialog.tsx`:** Confirms before `DELETE /api/sessions/{session_id}` (cascading to `set_logs`).
  - **`WorkoutEditorModal.tsx`:** Inline edits for set weight/reps/RPE (`PUT /api/sets/{set_id}`), delete individual set (`DELETE /api/sets/{set_id}`), remove entire exercise from session (`DELETE /api/sessions/{session_id}/exercises/{exercise_id}`), append missed sets/exercises from canonical list (`GET /api/exercises` + `POST /api/sessions/{session_id}/sets`), update session metadata (`PUT /api/sessions/{session_id}`), and re-run progression math (`POST /api/sessions/{session_id}/recalculate`).

### 4.6 Reviewer Verification Portal (`/admin/verify`)
- Accessible to users whose `user_profiles.role === 'reviewer'`; non-reviewers receive `403` and an Access Denied state.
- Lists exercises matching `status=auto_unverified,flagged` (`GET /api/admin/exercises`), shows AI-synthesized metadata and candidate GIFs ranked with `vision_score` and `vision_reason`, provides live catalog search against `exercise_assets.json` (`GET /api/admin/catalog-search`), allows editing cues/fields and clicking **Approve** (`POST /api/admin/exercises/{id}/verify`), or **Delete / Merge Alias** into an existing canonical exercise (`DELETE /api/admin/exercises/{id}?merge_into_id=...`).

---

## 5. Supabase Database Schema, Triggers & RLS

Migrations: `supabase/migrations/20261209_master_overhaul.sql`, `supabase/migrations/20261209_rls_hardening.sql`, and `supabase/migrations/20261210_byok_and_body_comp.sql`.

### 5.1 Tables

#### `user_profiles`
- `user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`
- `role VARCHAR(20) NOT NULL DEFAULT 'athlete' CHECK (role IN ('athlete', 'reviewer'))`
- `display_name VARCHAR(100)`, `height_cm NUMERIC(5,1)`, `weight_kg NUMERIC(5,1)`, `body_fat_pct NUMERIC(4,1)`, `age INT`, `sex VARCHAR(20)`
- `smm_kg NUMERIC(5,1)`, `fat_mass_kg NUMERIC(5,1)`, `bmi NUMERIC(4,1)`, `bmr_kcal INT`, `waist_hip_ratio NUMERIC(4,2)`, `tbw_liters NUMERIC(5,1)`, `ecw_liters NUMERIC(5,1)`, `icw_liters NUMERIC(5,1)`, `ecw_ratio NUMERIC(4,3)`, `target_weight_kg NUMERIC(5,1)`, `fat_control_kg NUMERIC(5,1)`, `muscle_control_kg NUMERIC(5,1)`
- `segmental_muscle_kg JSONB NOT NULL DEFAULT '{}'::jsonb`, `body_type VARCHAR(50)`, `impedance_ohm INT`, `scan_provider VARCHAR(50)`, `latest_scan_at TIMESTAMPTZ`
- `training_goal VARCHAR(50) DEFAULT 'hypertrophy'`, `experience_level VARCHAR(30) DEFAULT 'intermediate'`, `weekly_days INT DEFAULT 4`
- `extra_notes TEXT DEFAULT ''`
- `created_at TIMESTAMPTZ DEFAULT NOW()`, `updated_at TIMESTAMPTZ DEFAULT NOW()`

#### `user_api_keys`
- `user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`
- `gemini_api_key_encrypted TEXT NOT NULL` (Fernet-encrypted via `KEY_ENCRYPTION_SECRET`), `key_last4 VARCHAR(4) NOT NULL`
- `created_at TIMESTAMPTZ DEFAULT NOW()`, `updated_at TIMESTAMPTZ DEFAULT NOW()`
- RLS enabled with zero `anon`/`authenticated` policies (service-role backend vault only).

#### `body_scans`
- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`, `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
- `measured_at TIMESTAMPTZ NOT NULL`, `source VARCHAR(40) NOT NULL DEFAULT 'Manual'`
- Full BIA/DEXA composition snapshot (`weight_kg`, `smm_kg`, `fat_mass_kg`, `body_fat_pct`, `bmi`, `bmr_kcal`, `waist_hip_ratio`, `tbw_liters`, `ecw_liters`, `icw_liters`, `ecw_ratio`, `target_weight_kg`, `fat_control_kg`, `muscle_control_kg`, `segmental_muscle_kg JSONB`, `body_type`, `impedance_ohm`, `notes`, `created_at`)
- Indexed on `(user_id, measured_at DESC)` with strict `auth.uid() = user_id` RLS.

#### `exercises`
- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `canonical_name VARCHAR(100) UNIQUE NOT NULL`
- `primary_muscle VARCHAR(50) NOT NULL`, `movement_pattern VARCHAR(50) NOT NULL`, `equipment_tag VARCHAR(50) NOT NULL`
- `primary_split VARCHAR(20)`, `split_rotation VARCHAR(10)`, `target_division VARCHAR(60)`
- `resistance_profile VARCHAR(20)` (`lengthened` | `shortened` | `even`)
- `stability_tier VARCHAR(5)` (`S` | `A` | `B` | `C`)
- `joint_stress_flags TEXT[] DEFAULT '{}'`
- `biomechanical_cue TEXT NOT NULL`, `tempo_recommendation TEXT`, `rest_default_seconds INT DEFAULT 120`
- `video_url TEXT`, `gif_url TEXT`, `poster_image_url TEXT`, `target_muscle_svg_tag VARCHAR(50)`
- `verification_status VARCHAR(20) NOT NULL DEFAULT 'verified' CHECK (verification_status IN ('auto_unverified', 'verified', 'flagged'))`
- `candidate_gifs JSONB NOT NULL DEFAULT '[]'::jsonb`
- `created_by_ai BOOLEAN NOT NULL DEFAULT FALSE`
- `verified_by UUID REFERENCES auth.users(id) ON DELETE SET NULL`, `verified_at TIMESTAMPTZ`
- `created_at TIMESTAMPTZ DEFAULT NOW()`

#### `exercise_aliases`
- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `alias_name VARCHAR(150) UNIQUE NOT NULL`
- `canonical_id UUID REFERENCES exercises(id) ON DELETE CASCADE`

#### `user_equipment`
- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`
- `equipment_tag VARCHAR(50) NOT NULL`, `category VARCHAR(30)`, `display_name VARCHAR(100)`
- `image_url TEXT`, `is_available BOOLEAN DEFAULT TRUE`
- `fallback_recommendation VARCHAR(100)`, `resistance_curve TEXT`, `common_gym_brands TEXT`
- Unique constraint on `(user_id, equipment_tag)`

#### `workout_sessions`
- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`
- `split_name VARCHAR(100) NOT NULL`, `split_type VARCHAR(20)`
- `duration_minutes INT NOT NULL`, `energy_score INT NOT NULL`, `soreness_flags TEXT[] DEFAULT '{}'`
- `total_volume_kg DECIMAL`, `coach_rationale TEXT`, `raw_plan_text TEXT`
- `created_at TIMESTAMPTZ DEFAULT NOW()`, `updated_at TIMESTAMPTZ DEFAULT NOW()`

#### `set_logs`
- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `session_id UUID NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE`
- `exercise_id UUID REFERENCES exercises(id) ON DELETE SET NULL`
- `set_number INT NOT NULL`, `weight_kg DECIMAL NOT NULL`, `reps INT NOT NULL`, `rpe DECIMAL DEFAULT 8.0`
- `created_at TIMESTAMPTZ DEFAULT NOW()`, `updated_at TIMESTAMPTZ DEFAULT NOW()`

### 5.2 Triggers & Row-Level Security
- **Triggers (`SECURITY DEFINER`, `SET search_path = public`):**
  - `on_auth_user_created` (`handle_new_auth_user`): automatically inserts a default `'athlete'` row in `user_profiles` on signup.
  - `trg_prevent_role_self_escalation` (`prevent_role_self_escalation`): blocks non-`service_role` / non-admin updates that attempt to modify `user_profiles.role`.
- **RLS Policies:**
  - `user_profiles`, `user_equipment`, `workout_sessions`, `set_logs`, `body_scans`: strict `auth.uid() = user_id` (and `EXISTS` via `workout_sessions` for `set_logs`); `user_api_keys` is restricted exclusively to `service_role`.
  - `exercises` & `exercise_aliases`: `SELECT` open to `authenticated`; mutations restricted to `reviewer` role (`exercises`) or service-role backend (`exercise_aliases`); legacy public read-write policies dropped.

---

## 6. FastAPI REST API Reference (`backend/routers/`)

All routes except `/api/health` require `Authorization: Bearer <Supabase JWT>`.

| Domain | Method & Path | Purpose |
| :--- | :--- | :--- |
| **Health** | `GET /api/health` | Service status, version (`5.0.0`), Gemini key presence |
| **Profile** | `GET /api/profile` | Fetch or auto-seed athlete profile + BYOK key status |
| **Profile** | `PUT /api/profile` | Update static settings, goals, experience, `extra_notes` |
| **Profile** | `PUT /api/profile/gemini-key` | Verify & Fernet-encrypt personal Gemini key into `user_api_keys` |
| **Profile** | `DELETE /api/profile/gemini-key` | Delete personal Gemini key (reverts to shared fallback) |
| **Profile** | `POST /api/profile/scan-body-comp` | Gemini Vision parser for ACCUNIQ / InBody / DEXA photos |
| **Profile** | `GET /api/profile/body-scans` | Fetch chronological body-composition scan history |
| **Profile** | `POST /api/profile/body-scans` | Log body-composition check-in & sync newest snapshot to `user_profiles` |
| **Profile** | `DELETE /api/profile/body-scans/{id}` | Delete check-in and resync `user_profiles` to new latest scan |
| **Equipment** | `GET /api/equipment` | Fetch user gear; auto-seeds 12 default items if empty |
| **Equipment** | `POST /api/equipment` | Upsert single equipment item or batch presets |
| **Equipment** | `POST /api/equipment/toggle` | Toggle `is_available` for `equipment_tag` |
| **Equipment** | `POST /api/equipment/search-disambiguate` | Gemini Flash + asset catalog -> 2–4 machine variants |
| **Routine** | `GET /api/exercises` | List canonical exercises (editor & reviewer dropdowns) |
| **Routine** | `POST /api/routine/generate` | Personalized Gemini Coach + parallel Match-or-Create |
| **Routine** | `POST /api/routine/translate` | Parse raw plan text + parallel Match-or-Create |
| **Routine** | `POST /api/routine/match` | Single exercise Match-or-Create lookup/synthesis |
| **Routine** | `POST /api/routine/log` | Persist session + set logs + compute progression/recovery |
| **Routine** | `POST /api/exercises/{id}/flag` | Flag exercise visual (`verification_status = 'flagged'`) |
| **Sessions** | `GET /api/sessions?limit&offset` | Paginated history with nested exercises & set logs |
| **Sessions** | `PUT /api/sessions/{session_id}` | Update split name, duration, energy, or soreness flags |
| **Sessions** | `DELETE /api/sessions/{session_id}` | Delete session (cascades to `set_logs`) |
| **Sessions** | `POST /api/sessions/{session_id}/sets` | Add retrospective set to session |
| **Sessions** | `PUT /api/sets/{set_id}` | Edit logged weight, reps, RPE, or set number |
| **Sessions** | `DELETE /api/sets/{set_id}` | Delete single logged set |
| **Sessions** | `DELETE /api/sessions/{session_id}/exercises/{exercise_id}` | Remove all sets for one movement in session |
| **Sessions** | `POST /api/sessions/{session_id}/recalculate` | Recompute Double Progression & total volume after edits |
| **Admin** | `GET /api/admin/exercises?status=...` | Reviewer queue (`auto_unverified`, `flagged`) (`403` non-reviewer) |
| **Admin** | `GET /api/admin/catalog-search?q&muscle&limit` | Search grounded `exercise_assets.json` GIFs |
| **Admin** | `POST /api/admin/exercises/{id}/verify` | Approve chosen GIF + edits -> `verified` |
| **Admin** | `DELETE /api/admin/exercises/{id}?merge_into_id=...` | Delete duplicate or merge logs & alias into canonical exercise |

---

## 7. AI Coach, Match-or-Create & Auto-Regulation Rules

### 7.1 Personalized Gemini Coach (`backend/services/coach_ai.py`)
1. **Context Telemetry Packet:** Assembles `user_profiles` biometrics, full body composition snapshot (`smm_kg`, `fat_mass_kg`, `bmi`, `bmr_kcal`, `ecw_ratio`, `target_weight_kg`, `fat_control_kg`, `segmental_muscle_kg`, recent `body_scans` trend) & extra notes, only active `user_equipment` (`is_available = true`, enforcing strict equipment constraint), last 7 sessions + Double Progression hints + `muscle_recovery` status, target split (`PULL_A..LEGS_B`), time budget, energy score, and soreness text. Coach is instructed to use all body-composition and segmental data holistically **without** diagnosing or prescribing unilateral asymmetry-correction exercises.
2. **Time-Volume Scaling (`_volume_targets`):**
   - `<= 35 min`: 3–4 exercises (3 if `<30m`, 4 otherwise), 2 working sets each.
   - `40–50 min`: 4–5 exercises (4 if `<=45m`, 5 otherwise), 3 working sets (2 if `energy_score <= 2`).
   - `55–70 min`: 5–6 exercises (5 if `<=60m`, 6 otherwise), 3 working sets (2 if `energy_score <= 2`).
   - `>= 75 min`: 7 exercises, 3 working sets (2 if `energy_score <= 2`).
3. **Deterministic Soreness Rules (`_deterministic_soreness_tags`) + DB Fallback:** Maps keywords (`lower back`/`lumbar` -> `axial_spine`, `front delt` -> `anterior_delt_shear`, `shoulder`/`rotator` -> `shoulder`, `knee`/`patella` -> `patellar_tendon` + `knee_shear`, `elbow` -> `elbow_flexor`, `biceps` -> `biceps_tendon`, `groin`/`hip pinch` -> `groin`). Falls back seamlessly to split-filtered DB selection if Gemini fails.

### 7.2 Concurrent Match-or-Create + Vision Verification (`plan_translator.py` & `visual_matcher.py`)
All prescribed or translated movements resolve concurrently via `asyncio.gather` and deduplicate identical canonical IDs:
1. **Alias Cache Hit:** Exact match against `exercises.canonical_name` or `exercise_aliases.alias_name` (checked for equipment compatibility when filtering coach picks).
2. **Confidence-Gated Semantic Match (`>= 0.8`):** Asks Gemini whether the requested exercise matches an existing canonical row biomechanically and matches compatible equipment; on hit, writes to `exercise_aliases`. Refuses forced fallback mismatches.
3. **Synthesize New Exercise + Gemini Vision GIF Scoring:**
   - Generates canonical fields, primary split/rotation, stability tier, resistance profile, biomechanical cue, and tempo.
   - Retrieves top 4 candidate GIFs from `backend/data/exercise_assets.json` via token/muscle/equipment ranking.
   - Downloads candidate frame 0 as a 320x320 JPEG and calls **Gemini Vision** to score visual match quality (`vision_score`, `vision_reason`).
   - Inserts into `exercises` with `verification_status = 'auto_unverified'`, `created_by_ai = true`, and `candidate_gifs`, immediately usable in workouts and queued in `/admin/verify`.

### 7.3 Double Progression & Recovery Engine (`backend/services/progression.py`)
- **Progression Approved (`+2.5 KG` Compound / `+1.25 KG` Isolation):** Triggered when **all** working sets hit `reps >= 10` AND `rpe <= 8.5`. Compounds are identified by keywords (`press`, `squat`, `row`, `deadlift`, `rdl`, `lunge`, `pulldown`).
- **Plateau Detected (`ROTATE VARIATION`):** Triggered when `>= 4` prior sets exist at the same `max_weight` with `rpe >= 9.0`.
- **Hold Load (`HOLD AT X KG`):** Default when clean ceiling reps have not yet been reached across all working sets.
- **Muscle Recovery Supercompensation Windows (`RECOVERY_HOURS`):**
  - `24h`: Abs
  - `36h`: Traps, Deltoids, Shoulders, Rear Delts, Biceps, Triceps, Calves
  - `48h`: Chest, Upper Chest, Lats, Upper Back, Adductors
  - `72h`: Quadriceps, Hamstrings, Glutes
  - `Central Nervous System`: 24–36h

---

## 8. CI/CD & Verification Pipeline (`.github/workflows/ci.yml`)
- **Triggers:** `push` / `pull_request` targeting `main`, plus manual `workflow_dispatch` with `deploy_target` (`all` | `backend` | `frontend`).
- **`frontend-build`:** Runs `npm run typecheck`, `npm run lint`, and `npm run build` in `frontend/`; on manual dispatch targeting `all` or `frontend`, optionally invokes `VERCEL_DEPLOY_HOOK_URL` (normal pushes auto-deploy via Vercel Git integration).
- **`backend-test-and-deploy`:** Runs `python backend/tests/test_smoke.py`; deploys `python -m modal deploy backend/app.py` with `kinetic-hud-secrets` whenever `backend/` changed on push to `main` (full `fetch-depth: 0` git diff) or on manual dispatch targeting `all` or `backend`.
