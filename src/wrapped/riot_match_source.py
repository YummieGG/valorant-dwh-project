"""Server-side client for the official VALORANT match endpoints.

This module is intentionally not wired into the sample web app. Real requests
require Riot production access and must be made only after RSO consent has
identified the player's PUUID.
"""

import os
from typing import Any
from urllib.parse import quote

import requests


REGIONAL_ROUTES = frozenset({"americas", "asia", "europe"})


class RiotMatchSourceError(RuntimeError):
    """Base error for match-source failures; never includes secret headers."""

    def __init__(self, message: str, *, status_code: int | None = None) -> None:
        super().__init__(message)
        self.status_code = status_code


class RiotRateLimited(RiotMatchSourceError):
    """Raised on HTTP 429 so the caller can respect Riot's Retry-After value."""

    def __init__(self, retry_after_seconds: int | None) -> None:
        super().__init__("Riot API rate limit reached", status_code=429)
        self.retry_after_seconds = retry_after_seconds


class RiotMatchSource:
    """Fetch matchlist/detail payloads using an approved server-side API key.

    Interface:
      - Pass a Riot production key directly or set RIOT_API_KEY in the server
        environment. Never expose it to a browser or put it in a URL.
      - Pass one of Riot's regional routing values: americas, asia, or europe.
      - Supply the PUUID obtained for the signed-in player via RSO.
      - A 429 raises RiotRateLimited with Retry-After seconds when provided.
      - The returned values are raw official payloads; normalization belongs
        in a separate source adapter after the approved payload shape is known.
    """

    def __init__(
        self,
        api_key: str | None = None,
        *,
        session: requests.Session | None = None,
        timeout_seconds: float = 10.0,
    ) -> None:
        resolved_key = api_key or os.getenv("RIOT_API_KEY")
        if not resolved_key:
            raise ValueError("Set RIOT_API_KEY on the server after Riot approval")
        if timeout_seconds <= 0:
            raise ValueError("timeout_seconds must be greater than zero")

        self._api_key = resolved_key
        self._session = session or requests.Session()
        self._timeout_seconds = timeout_seconds

    @staticmethod
    def _regional_url(regional_route: str, endpoint: str) -> str:
        route = regional_route.lower().strip()
        if route not in REGIONAL_ROUTES:
            raise ValueError("regional_route must be americas, asia, or europe")
        return f"https://{route}.api.riotgames.com{endpoint}"

    def _get_json(self, url: str) -> dict[str, Any]:
        try:
            response = self._session.get(
                url,
                headers={"X-Riot-Token": self._api_key},
                timeout=self._timeout_seconds,
            )
        except requests.RequestException as exc:
            raise RiotMatchSourceError("Could not reach Riot API") from exc

        if response.status_code == 429:
            retry_after = response.headers.get("Retry-After")
            try:
                retry_after_seconds = int(retry_after) if retry_after else None
            except ValueError:
                retry_after_seconds = None
            raise RiotRateLimited(retry_after_seconds)
        if response.status_code in (401, 403):
            raise RiotMatchSourceError(
                "Riot API access was denied; verify production access and credentials",
                status_code=response.status_code,
            )
        if response.status_code == 404:
            raise RiotMatchSourceError("Riot match data was not found", status_code=404)
        if not response.ok:
            raise RiotMatchSourceError(
                f"Riot API returned HTTP {response.status_code}",
                status_code=response.status_code,
            )

        try:
            payload = response.json()
        except ValueError as exc:
            raise RiotMatchSourceError("Riot API returned invalid JSON") from exc
        if not isinstance(payload, dict):
            raise RiotMatchSourceError("Riot API returned an unexpected response shape")
        return payload

    def get_matchlist(self, puuid: str, regional_route: str) -> dict[str, Any]:
        if not puuid or not puuid.strip():
            raise ValueError("puuid is required")
        encoded_puuid = quote(puuid.strip(), safe="")
        url = self._regional_url(
            regional_route,
            f"/val/match/v1/matchlists/by-puuid/{encoded_puuid}",
        )
        return self._get_json(url)

    def get_match(self, match_id: str, regional_route: str) -> dict[str, Any]:
        if not match_id or not match_id.strip():
            raise ValueError("match_id is required")
        encoded_match_id = quote(match_id.strip(), safe="")
        url = self._regional_url(
            regional_route,
            f"/val/match/v1/matches/{encoded_match_id}",
        )
        return self._get_json(url)
