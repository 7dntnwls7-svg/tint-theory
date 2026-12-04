"""피부톤 추출(파이프라인 1 ⑤). CASCo/SkinToneClassifier의 접근(피부 영역 → 주색 군집)을
우리 코드로 구현한다: 피부 마스크 → Lab 공간 k-means → 가장 큰 군집 = 주 피부색 → ITA·색상각.

선택적으로 `StoneSkinToneAdapter`가 원 저장소 패키지(`skin-tone-classifier`, import명 `stone`)를
호출한다. 패키지가 없으면 `EngineUnavailable`.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import numpy as np

from tint_theory.core.color import chroma, hex_to_lab, hue_angle, ita, lab_to_hex
from tint_theory.core.errors import EngineUnavailable
from tint_theory.vision.parsing import FaceParsing


@dataclass
class SkinToneResult:
    lab: tuple[float, float, float]
    hex: str
    ita: float
    ita_category: str
    hue: float
    chroma: float
    dominant_share: float
    cluster_labs: list[tuple[float, float, float]]


@dataclass
class SkinSurfaceMetrics:
    """피부 표면 지표(0~1). 바우만 4축 중 유분·민감·색소 3축의 근거로 쓴다."""

    shine: float
    redness: float
    pigmentation: float


def ita_category(value: float) -> str:
    """Chardon(1991) ITA 구간."""
    if value > 55:
        return "very_light"
    if value > 41:
        return "light"
    if value > 28:
        return "intermediate"
    if value > 10:
        return "tan"
    if value > -30:
        return "brown"
    return "dark"


def kmeans(
    points: np.ndarray, k: int = 3, iters: int = 25, seed: int = 0
) -> tuple[np.ndarray, np.ndarray]:
    """k-means++ 초기화를 쓰는 결정적 k-means. (centers, labels)를 돌려준다."""
    rng = np.random.default_rng(seed)
    n = len(points)
    k = max(1, min(k, n))
    centers = [points[rng.integers(n)]]
    for _ in range(1, k):
        d2 = np.min(((points[:, None, :] - np.asarray(centers)[None]) ** 2).sum(-1), axis=1)
        total = d2.sum()
        idx = rng.choice(n, p=d2 / total) if total > 0 else rng.integers(n)
        centers.append(points[idx])
    centers_arr = np.asarray(centers, dtype=np.float64)
    labels = np.zeros(n, dtype=int)
    for _ in range(iters):
        dist = ((points[:, None, :] - centers_arr[None]) ** 2).sum(-1)
        new_labels = dist.argmin(axis=1)
        new_centers = np.array(
            [
                points[new_labels == j].mean(axis=0) if np.any(new_labels == j) else centers_arr[j]
                for j in range(k)
            ]
        )
        if np.array_equal(new_labels, labels) and np.allclose(new_centers, centers_arr):
            break
        labels, centers_arr = new_labels, new_centers
    return centers_arr, labels


def extract_skin_tone(
    lab_image: np.ndarray,
    skin_mask: np.ndarray,
    k: int = 3,
    max_points: int = 4000,
    seed: int = 0,
    merge_distance: float = 4.0,
) -> SkinToneResult:
    """피부 마스크의 Lab 픽셀을 군집화해 가장 큰 군집 중심을 피부색으로 본다.

    균일한 피부가 잡음 때문에 거의 같은 색 군집 여러 개로 쪼개지는 것을 막으려고, 중심 간
    거리가 merge_distance(Lab 유클리드) 미만인 군집은 하나로 합친 뒤 가장 큰 묶음을 고른다.
    """
    pixels = lab_image[skin_mask].reshape(-1, 3)
    if len(pixels) < 10:
        raise ValueError("피부 픽셀이 너무 적어 피부톤을 추출할 수 없다.")
    if len(pixels) > max_points:
        step = int(np.ceil(len(pixels) / max_points))
        pixels = pixels[::step]
    centers, labels = kmeans(pixels, k=k, seed=seed)
    counts = np.bincount(labels, minlength=len(centers)).astype(float)

    groups: list[list[int]] = []
    for idx in np.argsort(-counts):
        for group in groups:
            if np.linalg.norm(centers[group[0]] - centers[idx]) < merge_distance:
                group.append(int(idx))
                break
        else:
            groups.append([int(idx)])
    group_counts = [counts[g].sum() for g in groups]
    best = groups[int(np.argmax(group_counts))]
    dominant = (centers[best] * counts[best, None]).sum(axis=0) / counts[best].sum()
    lab = (float(dominant[0]), float(dominant[1]), float(dominant[2]))
    ita_value = float(ita(lab))
    return SkinToneResult(
        lab=lab,
        hex=lab_to_hex(lab),
        ita=ita_value,
        ita_category=ita_category(ita_value),
        hue=float(hue_angle(lab)),
        chroma=float(chroma(lab)),
        dominant_share=float(max(group_counts) / counts.sum()),
        cluster_labs=[(float(c[0]), float(c[1]), float(c[2])) for c in centers],
    )


def skin_surface_metrics(
    lab_image: np.ndarray, parsing: FaceParsing, skin_lab: tuple[float, float, float]
) -> SkinSurfaceMetrics:
    """광택(하이라이트 비율)·홍조(볼 a*)·색소(어두운 점 비율)를 0~1로 낸다."""
    skin = lab_image[parsing.skin]
    if len(skin) == 0:
        return SkinSurfaceMetrics(0.0, 0.0, 0.0)
    skin_l = skin_lab[0]
    skin_c = float(chroma(skin_lab))
    pix_c = np.hypot(skin[:, 1], skin[:, 2])
    highlight = np.mean((skin[:, 0] > skin_l + 15) & (pix_c < skin_c * 0.7))
    dark_spots = np.mean(skin[:, 0] < skin_l - 10)
    cheeks = parsing.regions.get("cheeks")
    cheek_a = (
        float(lab_image[..., 1][cheeks].mean())
        if cheeks is not None and cheeks.any()
        else skin_lab[1]
    )
    return SkinSurfaceMetrics(
        shine=float(np.clip(highlight / 0.1, 0, 1)),
        redness=float(np.clip((cheek_a - 10.0) / 15.0, 0, 1)),
        pigmentation=float(np.clip(dark_spots / 0.1, 0, 1)),
    )


class StoneSkinToneAdapter:
    """`skin-tone-classifier`(SkinToneClassifier 원저장소 패키지) 어댑터.

    `stone.process`는 파일 경로를 받으므로 이미지 파일 경로를 넘긴다(온디바이스 전용).
    """

    name = "stone"

    def estimate(self, image_path: str | Path, tone_palette: str = "perla") -> dict[str, object]:
        try:
            import stone  # 선택 의존성(skin extra)
        except ImportError as exc:
            raise EngineUnavailable(
                "skin-tone-classifier 패키지가 없습니다: `uv sync --extra skin`으로 설치하세요."
            ) from exc
        try:
            result = stone.process(str(image_path), image_type="color", tone_palette=tone_palette)
        except AttributeError as exc:
            # 예: OpenCV 5.x에는 stone이 쓰는 cv2.CascadeClassifier가 없다.
            raise EngineUnavailable(
                f"stone이 설치된 OpenCV와 호환되지 않습니다(opencv<5 필요): {exc}"
            ) from exc
        faces = result.get("faces") or []
        if not faces:
            raise ValueError(result.get("message", "stone이 결과를 내지 못했다."))
        face = faces[0]
        tone_hex = str(face["skin_tone"])
        return {
            "hex": tone_hex,
            "lab": hex_to_lab(tone_hex),
            "tone_label": face.get("tone_label"),
            "accuracy": float(face["accuracy"]) if face.get("accuracy") is not None else None,
            "face_detected": face.get("face_id") != "NA",
        }
