import pytest

from app.services.reputation import reputation


@pytest.mark.parametrize(
    "karma, level",
    [(0, "Novato"), (9, "Novato"), (10, "Vecino"), (49, "Vecino"), (50, "Compay"),
     (199, "Compay"), (200, "Cacique"), (999, "Cacique"), (1000, "Leyenda")],
)
def test_levels_by_karma(karma, level):
    assert reputation(karma, 0, 0, False)[0] == level


def test_badges():
    assert reputation(0, 0, 0, False)[1] == []
    assert reputation(0, 0, 0, True)[1] == ["Fundador"]
    assert set(reputation(100, 10, 50, True)[1]) == {"Fundador", "Publicador", "Conversador", "Querido"}
