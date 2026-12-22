"""Automated API, security hardening, and asset integrity tests for Valorant Wrapped."""

import pathlib
import re
import unittest

from fastapi.testclient import TestClient

from wrapped.app import _SlidingWindowLimiter, app, lookup_rate_limiter

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent


class TestWrappedApi(unittest.TestCase):
    def setUp(self) -> None:
        lookup_rate_limiter.reset()
        self.client = TestClient(app)

    def test_health_and_security_headers(self) -> None:
        resp = self.client.get("/api/v1/health")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json(), {"status": "ok", "mode": "sample-data"})
        self.assertIn("default-src 'self'", resp.headers.get("content-security-policy", ""))
        self.assertEqual(resp.headers.get("x-content-type-options"), "nosniff")
        self.assertEqual(resp.headers.get("x-frame-options"), "DENY")
        self.assertEqual(resp.headers.get("referrer-policy"), "no-referrer")
        self.assertIn("camera=()", resp.headers.get("permissions-policy", ""))

    def test_riot_domain_verification_file(self) -> None:
        resp = self.client.get("/riot.txt")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.text.strip(), "385306c1-a0e4-47a7-82a7-04768815d870")

    def test_public_profiles_sanitized(self) -> None:
        resp = self.client.get("/api/v1/profiles")
        self.assertEqual(resp.status_code, 200)
        profiles = resp.json()["profiles"]
        self.assertEqual(len(profiles), 3)
        for profile in profiles:
            self.assertNotEqual(profile["slug"], "unlisted-pilot")
            self.assertNotIn("riot_id", profile)
            self.assertNotIn("matches", profile)

    def test_lookup_opted_in_case_insensitive(self) -> None:
        resp = self.client.post("/api/v1/profiles/lookup", json={"riot_id": "orbitone#sea"})
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body["status"], "opted_in")
        self.assertEqual(body["profile"]["slug"], "orbit-one")
        self.assertNotIn("riot_id", body["profile"])
        self.assertNotIn("matches", body["profile"])

    def test_lookup_private_and_unknown_anti_enumeration(self) -> None:
        r_private = self.client.post("/api/v1/profiles/lookup", json={"riot_id": "HiddenPilot#0000"})
        r_unknown = self.client.post("/api/v1/profiles/lookup", json={"riot_id": "UnknownUser#9999"})
        self.assertEqual(r_private.status_code, 403)
        self.assertEqual(r_unknown.status_code, 403)
        self.assertEqual(r_private.json()["code"], "profile_private_or_not_opted_in")
        self.assertEqual(r_private.json(), r_unknown.json())

    def test_lookup_validation(self) -> None:
        r_bad = self.client.post("/api/v1/profiles/lookup", json={"riot_id": "invalid_no_hash"})
        self.assertEqual(r_bad.status_code, 422)
        r_long = self.client.post("/api/v1/profiles/lookup", json={"riot_id": "A" * 65 + "#SEA"})
        self.assertEqual(r_long.status_code, 422)

    def test_lookup_rate_limit_and_memory_cap(self) -> None:
        statuses = [
            self.client.post("/api/v1/profiles/lookup", json={"riot_id": "OrbitOne#SEA"}).status_code
            for _ in range(20)
        ]
        self.assertTrue(all(s == 200 for s in statuses))
        r_limited = self.client.post("/api/v1/profiles/lookup", json={"riot_id": "OrbitOne#SEA"})
        self.assertEqual(r_limited.status_code, 429)
        self.assertIn("retry-after", r_limited.headers)

        limiter = _SlidingWindowLimiter(max_requests=2, window_seconds=60, max_keys=5)
        for i in range(300):
            limiter.check(f"ip-{i}")
        self.assertLessEqual(len(limiter._hits), 5)

    def test_wrapped_peak_rank_per_profile_and_year(self) -> None:
        expected = [
            ("orbit-one", 2026, "Diamond 3"),
            ("orbit-one", 2025, "Platinum 3"),
            ("valkyrie-sea", 2026, "Ascendant 3"),
            ("sentinel-bkk", 2026, "Gold 3"),
        ]
        for slug, year, rank_name in expected:
            resp = self.client.get(f"/api/v1/profiles/{slug}/wrapped/{year}")
            self.assertEqual(resp.status_code, 200)
            peak_rank = resp.json()["highlights"]["peak_rank"]
            self.assertIsNotNone(peak_rank)
            self.assertEqual(peak_rank["name"], rank_name)
            icon_file = REPO_ROOT / "src" / "wrapped" / peak_rank["icon"].lstrip("/")
            self.assertTrue(icon_file.exists(), f"Missing icon: {icon_file}")

    def test_static_art_assets_exist(self) -> None:
        js = (REPO_ROOT / "src" / "wrapped" / "static" / "app.js").read_text(encoding="utf-8")
        for path_str in set(re.findall(r'"(/static/art/[^"]+)"', js)):
            if path_str.endswith((".jpg", ".png", ".webp", ".svg")):
                asset = REPO_ROOT / "src" / "wrapped" / path_str.lstrip("/")
                self.assertTrue(asset.exists(), f"Missing static asset: {asset}")


if __name__ == "__main__":
    unittest.main()
