"""Mood Log 서비스: MOOD PICK 기록과 패턴.

무드마다 어울리는 립 색 방향(LCh 앵커, 설계 추정치)을 두고, 추천의 무드 점수와
`context=mood` 추천의 기준 색으로 쓴다. 기록은 동의 기반이며 언제든 지울 수 있다.
"""

from __future__ import annotations

import uuid
from collections import Counter
from dataclasses import dataclass
from typing import Any

from tint_theory.core.color import lch_to_lab
from tint_theory.models import MoodLog
from tint_theory.repositories.memory import CatalogRepository, RecordRepository
from tint_theory.services.errors import ConsentRequiredError, InvalidInputError, NotFoundError
from tint_theory.services.events import EventLog


@dataclass(frozen=True)
class Mood:
    id: str
    label_ko: str
    anchors: tuple[tuple[float, float, float], ...]


def _mood(mood_id: str, label: str, *lchs: tuple[float, float, float]) -> Mood:
    return Mood(mood_id, label, tuple(lch_to_lab(*lch) for lch in lchs))


MOODS: dict[str, Mood] = {
    m.id: m
    for m in (
        _mood("lovely", "러블리", (66, 42, 0), (68, 40, 30)),
        _mood("fresh", "산뜻", (70, 38, 45), (72, 32, 55)),
        _mood("calm", "차분", (58, 22, 20), (62, 20, 50)),
        _mood("chic", "시크", (40, 35, 350), (42, 30, 30)),
        _mood("confident", "당당", (45, 58, 22), (40, 48, 5)),
    )
}


class MoodLogService:
    def __init__(
        self, records: RecordRepository, catalog: CatalogRepository, events: EventLog
    ) -> None:
        self._records = records
        self._catalog = catalog
        self._events = events

    def add(
        self, user_id: str, mood: str, shade_id: str | None, note: str | None, consent: bool
    ) -> MoodLog:
        if not consent:
            raise ConsentRequiredError("무드 기록은 동의(consent=true)가 있어야 저장합니다.")
        if mood not in MOODS:
            raise InvalidInputError(f"mood는 {sorted(MOODS)} 중 하나여야 합니다.")
        if shade_id is not None and self._catalog.get_shade(shade_id) is None:
            raise NotFoundError(f"쉐이드가 없습니다: {shade_id}")
        log = MoodLog(
            id=f"ml_{uuid.uuid4().hex[:12]}",
            user_id=user_id,
            mood=mood,
            shade_id=shade_id,
            note=note,
        )
        self._records.add_mood_log(log)
        self._events.record("mood_logged", user_id, mood=mood, shade_id=shade_id)
        return log

    def pattern(self, user_id: str) -> dict[str, Any]:
        logs = self._records.list_mood_logs(user_id)
        counts = Counter(log.mood for log in logs)
        weekday = Counter(log.created_at.strftime("%a") for log in logs)
        return {
            "total": len(logs),
            "counts": dict(counts),
            "top_mood": counts.most_common(1)[0][0] if counts else None,
            "latest_mood": logs[-1].mood if logs else None,
            "by_weekday": dict(weekday),
        }

    def latest_mood(self, user_id: str) -> Mood | None:
        logs = self._records.list_mood_logs(user_id)
        return MOODS[logs[-1].mood] if logs else None

    def top_mood(self, user_id: str) -> Mood | None:
        top = self.pattern(user_id)["top_mood"]
        return MOODS[top] if top else None

    def delete_all(self, user_id: str) -> dict[str, int]:
        """무드 기록과 그 이벤트(mood_logged)를 함께 지운다(동의 철회)."""
        return {
            "mood_logs_deleted": self._records.delete_mood_logs(user_id),
            "events_deleted": self._records.delete_events(user_id, ("mood_logged",)),
        }
