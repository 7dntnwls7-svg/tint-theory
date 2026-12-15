"""셀카 참고 결과(vision/selfie.py)·파일 경로 모델 추정(estimate_file)·피부진단 4축 어댑터(vision/skin4_model.py)·기기 안 엔진 브리지(vision/bridge.py)."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from tint_theory.core.errors import EngineUnavailable
from tint_theory.vision.bridge import MAX_IMAGE_BYTES, SKIN_NOTE, create_bridge_app
from tint_theory.vision.selfie import HIGH_CONFIDENCE, confidence_level, selfie_reference
from tint_theory.vision.skin4_model import SKIN4_SOURCE, KoreanSkin4Model, Skin4Estimate
from tint_theory.vision.skintone_model import (
    MODEL_LAB_SOURCE,
    FaceNotFound,
    KoreanSkinToneModel,
    SkinToneModelEstimate,
)

WARM_LAB = (64.0, 9.0, 22.0)  # 노란 기가 강한 피부 추정값
COOL_LAB = (66.0, 12.0, 9.0)  # 붉은 기가 노란 기보다 강한 피부 추정값
JPEG = b"\xff\xd8\xff\xe0" + b"0" * 64  # 내용은 가짜 모델만 받으므로 형식 검사는 하지 않는다


# ---- selfie_reference ----


def test_selfie_reference_warm_same_direction():
    ref = selfie_reference(WARM_LAB, "phone", "warm")
    assert ref.undertone == "warm" and ref.warmth > 0
    assert ref.direction == "same"
    assert ref.device == "phone" and ref.calibration_source
    assert ref.lab_source == MODEL_LAB_SOURCE
    assert ref.confidence_level == confidence_level(ref.confidence)
    assert "season" not in ref.to_dict() and "tone_id" not in ref.to_dict()  # 계절은 질문 결과로


def test_selfie_reference_cool_differs_from_warm_question():
    ref = selfie_reference(COOL_LAB, "phone", "warm")
    assert ref.undertone == "cool" and ref.warmth < 0
    assert ref.direction == "different"
    # 질문 결과가 없으면 비교하지 않는다
    assert selfie_reference(COOL_LAB, "phone").direction is None
    assert selfie_reference(COOL_LAB, "phone", "neutral").direction == "unclear"


def test_selfie_reference_rejects_bad_input():
    with pytest.raises(ValueError):
        selfie_reference(WARM_LAB, "phone", "spring")
    with pytest.raises(ValueError):
        selfie_reference(WARM_LAB, "tablet")


def test_confidence_levels_follow_constants():
    assert confidence_level(0.59) == "low"
    assert confidence_level(0.6) == "medium"
    assert confidence_level(HIGH_CONFIDENCE) == "high"


def test_selfie_lightness_band():
    assert selfie_reference((80.0, 9.0, 20.0), "phone").lightness == "brighter"
    assert selfie_reference((45.0, 9.0, 20.0), "phone").lightness == "deeper"


# ---- estimate_file (가짜 predict.py) ----


def _fake_repo(tmp_path: Path, script_body: str) -> KoreanSkinToneModel:
    repo, run = tmp_path / "korean_skintone", tmp_path / "kr_wb"
    repo.mkdir()
    run.mkdir()
    (run / "skintone_resnet18.pt").write_bytes(b"")
    (run / "calibration.json").write_text("{}", encoding="utf-8")
    header = (
        "import argparse, json, pathlib, sys\n"
        "ap = argparse.ArgumentParser()\n"
        "for k in ('--run', '--img', '--device', '--source', '--json-out'):\n"
        "    ap.add_argument(k)\n"
        "a = ap.parse_args()\n"
    )
    (repo / "predict.py").write_text(header + script_body, encoding="utf-8")
    return KoreanSkinToneModel(python=sys.executable, repo=str(repo), run=str(run))


def test_estimate_file_passes_path_and_reads_json(tmp_path):
    model = _fake_repo(
        tmp_path,
        "src = pathlib.Path(a.img)\n"
        "assert src.suffix == '.jpg' and src.read_bytes().startswith(b'\\xff\\xd8')\n"
        "res = {'source': a.source, 'skin_Lab': [61.5, 8.25, 17.0]}\n"
        "pathlib.Path(a.json_out).write_text(json.dumps(res), encoding='utf-8')\n"
        "(pathlib.Path(a.run) / 'seen.txt').write_text(a.json_out + '|' + a.device, encoding='utf-8')\n",
    )
    image = tmp_path / "selfie.jpg"
    image.write_bytes(JPEG)
    estimate = model.estimate_file(image, device="phone")
    assert estimate.lab == (61.5, 8.25, 17.0) and estimate.device == "phone"
    assert estimate.lab_source == MODEL_LAB_SOURCE
    json_out, device = (tmp_path / "kr_wb" / "seen.txt").read_text(encoding="utf-8").split("|")
    assert device == "phone"
    assert not Path(json_out).exists() and not Path(json_out).parent.exists()  # 결과 임시 폴더 삭제
    assert image.exists()  # 입력 파일은 호출한 쪽이 지운다


def test_estimate_file_face_not_found_and_failures(tmp_path):
    model = _fake_repo(tmp_path, "print('face_not_found', file=sys.stderr)\nsys.exit(3)\n")
    image = tmp_path / "selfie.png"
    image.write_bytes(b"\x89PNG")
    with pytest.raises(FaceNotFound, match="face_not_found"):
        model.estimate_file(image)
    assert issubclass(FaceNotFound, EngineUnavailable)  # 파이프라인의 기존 처리와 호환
    (tmp_path / "korean_skintone" / "predict.py").write_text("import sys\nsys.exit(1)\n", "utf-8")
    with pytest.raises(EngineUnavailable) as info:
        model.estimate_file(image)
    assert not isinstance(info.value, FaceNotFound)
    with pytest.raises(FileNotFoundError):
        model.estimate_file(tmp_path / "missing.jpg")
    with pytest.raises(ValueError):
        model.estimate_file(image, device="tablet")


def test_estimate_file_without_env_is_unavailable(monkeypatch, tmp_path):
    for key in ("TINT_SKINTONE_PYTHON", "TINT_SKINTONE_REPO", "TINT_SKINTONE_RUN"):
        monkeypatch.delenv(key, raising=False)
    image = tmp_path / "selfie.jpg"
    image.write_bytes(JPEG)
    with pytest.raises(EngineUnavailable, match="TINT_SKINTONE_PYTHON"):
        KoreanSkinToneModel().estimate_file(image)


# ---- 브리지 ----


class FakeModel:
    """estimate_file이 받은 임시 파일을 확인하고 정해진 Lab을 돌려주는 가짜 모델."""

    def __init__(self, lab=WARM_LAB, error: Exception | None = None):
        self.lab, self.error = lab, error
        self.seen: list[tuple[Path, bytes, str]] = []

    def estimate_file(self, path: str, device: str) -> SkinToneModelEstimate:
        self.seen.append((Path(path), Path(path).read_bytes(), device))
        if self.error is not None:
            raise self.error
        return SkinToneModelEstimate(lab=self.lab, device=device)


def _post(
    client: TestClient, body: bytes = JPEG, content_type: str = "image/jpeg", query: str = ""
):
    return client.post(
        f"/ondevice/selfie{query}", content=body, headers={"Content-Type": content_type}
    )


def test_bridge_returns_numbers_and_deletes_temp_file():
    model = FakeModel()
    client = TestClient(create_bridge_app(model))
    response = _post(client, query="?question_undertone=warm")
    assert response.status_code == 200
    data = response.json()
    assert data["undertone"] == "warm" and data["direction"] == "same"
    assert data["device"] == "phone"  # 기본 기준 기기(Figma "기준 · 폰 카메라")
    assert data["lab_source"] == MODEL_LAB_SOURCE and data["calibration_source"]
    assert "season" not in data
    path, received, device = model.seen[0]
    assert received == JPEG and device == "phone" and path.suffix == ".jpg"
    assert not path.exists()  # 처리 후 바로 삭제
    assert all(isinstance(v, (int, float, str, list, type(None))) for v in data.values())


def test_bridge_device_parameter_and_png():
    model = FakeModel(lab=COOL_LAB)
    client = TestClient(create_bridge_app(model))
    response = _post(client, b"\x89PNG....", "image/png", "?device=camera&question_undertone=warm")
    assert response.status_code == 200
    assert response.json()["device"] == "camera" and response.json()["direction"] == "different"
    assert model.seen[0][0].suffix == ".png" and not model.seen[0][0].exists()


@pytest.mark.parametrize(
    ("error", "status", "code"),
    [
        (FaceNotFound("face_not_found"), 422, "face_not_found"),
        (
            EngineUnavailable("TINT_SKINTONE_PYTHON 없음 C:\\secret\\path"),
            503,
            "engine_unavailable",
        ),
    ],
)
def test_bridge_error_codes_and_cleanup(error, status, code):
    model = FakeModel(error=error)
    client = TestClient(create_bridge_app(model))
    response = _post(client)
    assert response.status_code == status and response.json()["code"] == code
    assert "secret" not in response.text  # 내부 사유는 응답에 싣지 않는다
    assert not model.seen[0][0].exists()  # 실패해도 임시 파일은 지운다


def test_bridge_rejects_type_size_and_params():
    model = FakeModel()
    client = TestClient(create_bridge_app(model))
    assert (
        _post(client, content_type="multipart/form-data").json()["code"] == "unsupported_media_type"
    )
    assert _post(client, content_type="application/octet-stream").status_code == 415
    too_big = _post(client, b"0" * (MAX_IMAGE_BYTES + 1))
    assert too_big.status_code == 413 and too_big.json()["code"] == "too_large"
    assert _post(client, b"").json()["code"] == "empty_body"
    assert _post(client, query="?device=tablet").json()["code"] == "invalid_device"
    assert _post(client, query="?question_undertone=spring").status_code == 400
    assert model.seen == []  # 거부한 요청은 모델에 닿지 않는다


def test_bridge_without_model_env_is_unavailable(monkeypatch):
    for key in ("TINT_SKINTONE_PYTHON", "TINT_SKINTONE_REPO", "TINT_SKINTONE_RUN"):
        monkeypatch.delenv(key, raising=False)
    response = _post(TestClient(create_bridge_app()))
    assert response.status_code == 503 and response.json()["code"] == "engine_unavailable"


def test_cli_ondevice_serve_is_localhost_only():
    from tint_theory.cli import build_parser, cmd_ondevice_serve

    args = build_parser().parse_args(["ondevice", "serve", "--port", "8002"])
    assert args.func is cmd_ondevice_serve and args.port == 8002
    with pytest.raises(SystemExit):
        build_parser().parse_args(["ondevice", "serve", "--host", "0.0.0.0"])


# ---- 피부진단 ResNet18 어댑터(가짜 predict_skin4.py) ----

SKIN4_SCORES = {"oily": 0.71, "sensitive": 0.32, "pigmented": 0.55, "wrinkled": 0.12}


def _fake_skin4_repo(tmp_path: Path, script_body: str) -> KoreanSkin4Model:
    repo, run = tmp_path / "korean_skintone", tmp_path / "kr_skin4"
    repo.mkdir()
    run.mkdir()
    (run / "skin4_resnet18.pt").write_bytes(b"")
    header = (
        "import argparse, json, pathlib, sys\n"
        "ap = argparse.ArgumentParser()\n"
        "for k in ('--run', '--img', '--json-out'):\n"
        "    ap.add_argument(k, required=True)\n"
        "a = ap.parse_args()\n"
    )
    (repo / "predict_skin4.py").write_text(header + script_body, encoding="utf-8")
    return KoreanSkin4Model(python=sys.executable, repo=str(repo), run=str(run))


def _write_result(scores: dict, source: str = "model") -> str:
    result = {"source": source, "model": SKIN4_SOURCE, "scores": scores, "bauman": "ORPT"}
    return f"pathlib.Path(a.json_out).write_text({json.dumps(result)!r}, encoding='utf-8')\n"


def test_skin4_estimate_file_reads_scores_and_cleans_up(tmp_path):
    model = _fake_skin4_repo(
        tmp_path,
        "src = pathlib.Path(a.img)\n"
        "assert src.suffix == '.jpg' and src.read_bytes().startswith(b'\\xff\\xd8')\n"
        + _write_result(SKIN4_SCORES)
        + "(pathlib.Path(a.run) / 'seen.txt').write_text(a.json_out, encoding='utf-8')\n",
    )
    image = tmp_path / "face.jpg"
    image.write_bytes(JPEG)
    estimate = model.estimate_file(image)
    assert estimate.scores == SKIN4_SCORES and estimate.source == SKIN4_SOURCE
    json_out = Path((tmp_path / "kr_skin4" / "seen.txt").read_text(encoding="utf-8"))
    assert not json_out.exists() and not json_out.parent.exists()  # 결과 임시 폴더 삭제
    assert image.exists()  # 입력 파일은 호출한 쪽이 지운다


def test_skin4_face_not_found_and_failures(tmp_path):
    model = _fake_skin4_repo(tmp_path, "print('face_not_found', file=sys.stderr)\nsys.exit(3)\n")
    image = tmp_path / "face.png"
    image.write_bytes(b"\x89PNG")
    with pytest.raises(FaceNotFound, match="face_not_found"):
        model.estimate_file(image)
    script = tmp_path / "korean_skintone" / "predict_skin4.py"
    script.write_text("import sys\nsys.exit(1)\n", "utf-8")
    with pytest.raises(EngineUnavailable) as info:
        model.estimate_file(image)
    assert not isinstance(info.value, FaceNotFound)
    with pytest.raises(FileNotFoundError):
        model.estimate_file(tmp_path / "missing.jpg")


@pytest.mark.parametrize(
    ("scores", "source"),
    [
        ({**SKIN4_SCORES, "oily": 1.3}, "model"),  # 범위 밖
        ({k: v for k, v in SKIN4_SCORES.items() if k != "wrinkled"}, "model"),  # 축 빠짐
        ({**SKIN4_SCORES, "oily": "high"}, "model"),  # 숫자 아님
        (SKIN4_SCORES, "measured"),  # 모델 예측이 아님
    ],
)
def test_skin4_rejects_invalid_result(tmp_path, scores, source):
    model = _fake_skin4_repo(tmp_path, _write_result(scores, source))
    image = tmp_path / "face.jpg"
    image.write_bytes(JPEG)
    with pytest.raises(EngineUnavailable):
        model.estimate_file(image)


def test_skin4_without_env_or_files_is_unavailable(monkeypatch, tmp_path):
    for key in ("TINT_SKINTONE_PYTHON", "TINT_SKINTONE_REPO", "TINT_SKINTONE_RUN"):
        monkeypatch.delenv(key, raising=False)
    image = tmp_path / "face.jpg"
    image.write_bytes(JPEG)
    with pytest.raises(EngineUnavailable, match="TINT_SKINTONE_PYTHON"):
        KoreanSkin4Model().estimate_file(image)
    # 피부톤 모델(predict.py·skintone_resnet18.pt)만 있는 폴더는 피부진단 모델로 쓸 수 없다
    tone = _fake_repo(tmp_path, "")
    skin4 = KoreanSkin4Model(python=tone.python, repo=tone.repo, run=tone.run)
    with pytest.raises(EngineUnavailable, match="predict_skin4.py"):
        skin4.estimate_file(image)
    (Path(tone.repo) / "predict_skin4.py").write_text("", encoding="utf-8")
    with pytest.raises(EngineUnavailable, match="skin4_resnet18.pt"):
        skin4.estimate_file(image)


# ---- 브리지 /ondevice/skin ----


class FakeSkin4Model:
    def __init__(self, scores=SKIN4_SCORES, error: Exception | None = None):
        self.scores, self.error = scores, error
        self.seen: list[tuple[Path, bytes]] = []

    def estimate_file(self, path: str) -> Skin4Estimate:
        self.seen.append((Path(path), Path(path).read_bytes()))
        if self.error is not None:
            raise self.error
        return Skin4Estimate(scores=dict(self.scores))


def _post_skin(client: TestClient, body: bytes = JPEG, content_type: str = "image/jpeg"):
    return client.post("/ondevice/skin", content=body, headers={"Content-Type": content_type})


def test_bridge_skin_returns_scores_and_deletes_temp_file():
    skin = FakeSkin4Model()
    client = TestClient(create_bridge_app(FakeModel(), skin_model=skin))
    response = _post_skin(client)
    assert response.status_code == 200
    data = response.json()
    assert data == {"scores": SKIN4_SCORES, "source": SKIN4_SOURCE, "note": SKIN_NOTE}
    path, received = skin.seen[0]
    assert received == JPEG and path.suffix == ".jpg"
    assert not path.exists()  # 처리 후 바로 삭제
    png = _post_skin(client, b"\x89PNG....", "image/png")
    assert png.status_code == 200 and skin.seen[1][0].suffix == ".png"


@pytest.mark.parametrize(
    ("error", "status", "code"),
    [
        (FaceNotFound("face_not_found"), 422, "face_not_found"),
        (EngineUnavailable("모델 없음 C:\\secret\\path"), 503, "engine_unavailable"),
    ],
)
def test_bridge_skin_error_codes_and_cleanup(error, status, code):
    skin = FakeSkin4Model(error=error)
    response = _post_skin(TestClient(create_bridge_app(FakeModel(), skin_model=skin)))
    assert response.status_code == status and response.json()["code"] == code
    assert "secret" not in response.text
    assert not skin.seen[0][0].exists()


def test_bridge_skin_rejects_type_and_size():
    skin = FakeSkin4Model()
    client = TestClient(create_bridge_app(FakeModel(), skin_model=skin))
    assert _post_skin(client, content_type="application/octet-stream").status_code == 415
    assert _post_skin(client, b"0" * (MAX_IMAGE_BYTES + 1)).status_code == 413
    assert _post_skin(client, b"").json()["code"] == "empty_body"
    assert skin.seen == []


def test_bridge_skin_without_model_env_is_unavailable(monkeypatch):
    for key in ("TINT_SKINTONE_PYTHON", "TINT_SKINTONE_REPO", "TINT_SKINTONE_RUN"):
        monkeypatch.delenv(key, raising=False)
    response = _post_skin(TestClient(create_bridge_app(FakeModel())))
    assert response.status_code == 503 and response.json()["code"] == "engine_unavailable"
