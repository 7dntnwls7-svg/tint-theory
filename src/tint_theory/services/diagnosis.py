"""Diagnosis 서비스: 퍼스널컬러·피부 분석 결과를 수치로 받아 저장하고 Beauty ID를 갱신한다.

- personal_color + camera: 온디바이스 파이프라인이 낸 지표(톤 id·신뢰도 포함)를 검증·저장한다.
  서버는 사진을 받지 않으므로 재분류하지 않는다.
- personal_color + self: 셀프 진단 4문항(혈관 색·액세서리·피부 밝기·립 컬러)을 규칙으로 판정한다.
- skin + camera: 광택·홍조·색소 지표로 바우만 4축 중 3축(O/D, S/R, P/N)을 정한다.
  주름(W/T)은 사진 한 장의 색 지표로 판단하지 않으므로 '?'로 둔다.
- skin + self: 피부 질문 답(자기 보고)으로 바우만 4축을 정한다.
- skin + model: 기기 안 엔진(파인튜닝 ResNet18)이 사진으로 낸 4축 확률(0~1)만 받아 4축을 정한다.
  서버는 사진을 받지 않으며, 결과는 모델 추정 타입이지 피부 측정값이 아니다.
"""

from __future__ import annotations

import uuid
from typing import Any

from tint_theory.core.tones import TONES, Season, SubTone, get_tone, tone_id_for
from tint_theory.models import Diagnosis
from tint_theory.repositories.memory import RecordRepository
from tint_theory.services.errors import ConsentRequiredError, InvalidInputError
from tint_theory.services.events import EventLog
from tint_theory.services.profile import ProfileService

LOW_CONFIDENCE = 0.6

SELF_QUESTIONS: dict[str, tuple[str, ...]] = {
    "vein": ("blue", "purple", "green", "mixed"),
    "accessory": ("silver", "gold", "both"),
    "skin_brightness": ("light", "medium", "deep"),
    # nude_beige·none은 웜/쿨 근거가 약해 중립(0) 투표로 둔다. fuchsia_plum은 쿨 계열.
    "lip_color": (
        "coral_peach",
        "rose_pink",
        "nude_beige",
        "brick_brown",
        "red_berry",
        "fuchsia_plum",
        "none",
    ),
}
_VEIN_VOTE = {"blue": -1, "purple": -1, "green": 1, "mixed": 0}
_ACCESSORY_VOTE = {"silver": -1, "gold": 1, "both": 0}
_LIP_VOTE = {
    "coral_peach": 1,
    "brick_brown": 1,
    "rose_pink": -1,
    "red_berry": -1,
    "fuchsia_plum": -1,
    "nude_beige": 0,
    "none": 0,
}
_DEEP_COOL_LIPS = ("red_berry", "fuchsia_plum")
_VIVID_LIPS = ("coral_peach", "red_berry", "fuchsia_plum")


def judge_self_diagnosis(answers: dict[str, str]) -> dict[str, Any]:
    """셀프 진단 규칙. 웜/쿨은 세 문항의 투표, 계절·서브톤은 밝기와 립 선호로 정한다."""
    for key, options in SELF_QUESTIONS.items():
        if answers.get(key) not in options:
            raise InvalidInputError(f"셀프 진단 '{key}' 답은 {options} 중 하나여야 합니다.")
    votes = [
        _VEIN_VOTE[answers["vein"]],
        _ACCESSORY_VOTE[answers["accessory"]],
        _LIP_VOTE[answers["lip_color"]],
    ]
    warmth = sum(votes) / 3
    warm = warmth > 0 or (warmth == 0 and answers["lip_color"] in ("coral_peach", "brick_brown"))
    brightness, lip = answers["skin_brightness"], answers["lip_color"]

    if warm:
        season = Season.AUTUMN if brightness == "deep" or lip == "brick_brown" else Season.SPRING
    else:
        season = Season.WINTER if brightness == "deep" or lip in _DEEP_COOL_LIPS else Season.SUMMER

    if brightness == "light":
        sub = SubTone.LIGHT
    elif brightness == "deep":
        sub = SubTone.DEEP
    else:
        sub = SubTone.BRIGHT if lip in _VIVID_LIPS else SubTone.MUTE

    sign = 1 if warm else -1
    agreement = sum(1 for v in votes if v == sign) / 3
    # 자가 응답은 측정보다 불확실하므로 최대 0.8로 제한한다.
    confidence = round(0.4 + 0.4 * agreement, 4)
    tone = get_tone(tone_id_for(season, sub))
    return {
        "tone_id": tone.id,
        "label": tone.label_ko,
        "undertone": "warm" if warm else "cool",
        "warmth": round(warmth, 4),
        "confidence": confidence,
    }


