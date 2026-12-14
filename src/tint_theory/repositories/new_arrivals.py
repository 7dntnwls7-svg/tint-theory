"""신상 RAG 색인 저장소: 스냅샷 한 벌을 JSON 파일로 둔다(서버를 다시 켜도 임베딩을 새로 만들지 않게).

기본 위치는 `data/new_arrivals_index.json`(git 제외, 수집할 때마다 바뀌는 실행 산출물)이고
`TINT_NEW_ARRIVALS_INDEX`로 바꿀 수 있다. 사용자 정보는 담지 않는다.
"""

from __future__ import annotations

import json
import os
import threading
from dataclasses import asdict
from datetime import date, datetime
from pathlib import Path
from typing import Any, Protocol

from tint_theory.models import NewArrival, NewArrivalDoc, NewArrivalShade, NewArrivalSnapshot

DEFAULT_INDEX = Path(__file__).resolve().parents[3] / "data" / "new_arrivals_index.json"
SCHEMA_VERSION = 2


class NewArrivalStore(Protocol):
    def load(self) -> NewArrivalSnapshot | None: ...
    def save(self, snapshot: NewArrivalSnapshot) -> None: ...


class InMemoryNewArrivalStore:
    def __init__(self) -> None:
        self._snapshot: NewArrivalSnapshot | None = None

    def load(self) -> NewArrivalSnapshot | None:
        return self._snapshot

    def save(self, snapshot: NewArrivalSnapshot) -> None:
        self._snapshot = snapshot


class JsonNewArrivalStore:
    """읽을 때 파일이 없거나 형식이 맞지 않으면 None(다시 수집)."""

    def __init__(self, path: str | Path | None = None) -> None:
        self.path = Path(path or os.environ.get("TINT_NEW_ARRIVALS_INDEX") or DEFAULT_INDEX)
        self._lock = threading.Lock()
        self._cache: NewArrivalSnapshot | None = None

    def load(self) -> NewArrivalSnapshot | None:
        with self._lock:
            if self._cache is None and self.path.exists():
                try:
                    self._cache = snapshot_from_dict(
                        json.loads(self.path.read_text(encoding="utf-8"))
                    )
                except (ValueError, KeyError, TypeError):
                    self._cache = None
            return self._cache

    def save(self, snapshot: NewArrivalSnapshot) -> None:
        with self._lock:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.path.with_suffix(".tmp")
            tmp.write_text(
                json.dumps(snapshot_to_dict(snapshot), ensure_ascii=False), encoding="utf-8"
            )
            tmp.replace(self.path)  # 쓰는 도중 읽어도 깨진 파일을 보지 않게 바꿔치기
            self._cache = snapshot


def snapshot_to_dict(snapshot: NewArrivalSnapshot) -> dict[str, Any]:
    data = asdict(snapshot)
    data["schema"] = SCHEMA_VERSION
    data["updated_at"] = snapshot.updated_at.isoformat()
    data["window_from"] = snapshot.window_from.isoformat()
    data["window_to"] = snapshot.window_to.isoformat()
    for doc in data["docs"]:
        launched = doc["arrival"]["launched_at"]
        doc["arrival"]["launched_at"] = launched.isoformat() if launched else None
    return data


def snapshot_from_dict(data: dict[str, Any]) -> NewArrivalSnapshot:
    if data.get("schema") != SCHEMA_VERSION:
        raise ValueError("색인 형식 버전이 다릅니다.")
    docs = []
    for doc in data["docs"]:
        raw = doc["arrival"]
        arrival = NewArrival(
            **{
                **raw,
                "shades": tuple(raw["shades"]),
                "sources": tuple(raw["sources"]),
                "season_picks": {k: tuple(v) for k, v in raw["season_picks"].items()},
                "launched_at": date.fromisoformat(raw["launched_at"])
                if raw["launched_at"]
                else None,
            }
        )
        shades = tuple(
            NewArrivalShade(**{**s, "lab": tuple(s["lab"]), "tone_tags": tuple(s["tone_tags"])})
            for s in doc["shades"]
        )
        embedding = tuple(doc["embedding"]) if doc["embedding"] else None
        docs.append(
            NewArrivalDoc(
                id=doc["id"], arrival=arrival, shades=shades, text=doc["text"], embedding=embedding
            )
        )
    return NewArrivalSnapshot(
        updated_at=datetime.fromisoformat(data["updated_at"]),
        collected_by=data["collected_by"],
        window_from=date.fromisoformat(data["window_from"]),
        window_to=date.fromisoformat(data["window_to"]),
        docs=docs,
        embed_model=data.get("embed_model"),
        search_queries=tuple(data.get("search_queries") or ()),
        excluded=list(data.get("excluded") or []),
        last_error=data.get("last_error"),
    )
