"""이벤트 로그(Event Log): 스캔·추천·피드백·링크 클릭 같은 행동 기록.

추천 가중치 조정과 A/B 분석의 원천 데이터다. 이미지나 원문 텍스트는 남기지 않고 id·수치만 남긴다.
"""

from __future__ import annotations

from typing import Any

from tint_theory.models import Event
from tint_theory.repositories.memory import RecordRepository


class EventLog:
    def __init__(self, records: RecordRepository) -> None:
        self._records = records

    def record(self, event_type: str, user_id: str | None, **payload: Any) -> Event:
        event = Event(type=event_type, user_id=user_id, payload=payload)
        self._records.add_event(event)
        return event

    def list(self, event_type: str | None = None) -> list[Event]:
        return self._records.list_events(event_type)
