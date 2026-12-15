"""한국인 피부진단 ResNet18 어댑터(선택): 028 한국인 얼굴로 full fine-tune한 바우만 4축 확률 추정.

학습 코드(korean_skintone)와 torch는 이 저장소에 넣지 않는다. 사용자가 따로 둔 학습 폴더의
`predict_skin4.py --json-out`을 subprocess로 실행한다(`vision/skintone_model.py`와 같은 방식).

환경변수는 피부톤 어댑터와 같다(셋 다 필요, 없으면 `EngineUnavailable`)
  TINT_SKINTONE_PYTHON  torch가 설치된 파이썬 실행 파일
  TINT_SKINTONE_REPO    korean_skintone 폴더(predict_skin4.py가 있는 곳)
  TINT_SKINTONE_RUN     학습 결과 폴더(skin4_resnet18.pt가 있는 곳)

결과 scores는 축마다 앞 글자(O·S·P·W) 쪽일 **모델 확률**(0~1)이며 피부 측정값이 아니다.
정답 라벨은 유수분·민감도가 본인 응답(028 메타), 색소·주름이 전문가 등급의 한국인 중앙값 기준이다.
입력 파일은 호출한 쪽의 것이라 지우지 않고, 결과 JSON만 임시 폴더에 쓰고 폴더째 지운다.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path

from tint_theory.core.errors import EngineUnavailable
from tint_theory.vision.skintone_model import FACE_NOT_FOUND_EXIT, FaceNotFound

SKIN4_SOURCE = "resnet18_skin4_kr"
SKIN4_AXES = ("oily", "sensitive", "pigmented", "wrinkled")
_SCRIPT = "predict_skin4.py"
_WEIGHTS = "skin4_resnet18.pt"


@dataclass(frozen=True)
class Skin4Estimate:
    scores: dict[str, float]  # 축별 O·S·P·W 쪽 모델 확률(실측 아님)
    source: str = SKIN4_SOURCE


class KoreanSkin4Model:
    """korean_skintone ResNet18 바우만 4축 확률 추정 어댑터."""

    name = SKIN4_SOURCE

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
                "피부진단 모델 파이썬이 없습니다: TINT_SKINTONE_PYTHON에 torch가 설치된 파이썬 경로를 지정하세요."
            )
        if not self.repo or not (Path(self.repo) / _SCRIPT).is_file():
            raise EngineUnavailable(
                f"피부진단 모델 코드가 없습니다: TINT_SKINTONE_REPO에 {_SCRIPT}가 있는 korean_skintone 폴더를 지정하세요."
            )
        if not self.run or not (Path(self.run) / _WEIGHTS).is_file():
            raise EngineUnavailable(
                f"피부진단 모델 학습 결과가 없습니다: TINT_SKINTONE_RUN에 {_WEIGHTS} 폴더를 지정하세요."
            )

    def estimate_file(self, path: str | Path) -> Skin4Estimate:
        """jpg·png·npy 파일 경로 → 바우만 4축 모델 확률. 디코딩은 predict_skin4.py(opencv)가 한다."""
        path = Path(path)
        if not path.is_file():
            raise FileNotFoundError(f"이미지 파일이 없습니다: {path}")
        self.check_available()
        with tempfile.TemporaryDirectory(prefix="tint_skin4_") as tmp:
            dst = Path(tmp) / "result.json"
            completed = subprocess.run(
                [
                    str(self.python),
                    _SCRIPT,
                    "--run",
                    str(self.run),
                    "--img",
                    str(path),
                    "--json-out",
                    str(dst),
                ],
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
                    f"피부진단 모델 실행 실패(코드 {completed.returncode}): {completed.stderr.strip()[-500:]}"
                )
            data = json.loads(dst.read_text(encoding="utf-8"))
        return Skin4Estimate(scores=_validated_scores(data))


def _validated_scores(data: dict) -> dict[str, float]:
    if data.get("source") != "model":
        raise EngineUnavailable("피부진단 모델 결과가 모델 예측(source=model)이 아닙니다.")
    scores = data.get("scores")
    if not isinstance(scores, dict) or set(scores) != set(SKIN4_AXES):
        raise EngineUnavailable(f"피부진단 모델 결과에 {SKIN4_AXES} 점수가 없습니다.")
    result: dict[str, float] = {}
    for axis in SKIN4_AXES:
        value = scores[axis]
        if (
            isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not 0.0 <= value <= 1.0
        ):
            raise EngineUnavailable(f"피부진단 모델 점수 '{axis}'가 0~1 범위가 아닙니다.")
        result[axis] = float(value)
    return result
