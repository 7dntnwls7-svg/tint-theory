"""POST /diagnoses — 진단 결과(수치)를 저장하고 Beauty ID를 갱신한다."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends

from tint_theory.api.deps import Container, current_user, get_container
from tint_theory.api.schemas import DiagnosisRequest

router = APIRouter(tags=["Diagnosis"])


@router.post("/diagnoses", status_code=201)
def create_diagnosis(
    body: DiagnosisRequest,
    user_id: str = Depends(current_user),
    container: Container = Depends(get_container),
) -> dict[str, Any]:
    diagnosis = container.diagnoses.submit(
        user_id, body.type, body.method, body.metrics, body.consent
    )
    return {
        "id": diagnosis.id,
        "type": diagnosis.type,
        "method": diagnosis.method,
        "result": diagnosis.result,
        "confidence": diagnosis.confidence,
        "suggest_self_diagnosis": diagnosis.suggest_self_diagnosis,
        "created_at": diagnosis.created_at.isoformat(),
        "beauty_id": container.profiles.beauty_id(user_id),
    }
