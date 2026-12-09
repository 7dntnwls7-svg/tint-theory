"""저장소 프로토콜과 인메모리 구현.

서비스는 프로토콜에만 의존한다. 이후 Postgres(User DB)·Product DB 구현을 같은 메서드로 추가하면
서비스 코드는 바뀌지 않는다. 인메모리 구현은 프로세스가 끝나면 사라진다.
"""

from __future__ import annotations

from collections import defaultdict
from typing import Protocol

from tint_theory.models import (
    BeautyProfile,
    Diagnosis,
    Event,
    MoodLog,
    Product,
    Recommendation,
    Scan,
    Shade,
    SkincareProduct,
    User,
)


class CatalogRepository(Protocol):
    def list_products(self, category: str | None = None) -> list[Product]: ...
    def get_product(self, product_id: str) -> Product | None: ...
    def list_shades(self, category: str | None = None) -> list[Shade]: ...
    def get_shade(self, shade_id: str) -> Shade | None: ...
    def find_by_gtin(self, gtin: str) -> Product | None: ...
    def save_product(self, product: Product) -> None: ...
    def list_skincare(self) -> list[SkincareProduct]: ...


class UserRepository(Protocol):
    def get_or_create(self, user_id: str) -> User: ...
    def get_profile(self, user_id: str) -> BeautyProfile | None: ...
    def save_profile(self, profile: BeautyProfile) -> None: ...
    def delete_profile(self, user_id: str) -> None: ...
    def delete_user(self, user_id: str) -> None: ...


class RecordRepository(Protocol):
    """사용자별 기록(진단·무드·스캔·추천)과 이벤트 로그."""

    def add_diagnosis(self, diagnosis: Diagnosis) -> None: ...
    def list_diagnoses(self, user_id: str) -> list[Diagnosis]: ...
    def delete_diagnoses(self, user_id: str) -> int: ...
    def add_mood_log(self, log: MoodLog) -> None: ...
    def list_mood_logs(self, user_id: str) -> list[MoodLog]: ...
    def delete_mood_logs(self, user_id: str) -> int: ...
    def add_scan(self, scan: Scan) -> None: ...
    def add_recommendation(self, recommendation: Recommendation) -> None: ...
    def get_recommendation(self, recommendation_id: str) -> Recommendation | None: ...
    def get_weights(self, user_id: str) -> dict[str, float] | None: ...
    def save_weights(self, user_id: str, weights: dict[str, float]) -> None: ...
    def get_disliked(self, user_id: str) -> set[str]: ...
    def add_disliked(self, user_id: str, shade_id: str) -> None: ...
    def has_feedback(self, user_id: str, key: tuple[str, str, str]) -> bool: ...
    def add_feedback(self, user_id: str, key: tuple[str, str, str]) -> None: ...
    def add_event(self, event: Event) -> None: ...
    def list_events(self, event_type: str | None = None) -> list[Event]: ...
    def delete_events(self, user_id: str, event_types: tuple[str, ...] | None = None) -> int: ...
    def purge_user(self, user_id: str) -> dict[str, int]: ...
    def footprint(self, user_id: str) -> dict[str, int]: ...


class InMemoryCatalogRepository:
    def __init__(
        self,
        products: list[Product],
        shades: list[Shade],
        skincare: list[SkincareProduct] | None = None,
    ) -> None:
        self._products = {p.id: p for p in products}
        self._shades = {s.id: s for s in shades}
        self._skincare = list(skincare or [])

    def list_skincare(self) -> list[SkincareProduct]:
        return list(self._skincare)

    def list_products(self, category: str | None = None) -> list[Product]:
        return [p for p in self._products.values() if category is None or p.category == category]

    def get_product(self, product_id: str) -> Product | None:
        return self._products.get(product_id)

    def list_shades(self, category: str | None = None) -> list[Shade]:
        if category is None:
            return list(self._shades.values())
        return [
            s for s in self._shades.values() if self._products[s.product_id].category == category
        ]

    def get_shade(self, shade_id: str) -> Shade | None:
        return self._shades.get(shade_id)

    def find_by_gtin(self, gtin: str) -> Product | None:
        return next((p for p in self._products.values() if p.gtin == gtin), None)

    def save_product(self, product: Product) -> None:
        self._products[product.id] = product


class InMemoryUserRepository:
    def __init__(self) -> None:
        self._users: dict[str, User] = {}
        self._profiles: dict[str, BeautyProfile] = {}

    def get_or_create(self, user_id: str) -> User:
        return self._users.setdefault(user_id, User(id=user_id))

    def get_profile(self, user_id: str) -> BeautyProfile | None:
        return self._profiles.get(user_id)

    def save_profile(self, profile: BeautyProfile) -> None:
        self._profiles[profile.user_id] = profile

    def delete_profile(self, user_id: str) -> None:
        self._profiles.pop(user_id, None)

    def delete_user(self, user_id: str) -> None:
        """사용자 계정 흔적(User, BeautyProfile)을 모두 지운다."""
        self._profiles.pop(user_id, None)
        self._users.pop(user_id, None)


