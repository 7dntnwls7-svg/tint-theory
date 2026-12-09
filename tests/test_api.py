"""FastAPI TestClient: Figma 04의 API 9개 해피패스 + 이미지 업로드 거부 + 동의·삭제."""

from __future__ import annotations

import time

from conftest import CAMERA_METRICS, USER
from synthetic import make_face
from tint_theory.vision.pipeline import run_camera_diagnosis


def test_post_diagnoses_camera_and_get_beauty_id(diagnosed_client):
    response = diagnosed_client.get("/me/beauty-id", headers=USER)
    assert response.status_code == 200
    body = response.json()
    assert body["tone"]["id"] == "spring_bright"
    assert body["base_hosu"] == "19호"
    assert body["diagnosis_count"] == 1


def test_pipeline_output_is_accepted_by_api_as_is(client):
    """온디바이스 파이프라인 payload를 그대로 서버에 보낸다(이미지 없이)."""
    payload = run_camera_diagnosis(make_face()).to_api_payload()
    response = client.post("/diagnoses", headers=USER, json={**payload, "consent": True})
    assert response.status_code == 201, response.text
    assert response.json()["result"]["tone_id"] == payload["metrics"]["tone_id"]
    skin = run_camera_diagnosis(make_face()).to_api_payload("skin")
    response = client.post("/diagnoses", headers=USER, json={**skin, "consent": True})
    assert response.status_code == 201, response.text
    assert response.json()["beauty_id"]["skin"]["bauman"].endswith("?")


def test_post_diagnoses_self_method(client):
    response = client.post(
        "/diagnoses",
        headers=USER,
        json={
            "type": "personal_color",
            "method": "self",
            "metrics": {
                "vein": "blue",
                "accessory": "silver",
                "skin_brightness": "light",
                "lip_color": "rose_pink",
            },
            "consent": True,
        },
    )
    assert response.status_code == 201
    assert response.json()["result"]["tone_id"] == "summer_light"
    assert response.json()["suggest_self_diagnosis"] is False


def test_post_diagnoses_self_extended_lip_option(client):
    """웹 화면(08-q4)이 보내는 확장 선택지도 API에서 받는다."""
    response = client.post(
        "/diagnoses",
        headers=USER,
        json={
            "type": "personal_color",
            "method": "self",
            "metrics": {
                "vein": "mixed",
                "accessory": "both",
                "skin_brightness": "deep",
                "lip_color": "none",
            },
            "consent": True,
        },
    )
    assert response.status_code == 201
    assert response.json()["result"]["tone_id"] == "winter_deep"


def test_low_confidence_suggests_self_diagnosis(client):
    response = client.post(
        "/diagnoses",
        headers=USER,
        json={
            "type": "personal_color",
            "method": "camera",
            "metrics": {**CAMERA_METRICS, "confidence": 0.42},
            "consent": True,
        },
    )
    assert response.status_code == 201
    assert response.json()["suggest_self_diagnosis"] is True


def test_get_recommendations_tone(diagnosed_client):
    response = diagnosed_client.get("/recommendations?category=lip&context=tone", headers=USER)
    assert response.status_code == 200
    body = response.json()
    assert body["bucket"] in {"A", "B"} and len(body["items"]) == 5
    first = body["items"][0]
    assert len(first["reasons"]) == 3
    assert first["shade"]["lab_source"] == "keyword_estimate"
    assert first["product"]["metrics_source"] == "estimated"
    feedback = diagnosed_client.post(
        f"/recommendations/{body['id']}/feedback",
        headers=USER,
        json={"shade_id": first["shade_id"], "action": "dislike"},
    )
    assert feedback.status_code == 200
    assert first["shade_id"] in feedback.json()["excluded_shade_ids"]


def test_recommendations_need_profile_and_auth(client):
    assert client.get("/recommendations").status_code == 401
    assert client.get("/recommendations", headers=USER).status_code == 409
    assert client.get("/recommendations", headers={"X-User-Id": "bad id!"}).status_code == 400


