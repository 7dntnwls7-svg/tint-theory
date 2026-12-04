"""GAN 기반 메이크업 전이 어댑터(향후 확장): EleGANt · CPM · SpMT · BeautyGAN.

라이선스·의존성(torch 등) 때문에 논문 코드를 이 저장소에 넣지 않는다. 대신 사용자가 따로 받아 둔
외부 저장소를 subprocess로 실행한다.

엔진마다 환경변수 두 개가 필요하다(`<KEY>`는 ELEGANT · CPM · SPMT · BEAUTYGAN).
  TINT_<KEY>_REPO  외부 저장소 루트 경로(가중치는 저장소 안내대로 배치)
  TINT_<KEY>_CMD   실행 명령 템플릿. 자리표시자 {python} {repo} {source} {reference} {output_dir}
선택: TINT_<KEY>_PYTHON(torch가 있는 파이썬, 기본 'python').

명령 템플릿은 각 저장소 README의 데모 스크립트 사용법에 맞춰 사용자가 지정한다. 이 패키지는
저장소별 CLI 인자를 추측해 기본값으로 넣지 않는다(검증할 수 없는 기본값은 조용히 틀리기 때문).
저장소 경로나 명령이 없으면 `EngineUnavailable`을 던진다.
입력 이미지는 임시 폴더에만 쓰고, 실행이 끝나면 폴더째 지운다(사진 미저장 원칙).
"""

from __future__ import annotations

import os
import shlex
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from tint_theory.tryon.base import EngineUnavailable, TryOnError

_IMAGE_SUFFIXES = {".png", ".jpg", ".jpeg", ".bmp"}


@dataclass(frozen=True)
class EngineSpec:
    key: str
    name: str
    paper: str
    repository: str


ENGINE_SPECS: dict[str, EngineSpec] = {
    "elegant": EngineSpec("ELEGANT", "EleGANt", "EleGANt (ECCV 2022)", "EleGANt 공식 저장소"),
    "cpm": EngineSpec("CPM", "CPM", "Color-Pattern Makeup Transfer (CVPR 2021)", "CPM 공식 저장소"),
    "spmt": EngineSpec("SPMT", "SpMT", "SpMT (자기지도 메이크업 전이)", "SpMT 공식 저장소"),
    "beautygan": EngineSpec(
        "BEAUTYGAN", "BeautyGAN", "BeautyGAN (ACM MM 2018, 기준선)", "BeautyGAN 공식 저장소"
    ),
}


def _imageio():
    try:
        import cv2
    except ImportError as exc:
        raise EngineUnavailable(
            "이미지 입출력에 opencv가 필요합니다: `uv sync --extra vision`으로 설치하세요."
        ) from exc
    return cv2


