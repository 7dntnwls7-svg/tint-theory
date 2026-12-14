"""Gemini REST 클라이언트(신상 RAG의 검색 수집·임베딩·답변 생성).

새 의존성 없이 표준 라이브러리 `urllib`로 `generativelanguage.googleapis.com/v1beta`를 부른다.

키 원칙
- 키는 백엔드 환경변수 `GEMINI_API_KEY`(git에서 빠진 `.env`)에서만 읽는다. 웹 번들로 가는
  `VITE_` 변수는 쓰지 않는다.
- 키는 URL이 아니라 `x-goog-api-key` 헤더로만 보내고, 예외 메시지·로그에 넣지 않는다.

모델은 `GEMINI_MODEL`(기본 gemini-3.8-flash), `GEMINI_EMBED_MODEL`(기본 gemini-embedding-001)로
바꿀 수 있다. 실패는 모두 `ExternalServiceError`로 올려 API에서 503이 된다.
"""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from typing import Any

from tint_theory.services.errors import ExternalServiceError

API_BASE = "https://generativelanguage.googleapis.com/v1beta"
DEFAULT_MODEL = "gemini-3.8-flash"
DEFAULT_EMBED_MODEL = "gemini-embedding-001"
EMBED_DIMENSION = 768
EMBED_BATCH = 100  # batchEmbedContents 한 번에 보낼 문서 수 상한

# 임베딩 용도(gemini-embedding-001의 taskType)
DOCUMENT = "RETRIEVAL_DOCUMENT"
QUERY = "RETRIEVAL_QUERY"

Opener = Callable[..., Any]


@dataclass(frozen=True)
class WebSource:
    """검색 그라운딩이 근거로 쓴 웹 문서(uri는 구글 중계 주소일 수 있다)."""

    title: str
    uri: str


@dataclass(frozen=True)
class GeminiAnswer:
    text: str
    sources: tuple[WebSource, ...] = ()
    search_queries: tuple[str, ...] = ()


class GeminiClient:
    def __init__(
        self,
        api_key: str,
        model: str = DEFAULT_MODEL,
        embed_model: str = DEFAULT_EMBED_MODEL,
        timeout: float = 90.0,
        opener: Opener = urllib.request.urlopen,
    ) -> None:
        if not api_key:
            raise ValueError("Gemini API 키가 비어 있습니다.")
        self._api_key = api_key
        self.model = model
        self.embed_model = embed_model
        self._timeout = timeout
        self._open = opener

    def __repr__(self) -> str:  # 키가 디버그 출력에 섞이지 않게 한다
        return f"GeminiClient(model={self.model!r}, embed_model={self.embed_model!r})"

    @classmethod
    def from_env(cls) -> GeminiClient | None:
        """`GEMINI_API_KEY`가 있으면 클라이언트, 없으면 None(RAG는 임베딩·AI 답변 없이 동작)."""
        key = os.environ.get("GEMINI_API_KEY", "").strip()
        if not key:
            return None
        return cls(
            key,
            model=os.environ.get("GEMINI_MODEL", "").strip() or DEFAULT_MODEL,
            embed_model=os.environ.get("GEMINI_EMBED_MODEL", "").strip() or DEFAULT_EMBED_MODEL,
        )

    def _post(self, path: str, body: dict[str, Any]) -> dict[str, Any]:
        request = urllib.request.Request(
            f"{API_BASE}/{path}",
            data=json.dumps(body, ensure_ascii=False).encode("utf-8"),
            method="POST",
            headers={"Content-Type": "application/json", "x-goog-api-key": self._api_key},
        )
        try:
            with self._open(request, timeout=self._timeout) as response:
                return json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            reason = {
                400: "요청 형식 오류",
                403: "키 권한 없음",
                404: "모델 없음",
                429: "사용 한도 초과",
            }.get(exc.code, "서버 오류")
            raise ExternalServiceError(f"Gemini 호출 실패(HTTP {exc.code}, {reason})") from None
        except (urllib.error.URLError, TimeoutError, OSError):
            raise ExternalServiceError("Gemini에 연결하지 못했습니다(네트워크).") from None
        except ValueError:
            raise ExternalServiceError("Gemini 응답을 해석하지 못했습니다.") from None

    def generate(
        self, prompt: str, *, search: bool = False, temperature: float = 0.2
    ) -> GeminiAnswer:
        """프롬프트 한 번으로 답을 만든다. search=True면 구글 검색 그라운딩을 켠다."""
        body: dict[str, Any] = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": temperature},
        }
        if search:
            body["tools"] = [{"google_search": {}}]
        data = self._post(f"models/{self.model}:generateContent", body)
        candidates = data.get("candidates") or []
        if not candidates:
            raise ExternalServiceError("Gemini가 답을 돌려주지 않았습니다(차단 또는 빈 응답).")
        candidate = candidates[0]
        parts = (candidate.get("content") or {}).get("parts") or []
        text = "".join(p.get("text", "") for p in parts if not p.get("thought")).strip()
        grounding = candidate.get("groundingMetadata") or {}
        sources = tuple(
            WebSource(title=str(web.get("title", "")), uri=str(web["uri"]))
            for chunk in grounding.get("groundingChunks") or []
            if (web := chunk.get("web")) and web.get("uri")
        )
        queries = tuple(str(q) for q in grounding.get("webSearchQueries") or [])
        return GeminiAnswer(text=text, sources=sources, search_queries=queries)

    def embed(self, texts: Sequence[str], task: str) -> list[tuple[float, ...]]:
        """문서·질문 임베딩(768차원). task는 DOCUMENT 또는 QUERY."""
        vectors: list[tuple[float, ...]] = []
        model = f"models/{self.embed_model}"
        for start in range(0, len(texts), EMBED_BATCH):
            batch = texts[start : start + EMBED_BATCH]
            data = self._post(
                f"{model}:batchEmbedContents",
                {
                    "requests": [
                        {
                            "model": model,
                            "content": {"parts": [{"text": text}]},
                            "taskType": task,
                            "outputDimensionality": EMBED_DIMENSION,
                        }
                        for text in batch
                    ]
                },
            )
            embeddings = data.get("embeddings") or []
            if len(embeddings) != len(batch):
                raise ExternalServiceError("Gemini 임베딩 개수가 요청과 다릅니다.")
            vectors.extend(tuple(float(v) for v in e.get("values", ())) for e in embeddings)
        return vectors