def test_post_scans(diagnosed_client):
    response = diagnosed_client.post(
        "/scans", headers=USER, json={"mode": "text", "text": "롬앤 제로 매트 립스틱 10 핑크 샌드"}
    )
    assert response.status_code == 201
    body = response.json()
    assert body["status"] == "confirmed" and body["shade_id"] == "p12-s1"
    assert body["purchase_options"][0]["url"].startswith("https://")
    color = diagnosed_client.post("/scans", headers=USER, json={"mode": "color", "hex": "#C47F77"})
    assert color.status_code == 201 and color.json()["status"] in {"confirmed", "candidates"}


def test_get_product_link(client):
    response = client.get("/products/p01/link")
    assert response.status_code == 200
    assert response.json()["partnership"] == "assumed"
    assert client.get("/products/p99/link").status_code == 404


def test_post_shade_conversions(client):
    response = client.post("/shade-conversions", json={"source_shade_id": "p12-s1", "limit": 2})
    assert response.status_code == 200
    assert len(response.json()["matches"]) == 2
    assert client.post("/shade-conversions", json={"hex": "#B0305A"}).status_code == 200
    assert client.post("/shade-conversions", json={}).status_code == 422


def test_get_promotions_winter(client):
    response = client.get("/promotions/winter?category=lip")
    assert response.status_code == 200
    items = response.json()["items"]
    assert items and all(i["category"] == "lip" for i in items)


def test_post_benefits_calculate(client):
    response = client.post(
        "/benefits/calculate",
        json={
            "items": [{"product_id": "p14", "quantity": 1}],
            "coupon_code": "WINTER10",
            "card_id": "card_a",
        },
    )
    assert response.status_code == 200
    assert response.json()["total"] == 58650 - 5000 - 2682


def test_post_mood_logs_and_mood_recommendation(diagnosed_client):
    response = diagnosed_client.post(
        "/mood-logs", headers=USER, json={"mood": "lovely", "consent": True}
    )
    assert response.status_code == 201
    assert response.json()["pattern"]["top_mood"] == "lovely"
    rec = diagnosed_client.get("/recommendations?category=lip&context=mood", headers=USER)
    assert rec.status_code == 200
    refused = diagnosed_client.post(
        "/mood-logs", headers=USER, json={"mood": "lovely", "consent": False}
    )
    assert refused.status_code == 403


def test_consent_required_and_deletion(diagnosed_client):
    refused = diagnosed_client.post(
        "/diagnoses",
        headers=USER,
        json={
            "type": "personal_color",
            "method": "camera",
            "metrics": CAMERA_METRICS,
            "consent": False,
        },
    )
    assert refused.status_code == 403
    diagnosed_client.post("/mood-logs", headers=USER, json={"mood": "calm", "consent": True})
    assert diagnosed_client.delete("/me/mood-logs", headers=USER).json() == {
        "mood_logs_deleted": 1,
        "events_deleted": 1,
    }
    deleted = diagnosed_client.delete("/me/beauty-id", headers=USER).json()
    assert deleted["profile_deleted"] == 1 and deleted["diagnoses_deleted"] == 1
    assert diagnosed_client.get("/me/beauty-id", headers=USER).status_code == 409


def test_mood_log_deletion_removes_mood_events(diagnosed_client, container):
    for mood in ("calm", "chic"):
        diagnosed_client.post("/mood-logs", headers=USER, json={"mood": mood, "consent": True})
    assert len(container.records.list_events("mood_logged")) == 2
    diagnosed_client.delete("/me/mood-logs", headers=USER)
    assert container.records.list_events("mood_logged") == []
    # 무드와 무관한 이벤트(진단 등)는 동의 철회 전까지 남는다
    assert container.records.footprint("user_a")["events"] > 0


