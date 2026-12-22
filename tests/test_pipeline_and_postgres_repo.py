"""Unit tests for S3 Bronze loading (mocked boto3) and Postgres Wrapped repository."""

import io
import json
import unittest
from datetime import datetime, timezone
from unittest.mock import MagicMock

from wrapped import postgres_repository
from src.scripts.load_bronze_to_postgres import _upsert_s3_prefix


class _FakePaginator:
    def __init__(self, keys: list[str]) -> None:
        self._keys = keys

    def paginate(self, **_kwargs):
        yield {"Contents": [{"Key": k} for k in self._keys]}


class _FakeS3Client:
    def __init__(self, objects: dict[str, bytes]) -> None:
        self._objects = objects

    def get_paginator(self, _name: str):
        return _FakePaginator(list(self._objects.keys()))

    def get_object(self, Bucket: str, Key: str):
        return {"Body": io.BytesIO(self._objects[Key])}


class TestS3BronzeLoader(unittest.TestCase):
    def test_upsert_s3_prefix_skips_corrupt_and_queues_archive(self) -> None:
        cur = MagicMock()
        good_match = json.dumps({"metadata": {"match_id": "m-101"}, "players": []}).encode("utf-8")
        s3 = _FakeS3Client(
            {
                "bronze/raw_matches/dt=2026-12-22/matches_m-101.json": good_match,
                "bronze/raw_matches/dt=2026-12-22/corrupt.json": b"{invalid json",
                "bronze/raw_matches/archive/already_done.json": good_match,
            }
        )

        count, moves = _upsert_s3_prefix(
            cur,
            "valorant-bronze-bucket",
            "bronze/raw_matches",
            source_system="henrik_v4",
            include_archive=False,
            s3_client=s3,
        )

        self.assertEqual(count, 1)
        self.assertEqual(cur.execute.call_count, 1)
        self.assertEqual(
            moves,
            [
                (
                    "bronze/raw_matches/dt=2026-12-22/matches_m-101.json",
                    "bronze/raw_matches/archive/matches_m-101.json",
                )
            ],
        )


class TestPostgresRepositoryPrivacy(unittest.TestCase):
    def test_public_profiles_and_lookup_never_expose_puuid_or_riot_id(self) -> None:
        fake_conn = MagicMock()
        fake_cur = fake_conn.cursor.return_value.__enter__.return_value
        synced = datetime(2026, 12, 22, 12, 0, tzinfo=timezone.utc)
        fake_cur.fetchall.return_value = [("orbit-one", "Orbit One", "SEA", synced)]
        fake_cur.fetchone.return_value = ("orbit-one", "Orbit One", "SEA", synced)

        profiles = postgres_repository.public_profiles(conn=fake_conn)
        self.assertEqual(len(profiles), 1)
        self.assertEqual(profiles[0]["slug"], "orbit-one")
        self.assertFalse(profiles[0]["is_sample"])
        self.assertNotIn("puuid", profiles[0])
        self.assertNotIn("riot_id", profiles[0])

        found = postgres_repository.lookup_public_profile_by_riot_id("OrbitOne#SEA", conn=fake_conn)
        self.assertIsNotNone(found)
        assert found is not None
        self.assertEqual(found["slug"], "orbit-one")
        self.assertNotIn("puuid", found)
        self.assertNotIn("riot_id", found)

        self.assertIsNone(postgres_repository.lookup_public_profile_by_riot_id("bad_format", conn=fake_conn))


if __name__ == "__main__":
    unittest.main()
