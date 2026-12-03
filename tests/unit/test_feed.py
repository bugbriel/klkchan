from datetime import datetime, timedelta, timezone

from app.services.feed import hot_rank


def _ago(hours: float) -> datetime:
    return datetime.now(timezone.utc) - timedelta(hours=hours)


def test_newer_post_ranks_higher_with_equal_score():
    assert hot_rank(5, _ago(1)) > hot_rank(5, _ago(24))


def test_higher_score_ranks_higher_at_equal_age():
    assert hot_rank(50, _ago(3)) > hot_rank(2, _ago(3))


def test_negative_score_is_treated_as_zero():
    now = datetime.now(timezone.utc)
    created = now - timedelta(hours=2)
    assert hot_rank(-30, created, now) == hot_rank(0, created, now)


def test_naive_datetimes_are_assumed_utc():
    naive = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(hours=1)
    assert hot_rank(1, naive) > 0