class InMemoryRecordRepository:
    def __init__(self) -> None:
        self._diagnoses: dict[str, list[Diagnosis]] = defaultdict(list)
        self._moods: dict[str, list[MoodLog]] = defaultdict(list)
        self._scans: list[Scan] = []
        self._recommendations: dict[str, Recommendation] = {}
        self._weights: dict[str, dict[str, float]] = {}
        self._disliked: dict[str, set[str]] = defaultdict(set)
        self._feedback: dict[str, set[tuple[str, str, str]]] = defaultdict(set)
        self._events: list[Event] = []

    def add_diagnosis(self, diagnosis: Diagnosis) -> None:
        self._diagnoses[diagnosis.user_id].append(diagnosis)

    def list_diagnoses(self, user_id: str) -> list[Diagnosis]:
        return list(self._diagnoses.get(user_id, []))

    def delete_diagnoses(self, user_id: str) -> int:
        return len(self._diagnoses.pop(user_id, []))

    def add_mood_log(self, log: MoodLog) -> None:
        self._moods[log.user_id].append(log)

    def list_mood_logs(self, user_id: str) -> list[MoodLog]:
        return list(self._moods.get(user_id, []))

    def delete_mood_logs(self, user_id: str) -> int:
        return len(self._moods.pop(user_id, []))

    def add_scan(self, scan: Scan) -> None:
        self._scans.append(scan)

    def add_recommendation(self, recommendation: Recommendation) -> None:
        self._recommendations[recommendation.id] = recommendation

    def get_recommendation(self, recommendation_id: str) -> Recommendation | None:
        return self._recommendations.get(recommendation_id)

    def get_weights(self, user_id: str) -> dict[str, float] | None:
        weights = self._weights.get(user_id)
        return dict(weights) if weights else None

    def save_weights(self, user_id: str, weights: dict[str, float]) -> None:
        self._weights[user_id] = dict(weights)

    def get_disliked(self, user_id: str) -> set[str]:
        return set(self._disliked.get(user_id, set()))

    def add_disliked(self, user_id: str, shade_id: str) -> None:
        self._disliked[user_id].add(shade_id)

    def has_feedback(self, user_id: str, key: tuple[str, str, str]) -> bool:
        return key in self._feedback.get(user_id, set())

    def add_feedback(self, user_id: str, key: tuple[str, str, str]) -> None:
        self._feedback[user_id].add(key)

    def add_event(self, event: Event) -> None:
        self._events.append(event)

    def list_events(self, event_type: str | None = None) -> list[Event]:
        return [e for e in self._events if event_type is None or e.type == event_type]

    def delete_events(self, user_id: str, event_types: tuple[str, ...] | None = None) -> int:
        """사용자의 이벤트를 지운다. event_types를 주면 그 종류만 지운다."""
        before = len(self._events)
        self._events = [
            e
            for e in self._events
            if not (e.user_id == user_id and (event_types is None or e.type in event_types))
        ]
        return before - len(self._events)

    def purge_user(self, user_id: str) -> dict[str, int]:
        """동의 철회: 이 사용자의 기록·학습된 가중치·피드백·이벤트를 모두 지운다."""
        recommendation_ids = [r.id for r in self._recommendations.values() if r.user_id == user_id]
        for rec_id in recommendation_ids:
            del self._recommendations[rec_id]
        scans_before = len(self._scans)
        self._scans = [s for s in self._scans if s.user_id != user_id]
        removed = {
            "diagnoses": len(self._diagnoses.pop(user_id, [])),
            "mood_logs": len(self._moods.pop(user_id, [])),
            "scans": scans_before - len(self._scans),
            "recommendations": len(recommendation_ids),
            "weights": int(self._weights.pop(user_id, None) is not None),
            "disliked": len(self._disliked.pop(user_id, set())),
            "feedback": len(self._feedback.pop(user_id, set())),
        }
        removed["events"] = self.delete_events(user_id)
        return removed

    def footprint(self, user_id: str) -> dict[str, int]:
        """이 사용자에 대해 남아 있는 기록 수(삭제 검증용)."""
        return {
            "diagnoses": len(self._diagnoses.get(user_id, [])),
            "mood_logs": len(self._moods.get(user_id, [])),
            "scans": sum(1 for s in self._scans if s.user_id == user_id),
            "recommendations": sum(
                1 for r in self._recommendations.values() if r.user_id == user_id
            ),
            "weights": int(user_id in self._weights),
            "disliked": len(self._disliked.get(user_id, set())),
            "feedback": len(self._feedback.get(user_id, set())),
            "events": sum(1 for e in self._events if e.user_id == user_id),
        }
