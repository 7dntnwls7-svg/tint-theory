"""Mood Log 서비스: MOOD PICK 기록과 패턴.

무드마다 어울리는 립 색 방향(LCh 앵커, 설계 추정치)을 두고, 추천의 무드 점수와
`context=mood` 추천의 기준 색으로 쓴다. 기록은 동의 기반이며 언제든 지울 수 있다.

앱(Figma MOOD PICK)은 기분 5단계·감정 단어·영향 요인을 고른다. mood를 직접 주지 않으면
`resolve_mood`가 기분 단계와 감정 단어로 무드 5개 중 하나를 정한다(매핑은 설계 추정치).
"""

from __future__ import annotations

import uuid
from collections import Counter
from collections.abc import Sequence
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


# 감정 단어 → 무드(설계 추정치). 1~2단계(불쾌함)는 단어와 상관없이 calm(편안한 색)으로 둔다.
EMOTION_MOOD: dict[str, str] = {
    **dict.fromkeys(("차분함", "평온함", "여유", "무난함", "만족"), "calm"),
    **dict.fromkeys(("담담함", "무심함", "집중"), "chic"),
    **dict.fromkeys(("설렘", "사랑스러움", "행복"), "lovely"),
    **dict.fromkeys(("신남", "활기참"), "fresh"),
    **dict.fromkeys(("자신감", "뿌듯함", "감사"), "confident"),
}
_LEVEL_DEFAULT_MOOD = {1: "calm", 2: "calm", 3: "calm", 4: "lovely", 5: "lovely"}


def resolve_mood(level: int, emotions: Sequence[str]) -> str:
    """기분 단계와 감정 단어로 무드를 정한다. 가장 많이 가리킨 무드, 같으면 먼저 고른 단어 쪽."""
    if level <= 2:
        return "calm"
    picked = [EMOTION_MOOD[e] for e in emotions if e in EMOTION_MOOD]
    if not picked:
        return _LEVEL_DEFAULT_MOOD[level]
    counts = Counter(picked)
    return max(picked, key=lambda m: (counts[m], -picked.index(m)))


class MoodLogService:
    def __init__(
        self, records: RecordRepository, catalog: CatalogRepository, events: EventLog
    ) -> None:
        self._records = records
        self._catalog = catalog
        self._events = events

    def add(
        self,
        user_id: str,
        mood: str | None,
        shade_id: str | None,
        note: str | None,
        consent: bool,
        level: int | None = None,
        emotions: Sequence[str] = (),
        factors: Sequence[str] = (),
    ) -> MoodLog:
        if not consent:
            raise ConsentRequiredError("무드 기록은 동의(consent=true)가 있어야 저장합니다.")
        if level is not None and not 1 <= level <= 5:
            raise InvalidInputError("level은 1~5여야 합니다.")
        if mood is None:
            if level is None:
                raise InvalidInputError("mood 또는 level 중 하나는 있어야 합니다.")
            mood = resolve_mood(level, emotions)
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
            level=level,
            emotions=tuple(emotions),
            factors=tuple(factors),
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

    def history(self, user_id: str, limit: int = 30) -> list[MoodLog]:
        """최근 기록부터(기록 화면의 주간 흐름·최근 기록용)."""
        return list(reversed(self._records.list_mood_logs(user_id)))[:limit]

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