def test_consent_withdrawal_leaves_no_footprint(diagnosed_client, container):
    """동의 철회(DELETE /me/beauty-id) 뒤 이 사용자에 대한 기록이 하나도 남지 않는다."""
    other = {"X-User-Id": "user_b"}
    diagnosed_client.post(
        "/diagnoses",
        headers=other,
        json={
            "type": "personal_color",
            "method": "camera",
            "metrics": CAMERA_METRICS,
            "consent": True,
        },
    )
    diagnosed_client.post("/mood-logs", headers=USER, json={"mood": "chic", "consent": True})
    rec = diagnosed_client.get("/recommendations?category=lip&context=tone", headers=USER).json()
    first = rec["items"][0]["shade_id"]
    for action in ("like", "dislike"):
        diagnosed_client.post(
            f"/recommendations/{rec['id']}/feedback",
            headers=USER,
            json={"shade_id": first, "action": action},
        )
    diagnosed_client.post("/scans", headers=USER, json={"mode": "text", "text": "로즈 틴트"})
    diagnosed_client.get("/products/p01/link", headers=USER)
    before = container.records.footprint("user_a")
    assert all(before[k] > 0 for k in before), before

    deleted = diagnosed_client.delete("/me/beauty-id", headers=USER).json()
    assert deleted["events_deleted"] == before["events"]
    assert deleted["weights_deleted"] == 1 and deleted["feedback_deleted"] == 2
    assert set(container.records.footprint("user_a").values()) == {0}
    assert all(e.user_id != "user_a" for e in container.records.list_events())
    assert container.users.get_profile("user_a") is None
    # 다른 사용자 기록은 그대로
    assert container.records.footprint("user_b")["diagnoses"] == 1


def test_patch_preferences(diagnosed_client):
    response = diagnosed_client.patch(
        "/me/beauty-id", headers=USER, json={"caution_ingredients": ["향료"]}
    )
    assert response.status_code == 200 and response.json()["caution_ingredients"] == ["향료"]


def test_image_uploads_are_rejected(client):
    png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
    multipart = client.post(
        "/diagnoses", headers=USER, files={"image": ("face.png", png, "image/png")}
    )
    assert multipart.status_code == 415
    raw = client.post("/diagnoses", headers={**USER, "Content-Type": "image/jpeg"}, content=png)
    assert raw.status_code == 415
    octet = client.post(
        "/scans", headers={**USER, "Content-Type": "application/octet-stream"}, content=png
    )
    assert octet.status_code == 415


def test_image_fields_in_json_are_rejected(client):
    with_image = client.post(
        "/diagnoses",
        headers=USER,
        json={
            "type": "personal_color",
            "method": "camera",
            "metrics": CAMERA_METRICS,
            "consent": True,
            "image": "iVBORw0KGgo=",
        },
    )
    assert with_image.status_code == 422
    nested = client.post(
        "/diagnoses",
        headers=USER,
        json={
            "type": "personal_color",
            "method": "camera",
            "metrics": {**CAMERA_METRICS, "image_base64": "iVBORw0KGgo="},
            "consent": True,
        },
    )
    assert nested.status_code == 422
    scan_image = client.post(
        "/scans", headers=USER, json={"mode": "text", "text": "틴트", "image": "AAAA"}
    )
    assert scan_image.status_code == 422


def test_oversized_body_is_rejected(client):
    big_text = "가" * 70000
    response = client.post("/scans", headers=USER, json={"mode": "text", "text": big_text})
    assert response.status_code == 413


def test_chunked_body_without_content_length_is_rejected(client):
    """Content-Length 없이 청크로 보내도 스트림을 누적해 64KB를 넘으면 413."""

    def chunks():
        yield b'{"mode": "text", "text": "'
        for _ in range(80):
            yield b"a" * 1024
        yield b'"}'

    response = client.post(
        "/scans", headers={**USER, "Content-Type": "application/json"}, content=chunks()
    )
    assert response.status_code == 413


def test_small_chunked_body_still_reaches_handler(diagnosed_client):
    """미들웨어가 읽은 본문을 뒤 핸들러에 그대로 다시 넘긴다."""

    def chunks():
        yield b'{"mode": "text", '
        yield '"text": "롬앤 제로 매트 립스틱 10 핑크 샌드"}'.encode()

    response = diagnosed_client.post(
        "/scans", headers={**USER, "Content-Type": "application/json"}, content=chunks()
    )
    assert response.status_code == 201, response.text
    assert response.json()["shade_id"] == "p12-s1"


