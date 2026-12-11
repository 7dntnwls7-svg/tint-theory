"""명령줄 도구.

- `tint diagnose <img>`: 온디바이스 파이프라인을 로컬에서 돌려 **수치 JSON만** 출력한다.
  이미지는 메모리에서만 쓰고 저장·전송하지 않는다. 출력은 그대로 `POST /diagnoses` 본문이 된다.
- `tint serve`: API 서버(uvicorn)를 띄운다.
- `tint ondevice serve`: 기기 안 엔진 브리지(`vision/bridge.py`, 127.0.0.1 고정)를 띄운다. 웹 셀카 분석용 로컬 프로세스다.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np

from tint_theory.core.tones import CALIBRATION_DEVICES, DEFAULT_CALIBRATION_DEVICE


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
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    try:
        return int(args.func(args))
    except (FileNotFoundError, ValueError, RuntimeError) as exc:
        print(f"오류: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
