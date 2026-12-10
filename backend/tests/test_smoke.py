"""Smoke tests for modular backend packages, auth RBAC, visual catalog, and progression math."""

import os
import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient  # noqa: E402
from app import web_app  # noqa: E402
from auth import AuthenticatedUser, get_current_user  # noqa: E402
from services.progression import compute_recovery_statuses, evaluate_exercise_progression  # noqa: E402
from services.visual_matcher import find_top_candidate_gifs, search_asset_catalog  # noqa: E402


class BackendSmokeTests(unittest.TestCase):
    def setUp(self):
        web_app.dependency_overrides.clear()

    def test_health_endpoint(self):
        client = TestClient(web_app)
        resp = client.get("/api/health")
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body["status"], "online")
        self.assertEqual(body["version"], "5.0.0")
        self.assertEqual(body["gemini_model"], "gemini-flash-latest")

    def test_auth_required_without_token(self):
        client = TestClient(web_app)
        for method, path in [
            ("GET", "/api/profile"),
            ("GET", "/api/equipment"),
            ("GET", "/api/sessions"),
            ("GET", "/api/admin/exercises"),
        ]:
            resp = client.request(method, path)
            self.assertEqual(resp.status_code, 401, f"Expected 401 for {path}")

    def test_non_reviewer_blocked_from_admin(self):
        web_app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            user_id="00000000-0000-0000-0000-000000000123",
            email="athlete@example.com",
            role="athlete",
        )
        client = TestClient(web_app)
        resp = client.get("/api/admin/exercises")
        self.assertEqual(resp.status_code, 403)

    def test_progression_logic(self):
        verdict_bump = evaluate_exercise_progression(
            "Barbell Bench Press",
            [{"weight_kg": 80, "reps": 10, "rpe": 8.0}, {"weight_kg": 80, "reps": 11, "rpe": 8.5}],
            [],
        )
        self.assertEqual(verdict_bump.status, "Progression Approved")
        self.assertIn("+2.5 KG", verdict_bump.verdict_badge)

        verdict_hold = evaluate_exercise_progression(
            "Cable Lateral Raise",
            [{"weight_kg": 12.5, "reps": 8, "rpe": 9.0}],
            [],
        )
        self.assertEqual(verdict_hold.status, "Hold Load")

        verdict_plateau = evaluate_exercise_progression(
            "Incline Dumbbell Curl",
            [{"weight_kg": 15, "reps": 8, "rpe": 9.5}],
            [{"weight_kg": 15, "rpe": 9.0}] * 4,
        )
        self.assertEqual(verdict_plateau.status, "Plateau Detected")

        rec = compute_recovery_statuses({"Quadriceps", "Biceps"})
        muscles = [r.muscle_group for r in rec]
        self.assertIn("Quadriceps", muscles)
        self.assertIn("Central Nervous System", muscles)

    def test_visual_catalog_lookup(self):
        hits = search_asset_catalog(query="pendulum squat", muscle="quadriceps", limit=4)
        self.assertGreater(len(hits), 0)
        for h in hits:
            self.assertTrue(h["gif_url"].startswith("https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/"))

        cands = find_top_candidate_gifs("Seated Cable Row", "Lats", "Horizontal Pull", "cable_row", k=4)
        self.assertGreaterEqual(len(cands), 1)
        self.assertLessEqual(len(cands), 4)

    def test_log_routine_deduplicates_duplicate_sets(self):
        from unittest.mock import patch

        inserted_set_records = []

        def fake_table(name: str):
            tbl = MagicMock()
            if name == "workout_sessions":
                tbl.insert.return_value.execute.return_value.data = [{"id": "sess-123"}]
            elif name == "set_logs":
                def capture_insert(records):
                    inserted_set_records.extend(records)
                    exec_mock = MagicMock()
                    exec_mock.execute.return_value.data = records
                    return exec_mock

                tbl.insert.side_effect = capture_insert
                tbl.select.return_value.eq.return_value.eq.return_value.order.return_value.limit.return_value.execute.return_value.data = []
            elif name == "exercises":
                tbl.select.return_value.execute.return_value.data = [
                    {
                        "id": "11111111-1111-1111-1111-111111111111",
                        "canonical_name": "Bulgarian Split Squat",
                        "primary_muscle": "Quadriceps",
                    }
                ]
            return tbl

        mock_sb = MagicMock()
        mock_sb.table.side_effect = fake_table

        web_app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            user_id="00000000-0000-0000-0000-000000000123",
            email="athlete@example.com",
            role="athlete",
        )
        client = TestClient(web_app)
        ex_id = "11111111-1111-1111-1111-111111111111"
        payload = {
            "split_name": "Legs Day B",
            "split_type": "LEGS_B",
            "duration_minutes": 45,
            "energy_score": 4,
            "soreness_flags": [],
            "sets": [
                {"exercise_id": ex_id, "set_number": 1, "weight_kg": 60, "reps": 10, "rpe": 8.5},
                {"exercise_id": ex_id, "set_number": 2, "weight_kg": 60, "reps": 10, "rpe": 8.5},
                {"exercise_id": ex_id, "set_number": 3, "weight_kg": 60, "reps": 10, "rpe": 8.5},
                {"exercise_id": ex_id, "set_number": 3, "weight_kg": 60, "reps": 10, "rpe": 8.5},
                {"exercise_id": ex_id, "set_number": 3, "weight_kg": 60, "reps": 10, "rpe": 8.5},
            ],
        }
        with patch("routers.routine.get_supabase", return_value=mock_sb):
            resp = client.post("/api/routine/log", json=payload)

        self.assertEqual(resp.status_code, 200)
        self.assertEqual(len(inserted_set_records), 3)
        self.assertEqual([r["set_number"] for r in inserted_set_records], [1, 2, 3])
        self.assertEqual(resp.json()["completed_sets"], 3)


if __name__ == "__main__":
    unittest.main(verbosity=2)
