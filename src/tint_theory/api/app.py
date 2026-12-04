"""FastAPI 앱 조립.

개인정보 원칙을 HTTP 경계에서 한 번 더 강제한다.
- multipart/·image/·application/octet-stream 본문은 415로 거부(사진 업로드 차단).
- 본문 64KB 초과는 413(수치 payload는 수 KB면 충분하다; base64 이미지 우회 차단).
  Content-Length만 믿지 않고, chunked 전송까지 막도록 본문 스트림을 누적하며 센다.
- 422 응답에 입력값(input)을 되돌려 주지 않는다. NaN은 JSON으로 직렬화할 수 없어 500이 나고,
  긴 문자열을 그대로 반사할 이유도 없다.
"""

from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.datastructures import Headers
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from tint_theory import __version__
from tint_theory.api.deps import Container, build_container
from tint_theory.api.routers import (
    benefits,
    diagnoses,
    me,
    mood_logs,
    products,
    promotions,
    recommendations,
    scans,
    shade_conversions,
)
from tint_theory.services.errors import (
    ConsentRequiredError,
    ExternalServiceError,
    InvalidInputError,
    NotFoundError,
    ProfileRequiredError,
    ServiceError,
)

MAX_BODY_BYTES = 64 * 1024
BLOCKED_CONTENT_TYPES = ("multipart/", "image/", "application/octet-stream")

_STATUS: dict[type[ServiceError], int] = {
    NotFoundError: 404,
    ProfileRequiredError: 409,
    ConsentRequiredError: 403,
    InvalidInputError: 422,
    ExternalServiceError: 503,
}


def _reject(status: int, detail: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"detail": detail})


class PrivacyGuardMiddleware:
    """이미지 본문 차단(415)과 본문 크기 제한(413)을 ASGI 단계에서 강제한다.

    `request.stream()`으로 본문을 끝까지 누적하며 MAX_BODY_BYTES를 넘는 순간 413을 낸다.
    통과한 본문은 한 번에 다시 흘려보내(replay) 이후 핸들러가 평소처럼 읽을 수 있게 한다.
    """

    def __init__(self, app: ASGIApp, max_body_bytes: int = MAX_BODY_BYTES) -> None:
        self.app = app
        self.max_body_bytes = max_body_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        headers = Headers(scope=scope)
        if headers.get("content-type", "").lower().startswith(BLOCKED_CONTENT_TYPES):
            response = _reject(
                415,
                "이미지·파일 업로드는 받지 않습니다. 온디바이스 분석 수치(JSON)만 보내 주세요.",
            )
            await response(scope, receive, send)
            return
        too_large = _reject(413, "요청 본문이 너무 큽니다(최대 64KB).")
        declared = headers.get("content-length", "")
        if declared.isdigit() and int(declared) > self.max_body_bytes:
            await too_large(scope, receive, send)
            return

        body = bytearray()
        async for chunk in Request(scope, receive).stream():
            body.extend(chunk)
            if len(body) > self.max_body_bytes:
                await too_large(scope, receive, send)
                return

        replayed = False

        async def replay() -> Message:
            nonlocal replayed
            if not replayed:
                replayed = True
                return {"type": "http.request", "body": bytes(body), "more_body": False}
            return await receive()

        await self.app(scope, replay, send)


def create_app(container: Container | None = None) -> FastAPI:
    app = FastAPI(
        title="Tint Theory API (LIP PICK)",
        version=__version__,
        description="퍼스널컬러 립 추천 백엔드. 서버는 얼굴 사진을 받지 않고 온디바이스 분석 수치만 받습니다.",
    )
    app.state.container = container or build_container()

    app.add_middleware(PrivacyGuardMiddleware)

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
        errors = [{k: v for k, v in e.items() if k != "input"} for e in exc.errors()]
        return JSONResponse(status_code=422, content={"detail": jsonable_encoder(errors)})

    @app.exception_handler(ServiceError)
    async def service_error_handler(_: Request, exc: ServiceError) -> JSONResponse:
        status = next((code for cls, code in _STATUS.items() if isinstance(exc, cls)), 400)
        return JSONResponse(status_code=status, content={"detail": str(exc)})

    for module in (
        diagnoses,
        me,
        recommendations,
        scans,
        products,
        shade_conversions,
        promotions,
        benefits,
        mood_logs,
    ):
        app.include_router(module.router)
    return app
