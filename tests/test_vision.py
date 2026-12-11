"""온디바이스 vision: 합성 얼굴로 품질·분할·색 보정·피부톤·계절 판정·파이프라인을 검증한다."""

from __future__ import annotations

import numpy as np
import pytest

from synthetic import COOL_SKIN, ROSE_LIP, make_face
from tint_theory.core.errors import EngineUnavailable
from tint_theory.vision.parsing import BiSeNetFaceParser, HeuristicFaceParser
from tint_theory.vision.pipeline import run_camera_diagnosis
from tint_theory.vision.quality import assess_quality
from tint_theory.vision.season import SeasonFeatures, classify_season
from tint_theory.vision.skin_tone import (
    StoneSkinToneAdapter,
    extract_skin_tone,
    ita_category,
    kmeans,
)
from tint_theory.vision.white_balance import (
    apply_gains,
    background_gray_world_gains,
    correct_white_balance,
    reference_patch_gains,
)


def test_heuristic_parser_finds_face_lips_and_eyes():
    image = make_face()
    parsing = HeuristicFaceParser().parse(image)
    assert parsing.face_found
    assert parsing.lips.sum() > 100
    assert parsing.eyes.sum() > 20
    assert not (parsing.skin & parsing.lips).any()
    # 입술은 얼굴 아래쪽, 눈은 위쪽
    lip_rows = np.nonzero(parsing.lips)[0].mean()
    eye_rows = np.nonzero(parsing.eyes)[0].mean()
    assert lip_rows > eye_rows
    for region in ("t_zone", "cheeks", "chin", "eye_area"):
        assert parsing.regions[region].any(), region


def test_parser_reports_no_face_on_background_only():
    image = np.full((120, 120, 3), 150, dtype=np.uint8)
    parsing = HeuristicFaceParser().parse(image)
    assert not parsing.face_found
    report = assess_quality(image, parsing)
    assert not report.ok and "얼굴을 찾지 못했어요" in report.reasons[0]


def test_quality_flags_dark_blurry_and_far_images():
    dark = make_face(skin=(70, 52, 40), background=(30, 30, 30))
    report = assess_quality(dark, HeuristicFaceParser().parse(dark))
    assert any("어두워요" in r for r in report.reasons)

    flat = make_face(noise=0.0)
    blurred = flat.copy()
    for _ in range(10):  # 반복 평균으로 경계를 뭉갠다
        blurred = (
            (blurred.astype(float) + np.roll(blurred, 1, 0) + np.roll(blurred, 1, 1)) / 3
        ).astype(np.uint8)
    blur_report = assess_quality(blurred, HeuristicFaceParser().parse(blurred))
    sharp_report = assess_quality(make_face(), HeuristicFaceParser().parse(make_face()))
    assert blur_report.scores["sharpness"] < sharp_report.scores["sharpness"]
    assert any("흔들렸어요" in r for r in blur_report.reasons)

    small = np.full((480, 480, 3), 150, dtype=np.uint8)
    small[200:280, 200:280] = make_face(size=80)
    far = assess_quality(small, HeuristicFaceParser().parse(small))
    assert any("멀어요" in r for r in far.reasons)


def test_white_balance_reference_patch_and_background():
    image = make_face(background=(170, 150, 130))  # 노란 조명 아래 회색 배경
    patch = (0, 0, 20, 20)
    gains = reference_patch_gains(image, patch)
    corrected = apply_gains(image, gains)
    patch_mean = corrected[0:20, 0:20].reshape(-1, 3).mean(axis=0)
    assert np.ptp(patch_mean) < 3.0  # 기준 패치가 무채색이 됨

    parsing = HeuristicFaceParser().parse(image)
    bg_gains = background_gray_world_gains(image, ~parsing.face)
    assert bg_gains[2] > 1.0 > bg_gains[0]  # 파랑을 올리고 빨강을 낮춘다
    result = correct_white_balance(image, background=~parsing.face)
    assert result.method == "background_gray_world"
    assert correct_white_balance(image).method == "none"


def test_kmeans_separates_clusters_deterministically():
    rng = np.random.default_rng(0)
    a = rng.normal([70, 10, 20], 0.5, size=(300, 3))
    b = rng.normal([40, 5, 10], 0.5, size=(100, 3))
    points = np.vstack([a, b])
    centers1, labels1 = kmeans(points, k=2, seed=3)
    centers2, _ = kmeans(points, k=2, seed=3)
    np.testing.assert_allclose(centers1, centers2)
    big = centers1[np.bincount(labels1).argmax()]
    np.testing.assert_allclose(big, [70, 10, 20], atol=0.3)


