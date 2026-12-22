"""Vectores de texto sin servicios externos (hashing de palabras y trigramas).

Capturan vocabulario compartido, no significado: "pelota" y "béisbol" no se parecen. Para eso
haría falta un modelo de lenguaje; bastaría con sustituir `embed` y dejar el resto igual.
"""
import math
import re
import unicodedata
import zlib

DIM = 512
_WORD = re.compile(r"[a-z0-9]{3,}")
_STOP = frozenset(
    "que los las una unos unas del por con para como pero mas sus este esta esto estos estas son "
    "fue ser hay muy sin sobre entre tambien cuando donde desde todo toda todos the and for with http https www com".split()
)


def _words(text: str) -> list[str]:
    plain = unicodedata.normalize("NFKD", text.lower()).encode("ascii", "ignore").decode()
    return [w for w in _WORD.findall(plain) if w not in _STOP]


def embed(parts: list[tuple[str, float]]) -> dict[int, float]:
    """Vector disperso y normalizado a partir de (texto, peso)."""
    vec: dict[int, float] = {}
    for text, weight in parts:
        for word in _words(text):
            features = [(word, 1.0)] + [("~" + word[i : i + 4], 0.3) for i in range(len(word) - 3)]
            for feature, value in features:
                slot = zlib.crc32(feature.encode()) % DIM
                vec[slot] = vec.get(slot, 0.0) + value * weight
    norm = math.sqrt(sum(v * v for v in vec.values()))
    return {k: v / norm for k, v in vec.items()} if norm else {}
