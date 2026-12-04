"""공용 픽스처. 테스트마다 새 인메모리 컨테이너를 만든다."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from tint_theory.api.app import create_app
from tint_theory.api.deps import Container, build_container

USER = {"X-User-Id": "user_a"}

CAMERA_METRICS = {
    "skin_l": 66.0,
    "skin_a": 10.5,
    "skin_b": 19.0,
    "skin_ita": 40.1,
    "skin_hue": 61.1,
    "skin_chroma": 21.7,
    "warmth": 0.8,
    "shine": 0.2,
    "redness": 0.1,
    "pigmentation": 0.05,
    "quality_score": 1.0,
    "tone_id": "spring_bright",
    "confidence": 0.85,
    "lip_l": 55.0,
    "lip_a": 40.0,
    "lip_b": 30.0,
    "eye_l": 20.0,
    "contrast": 46.0,
}


@pytest.fixture
def container() -> Container:
    return build_container()


@pytest.fixture
def client(container: Container) -> TestClient:
    return TestClient(create_app(container))


@pytest.fixture
def diagnosed_client(client: TestClient) -> TestClient:
    """퍼스널컬러 진단(카메라 수치)이 저장된 사용자."""
    response = client.post(
        "/diagnoses",
        headers=USER,
        json={
            "type": "personal_color",
            "method": "camera",
            "metrics": CAMERA_METRICS,
            "consent": True,
        },
    )
    assert response.status_code == 201, response.text
    return client
