"""기기 안 엔진 브리지(로컬 개발용): 웹 화면의 셀카를 받아 모델 추정 → 셀카 참고 결과 숫자만 돌려준다.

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
from typing import Protocol

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from tint_theory.core.errors import EngineUnavailable
from tint_theory.core.tones import CALIBRATION_DEVICES, Undertone
from tint_theory.vision.selfie import selfie_reference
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


class SkinToneEstimator(Protocol):
    def estimate_file(self, path: str, device: str) -> SkinToneModelEstimate: ...


def _error(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"code": code, "message": message})


def create_bridge_app(model: SkinToneEstimator | None = None) -> FastAPI:
    """model을 주지 않으면 환경변수(TINT_SKINTONE_*)로 KoreanSkinToneModel을 만든다."""
    estimator = model or KoreanSkinToneModel()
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

        fd, path = tempfile.mkstemp(prefix="tint_selfie_", suffix=suffix)
        try:
            with os.fdopen(fd, "wb") as handle:
                handle.write(body)
            body.clear()
            estimate = await run_in_threadpool(estimator.estimate_file, path, device)
        except FaceNotFound:
            return _error(422, "face_not_found", "사진에서 얼굴을 찾지 못했어요.")
        except (EngineUnavailable, subprocess.TimeoutExpired):
            # 내부 사유(경로·stderr)는 응답에 싣지 않는다.
            return _error(503, "engine_unavailable", "기기 안 분석 엔진을 쓸 수 없어요.")
        finally:
            body.clear()
            with contextlib.suppress(FileNotFoundError):
                os.remove(path)

        result = selfie_reference(estimate.lab, estimate.device, question, estimate.lab_source)
        return JSONResponse(result.to_dict())

    return app
