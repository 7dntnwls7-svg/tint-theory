"""의존성 조립(BFF 역할의 최소 구현): 저장소·서비스 컨테이너와 사용자 식별.

인증은 이 단계에서 `X-User-Id` 헤더로 대신한다. 실제 Auth(토큰 검증·외부 토큰 보관)는 BFF가 맡고,
외부 토큰은 이 서버로 넘어오지 않는다는 전제다.
"""

from __future__ import annotations

import os
import re
from dataclasses import dataclass
from pathlib import Path

from fastapi import Header, HTTPException, Request

from tint_theory.catalog.loader import DEFAULT_SOURCE, load_catalog, load_skincare
from tint_theory.repositories.memory import (
    InMemoryCatalogRepository,
    InMemoryRecordRepository,
    InMemoryUserRepository,
)
from tint_theory.repositories.new_arrivals import JsonNewArrivalStore, NewArrivalStore
from tint_theory.services.catalog import CatalogService, LinkProvider, OliveYoungSearchLinkProvider
from tint_theory.services.diagnosis import DiagnosisService
from tint_theory.services.events import EventLog
from tint_theory.services.gemini import GeminiClient
from tint_theory.services.mood_log import MoodLogService
from tint_theory.services.new_arrivals import (
    GeminiSearchCollector,
    NewArrivalCollector,
    NewArrivalService,
    SeedFileCollector,
)
from tint_theory.services.profile import ProfileService
from tint_theory.services.promotion import PromotionService
from tint_theory.services.recommendation import RecommendationConfig, RecommendationService
from tint_theory.services.scan import ScanService
from tint_theory.services.shade_conversion import ShadeConversionService
from tint_theory.services.skincare import SkincareService

USER_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


@dataclass
class Container:
    catalog_repo: InMemoryCatalogRepository
    users: InMemoryUserRepository
    records: InMemoryRecordRepository
    events: EventLog
    profiles: ProfileService
    diagnoses: DiagnosisService
    catalog: CatalogService
    conversion: ShadeConversionService
    moods: MoodLogService
    recommendations: RecommendationService
    scans: ScanService
    promotions: PromotionService
    skincare: SkincareService
    new_arrivals: NewArrivalService


def default_collector(gemini: GeminiClient | None) -> NewArrivalCollector:
    """`TINT_NEW_ARRIVALS_COLLECTOR=gemini`이고 키가 있으면 구글 검색 수집, 아니면 시드 파일."""
    if os.environ.get("TINT_NEW_ARRIVALS_COLLECTOR", "").strip() == "gemini" and gemini:
        return GeminiSearchCollector(gemini)
    return SeedFileCollector()


def build_container(
    catalog_path: str | Path | None = None,
    link_provider: LinkProvider | None = None,
    config: RecommendationConfig | None = None,
    new_arrival_store: NewArrivalStore | None = None,
    new_arrival_collector: NewArrivalCollector | None = None,
    gemini: GeminiClient | None = None,
) -> Container:
    path = catalog_path or os.environ.get("TINT_CATALOG_PATH") or DEFAULT_SOURCE
    seed = load_catalog(path)
    catalog_repo = InMemoryCatalogRepository(seed.products, seed.shades, load_skincare())
    users = InMemoryUserRepository()
    records = InMemoryRecordRepository()
    events = EventLog(records)
    profiles = ProfileService(users, records, catalog_repo)
    catalog = CatalogService(catalog_repo, link_provider or OliveYoungSearchLinkProvider(), events)
    conversion = ShadeConversionService(catalog_repo)
    moods = MoodLogService(records, catalog_repo, events)
    gemini = gemini or GeminiClient.from_env()
    return Container(
        catalog_repo=catalog_repo,
        users=users,
        records=records,
        events=events,
        profiles=profiles,
        diagnoses=DiagnosisService(records, profiles, events),
        catalog=catalog,
        conversion=conversion,
        moods=moods,
        recommendations=RecommendationService(
            catalog_repo, records, profiles, moods, events, config
        ),
        scans=ScanService(catalog_repo, users, records, catalog, profiles, conversion, events),
        promotions=PromotionService(catalog_repo, users),
        skincare=SkincareService(catalog_repo, profiles),
        new_arrivals=NewArrivalService(
            new_arrival_store or JsonNewArrivalStore(),
            new_arrival_collector or default_collector(gemini),
            profiles,
            gemini,
        ),
    )


def get_container(request: Request) -> Container:
    return request.app.state.container


def _validate_user_id(user_id: str) -> str:
    if not USER_ID_PATTERN.match(user_id):
        raise HTTPException(status_code=400, detail="X-User-Id는 영문·숫자·_·- 1~64자여야 합니다.")
    return user_id


def current_user(x_user_id: str | None = Header(default=None)) -> str:
    if not x_user_id:
        raise HTTPException(status_code=401, detail="X-User-Id 헤더가 필요합니다.")
    return _validate_user_id(x_user_id)


def optional_user(x_user_id: str | None = Header(default=None)) -> str | None:
    return _validate_user_id(x_user_id) if x_user_id else None
