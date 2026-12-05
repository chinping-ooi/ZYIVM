from datetime import UTC, datetime

import pytest

from app.engine.sessions import stock_session


def state(exchange: str, stamp: str):
    return stock_session(exchange, datetime.fromisoformat(stamp))


def test_us_holiday_early_close_and_dst():
    assert state("XNAS", "2026-11-26T16:00:00Z")["state"] == "closed"
    early = state("XNAS", "2026-11-27T17:59:00Z")
    assert early["state"] == "open"
    assert early["next_transition"] == datetime(2026, 11, 27, 18, tzinfo=UTC)
    assert state("XNAS", "2026-11-27T18:00:00Z")["state"] == "closed"
    assert state("XNAS", "2026-07-01T13:30:00Z")["state"] == "open"
    assert state("XNAS", "2026-11-30T13:30:00Z")["state"] == "closed"


def test_bursa_break_boundaries_and_unknown_exchange():
    assert state("XKLS", "2026-11-30T04:29:00Z")["state"] == "open"
    lunch = state("XKLS", "2026-11-30T04:30:00Z")
    assert lunch["state"] == "break"
    assert lunch["next_transition"] == datetime(2026, 11, 30, 6, 30, tzinfo=UTC)
    assert state("XKLS", "2026-11-30T06:30:00Z")["state"] == "open"
    assert state("XKLS", "2026-11-30T09:00:00Z")["state"] == "closed"
    assert state("BROKER", "2026-11-30T06:30:00Z")["state"] == "unavailable"
    with pytest.raises(ValueError, match="timezone-aware"):
        stock_session("XNAS", datetime(2026, 11, 30))


def test_schedule_endpoint_works_without_database_or_provider_credentials(client):
    response = client.get("/api/v1/market/session", params={"exchange": "XNAS"})
    assert response.status_code == 200
    assert response.json()["scheduled_only"] is True
    assert response.json()["state"] in {"open", "closed"}
    assert (
        client.get("/api/v1/market/session", params={"exchange": "unknown"}).json()[
            "state"
        ]
        == "unavailable"
    )
