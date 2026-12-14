"""명령줄 도구.

- `tint diagnose <img>`: 온디바이스 파이프라인을 로컬에서 돌려 **수치 JSON만** 출력한다.
  이미지는 메모리에서만 쓰고 저장·전송하지 않는다. 출력은 그대로 `POST /diagnoses` 본문이 된다.
- `tint serve`: API 서버(uvicorn)를 띄운다.
- `tint ondevice serve`: 기기 안 엔진 브리지(`vision/bridge.py`, 127.0.0.1 고정)를 띄운다. 웹 셀카 분석용 로컬 프로세스다.
- `tint rag refresh`: 최근 1개월 신상 립을 다시 수집·색인한다(`services/new_arrivals.py`).
- `tint rag search [--tone 톤] [--q 질문]`: 색인에서 찾아 본다.
  rag 명령은 저장소 루트 `.env`의 값(GEMINI_API_KEY 등)을 읽는다(이미 있는 환경변수는 덮어쓰지 않음).
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

import numpy as np

from tint_theory.core.tones import CALIBRATION_DEVICES, DEFAULT_CALIBRATION_DEVICE
from tint_theory.services.errors import ServiceError


def load_image(path: str | Path) -> np.ndarray:
    """RGB uint8 이미지를 읽는다. .npy는 numpy로, 그 외 형식은 opencv(vision extra)로 읽는다."""
    path = Path(path)
    if not path.is_file():
        raise FileNotFoundError(f"이미지 파일이 없습니다: {path}")
    if path.suffix.lower() == ".npy":
        image = np.load(path)
    else:
        try:
            import cv2
        except ImportError as exc:
            raise RuntimeError(
                "이미지 파일을 읽으려면 `uv sync --extra vision`으로 opencv를 설치하세요."
            ) from exc
        data = np.fromfile(str(path), dtype=np.uint8)  # 한글 경로 대응
        bgr = cv2.imdecode(data, cv2.IMREAD_COLOR)
        if bgr is None:
            raise ValueError(f"이미지를 해석하지 못했습니다: {path}")
        image = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    if image.ndim != 3 or image.shape[2] != 3:
        raise ValueError("RGB 3채널 이미지가 필요합니다.")
    return image.astype(np.uint8)


def _parse_box(text: str) -> tuple[int, int, int, int]:
    parts = [int(v) for v in text.split(",")]
    if len(parts) != 4:
        raise argparse.ArgumentTypeError("--patch는 y0,x0,y1,x1 형식이어야 합니다.")
    return parts[0], parts[1], parts[2], parts[3]


def cmd_diagnose(args: argparse.Namespace) -> int:
    from tint_theory.vision.pipeline import run_camera_diagnosis

    image = load_image(args.image)
    result = run_camera_diagnosis(image, patch_box=args.patch, device=args.device)
    del image  # 사진은 분석 직후 버린다
    if not result.ok:
        print(
            json.dumps(
                {"ok": False, "retake_reasons": result.quality.reasons},
                ensure_ascii=False,
                indent=2,
            )
        )
        return 2
    print(json.dumps(result.to_api_payload(args.type), ensure_ascii=False, indent=2))
    return 0


def cmd_serve(args: argparse.Namespace) -> int:
    import uvicorn

    uvicorn.run("tint_theory.api.app:create_app", factory=True, host=args.host, port=args.port)
    return 0


def cmd_ondevice_serve(args: argparse.Namespace) -> int:
    import uvicorn

    from tint_theory.vision.bridge import BRIDGE_HOST

    # 사진을 받는 프로세스라 외부 인터페이스에 열지 않는다(host 고정). 접근 로그도 끈다.
    uvicorn.run(
        "tint_theory.vision.bridge:create_bridge_app",
        factory=True,
        host=BRIDGE_HOST,
        port=args.port,
        access_log=False,
    )
    return 0


ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


def load_env_file(path: Path = ENV_FILE) -> None:
    """`KEY=VALUE` 줄만 읽어 없는 환경변수를 채운다(start-dev.bat과 같은 규칙, 값은 출력하지 않음)."""
    if not path.is_file():
        return
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        key, sep, value = line.partition("=")
        key = key.strip()
        if sep and key and not key.startswith("#"):
            os.environ.setdefault(key, value.strip())


def cmd_rag_refresh(args: argparse.Namespace) -> int:
    from tint_theory.api.deps import build_container

    snapshot = build_container().new_arrivals.refresh()
    summary = {
        "collected_by": snapshot.collected_by,
        "updated_at": snapshot.updated_at.isoformat(),
        "window": [snapshot.window_from.isoformat(), snapshot.window_to.isoformat()],
        "docs": len(snapshot.docs),
        "embedded": sum(1 for d in snapshot.docs if d.embedding),
        "embed_model": snapshot.embed_model,
        "excluded": snapshot.excluded,
        "last_error": snapshot.last_error,
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0 if snapshot.last_error is None else 3


def cmd_rag_search(args: argparse.Namespace) -> int:
    from tint_theory.api.deps import build_container
    from tint_theory.core.tones import get_tone
    from tint_theory.models import BeautyProfile

    container = build_container()
    user_id = "cli"
    if args.tone:
        try:
            get_tone(args.tone)
        except KeyError as exc:
            raise ValueError(str(exc)) from None
        # CLI 확인용 임시 프로필(메모리에만 있고 프로세스가 끝나면 사라진다)
        container.users.save_profile(BeautyProfile(user_id=user_id, tone_id=args.tone))
    result = container.new_arrivals.recommend(user_id, args.q, args.limit)
    for item in result["items"]:
        item.pop("sources", None)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="tint", description="Tint Theory 도구")
    sub = parser.add_subparsers(dest="command", required=True)

    diagnose = sub.add_parser("diagnose", help="사진에서 진단 지표(수치 JSON)를 뽑는다")
    diagnose.add_argument("image", help="얼굴 사진 경로(.png/.jpg 등, 또는 .npy)")
    diagnose.add_argument("--type", choices=["personal_color", "skin"], default="personal_color")
    diagnose.add_argument(
        "--patch", type=_parse_box, default=None, help="기준 패치 영역 y0,x0,y1,x1"
    )
    diagnose.add_argument(
        "--device",
        choices=CALIBRATION_DEVICES,
        default=DEFAULT_CALIBRATION_DEVICE,
        help="촬영 기기 종류(한국인 기준값 선택, 셀카는 phone)",
    )
    diagnose.set_defaults(func=cmd_diagnose)

    serve = sub.add_parser("serve", help="API 서버 실행")
    serve.add_argument("--host", default="127.0.0.1")
    serve.add_argument("--port", type=int, default=8000)
    serve.set_defaults(func=cmd_serve)

    ondevice = sub.add_parser("ondevice", help="기기 안 엔진 브리지(로컬 개발용)")
    ondevice_sub = ondevice.add_subparsers(dest="ondevice_command", required=True)
    ondevice_serve = ondevice_sub.add_parser(
        "serve", help="셀카 분석 브리지 실행(127.0.0.1 고정, TINT_SKINTONE_* 환경변수 필요)"
    )
    ondevice_serve.add_argument("--port", type=int, default=8001)
    ondevice_serve.set_defaults(func=cmd_ondevice_serve)

    rag = sub.add_parser("rag", help="최근 1개월 신상 립 RAG")
    rag_sub = rag.add_subparsers(dest="rag_command", required=True)
    rag_refresh = rag_sub.add_parser("refresh", help="신상을 다시 수집·색인")
    rag_refresh.set_defaults(func=cmd_rag_refresh)
    rag_search = rag_sub.add_parser("search", help="색인에서 신상 찾기")
    rag_search.add_argument("--tone", default=None, help="16톤 id(예: summer_light)")
    rag_search.add_argument("--q", default=None, help="질문(선택, Gemini로 톤 이름과 함께 전송)")
    rag_search.add_argument("--limit", type=int, default=6)
    rag_search.set_defaults(func=cmd_rag_search)
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    if args.command == "rag":
        load_env_file()
    try:
        return int(args.func(args))
    except (FileNotFoundError, ValueError, RuntimeError, ServiceError) as exc:
        print(f"오류: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
