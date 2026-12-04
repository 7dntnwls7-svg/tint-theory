"""tryon: 직접 구현한 립 리컬러와 GAN 어댑터의 EngineUnavailable 동작."""

from __future__ import annotations

import sys

import numpy as np
import pytest

from synthetic import make_face
from tint_theory.core.color import delta_e_2000, hex_to_lab, rgb_to_lab
from tint_theory.tryon.base import EngineUnavailable, TryOnError
from tint_theory.tryon.gan_adapters import (
    ENGINE_SPECS,
    BeautyGANAdapter,
    CPMAdapter,
    EleGANtAdapter,
    ExternalRepoEngine,
    SpMTAdapter,
    available_engines,
)
from tint_theory.tryon.recolor import LipRecolorEngine, box_blur, recolor_lips
from tint_theory.vision.parsing import HeuristicFaceParser

ADAPTERS = [EleGANtAdapter, CPMAdapter, SpMTAdapter, BeautyGANAdapter]


def test_box_blur_preserves_mass_inside():
    mask = np.zeros((20, 20), dtype=bool)
    mask[5:15, 5:15] = True
    blurred = box_blur(mask, 2)
    assert blurred.shape == mask.shape
    assert blurred[10, 10] == pytest.approx(1.0)
    assert blurred[0, 0] == 0.0
    assert 0 < blurred[5, 5] < 1


def test_recolor_changes_only_lips_toward_target():
    image = make_face()
    parsing = HeuristicFaceParser().parse(image)
    target = hex_to_lab("#B0305A")  # 베리
    out = recolor_lips(image, parsing.lips, target, intensity=1.0, feather=1)

    before = rgb_to_lab(image)[parsing.lips].mean(axis=0)
    after = rgb_to_lab(out)[parsing.lips].mean(axis=0)
    assert delta_e_2000(after, target) < delta_e_2000(before, target)
    assert delta_e_2000(after, target) < 8.0

    far_from_lips = box_blur(parsing.lips, 3) == 0
    np.testing.assert_array_equal(out[far_from_lips], image[far_from_lips])


def test_recolor_intensity_zero_is_identity_and_empty_mask_fails():
    image = make_face()
    parsing = HeuristicFaceParser().parse(image)
    np.testing.assert_array_equal(
        recolor_lips(image, parsing.lips, (50, 40, 10), intensity=0.0), image
    )
    with pytest.raises(TryOnError):
        recolor_lips(image, np.zeros(image.shape[:2], dtype=bool), (50, 40, 10))


def test_lip_recolor_engine_protocol():
    engine = LipRecolorEngine()
    out = engine.apply(make_face(), shade_lab=(50.0, 45.0, 5.0))
    assert out.shape == (240, 240, 3) and out.dtype == np.uint8
    with pytest.raises(ValueError):
        engine.apply(make_face())


@pytest.mark.parametrize("adapter_cls", ADAPTERS)
def test_gan_adapters_without_repo_raise_engine_unavailable(adapter_cls, monkeypatch):
    spec = ENGINE_SPECS[adapter_cls.spec_id]
    monkeypatch.delenv(f"TINT_{spec.key}_REPO", raising=False)
    monkeypatch.delenv(f"TINT_{spec.key}_CMD", raising=False)
    engine = adapter_cls()
    with pytest.raises(EngineUnavailable, match=f"TINT_{spec.key}_REPO"):
        engine.apply(make_face(), reference=make_face())


@pytest.mark.parametrize("adapter_cls", ADAPTERS)
def test_gan_adapters_without_command_raise_engine_unavailable(adapter_cls, tmp_path):
    engine = adapter_cls(repo=str(tmp_path))
    with pytest.raises(EngineUnavailable, match="_CMD"):
        engine.apply(make_face(), reference=make_face())


def test_available_engines_reports_false_without_env(monkeypatch):
    for spec in ENGINE_SPECS.values():
        monkeypatch.delenv(f"TINT_{spec.key}_REPO", raising=False)
    assert available_engines() == dict.fromkeys(ENGINE_SPECS, False)


def test_external_engine_runs_configured_command_and_cleans_up(tmp_path):
    """가짜 '외부 저장소' 스크립트로 subprocess 연결부(입력 저장·명령 조립·결과 읽기)를 검증한다.

    실제 GAN을 돌리는 것이 아니라 source 이미지를 반전해 저장하는 스크립트다.
    """
    pytest.importorskip("cv2")  # 입출력 이미지 저장에 vision extra가 필요하다
    repo = tmp_path / "fake_repo"
    repo.mkdir()
    (repo / "demo.py").write_text(
        "import sys, cv2\n"
        "src, ref, out = sys.argv[1:4]\n"
        "img = cv2.imread(src)\n"
        "cv2.imwrite(out + '/result.png', 255 - img)\n",
        encoding="utf-8",
    )
    command = f'"{sys.executable}" demo.py "{{source}}" "{{reference}}" "{{output_dir}}"'
    engine = ExternalRepoEngine(ENGINE_SPECS["elegant"], repo=str(repo), command=command)
    source = make_face(size=64)
    out = engine.apply(source, reference=make_face(size=64, seed=1))
    np.testing.assert_array_equal(out, 255 - source)
    leftovers = [p for p in tmp_path.rglob("*.png")]
    assert leftovers == []  # 입력·결과 이미지는 임시 폴더째 지워진다
    with pytest.raises(ValueError):
        engine.apply(source)


@pytest.mark.parametrize(
    "command",
    [
        "python demo.py {unknown}",  # KeyError
        "python demo.py {0}",  # IndexError
        "python demo.py {source",  # ValueError(닫히지 않은 중괄호)
        "python demo.py {source.nope}",  # AttributeError
    ],
)
def test_bad_command_template_raises_engine_unavailable(command, tmp_path):
    engine = ExternalRepoEngine(ENGINE_SPECS["elegant"], repo=str(tmp_path), command=command)
    with pytest.raises(EngineUnavailable, match="템플릿"):
        engine.build_command(tmp_path / "s.png", tmp_path / "r.png", tmp_path / "out")


def test_build_command_keeps_paths_with_spaces_as_one_argument(tmp_path):
    engine = ExternalRepoEngine(
        ENGINE_SPECS["cpm"],
        repo=str(tmp_path),
        command='"{python}" demo.py --src {source} --ref "{reference}" --out={output_dir}',
        python="py thon",
    )
    source = tmp_path / "내 사진" / "source image.png"
    reference = tmp_path / "ref dir" / "r.png"
    out = tmp_path / "out dir"
    assert engine.build_command(source, reference, out) == [
        "py thon",
        "demo.py",
        "--src",
        str(source),
        "--ref",
        str(reference),
        f"--out={out}",
    ]