def judge_skin(metrics: dict[str, float]) -> dict[str, Any]:
    """광택·홍조·색소(0~1)로 바우만 3축을 정하고 주름 축은 미측정으로 둔다."""
    for key in ("shine", "redness", "pigmentation"):
        value = metrics.get(key)
        if value is None or not 0.0 <= float(value) <= 1.0:
            raise InvalidInputError(f"피부 지표 '{key}'는 0~1 사이 숫자여야 합니다.")
    oily = "O" if metrics["shine"] >= 0.5 else "D"
    sensitive = "S" if metrics["redness"] >= 0.5 else "R"
    pigmented = "P" if metrics["pigmentation"] >= 0.5 else "N"
    margins = [abs(float(metrics[k]) - 0.5) * 2 for k in ("shine", "redness", "pigmentation")]
    return {
        "bauman": f"{oily}{sensitive}{pigmented}?",
        "axes": {
            "oily_dry": oily,
            "sensitive_resistant": sensitive,
            "pigmented_non": pigmented,
            "wrinkle": None,
        },
        "note": "주름(W/T) 축은 사진 색 지표로 판단하지 않아 '?'로 둡니다.",
        "confidence": round(0.5 + 0.5 * sum(margins) / 3, 4),
    }


_OIL_SCORE = {"very_tight": 0, "slightly_tight": 1, "t_zone_shiny": 2, "all_shiny": 3}
_FREQ_SCORE = {"never": 0, "sometimes": 1, "often": 2, "always": 3}
_PIGMENT_SCORE = {"rarely": 0, "few_weeks": 1, "one_two_months": 2, "months": 3}
_WRINKLE_SCORE = {"rarely": 0, "fades_fast": 1, "after_sleep": 2, "stays": 3}
# 타입 글자별로 찾아볼 성분(설계 추정치 안내). S면 레티놀은 빼고 펩타이드만 권한다.
SKIN_INGREDIENTS = {
    "D": ("세라마이드", "히알루론산"),
    "O": ("BHA", "녹차"),
    "S": ("판테놀", "시카"),
    "P": ("나이아신아마이드", "비타민C"),
    "W": ("펩타이드", "레티놀"),
}


def judge_skin_self(answers: dict[str, Any]) -> dict[str, Any]:
    """피부 질문 답(자기 보고)으로 바우만 4축과 축별 점수(0~1, O·S·P·W 쪽일수록 1)를 정한다."""
    try:
        scores = {
            "oily": _OIL_SCORE[answers["oil"]] / 3,
            "sensitive": sum(_FREQ_SCORE[answers[k]] for k in ("sting", "breakout", "flush")) / 9,
            "pigmented": _PIGMENT_SCORE[answers["pigment_marks"]] / 3,
            "wrinkled": _WRINKLE_SCORE[answers["wrinkle_marks"]] / 3,
        }
    except KeyError as exc:
        raise InvalidInputError(f"피부 질문 답이 올바르지 않습니다: {exc}") from None
    return _bauman_result(scores, "질문 답(자기 보고)으로 정한 타입이며 피부 측정값이 아닙니다.")


SKIN_MODEL_AXES = ("oily", "sensitive", "pigmented", "wrinkled")


def judge_skin_model(scores: dict[str, Any]) -> dict[str, Any]:
    """사진 → 파인튜닝 ResNet18(기기 안 엔진)이 낸 축별 확률(0~1, O·S·P·W 쪽)로 바우만 4축을 정한다."""
    values: dict[str, float] = {}
    for key in SKIN_MODEL_AXES:
        value = scores.get(key)
        if (
            isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not 0.0 <= float(value) <= 1.0
        ):
            raise InvalidInputError(f"피부 모델 점수 '{key}'는 0~1 사이 숫자여야 합니다.")
        values[key] = float(value)
    return _bauman_result(
        values, "사진으로 파인튜닝 ResNet18이 추정한 타입이며 피부 측정값이 아닙니다."
    )


def _bauman_result(scores: dict[str, float], note: str) -> dict[str, Any]:
    """축별 점수(O·S·P·W 쪽일수록 1) → 바우만 글자·찾아볼 성분·신뢰도(0.5 경계에서 멀수록 높음)."""
    letters = {
        "oily_dry": "O" if scores["oily"] >= 0.5 else "D",
        "sensitive_resistant": "S" if scores["sensitive"] >= 0.5 else "R",
        "pigmented_non": "P" if scores["pigmented"] >= 0.5 else "N",
        "wrinkle": "W" if scores["wrinkled"] >= 0.5 else "T",
    }
    bauman = "".join(letters.values())
    ingredients = [
        name
        for letter in bauman
        for name in SKIN_INGREDIENTS.get(letter, ())
        if not (name == "레티놀" and "S" in bauman)
    ]
    margins = [abs(v - 0.5) * 2 for v in scores.values()]
    return {
        "bauman": bauman,
        "axes": letters,
        "scores": {k: round(v, 4) for k, v in scores.items()},
        "ingredients": ingredients,
        "note": note,
        "confidence": round(0.5 + 0.5 * sum(margins) / len(margins), 4),
    }