def test_skin_tone_extraction_and_ita_category():
    image = make_face()
    parsing = HeuristicFaceParser().parse(image)
    from tint_theory.core.color import rgb_to_lab

    result = extract_skin_tone(rgb_to_lab(image), parsing.skin)
    assert result.dominant_share > 0.8
    assert 70 < result.lab[0] < 85 and result.lab[2] > 15
    assert result.ita_category in {"very_light", "light"}
    assert ita_category(60) == "very_light" and ita_category(-40) == "dark"


def test_season_ensemble_warm_cool_and_confidence():
    warm = classify_season(SeasonFeatures((70.0, 9.0, 23.0), (56.0, 40.0, 31.0), 25.0))
    assert warm.season.value in {"spring", "autumn"} and warm.warmth > 0.5
    cool = classify_season(SeasonFeatures((70.0, 12.0, 8.0), (50.0, 44.0, 4.0), 40.0))
    assert cool.season.value in {"summer", "winter"} and cool.warmth < -0.5
    assert warm.confidence >= 0.6 and cool.confidence >= 0.6
    deep_warm = classify_season(SeasonFeatures((55.0, 11.0, 22.0), (40.0, 30.0, 25.0), 25.0))
    assert deep_warm.season.value == "autumn"
    # 지표가 엇갈리면 신뢰도가 낮다 → 셀프 진단 권유 대상
    mixed = classify_season(SeasonFeatures((66.0, 13.0, 17.5), (50.0, 44.0, 26.0), None))
    assert mixed.low_confidence


def test_pipeline_produces_numeric_metrics_only():
    result = run_camera_diagnosis(make_face())
    assert result.ok
    payload = result.to_api_payload()
    assert payload["type"] == "personal_color" and payload["method"] == "camera"
    metrics = payload["metrics"]
    assert metrics["tone_id"].startswith("spring") or metrics["tone_id"].startswith("autumn")
    for key, value in metrics.items():
        assert isinstance(value, float | int | str), key
        assert not isinstance(value, np.ndarray)
    assert set(payload) == {"type", "method", "metrics"}
    skin_payload = result.to_api_payload("skin")
    assert set(skin_payload["metrics"]) == {"shine", "redness", "pigmentation", "quality_score"}


def test_pipeline_cool_face_is_cool_season():
    result = run_camera_diagnosis(make_face(skin=COOL_SKIN, lip=ROSE_LIP))
    assert result.ok
    assert result.season is not None and result.season.season.value in {"summer", "winter"}


def test_pipeline_rejects_bad_capture():
    result = run_camera_diagnosis(make_face(skin=(70, 52, 40), background=(30, 30, 30)))
    assert not result.ok and result.metrics == {}
    with pytest.raises(ValueError):
        result.to_api_payload()


def test_bisenet_adapter_without_repo_raises_engine_unavailable(monkeypatch):
    monkeypatch.delenv("TINT_BISENET_REPO", raising=False)
    monkeypatch.delenv("TINT_BISENET_WEIGHTS", raising=False)
    with pytest.raises(EngineUnavailable, match="TINT_BISENET_REPO"):
        BiSeNetFaceParser().parse(make_face())


def test_bisenet_adapter_without_weights_raises(tmp_path):
    (tmp_path / "model.py").write_text("# 빈 저장소 흉내\n", encoding="utf-8")
    with pytest.raises(EngineUnavailable, match="TINT_BISENET_WEIGHTS"):
        BiSeNetFaceParser(repo=str(tmp_path), weights=str(tmp_path / "none.pth")).parse(make_face())


def test_stone_adapter_raises_engine_unavailable_without_package(monkeypatch, tmp_path):
    import builtins

    real_import = builtins.__import__

    def fake_import(name, *args, **kwargs):
        if name == "stone":
            raise ImportError("stone 없음")
        return real_import(name, *args, **kwargs)

    monkeypatch.setattr(builtins, "__import__", fake_import)
    with pytest.raises(EngineUnavailable, match="skin-tone-classifier"):
        StoneSkinToneAdapter().estimate(tmp_path / "face.png")