class ExternalRepoEngine:
    """외부 논문 저장소를 subprocess로 호출하는 공통 어댑터."""

    def __init__(
        self,
        spec: EngineSpec,
        repo: str | None = None,
        command: str | None = None,
        python: str | None = None,
        timeout: float = 900.0,
    ) -> None:
        self.spec = spec
        self.name = spec.name
        self.repo = repo or os.environ.get(f"TINT_{spec.key}_REPO")
        self.command = command or os.environ.get(f"TINT_{spec.key}_CMD")
        self.python = python or os.environ.get(f"TINT_{spec.key}_PYTHON", "python")
        self.timeout = timeout

    def check_available(self) -> None:
        if not self.repo or not Path(self.repo).is_dir():
            raise EngineUnavailable(
                f"{self.name} 저장소가 없습니다: TINT_{self.spec.key}_REPO에 {self.spec.repository} 경로를 지정하세요."
            )
        if not self.command:
            raise EngineUnavailable(
                f"{self.name} 실행 명령이 없습니다: TINT_{self.spec.key}_CMD에 저장소 README의 데모 명령을"
                " {python} {repo} {source} {reference} {output_dir} 자리표시자로 지정하세요."
            )

    def build_command(self, source: Path, reference: Path, output_dir: Path) -> list[str]:
        """템플릿을 먼저 토큰으로 나눈 뒤 토큰마다 자리표시자를 채운다.

        경로에 공백이 있어도 한 인자로 남고, 경로 문자열이 따옴표 해석에 끼어들지 않는다.
        잘못된 자리표시자·중괄호는 EngineUnavailable로 알린다.
        """
        assert self.command is not None
        if os.name == "nt":
            # Windows: 백슬래시를 지키려고 비POSIX 모드로 나누고, 바깥 따옴표만 벗긴다.
            raw_tokens = shlex.split(self.command, posix=False)
            tokens = [t[1:-1] if len(t) >= 2 and t[0] == t[-1] == '"' else t for t in raw_tokens]
        else:
            tokens = shlex.split(self.command)
        values = {
            "python": self.python,
            "repo": self.repo,
            "source": source,
            "reference": reference,
            "output_dir": output_dir,
        }
        try:
            return [token.format(**values) for token in tokens]
        except (KeyError, IndexError, ValueError, AttributeError) as exc:
            raise EngineUnavailable(
                f"TINT_{self.spec.key}_CMD 템플릿이 잘못됐습니다({exc!r}). "
                "쓸 수 있는 자리표시자: {python} {repo} {source} {reference} {output_dir}"
            ) from exc

    def apply(
        self,
        source: np.ndarray,
        *,
        shade_lab: tuple[float, float, float] | None = None,
        reference: np.ndarray | None = None,
    ) -> np.ndarray:
        self.check_available()
        if reference is None:
            raise ValueError(f"{self.name}은 참조 메이크업 이미지(reference)가 필요하다.")
        cv2 = _imageio()
        with tempfile.TemporaryDirectory(prefix=f"tint_{self.spec.key.lower()}_") as tmp:
            tmp_path = Path(tmp)
            src_path, ref_path = tmp_path / "source.png", tmp_path / "reference.png"
            out_dir = tmp_path / "out"
            out_dir.mkdir()
            command = self.build_command(src_path, ref_path, out_dir)
            for path, image in ((src_path, source), (ref_path, reference)):
                if not cv2.imwrite(str(path), cv2.cvtColor(image, cv2.COLOR_RGB2BGR)):
                    raise TryOnError(f"{self.name} 입력 이미지를 임시 파일로 쓰지 못했습니다.")
            completed = subprocess.run(
                command,
                cwd=self.repo,
                capture_output=True,
                text=True,
                timeout=self.timeout,
                check=False,
            )
            if completed.returncode != 0:
                raise TryOnError(f"{self.name} 실행 실패: {completed.stderr.strip()[-500:]}")
            outputs = sorted(
                (p for p in out_dir.rglob("*") if p.suffix.lower() in _IMAGE_SUFFIXES),
                key=lambda p: p.stat().st_mtime,
            )
            if not outputs:
                raise TryOnError(f"{self.name} 결과 이미지가 {{output_dir}}에 없습니다.")
            result = cv2.imread(str(outputs[-1]), cv2.IMREAD_COLOR)
            if result is None:
                raise TryOnError(f"{self.name} 결과 이미지를 읽지 못했습니다.")
            return cv2.cvtColor(result, cv2.COLOR_BGR2RGB)


class _SpecEngine(ExternalRepoEngine):
    spec_id: str = ""

    def __init__(
        self,
        repo: str | None = None,
        command: str | None = None,
        python: str | None = None,
        timeout: float = 900.0,
    ) -> None:
        super().__init__(ENGINE_SPECS[self.spec_id], repo, command, python, timeout)


class EleGANtAdapter(_SpecEngine):
    spec_id = "elegant"


class CPMAdapter(_SpecEngine):
    spec_id = "cpm"


class SpMTAdapter(_SpecEngine):
    spec_id = "spmt"


class BeautyGANAdapter(_SpecEngine):
    spec_id = "beautygan"


def available_engines() -> dict[str, bool]:
    """환경변수 기준으로 각 GAN 엔진을 쓸 수 있는지 알려 준다."""
    status: dict[str, bool] = {}
    for key, spec in ENGINE_SPECS.items():
        try:
            ExternalRepoEngine(spec).check_available()
            status[key] = True
        except EngineUnavailable:
            status[key] = False
    return status
