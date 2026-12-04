"""cli: `tint diagnose`는 수치 JSON만 출력하고, 품질 미달이면 재촬영 사유를 낸다."""

from __future__ import annotations

import json

import numpy as np
import pytest

from synthetic import make_face
from tint_theory.cli import build_parser, load_image, main


def test_diagnose_png_prints_metrics_json(tmp_path, capsys):
    cv2 = pytest.importorskip("cv2")  # vision extra
    path = tmp_path / "얼굴.png"  # 한글 경로
    ok, encoded = cv2.imencode(".png", cv2.cvtColor(make_face(), cv2.COLOR_RGB2BGR))
    assert ok
    encoded.tofile(str(path))
    assert main(["diagnose", str(path)]) == 0
    payload = json.loads(capsys.readouterr().out)
    assert payload["type"] == "personal_color" and payload["method"] == "camera"
    assert isinstance(payload["metrics"]["skin_l"], float)
    assert set(payload) == {"type", "method", "metrics"}


def test_diagnose_npy_and_skin_type(tmp_path, capsys):
    path = tmp_path / "face.npy"
    np.save(path, make_face())
    assert main(["diagnose", str(path), "--type", "skin"]) == 0
    payload = json.loads(capsys.readouterr().out)
    assert payload["type"] == "skin"


def test_diagnose_bad_capture_returns_retake_reasons(tmp_path, capsys):
    path = tmp_path / "dark.npy"
    np.save(path, make_face(skin=(70, 52, 40), background=(30, 30, 30)))
    assert main(["diagnose", str(path)]) == 2
    out = json.loads(capsys.readouterr().out)
    assert out["ok"] is False and out["retake_reasons"]


def test_diagnose_missing_file(capsys):
    assert main(["diagnose", "nope.png"]) == 1
    assert "이미지 파일이 없습니다" in capsys.readouterr().err


def test_load_image_rejects_grayscale(tmp_path):
    path = tmp_path / "gray.npy"
    np.save(path, np.zeros((10, 10), dtype=np.uint8))
    try:
        load_image(path)
    except ValueError as exc:
        assert "RGB" in str(exc)
    else:
        raise AssertionError("ValueError가 나야 한다")


def test_serve_parser_defaults():
    args = build_parser().parse_args(["serve"])
    assert args.host == "127.0.0.1" and args.port == 8000