def test_stone_adapter_runs_with_skin_extra(tmp_path):
    """skin extra(stone + opencv-python-headless)가 있으면 실제로 돌린다. 전체 extras 환경에서는 skip 0."""
    cv2 = pytest.importorskip("cv2")
    pytest.importorskip("stone")

    path = tmp_path / "face.png"
    cv2.imwrite(str(path), cv2.cvtColor(make_face(size=320), cv2.COLOR_RGB2BGR))
    result = StoneSkinToneAdapter().estimate(path)
    assert str(result["hex"]).startswith("#") and len(result["lab"]) == 3
    assert result["face_detected"] is True and isinstance(result["accuracy"], float)


def test_korean_calibration_matches_source_and_devices():
    """data/korean_skin_calibration.json: 기기 4종, 출처·의미 필드, 판정 기준값."""
    from tint_theory.core.tones import CALIBRATION_DEVICES
    from tint_theory.vision.calibration import device_calibration, load_calibration

    data = load_calibration()
    assert set(data["by_device"]) == set(CALIBRATION_DEVICES)
    assert data["label_free"] is True and "중앙값" in data["meaning"]
    assert data["source"]["split"] == "train" and data["source"]["n_subjects"] == 858
    cal = device_calibration()
    assert cal.device == "all" and cal.source_id == data["id"]
    assert cal.hue_threshold == pytest.approx(60.125) and cal.l_threshold == pytest.approx(60.87)
    # 색상각·밝기 기준은 그 분포의 중앙값이다
    for device in CALIBRATION_DEVICES:
        dc = device_calibration(device)
        assert dc.hue_threshold == pytest.approx(dc.median("hue"))
        assert dc.l_threshold == pytest.approx(dc.median("skin_L"))
        assert dc.iqr("hue") > 0 and dc.ab_ratio_iqr > 0
    assert cal.ab_ratio_median == pytest.approx(8.817 / 14.164)
    with pytest.raises(ValueError, match="기기"):
        device_calibration("tablet")


def test_season_uses_device_calibration_and_records_source():
    """같은 피부 Lab도 기기 기준이 다르면 판정이 달라질 수 있고, 결과에 기기·기준값 출처가 남는다."""
    from tint_theory.vision.calibration import device_calibration

    # pad 중앙값 근처 피부: pad 기준으로는 평균, camera 기준(더 밝고 노란 분포)으로는 깊고 쿨 쪽
    features = SeasonFeatures((57.0, 7.9, 13.4))
    pad = classify_season(features, device="pad")
    camera = classify_season(features, device="camera")
    assert pad.device == "pad" and camera.device == "camera"
    assert pad.calibration_source == device_calibration("pad").source_id != ""
    assert abs(pad.axes["lightness"]) < 0.1 and camera.axes["lightness"] == -1.0
    assert camera.votes["skin_b"] == -1.0 and abs(pad.votes["skin_b"]) < 0.1
    with pytest.raises(ValueError):
        classify_season(features, device="tablet")


def test_season_korean_median_skin_is_near_neutral():
    """한국인 중앙값 피부는 피부 투표가 0 근처다(기준이 중앙값이라는 뜻)."""
    from tint_theory.vision.calibration import device_calibration

    cal = device_calibration()
    median_skin = (cal.median("skin_L"), cal.median("skin_a"), cal.median("skin_b"))
    result = classify_season(SeasonFeatures(median_skin))
    assert abs(result.votes["skin_b"]) < 1e-6 and abs(result.votes["skin_ab_ratio"]) < 1e-6
    assert abs(result.votes["skin_hue"]) < 0.5  # 색상각 중앙값과 중앙값 Lab의 색상각은 약간 다르다
    assert abs(result.axes["lightness"]) < 1e-6
    assert result.low_confidence


def test_pipeline_metrics_include_device():
    result = run_camera_diagnosis(make_face(), device="phone")
    assert result.ok and result.metrics["device"] == "phone"
    assert result.season is not None and result.season.device == "phone"
    assert result.skin_model is None
    assert run_camera_diagnosis(make_face()).metrics["device"] == "all"


def _fake_skintone_repo(tmp_path, lab=(58.0, 8.0, 18.0)):
    """가짜 korean_skintone 폴더: predict.py가 입력 .npy를 확인하고 정해진 Lab JSON을 쓴다(모델 아님)."""
    repo, run = tmp_path / "korean_skintone", tmp_path / "kr_wb"
    repo.mkdir()
    run.mkdir()
    (run / "skintone_resnet18.pt").write_bytes(b"")
    (run / "calibration.json").write_text("{}", encoding="utf-8")
    (repo / "predict.py").write_text(
        "import argparse, json, pathlib, numpy as np\n"
        "ap = argparse.ArgumentParser()\n"
        "for k in ('--run', '--img', '--device', '--source', '--json-out'):\n"
        "    ap.add_argument(k)\n"
        "a = ap.parse_args()\n"
        "img = np.load(a.img)\n"
        "assert img.ndim == 3 and img.dtype == np.uint8\n"
        f"res = {{'source': a.source, 'skin_Lab': {list(lab)}, 'calibration_device': a.device}}\n"
        "pathlib.Path(a.json_out).write_text(json.dumps(res), encoding='utf-8')\n"
        "(pathlib.Path(a.run) / 'seen_input.txt').write_text(a.img, encoding='utf-8')\n",
        encoding="utf-8",
    )
    return repo, run


