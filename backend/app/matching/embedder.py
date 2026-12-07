"""Эмбеддеры. Интерфейс: embed(texts, kind) -> (N, 384) L2-нормированный массив."""
from __future__ import annotations

import hashlib
import re
from typing import Literal, Protocol

import numpy as np

DIM = 384
Kind = Literal["query", "passage"]

_WORD = re.compile(r"[\w#+.]+", re.UNICODE)


class Embedder(Protocol):
    def embed(self, texts: list[str], kind: Kind = "passage") -> np.ndarray: ...


def _h(token: str) -> int:
    return int.from_bytes(hashlib.blake2b(token.encode("utf-8"), digest_size=8).digest(), "big")


def _stem(w: str) -> str:
    # грубое усечение окончаний, чтобы "разработчик/разработчика" сближались
    return w[:6] if len(w) > 6 else w


class HashEmbedder:
    """Детерминированный embedder: хешированные униграммы, биграммы слов и символьные 3-граммы."""

    W_UNI, W_BI, W_CHAR = 1.0, 0.7, 0.4

    def _vec(self, text: str) -> np.ndarray:
        v = np.zeros(DIM, dtype=np.float64)
        words = [w for w in _WORD.findall(text.lower())]
        stems = [_stem(w) for w in words]

        def add(tok: str, weight: float):
            h = _h(tok)
            idx = h % DIM
            sign = 1.0 if (h >> 40) & 1 else -1.0
            v[idx] += sign * weight

        for s in stems:
            add("u:" + s, self.W_UNI)
        for a, b in zip(stems, stems[1:]):
            add(f"b:{a} {b}", self.W_BI)
        for w in words:
            p = f"^{w}$"
            for i in range(len(p) - 2):
                add("c:" + p[i : i + 3], self.W_CHAR)
        n = np.linalg.norm(v)
        if n == 0:
            v[0] = 1.0
            return v
        return v / n

    def embed(self, texts: list[str], kind: Kind = "passage") -> np.ndarray:
        if not texts:
            return np.zeros((0, DIM), dtype=np.float32)
        return np.stack([self._vec(t) for t in texts]).astype(np.float32)


class E5Embedder:
    MODEL = "intfloat/multilingual-e5-small"

    def __init__(self):
        self._model = None

    def _load(self):
        if self._model is None:
            from sentence_transformers import SentenceTransformer  # ленивый импорт

            self._model = SentenceTransformer(self.MODEL)
        return self._model

    def embed(self, texts: list[str], kind: Kind = "passage") -> np.ndarray:
        if not texts:
            return np.zeros((0, DIM), dtype=np.float32)
        prefix = "query: " if kind == "query" else "passage: "
        out = self._load().encode([prefix + t for t in texts], normalize_embeddings=True)
        return np.asarray(out, dtype=np.float32)


_instance: Embedder | None = None


def get_embedder() -> Embedder:
    global _instance
    if _instance is None:
        from ..config import settings

        _instance = E5Embedder() if settings.embedder.lower() == "e5" else HashEmbedder()
    return _instance
