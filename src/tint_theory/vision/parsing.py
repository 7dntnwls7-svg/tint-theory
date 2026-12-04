"""얼굴 영역 분할(파이프라인 1 ④): 피부·입술·눈 마스크와 T존·볼·턱·눈가 영역.

- `FaceParser` 프로토콜로 파서를 갈아 끼운다.
- `HeuristicFaceParser`(기본): YCrCb 피부 범위 + Lab a*(입술)·L*(눈) 임계값으로 직접 구현한
  가벼운 파서. 학습 모델이 아니므로 정면·균일 조명 사진을 전제로 한다.
- `BiSeNetFaceParser`: zllrunning/face-parsing.PyTorch(BiSeNet, CelebAMask-HQ 19클래스)를
  **외부 저장소 그대로** subprocess로 호출하는 어댑터. 코드는 복사하지 않으며, 저장소·가중치
  경로가 없으면 `EngineUnavailable`을 던진다.
"""

from __future__ import annotations

import os
import subprocess
import tempfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Protocol

import numpy as np

from tint_theory.core.color import rgb_to_lab
from tint_theory.core.errors import EngineUnavailable

Box = tuple[int, int, int, int]  # (y0, x0, y1, x1), 끝 좌표는 포함하지 않음


@dataclass
class FaceParsing:
    """분할 결과. 모든 마스크는 입력 이미지와 같은 H×W bool 배열."""

    face_found: bool
    face_box: Box | None
    face: np.ndarray
    skin: np.ndarray
    lips: np.ndarray
    eyes: np.ndarray
    regions: dict[str, np.ndarray] = field(default_factory=dict)
    parser: str = "heuristic"


class FaceParser(Protocol):
    name: str

    def parse(self, image: np.ndarray) -> FaceParsing:
        """RGB uint8 H×W×3 이미지를 분할한다."""
        ...