def test_skintone_model_without_env_raises_engine_unavailable(monkeypatch):
    from tint_theory.vision.skintone_model import KoreanSkinToneModel

    for key in ("TINT_SKINTONE_PYTHON", "TINT_SKINTONE_REPO", "TINT_SKINTONE_RUN"):
        monkeypatch.delenv(key, raising=False)
    with pytest.raises(EngineUnavailable, match="TINT_SKINTONE_PYTHON"):
        KoreanSkinToneModel().estimate(make_face())


def test_skintone_model_without_repo_or_run_raises(tmp_path):
    import sys

    from tint_theory.vision.skintone_model import KoreanSkinToneModel

    with pytest.raises(EngineUnavailable, match="TINT_SKINTONE_REPO"):
        KoreanSkinToneModel(python=sys.executable, repo=str(tmp_path)).estimate(make_face())
    repo, _ = _fake_skintone_repo(tmp_path)
    with pytest.raises(EngineUnavailable, match="TINT_SKINTONE_RUN"):
        KoreanSkinToneModel(python=sys.executable, repo=str(repo), run=str(tmp_path)).estimate(
            make_face()
        )


def test_skintone_model_runs_fake_script_and_cleans_up(tmp_path):
    """가짜 predict.py로 subprocess 연결부(입력 저장·명령 조립·JSON 읽기·임시 폴더 삭제)를 검증한다."""
    import sys
    from pathlib import Path

    from tint_theory.vision.skintone_model import MODEL_LAB_SOURCE, KoreanSkinToneModel

    repo, run = _fake_skintone_repo(tmp_path)
    model = KoreanSkinToneModel(python=sys.executable, repo=str(repo), run=str(run))
    estimate = model.estimate(make_face(size=64), device="phone")
    assert estimate.lab == (58.0, 8.0, 18.0) and estimate.device == "phone"
    assert estimate.lab_source == MODEL_LAB_SOURCE
    seen = Path((run / "seen_input.txt").read_text(encoding="utf-8"))
    assert not seen.exists() and not seen.parent.exists()  # 입력 사진은 임시 폴더째 지워진다
    with pytest.raises(ValueError):
        model.estimate(make_face(size=64), device="tablet")


def test_skintone_model_failure_raises_engine_unavailable(tmp_path):
    import sys

    from tint_theory.vision.skintone_model import KoreanSkinToneModel

    repo, run = _fake_skintone_repo(tmp_path)
    (repo / "predict.py").write_text(
        "import sys\nprint('face_not_found', file=sys.stderr)\nsys.exit(3)\n", encoding="utf-8"
    )
    model = KoreanSkinToneModel(python=sys.executable, repo=str(repo), run=str(run))
    with pytest.raises(EngineUnavailable, match="face_not_found"):
        model.estimate(make_face(size=64))


def test_pipeline_can_classify_with_model_lab(tmp_path):
    """모델을 주면 계절 판정은 모델 추정 Lab으로 하고, metrics의 skin_*는 파이프라인 측정값 그대로다."""
    import sys

    from tint_theory.vision.skintone_model import KoreanSkinToneModel

    repo, run = _fake_skintone_repo(tmp_path, lab=(66.0, 12.0, 9.0))  # 쿨한 피부 추정값
    model = KoreanSkinToneModel(python=sys.executable, repo=str(repo), run=str(run))
    measured = run_camera_diagnosis(make_face())
    with_model = run_camera_diagnosis(make_face(), skin_model=model)
    assert measured.season is not None and with_model.season is not None
    assert with_model.skin_model is not None and with_model.skin_model.lab == (66.0, 12.0, 9.0)
    assert with_model.metrics["skin_l"] == measured.metrics["skin_l"]
    assert with_model.season.votes["skin_hue"] == -1.0
    assert with_model.season.warmth < measured.season.warmth