BODY_TYPES = {"straight": "스트레이트", "wave": "웨이브", "natural": "내추럴"}
BODY_QUESTIONS = ("wrist", "collarbone", "flesh", "waist", "style")


def judge_body_self(answers: dict[str, Any]) -> dict[str, Any]:
    """체형 5문항(자기 보고) 다수결. 동점이면 앞 문항(골격을 묻는 손목부터)에서 먼저 고른 체형."""
    picked = [answers.get(q) for q in BODY_QUESTIONS]
    if any(p not in BODY_TYPES for p in picked):
        raise InvalidInputError(f"체형 답은 {sorted(BODY_TYPES)} 중 하나여야 합니다.")
    votes = {t: picked.count(t) for t in BODY_TYPES}
    top = max(picked, key=lambda t: (votes[t], -picked.index(t)))
    return {
        "body_type": top,
        "label": BODY_TYPES[top],
        "match": votes[top],
        "total": len(picked),
        "votes": votes,
        "note": "질문 답(자기 보고)으로 정한 체형이며 측정값이 아닙니다.",
        "confidence": round(votes[top] / len(picked), 4),
    }


def judge_body_manual(choice: dict[str, Any]) -> dict[str, Any]:
    body_type = choice.get("body_type")
    if body_type not in BODY_TYPES:
        raise InvalidInputError(f"체형은 {sorted(BODY_TYPES)} 중 하나여야 합니다.")
    return {
        "body_type": body_type,
        "label": BODY_TYPES[body_type],
        "note": "사용자가 직접 고른 체형입니다.",
        "confidence": 1.0,
    }


class DiagnosisService:
    def __init__(
        self, records: RecordRepository, profiles: ProfileService, events: EventLog
    ) -> None:
        self._records = records
        self._profiles = profiles
        self._events = events

    def submit(
        self, user_id: str, diagnosis_type: str, method: str, metrics: dict[str, Any], consent: bool
    ) -> Diagnosis:
        if not consent:
            raise ConsentRequiredError("진단 결과는 동의(consent=true)가 있어야 저장합니다.")
        if diagnosis_type == "personal_color" and method == "camera":
            result, confidence = self._camera_personal_color(metrics)
            suggest = confidence < LOW_CONFIDENCE
        elif diagnosis_type == "personal_color" and method == "self":
            result = judge_self_diagnosis(metrics)
            confidence = result["confidence"]
            suggest = False  # 이미 셀프 진단이다
        elif diagnosis_type == "skin" and method == "camera":
            result = judge_skin(metrics)
            confidence = result["confidence"]
            suggest = False
        elif diagnosis_type == "skin" and method in ("self", "model"):
            result = (judge_skin_self if method == "self" else judge_skin_model)(metrics)
            confidence = result["confidence"]
            suggest = False
        elif diagnosis_type == "body" and method in ("self", "manual"):
            result = (judge_body_self if method == "self" else judge_body_manual)(metrics)
            confidence = result["confidence"]
            suggest = False
        else:
            raise InvalidInputError(
                f"지원하지 않는 진단 조합입니다: type={diagnosis_type}, method={method}"
            )

        diagnosis = Diagnosis(
            id=f"dg_{uuid.uuid4().hex[:12]}",
            user_id=user_id,
            type=diagnosis_type,
            method=method,
            metrics=dict(metrics),
            result=result,
            confidence=confidence,
            suggest_self_diagnosis=suggest,
        )
        self._records.add_diagnosis(diagnosis)
        if diagnosis_type == "personal_color":
            self._profiles.apply_personal_color(diagnosis)
        elif diagnosis_type == "skin":
            self._profiles.apply_skin(diagnosis)
        else:
            self._profiles.apply_body(diagnosis)
        self._events.record(
            "diagnosis_saved",
            user_id,
            diagnosis_id=diagnosis.id,
            type=diagnosis_type,
            method=method,
            confidence=confidence,
        )
        return diagnosis

    @staticmethod
    def _camera_personal_color(metrics: dict[str, Any]) -> tuple[dict[str, Any], float]:
        tone_id = metrics.get("tone_id")
        if tone_id not in TONES:
            raise InvalidInputError(
                "camera 진단 지표에는 온디바이스 분류 결과 tone_id(16톤 중 하나)가 필요합니다."
            )
        confidence = float(metrics.get("confidence", -1))
        if not 0.0 <= confidence <= 1.0:
            raise InvalidInputError("confidence는 0~1 사이여야 합니다.")
        tone = get_tone(tone_id)
        warmth = metrics.get("warmth")
        undertone = tone.undertone.value
        if warmth is not None and abs(float(warmth)) < 0.1:
            undertone = "neutral"
        return {"tone_id": tone.id, "label": tone.label_ko, "undertone": undertone}, confidence
