from datetime import datetime, timedelta, timezone

import pytest

from app import schemas as s
from app.core.text import plain_title


@pytest.mark.parametrize("raw, expected", [
    ("\U0001F3AC **INFECTION: THE OUTBREAK**", "\U0001F3AC INFECTION: THE OUTBREAK"),
    ("## __Hola__ *mundo*", "Hola mundo"),
    ("***Todo*** junto", "Todo junto"),
    ("**# Guia**", "Guia"),
    ("Aprende C# y F#", "Aprende C# y F#"),
    ("a*b y c*d", "a*b y c*d"),
    ("2**10 o 3**2", "2**10 o 3**2"),
    ("snake_case y __init__", "snake_case y __init__"),
    ("#Alofoke gana", "#Alofoke gana"),
    ("5 * 3 * 2", "5 * 3 * 2"),
    ("borrar *.py y *.js", "borrar *.py y *.js"),
])
def test_plain_title(raw, expected):
    assert plain_title(raw) == expected


def test_post_title_keeps_its_format():
    """La web aplica el formato: el API guarda lo que escribió el autor."""
    assert s.PostCreate(title="**Hola mundo**").title == "**Hola mundo**"


@pytest.mark.parametrize("value", [
    datetime(2026, 12, 21, 23, 0),
    datetime(2026, 12, 21, 23, 0, tzinfo=timezone.utc),
    datetime(2026, 12, 21, 19, 0, tzinfo=timezone(timedelta(hours=-4))),
])
def test_output_datetimes_are_always_utc(value):
    out = s.NotificationOut(id=1, kind="reply", post_id=1, comment_id=None, read=False, created_at=value)
    assert out.model_dump(mode="json")["created_at"] == "2026-12-21T23:00:00Z"
