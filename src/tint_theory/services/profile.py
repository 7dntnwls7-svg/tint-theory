"""Profile · Beauty ID 서비스: 톤·피부·호수·체형 수치를 사용자별로 보관한다.

진단 기록과 Beauty ID는 동의 기반이며 `delete_beauty_id`로 언제든 함께 지운다.
"""

from __future__ import annotations

from typing import Any

from tint_theory.core.tones import get_tone
from tint_theory.models import BeautyProfile, Diagnosis, utcnow
from tint_theory.repositories.memory import CatalogRepository, RecordRepository, UserRepository
from tint_theory.services.errors import NotFoundError, ProfileRequiredError
from tint_theory.services.shade_conversion import BASE_HOSU_SOURCE, estimate_base_hosu


class ProfileService:
    def __init__(
        self, users: UserRepository, records: RecordRepository, catalog: CatalogRepository
    ) -> None:
        self._users = users
        self._records = records
        self._catalog = catalog

    def get_or_create(self, user_id: str) -> BeautyProfile:
        self._users.get_or_create(user_id)
        profile = self._users.get_profile(user_id)
        if profile is None:
            profile = BeautyProfile(user_id=user_id)
            self._users.save_profile(profile)
        return profile

    def require(self, user_id: str) -> BeautyProfile:
        profile = self._users.get_profile(user_id)
        if profile is None:
            raise ProfileRequiredError(
                "Beauty ID가 없습니다. 먼저 POST /diagnoses로 진단을 저장하세요."
            )
        return profile

    def apply_personal_color(self, diagnosis: Diagnosis) -> BeautyProfile:
        profile = self.get_or_create(diagnosis.user_id)
        tone = get_tone(diagnosis.result["tone_id"])
        profile.tone_id = tone.id
        profile.season = tone.season.value
        profile.undertone = diagnosis.result.get("undertone", tone.undertone.value)
        profile.tone_confidence = diagnosis.confidence
        metrics = diagnosis.metrics
        if {"skin_l", "skin_a", "skin_b"} <= metrics.keys():
            profile.skin_lab = (metrics["skin_l"], metrics["skin_a"], metrics["skin_b"])
            profile.skin_ita = metrics.get("skin_ita")
            profile.base_hosu = estimate_base_hosu(metrics["skin_l"])
            profile.base_hosu_source = BASE_HOSU_SOURCE
        profile.last_diagnosis_id = diagnosis.id
        profile.updated_at = utcnow()
        self._users.save_profile(profile)
        return profile

    def apply_skin(self, diagnosis: Diagnosis) -> BeautyProfile:
        profile = self.get_or_create(diagnosis.user_id)
        profile.bauman = diagnosis.result["bauman"]
        profile.last_diagnosis_id = diagnosis.id
        profile.updated_at = utcnow()
        self._users.save_profile(profile)
        return profile

    def apply_body(self, diagnosis: Diagnosis) -> BeautyProfile:
        profile = self.get_or_create(diagnosis.user_id)
        profile.body_type = diagnosis.result["body_type"]
        profile.last_diagnosis_id = diagnosis.id
        profile.updated_at = utcnow()
        self._users.save_profile(profile)
        return profile

    def update_preferences(
        self, user_id: str, caution_ingredients: list[str] | None, body_type: str | None
    ) -> BeautyProfile:
        profile = self.get_or_create(user_id)
        if caution_ingredients is not None:
            profile.caution_ingredients = sorted(
                {i.strip() for i in caution_ingredients if i.strip()}
            )
        if body_type is not None:
            profile.body_type = body_type
        profile.updated_at = utcnow()
        self._users.save_profile(profile)
        return profile

    def add_to_pouch(self, user_id: str, shade_id: str) -> BeautyProfile:
        if self._catalog.get_shade(shade_id) is None:
            raise NotFoundError(f"쉐이드가 없습니다: {shade_id}")
        profile = self.get_or_create(user_id)
        if shade_id not in profile.pouch:
            profile.pouch.append(shade_id)
        self._users.save_profile(profile)
        return profile

    def beauty_id(self, user_id: str) -> dict[str, Any]:
        profile = self.require(user_id)
        tone = get_tone(profile.tone_id) if profile.tone_id else None
        return {
            "user_id": profile.user_id,
            "tone": None
            if tone is None
            else {
                "id": tone.id,
                "label": tone.label_ko,
                "season": tone.season.value,
                "sub": tone.sub.value,
                "confidence": profile.tone_confidence,
            },
            "undertone": profile.undertone,
            "skin": {
                "lab": list(profile.skin_lab) if profile.skin_lab else None,
                "ita": profile.skin_ita,
                "bauman": profile.bauman,
            },
            "base_hosu": profile.base_hosu,
            "base_hosu_source": profile.base_hosu_source,
            "body_type": profile.body_type,
            "caution_ingredients": profile.caution_ingredients,
            "pouch": profile.pouch,
            "diagnosis_count": len(self._records.list_diagnoses(user_id)),
            "updated_at": profile.updated_at.isoformat(),
        }

    def delete_beauty_id(self, user_id: str) -> dict[str, int]:
        """동의 철회: Beauty ID와 이 사용자의 모든 기록을 지운다.

        진단·무드·스캔·추천 기록, 피드백으로 학습된 가중치, '안 어울려요' 목록, 이벤트 로그까지
        `RecordRepository.purge_user`로 함께 지운다. 이벤트는 익명화하지 않고 삭제한다.
        """
        had_profile = self._users.get_profile(user_id) is not None
        removed = self._records.purge_user(user_id)
        self._users.delete_user(user_id)
        return {
            "profile_deleted": int(had_profile),
            **{f"{k}_deleted": v for k, v in removed.items()},
        }
