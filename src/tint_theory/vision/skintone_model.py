"""한국인 피부톤 ResNet18 어댑터(선택): 028 한국인 얼굴로 파인튜닝한 모델의 피부 Lab 추정.

학습 코드(korean_skintone)와 torch는 이 저장소에 넣지 않는다. 사용자가 따로 둔 학습 폴더의
`predict.py --json-out`을 subprocess로 실행한다(`tryon/gan_adapters.py`·BiSeNet 어댑터와 같은 방식).

환경변수(셋 다 필요, 없으면 `EngineUnavailable`)
  TINT_SKINTONE_PYTHON  torch가 설치된 파이썬 실행 파일
  TINT_SKINTONE_REPO    korean_skintone 폴더(predict.py가 있는 곳)
  TINT_SKINTONE_RUN     학습 결과 폴더(skintone_resnet18.pt, calibration.json이 있는 곳, 예: kr_wb)

입력 이미지는 임시 폴더에 .npy로만 쓰고, 실행이 끝나면 폴더째 지운다(사진 미저장 원칙).
`estimate_file`은 jpg·png 경로를 predict.py에 그대로 넘긴다(결과 JSON만 임시 폴더에 쓰고 지운다).
결과 Lab은 **모델 추정값**이다(`lab_source="resnet18_kr_estimate"`). 모델의 학습 정답도 색 측정기 값이
아니라 분할 마스크로 계산한 사진 속 피부색이므로 실측값으로 표현하지 않는다.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from tint_theory.core.errors import EngineUnavailable
from tint_theory.core.tones import CALIBRATION_DEVICES, DEFAULT_CALIBRATION_DEVICE

MODEL_LAB_SOURCE = "resnet18_kr_estimate"
_WEIGHTS = "skintone_resnet18.pt"
FACE_NOT_FOUND_EXIT = 3  # predict.py --json-out: 얼굴을 못 찾으면 종료 코드 3


class FaceNotFound(EngineUnavailable):  # noqa: N818 — EngineUnavailable과 같은 이름 규칙
    """사진에서 얼굴을 찾지 못했다. 엔진은 정상이므로 재촬영으로 해결된다.

    기존 호출부(파이프라인)는 모델 실패를 EngineUnavailable로 다루므로 그 하위 클래스로 둔다.
    """


@dataclass(frozen=True)
class SkinToneModelEstimate:
    lab: tuple[float, float, float]  # 모델 추정 피부 Lab(실측 아님)
    device: str
    lab_source: str = MODEL_LAB_SOURCE


class KoreanSkinToneModel:
    """korean_skintone ResNet18 피부 Lab 추정 어댑터."""

    name = "resnet18_kr"

    def __init__(
        self,
        python: str | None = None,
        repo: str | None = None,
        run: str | None = None,
        timeout: float = 300.0,
    ) -> None:
        self.python = python or os.environ.get("TINT_SKINTONE_PYTHON")
        self.repo = repo or os.environ.get("TINT_SKINTONE_REPO")
        self.run = run or os.environ.get("TINT_SKINTONE_RUN")
        self.timeout = timeout

    def check_available(self) -> None:
        if not self.python or not (Path(self.python).is_file() or shutil.which(self.python)):
            raise EngineUnavailable(
                "피부톤 모델 파이썬이 없습니다: TINT_SKINTONE_PYTHON에 torch가 설치된 파이썬 경로를 지정하세요."
            )
        if not self.repo or not (Path(self.repo) / "predict.py").is_file():
            raise EngineUnavailable(
                "피부톤 모델 코드가 없습니다: TINT_SKINTONE_REPO에 korean_skintone 폴더를 지정하세요."
            )
        run = Path(self.run) if self.run else None
        if (
            run is None
            or not (run / _WEIGHTS).is_file()
            or not (run / "calibration.json").is_file()
        ):
            raise EngineUnavailable(
                f"피부톤 모델 학습 결과가 없습니다: TINT_SKINTONE_RUN에 {_WEIGHTS}·calibration.json 폴더를 지정하세요."
            )

    def estimate(
        self, image: np.ndarray, device: str = DEFAULT_CALIBRATION_DEVICE
    ) -> SkinToneModelEstimate:
        """RGB uint8 H×W×3 얼굴 사진 → 모델 추정 피부 Lab."""
        _check_device(device)
        if image.ndim != 3 or image.shape[2] != 3:
            raise ValueError("RGB 3채널 이미지가 필요하다.")
        self.check_available()
        with tempfile.TemporaryDirectory(prefix="tint_skintone_") as tmp:
            src = Path(tmp) / "face.npy"
            np.save(src, np.ascontiguousarray(image, dtype=np.uint8))
            return self._predict(src, device, Path(tmp) / "result.json")

    def estimate_file(
        self, path: str | Path, device: str = DEFAULT_CALIBRATION_DEVICE
    ) -> SkinToneModelEstimate:
        """jpg·png 파일 경로 → 모델 추정 피부 Lab. 디코딩은 predict.py(opencv)가 한다.

        이 저장소 기본 환경에는 cv2·PIL이 없으므로 여기서 이미지를 읽지 않는다. 입력 파일은
        호출한 쪽의 것이라 지우지 않는다(기기 안 엔진 브리지가 처리 후 바로 지운다).
        """
        _check_device(device)
        path = Path(path)
        if not path.is_file():
            raise FileNotFoundError(f"이미지 파일이 없습니다: {path}")
        self.check_available()
        with tempfile.TemporaryDirectory(prefix="tint_skintone_") as tmp:
            return self._predict(path, device, Path(tmp) / "result.json")

    def _predict(self, src: Path, device: str, dst: Path) -> SkinToneModelEstimate:
        command = [
            str(self.python),
            "predict.py",
            "--run",
            str(self.run),
            "--img",
            str(src),
            "--device",
            device,
            "--source",
            "model",
            "--json-out",
            str(dst),
        ]
        completed = subprocess.run(
            command,
            cwd=self.repo,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            env={**os.environ, "PYTHONIOENCODING": "utf-8"},
            timeout=self.timeout,
            check=False,
        )
        if completed.returncode == FACE_NOT_FOUND_EXIT:
            raise FaceNotFound("face_not_found: 사진에서 얼굴을 찾지 못했습니다.")
        if completed.returncode != 0 or not dst.is_file():
            raise EngineUnavailable(
                f"피부톤 모델 실행 실패(코드 {completed.returncode}): {completed.stderr.strip()[-500:]}"
            )
        data = json.loads(dst.read_text(encoding="utf-8"))
        if data.get("source") != "model":
            raise EngineUnavailable("피부톤 모델 결과가 모델 예측(source=model)이 아닙니다.")
        lab = data["skin_Lab"]
        return SkinToneModelEstimate(
            lab=(float(lab[0]), float(lab[1]), float(lab[2])), device=device
        )


def _check_device(device: str) -> None:
    if device not in CALIBRATION_DEVICES:
        raise ValueError(f"기기는 {CALIBRATION_DEVICES} 중 하나여야 한다: {device!r}")