def test_long_strings_are_rejected_with_422(diagnosed_client):
    long = "a" * 60000  # 64KB 안이라 미들웨어는 통과, 스키마 길이 상한에서 거부
    scan = diagnosed_client.post("/scans", headers=USER, json={"mode": "text", "text": long})
    assert scan.status_code == 422
    prefs = diagnosed_client.patch(
        "/me/beauty-id", headers=USER, json={"caution_ingredients": [long]}
    )
    assert prefs.status_code == 422
    item_41 = diagnosed_client.patch(
        "/me/beauty-id", headers=USER, json={"caution_ingredients": ["가" * 41]}
    )
    assert item_41.status_code == 422
    metric_key = diagnosed_client.post(
        "/diagnoses",
        headers=USER,
        json={
            "type": "personal_color",
            "method": "camera",
            "metrics": {**CAMERA_METRICS, "k" * 60000: 1.0},
            "consent": True,
        },
    )
    assert metric_key.status_code == 422
    feedback = diagnosed_client.post(
        "/recommendations/" + "r" * 60 + "/feedback",
        headers=USER,
        json={"shade_id": "p01-s1", "action": "like"},
    )
    assert feedback.status_code == 422


def test_nan_and_out_of_range_lab_return_422(diagnosed_client):
    def raw(path, body):
        return diagnosed_client.post(
            path, headers={**USER, "Content-Type": "application/json"}, content=body
        )

    nan_scan = raw("/scans", b'{"mode": "color", "lab": [NaN, 10, 10]}')
    assert nan_scan.status_code == 422
    assert all("input" not in e for e in nan_scan.json()["detail"])  # 입력값을 반사하지 않는다
    assert raw("/scans", b'{"mode": "color", "lab": [50, Infinity, 10]}').status_code == 422
    assert raw("/shade-conversions", b'{"lab": [50, 10, NaN]}').status_code == 422
    metrics = (
        b'{"type": "personal_color", "method": "camera", "consent": true, "metrics": '
        b'{"skin_l": NaN, "skin_a": 10.5, "skin_b": 19.0, "skin_ita": 40.1, "skin_hue": 61.1, '
        b'"skin_chroma": 21.7, "warmth": 0.8, "shine": 0.2, "redness": 0.1, '
        b'"pigmentation": 0.05, "quality_score": 1.0, "tone_id": "spring_bright", '
        b'"confidence": 0.85}}'
    )
    assert raw("/diagnoses", metrics).status_code == 422
    for lab in ([101, 0, 0], [-1, 0, 0], [50, 129, 0], [50, 0, -129]):
        scan = diagnosed_client.post("/scans", headers=USER, json={"mode": "color", "lab": lab})
        assert scan.status_code == 422, lab
        assert diagnosed_client.post("/shade-conversions", json={"lab": lab}).status_code == 422
    out_of_range_metric = diagnosed_client.post(
        "/diagnoses",
        headers=USER,
        json={
            "type": "personal_color",
            "method": "camera",
            "metrics": {**CAMERA_METRICS, "skin_a": 500.0},
            "consent": True,
        },
    )
    assert out_of_range_metric.status_code == 422


def test_barcode_scan_of_multi_shade_product_api(diagnosed_client, container):
    container.catalog_repo.get_product("p01").gtin = "8800000000002"  # 테스트 전용 등록
    body = diagnosed_client.post(
        "/scans",
        headers=USER,
        json={"mode": "barcode", "gtin": "8800000000002", "add_to_pouch": True},
    ).json()
    assert body["status"] == "product_confirmed" and body["product_id"] == "p01"
    assert body["shade_id"] is None and len(body["candidates"]) == 6
    assert body["pouch_added"] is False and any("파우치" in n for n in body["notes"])


def test_openapi_has_no_binary_or_multipart():
    from tint_theory.api.app import create_app

    schema = create_app().openapi()
    dumped = str(schema)
    assert "multipart/form-data" not in dumped
    assert "'format': 'binary'" not in dumped
    paths = set(schema["paths"])
    for path in (
        "/diagnoses",
        "/me/beauty-id",
        "/recommendations",
        "/scans",
        "/products/{product_id}/link",
        "/shade-conversions",
        "/promotions/winter",
        "/benefits/calculate",
        "/mood-logs",
    ):
        assert path in paths, path


def test_recommendation_latency_p95_under_300ms(diagnosed_client):
    timings = []
    for _ in range(40):
        start = time.perf_counter()
        response = diagnosed_client.get("/recommendations?category=lip&context=tone", headers=USER)
        timings.append(time.perf_counter() - start)
        assert response.status_code == 200
    timings.sort()
    p95 = timings[int(len(timings) * 0.95) - 1]
    assert p95 < 0.3, f"p95 {p95 * 1000:.1f}ms"
