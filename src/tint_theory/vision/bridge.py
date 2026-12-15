"""기기 안 엔진 브리지(로컬 개발용): 웹 화면의 사진을 받아 모델 추정 → 숫자만 돌려준다.

- POST /ondevice/selfie: 피부톤 ResNet18 → 셀카 참고 결과(웜/쿨 등)
- POST /ondevice/skin: 피부진단 ResNet18 → 바우만 4축 확률(scores, 참고값)

실제 앱에서 온디바이스 엔진이 할 일을 PC에서 대신하는 **별도 프로세스**다(`tint ondevice serve`).
API 서버(`tint serve`, `api/`)와 섞지 않는다: API 서버는 사진을 받지 않고(415) vision을 import하지 않는다.

- 127.0.0.1에만 바인딩한다(CLI가 host를 바꾸지 못하게 고정).
- 요청 본문은 원본 바이트(image/jpeg·image/png, 최대 8MB). multipart를 쓰지 않는다.
- 받은 바이트는 임시 파일에 한 번 쓰고 모델 추정이 끝나면 finally에서 바로 지운다.
  사진·바이트·파일 경로를 로그로 남기지 않고, 응답에는 숫자와 출처 문자열만 넣는다.
- 모델을 못 쓰면 503 engine_unavailable, 얼굴을 못 찾으면 422 face_not_found. 휴리스틱으로 대신 판정하지 않는다.
"""

from __future__ import annotations

import contextlib
import os
import subprocess
import tempfile
from collections.abc import Callable
from typing import Protocol, TypeVar

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from tint_theory.core.errors import EngineUnavailable
from tint_theory.core.tones import CALIBRATION_DEVICES, Undertone
from tint_theory.vision.selfie import selfie_reference
from tint_theory.vision.skin4_model import KoreanSkin4Model, Skin4Estimate
from tint_theory.vision.skintone_model import (
    FaceNotFound,
    KoreanSkinToneModel,
    SkinToneModelEstimate,
)

BRIDGE_HOST = "127.0.0.1"
BRIDGE_PORT = 8001
MAX_IMAGE_BYTES = 8 * 1024 * 1024
IMAGE_TYPES = {"image/jpeg": ".jpg", "image/png": ".png"}
DEFAULT_SELFIE_DEVICE = "phone"  # Figma 00-9r "기준 · 폰 카메라"
EstimateT = TypeVar("EstimateT")
SKIN_NOTE = "사진으로 추정한 참고값이며 피부 측정값이 아니에요."


class SkinToneEstimator(Protocol):
    def estimate_file(self, path: str, device: str) -> SkinToneModelEstimate: ...


class Skin4Estimator(Protocol):
    def estimate_file(self, path: str) -> Skin4Estimate: ...


def _error(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"code": code, "message": message})


async def _run_on_image(
    request: Request, prefix: str, estimate: Callable[[str], EstimateT]
) -> EstimateT | JSONResponse:
    """원본 바이트 본문 검사 → 임시 파일 → estimate(path) → finally 삭제. 실패면 JSONResponse를 돌려준다.

    /ondevice/selfie와 /ondevice/skin이 같은 규칙(415·413·400·422·503, 사진·경로 미기록)을 쓴다.
    """
    content_type = request.headers.get("content-type", "").split(";")[0].strip().lower()
    suffix = IMAGE_TYPES.get(content_type)
    if suffix is None:
        return _error(415, "unsupported_media_type", "image/jpeg 또는 image/png만 받아요.")
    declared = request.headers.get("content-length")
    if declared is not None and declared.isdigit() and int(declared) > MAX_IMAGE_BYTES:
        return _error(413, "too_large", "사진이 8MB를 넘어요.")

    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > MAX_IMAGE_BYTES:
            body.clear()
            return _error(413, "too_large", "사진이 8MB를 넘어요.")
    if not body:
        return _error(400, "empty_body", "사진이 비어 있어요.")

    fd, path = tempfile.mkstemp(prefix=prefix, suffix=suffix)
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(body)
        body.clear()
        return await run_in_threadpool(estimate, path)
    except FaceNotFound:
        return _error(422, "face_not_found", "사진에서 얼굴을 찾지 못했어요.")
    except (EngineUnavailable, subprocess.TimeoutExpired):
        # 내부 사유(경로·stderr)는 응답에 싣지 않는다.
        return _error(503, "engine_unavailable", "기기 안 분석 엔진을 쓸 수 없어요.")
    finally:
        body.clear()
        with contextlib.suppress(FileNotFoundError):
            os.remove(path)


def create_bridge_app(
    model: SkinToneEstimator | None = None, skin_model: Skin4Estimator | None = None
) -> FastAPI:
    """모델을 주지 않으면 환경변수(TINT_SKINTONE_*)로 만든다.

    피부진단 모델(KoreanSkin4Model)은 /ondevice/skin 첫 요청 때 만든다.
    """
    estimator = model or KoreanSkinToneModel()
    skin_models: list[Skin4Estimator] = [skin_model] if skin_model is not None else []
    app = FastAPI(
        title="Tint Theory 기기 안 엔진 브리지", docs_url=None, redoc_url=None, openapi_url=None
    )

    @app.post("/ondevice/selfie")
    async def selfie(request: Request) -> JSONResponse:
        params = request.query_params
        device = params.get("device", DEFAULT_SELFIE_DEVICE)
        question = params.get("question_undertone") or None
        if device not in CALIBRATION_DEVICES:
            return _error(400, "invalid_device", f"device는 {CALIBRATION_DEVICES} 중 하나예요.")
        if question is not None and question not in tuple(Undertone):
            return _error(
                400, "invalid_undertone", "question_undertone은 warm·cool·neutral 중 하나예요."
            )
        estimate = await _run_on_image(
            request, "tint_selfie_", lambda path: estimator.estimate_file(path, device)
        )
        if isinstance(estimate, JSONResponse):
            return estimate
        result = selfie_reference(estimate.lab, estimate.device, question, estimate.lab_source)
        return JSONResponse(result.to_dict())

    @app.post("/ondevice/skin")
    async def skin(request: Request) -> JSONResponse:
        if not skin_models:
            skin_models.append(KoreanSkin4Model())
        estimate = await _run_on_image(request, "tint_skin_", skin_models[0].estimate_file)
        if isinstance(estimate, JSONResponse):
            return estimate
        return JSONResponse(
            {"scores": estimate.scores, "source": estimate.source, "note": SKIN_NOTE}
        )

    return app