def to_ycrcb(image: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """ITU-R BT.601 YCrCb(0~255)."""
    rgb = image.astype(np.float64)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    y = 0.299 * r + 0.587 * g + 0.114 * b
    cr = (r - y) * 0.713 + 128
    cb = (b - y) * 0.564 + 128
    return y, cr, cb


def skin_candidate_mask(image: np.ndarray) -> np.ndarray:
    """YCrCb 고정 범위(Chai & Ngan 계열 경험값)로 피부 후보 픽셀을 고른다."""
    y, cr, cb = to_ycrcb(image)
    return (cr >= 133) & (cr <= 173) & (cb >= 77) & (cb <= 127) & (y > 40)


def face_box_from_mask(
    mask: np.ndarray, min_fraction: float = 0.002, min_pixels: int = 200
) -> Box | None:
    """피부 후보 좌표의 2~98 백분위로 얼굴 상자를 잡는다(작은 잡음 영역에 강함).

    문턱을 낮게 둬서 작게 찍힌 얼굴도 상자를 잡고, '너무 멀다'는 품질 체크가 판단하게 한다.
    """
    if mask.sum() < max(min_pixels, min_fraction * mask.size):
        return None
    ys, xs = np.nonzero(mask)
    y0, y1 = np.percentile(ys, [2, 98])
    x0, x1 = np.percentile(xs, [2, 98])
    return int(y0), int(x0), int(y1) + 1, int(x1) + 1


def ellipse_mask(shape: tuple[int, int], box: Box) -> np.ndarray:
    """상자에 내접하는 타원 마스크."""
    y0, x0, y1, x1 = box
    yy, xx = np.mgrid[0 : shape[0], 0 : shape[1]]
    cy, cx = (y0 + y1 - 1) / 2, (x0 + x1 - 1) / 2
    ry, rx = max((y1 - y0) / 2, 1.0), max((x1 - x0) / 2, 1.0)
    return ((yy - cy) / ry) ** 2 + ((xx - cx) / rx) ** 2 <= 1.0


def band_mask(
    shape: tuple[int, int], box: Box, y_range: tuple[float, float], x_range: tuple[float, float]
) -> np.ndarray:
    """얼굴 상자 기준 상대 좌표(0~1) 사각형 마스크."""
    y0, x0, y1, x1 = box
    h, w = y1 - y0, x1 - x0
    mask = np.zeros(shape, dtype=bool)
    ya, yb = y0 + int(h * y_range[0]), y0 + int(np.ceil(h * y_range[1]))
    xa, xb = x0 + int(w * x_range[0]), x0 + int(np.ceil(w * x_range[1]))
    mask[max(ya, 0) : max(yb, 0), max(xa, 0) : max(xb, 0)] = True
    return mask


def geometric_regions(shape: tuple[int, int], box: Box, skin: np.ndarray) -> dict[str, np.ndarray]:
    """T존·볼·턱·눈가를 얼굴 상자 비율로 잘라 피부 마스크와 교집합한다."""
    forehead = band_mask(shape, box, (0.08, 0.28), (0.25, 0.75))
    nose = band_mask(shape, box, (0.28, 0.62), (0.42, 0.58))
    cheek_l = band_mask(shape, box, (0.45, 0.70), (0.12, 0.38))
    cheek_r = band_mask(shape, box, (0.45, 0.70), (0.62, 0.88))
    return {
        "t_zone": (forehead | nose) & skin,
        "cheeks": (cheek_l | cheek_r) & skin,
        "chin": band_mask(shape, box, (0.82, 0.96), (0.35, 0.65)) & skin,
        "eye_area": band_mask(shape, box, (0.28, 0.46), (0.12, 0.88)) & skin,
    }


def _empty(shape: tuple[int, int], parser: str) -> FaceParsing:
    blank = np.zeros(shape, dtype=bool)
    return FaceParsing(False, None, blank, blank, blank, blank, {}, parser)


class HeuristicFaceParser:
    """규칙 기반 기본 파서(직접 구현)."""

    name = "heuristic"

    def __init__(self, lip_a_margin: float = 10.0, eye_l_margin: float = 25.0) -> None:
        self.lip_a_margin = lip_a_margin
        self.eye_l_margin = eye_l_margin

    def parse(self, image: np.ndarray) -> FaceParsing:
        shape = image.shape[:2]
        candidates = skin_candidate_mask(image)
        box = face_box_from_mask(candidates)
        if box is None:
            return _empty(shape, self.name)
        face = ellipse_mask(shape, box)
        lab = rgb_to_lab(image)
        core_skin = candidates & face
        if core_skin.sum() < 50:
            return _empty(shape, self.name)
        skin_l = float(np.median(lab[..., 0][core_skin]))
        skin_a = float(np.median(lab[..., 1][core_skin]))

        lip_zone = band_mask(shape, box, (0.60, 0.92), (0.25, 0.75)) & face
        lips = lip_zone & (lab[..., 1] > skin_a + self.lip_a_margin) & (lab[..., 0] > 20)
        eye_zone = band_mask(shape, box, (0.25, 0.50), (0.10, 0.90)) & face
        eyes = eye_zone & (lab[..., 0] < skin_l - self.eye_l_margin)
        skin = core_skin & ~lips & ~eyes
        return FaceParsing(
            face_found=True,
            face_box=box,
            face=face,
            skin=skin,
            lips=lips,
            eyes=eyes,
            regions=geometric_regions(shape, box, skin),
            parser=self.name,
        )


# face-parsing.PyTorch(CelebAMask-HQ) 라벨 번호. 0은 배경.
BISENET_LABELS = {
    "skin": 1,
    "l_eye": 4,
    "r_eye": 5,
    "nose": 10,
    "mouth": 11,
    "u_lip": 12,
    "l_lip": 13,
    "hair": 17,
}

# 외부 저장소 환경에서 실행할 우리 쪽 호출 스크립트(저장소의 model.BiSeNet을 import만 한다).
_BISENET_RUNNER = r"""
import sys
import numpy as np
import torch
import torch.nn.functional as F

repo, weights, src, dst = sys.argv[1:5]
sys.path.insert(0, repo)
from model import BiSeNet

net = BiSeNet(n_classes=19)
net.load_state_dict(torch.load(weights, map_location="cpu", weights_only=True))
net.eval()
img = np.load(src)
x = torch.from_numpy(img).float().permute(2, 0, 1)[None] / 255.0
x = F.interpolate(x, size=(512, 512), mode="bilinear", align_corners=False)
mean = torch.tensor([0.485, 0.456, 0.406]).view(1, 3, 1, 1)
std = torch.tensor([0.229, 0.224, 0.225]).view(1, 3, 1, 1)
with torch.no_grad():
    out = net((x - mean) / std)[0]
np.save(dst, out.argmax(1)[0].cpu().numpy().astype("uint8"))
"""


class BiSeNetFaceParser:
    """face-parsing.PyTorch 어댑터.

    환경변수:
      TINT_BISENET_REPO     저장소 루트(model.py가 있는 곳)
      TINT_BISENET_WEIGHTS  학습 가중치(.pth) 경로
      TINT_BISENET_PYTHON   torch가 설치된 파이썬 실행 파일(기본 'python')
    """

    name = "bisenet"

    def __init__(
        self,
        repo: str | None = None,
        weights: str | None = None,
        python: str | None = None,
        timeout: float = 300.0,
    ) -> None:
        self.repo = repo or os.environ.get("TINT_BISENET_REPO")
        self.weights = weights or os.environ.get("TINT_BISENET_WEIGHTS")
        self.python = python or os.environ.get("TINT_BISENET_PYTHON", "python")
        self.timeout = timeout

    def check_available(self) -> None:
        if not self.repo or not (Path(self.repo) / "model.py").is_file():
            raise EngineUnavailable(
                "BiSeNet 저장소가 없습니다: TINT_BISENET_REPO에 face-parsing.PyTorch 경로를 지정하세요."
            )
        if not self.weights or not Path(self.weights).is_file():
            raise EngineUnavailable(
                "BiSeNet 가중치가 없습니다: TINT_BISENET_WEIGHTS에 .pth 경로를 지정하세요."
            )

    def label_map(self, image: np.ndarray) -> np.ndarray:
        """외부 저장소로 19클래스 라벨 맵을 얻어 원본 크기로(최근접) 되돌린다."""
        self.check_available()
        with tempfile.TemporaryDirectory(prefix="tint_bisenet_") as tmp:
            src, dst = Path(tmp) / "input.npy", Path(tmp) / "labels.npy"
            np.save(src, np.ascontiguousarray(image, dtype=np.uint8))
            completed = subprocess.run(
                [
                    self.python,
                    "-c",
                    _BISENET_RUNNER,
                    str(self.repo),
                    str(self.weights),
                    str(src),
                    str(dst),
                ],
                capture_output=True,
                text=True,
                timeout=self.timeout,
                check=False,
            )
            if completed.returncode != 0 or not dst.exists():
                raise EngineUnavailable(f"BiSeNet 실행 실패: {completed.stderr.strip()[-500:]}")
            labels = np.load(dst)
        h, w = image.shape[:2]
        rows = (np.arange(h) * labels.shape[0] / h).astype(int)
        cols = (np.arange(w) * labels.shape[1] / w).astype(int)
        return labels[rows][:, cols]

    def parse(self, image: np.ndarray) -> FaceParsing:
        labels = self.label_map(image)
        shape = image.shape[:2]
        skin = np.isin(labels, [BISENET_LABELS["skin"], BISENET_LABELS["nose"]])
        lips = np.isin(labels, [BISENET_LABELS["u_lip"], BISENET_LABELS["l_lip"]])
        eyes = np.isin(labels, [BISENET_LABELS["l_eye"], BISENET_LABELS["r_eye"]])
        face = skin | lips | eyes | (labels == BISENET_LABELS["mouth"])
        box = face_box_from_mask(face)
        if box is None:
            return _empty(shape, self.name)
        return FaceParsing(
            True, box, face, skin, lips, eyes, geometric_regions(shape, box, skin), self.name
        )
