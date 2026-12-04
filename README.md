# Tint Theory — LIP PICK 백엔드 + 온디바이스 퍼스널컬러 라이브러리

퍼스널컬러 립 추천 앱 "LIP PICK"의 서버(FastAPI)와, 얼굴 사진을 기기 안에서만 분석하는 파이썬 라이브러리를 한 저장소에 둔다.

- **온디바이스 라이브러리**(`tint_theory.vision`, `tint_theory.tryon`): 사진 → 품질 체크 → 색 보정 → 얼굴 영역 분할 → 피부·입술·눈 지표 → 16톤 판정 → 서버로 보낼 **수치 JSON**. 립 가상 발색(리컬러)과 GAN 어댑터.
- **서버**(`tint_theory.api`, `tint_theory.services`): 진단 수치 저장(Beauty ID), 근거가 보이는 립 추천, 상품 스캔·매칭, 쉐이드 변환, 프로모션·혜택 계산, 무드 기록.
- **개인정보 원칙(비협상)**: 서버는 이미지를 받지 않는다. 얼굴 사진은 온디바이스 분석 후 바로 버리고, 서버에는 수치만 저장한다. 진단·무드 기록은 동의(`consent=true`)가 있어야 저장하며 언제든 지울 수 있다. 서버 코드가 `vision`·`tryon`을 import하지 않는다는 사실은 테스트(`tests/test_privacy.py`)로 강제한다.

설계의 출처는 Figma「퍼스널컬러 립 추천 앱」(03 System Architecture, 04 System Design)과 구글시트「자료」('퍼컬 ppt' 논문 표, 계절별 상품 탭)이다. 상품 원본은 `data/catalog_source.tsv`(수정 금지)에 옮겨 두었다.

## 아키텍처 매핑 요약

자세한 표는 [docs/architecture.md](docs/architecture.md).

| Figma | 코드 |
|---|---|
| CLIENT 온디바이스 ML · 카메라 품질 체크 | `vision/` (`quality`, `white_balance`, `parsing`, `skin_tone`, `lip_color`, `season`, `pipeline`) |
| EDGE BFF(인증·응답 조합) | `api/deps.py`(`X-User-Id` 헤더), `api/app.py`(이미지 업로드 415, 본문 64KB 제한) |
| 서비스 8개 | `services/` — profile · diagnosis · recommendation · catalog · scan · shade_conversion · promotion · mood_log (+ events) |
| User DB · Product DB · Event Log | `repositories/memory.py`(프로토콜 + 인메모리 구현, Postgres는 이후) |
| 외부(올리브영·카드사·YouTube·리뷰) | 모두 "제휴 가정". 링크는 검색 URL, 쿠폰·카드는 예시 정책, 설명란은 `extraction/`으로 파싱 |
| 파이프라인 1 · 2 · 3 | `vision/pipeline.py` · `services/scan.py` · `services/recommendation.py` |

## 논문 코드: 종류별

자세한 내용과 환경변수는 [docs/research-map.md](docs/research-map.md). 외부 저장소 코드는 복사하지 않는다.

| 종류 | 논문 · 저장소 | 모듈 | 방식 |
|---|---|---|---|
| ① 피부톤 추출 | CASCo / SkinToneClassifier | `vision/skin_tone.py` | 직접 구현(k-means 주색 → Lab·ITA) + `stone` 패키지 어댑터 |
| ② 입술·얼굴 분할 | BiSeNet face-parsing, face-makeup | `vision/parsing.py`, `tryon/recolor.py` | 직접 구현(휴리스틱 파서, Lab 립 리컬러) + BiSeNet 어댑터 |
| ③ 가상 발색(VTO) | EleGANt · CPM · SpMT · BeautyGAN | `tryon/gan_adapters.py` | 어댑터만(외부 저장소 subprocess, 없으면 `EngineUnavailable`) |
| ④ 상품 속성 추출 | MAVE | `extraction/` | 직접 구현(규칙 추출 + MAVE JSONL + F1) |
| ⑤ 4계절 판정 | CatchTone | `vision/season.py` | 직접 구현(웜/쿨 투표 앙상블 → 16톤 + 신뢰도) |
| 참고 | Deep Armocromia, Colors Matter, Alashkar, Kawakami | 문서만 | Kawakami → 호수 키워드 분류 근거 |

## 설치·실행

요구 사항: Python ≥ 3.11, [uv](https://docs.astral.sh/uv/). 개발·검증은 3.14이며 `.python-version`으로 고정했다(고정하지 않으면 uv가 설치된 다른 버전을 고를 수 있다).

```bash
uv sync --all-extras        # 필수 + vision(opencv-python-headless) + skin(skin-tone-classifier) + dev
uv run pytest               # 테스트
uv run ruff check .         # 린트
uv run tint serve           # API 서버 → http://127.0.0.1:8000/docs
uv run tint diagnose face.jpg            # 온디바이스 진단 → POST /diagnoses 본문(JSON) 출력
uv run tint diagnose face.jpg --type skin
uv run tint diagnose face.jpg --patch 0,0,40,40   # 기준 패치(y0,x0,y1,x1)로 화이트밸런스
```

- `tint diagnose`는 사진을 저장하거나 전송하지 않고 수치 JSON만 출력한다. 품질 체크에 걸리면 재촬영 사유를 출력하고 종료 코드 2를 돌려준다.
- `.jpg`/`.png`를 읽으려면 `vision` extra(opencv)가 필요하다. `.npy`(H×W×3 RGB uint8)는 extra 없이 읽는다.
- OpenCV는 **`opencv-python-headless` 하나만** 설치한다. `skin-tone-classifier`는 `opencv-python`(GUI판)을 요구하는데, 두 배포판은 같은 `cv2/` 폴더를 덮어써 함께 깔리면 한쪽을 지울 때 `cv2`가 통째로 사라진다. 그래서 `pyproject.toml`의 `[tool.uv] override-dependencies = ["opencv-python; sys_platform == 'never'"]`로 `opencv-python`을 해석에서 빼고, `skin` extra에 headless를 직접 넣었다. `stone`은 headless 위에서 실제로 돌려 확인했다(얼굴 검출·`CascadeClassifier` 정상).
- 확인: `uv pip list | grep -i opencv` → `opencv-python-headless`만 나와야 한다.
- 이 변경 전에 만든 `.venv`라면 `opencv-python`이 지워지면서 `cv2`가 깨져 있을 수 있다. `uv sync --all-extras --reinstall-package opencv-python-headless`로 다시 깐다.
- OpenCV는 4.x로 고정했다(`<5`). OpenCV 5.x에는 `skin-tone-classifier`가 쓰는 `cv2.CascadeClassifier`가 기본 모듈에 없다.
- extra 없이 설치해도 테스트는 돈다: `cv2`·`stone`이 필요한 테스트는 `pytest.importorskip`으로 건너뛴다. `--all-extras` 환경에서는 skip 0개.
- 카탈로그 경로를 바꾸려면 `TINT_CATALOG_PATH`를 지정한다.

## API

모든 사용자 API는 `X-User-Id` 헤더가 필요하다(BFF가 인증 후 넣는다고 가정). 요청 본문은 JSON만 받는다.

입력 경계
- `multipart/`·`image/`·`application/octet-stream` 본문은 415.
- 본문 64KB 초과는 413. `Content-Length`만 보지 않고 본문 스트림을 누적해 세므로 chunked 전송(길이 헤더 없음)도 막힌다. 통과한 본문은 그대로 뒤 핸들러에 다시 넘긴다.
- 모든 자유 문자열에 길이 상한이 있다(스캔 텍스트 500자, 주의 성분 항목당 40자·최대 50개, 경로 ID 32자 등). 64KB 안의 6만 자 문자열도 422.
- NaN·Infinity는 422(`allow_inf_nan=False`). Lab은 L 0~100, a·b −128~128. 422 응답에는 입력값을 되돌려 주지 않는다(NaN은 JSON으로 직렬화되지 않아 500이 나던 문제 방지).

| 메서드·경로 | 설명 |
|---|---|
| `POST /diagnoses` | `{type, method, metrics, consent}`. `personal_color`+`camera`(파이프라인 지표), `personal_color`+`self`(셀프 진단 4문항), `skin`+`camera`(광택·홍조·색소). 신뢰도 < 0.6이면 `suggest_self_diagnosis: true` |
| `GET /me/beauty-id` | 톤·피부 Lab·ITA·베이스 호수(추정)·바우만·파우치 |
| `GET /recommendations?category=lip&context=tone\|skin\|mood` | 신상 필터(출시 60일 안, 없으면 전체·`candidate_scope="all"`), 점수(톤 ΔE 40·리뷰 25·인기 15·가격 10·무드 10), 다양성 재정렬, 이유 3줄, A/B 버킷 |
| `POST /scans` | `mode=barcode\|text\|color` → `status`: `confirmed`·`product_confirmed`·`candidates`·`not_found` (아래 '스캔 확정 규칙') + 내 정보 연결 + 구매처 + `notes` |
| `GET /products/{id}/link` | 구매 링크(올리브영 제휴 가정, 외부 실패 시 캐시) |
| `POST /shade-conversions` | 쉐이드·Lab·hex와 ΔE2000이 가장 가까운 다른 쉐이드 |
| `GET /promotions/winter` | 할인율 순 상품 + 예시 쿠폰·카드 |
| `POST /benefits/calculate` | 쿠폰·카드 혜택 계산(예시 정책) |
| `POST /mood-logs` | 무드 기록(동의 필요) + 패턴 |
| 보조 `PATCH /me/beauty-id` | 주의 성분·체형 입력 |
| 보조 `DELETE /me/beauty-id` | 동의 철회: 프로필·진단·무드·스캔·추천·학습된 가중치·'안 어울려요'·피드백 기록·이벤트를 모두 삭제(익명화가 아니라 삭제). 응답에 항목별 삭제 수 |
| 보조 `DELETE /me/mood-logs` | 무드 기록과 `mood_logged` 이벤트 삭제 |
| 보조 `POST /recommendations/{id}/feedback` | 찜(like)·구매(purchase)·안 어울려요(dislike) → 가중치 조정(아래 '피드백 규칙') |

스캔 확정 규칙
- `text`·`color`: 1위 확신도 ≥ 0.9 **그리고** 1·2위 차이 ≥ 0.05일 때만 `confirmed`. 아니면 `candidates`(최대 3개).
- `color`는 비교 대상 쉐이드의 `lab_source`가 `"measured"`일 때만 자동 확정한다. 지금 카탈로그는 모두 키워드 추정치라 색 스캔은 항상 후보로 나온다(같은 키워드 Lab을 공유하는 쉐이드가 여럿이라 ΔE 0 동점이 생긴다).
- `barcode`: GTIN은 상품을 식별한다. 쉐이드가 하나면 `confirmed`, 여럿이면 `product_confirmed` + 그 상품의 쉐이드 전부를 후보로.
- 후보와 결과에는 `lab_source`가 붙는다. `add_to_pouch`는 쉐이드가 확정됐을 때만 반영하고(`pouch_added`), 아니면 `notes`에 사유를 적는다.

피드백 규칙
- 같은 (추천 ID, 쉐이드, action)은 한 번만 반영한다. 두 번째 요청은 `applied: false`.
- 상품 지표가 추정 기본값(`metrics_source="estimated"`)이면 리뷰·인기 가중치는 학습하지 않고 고정한다(`frozen_components`). 나머지 가중치끼리 합을 맞춘다.
- context=mood에서 tone 구성 점수는 내 톤 앵커 기준이다. 무드는 mood 구성 점수에만 들어가므로 두 번 반영되지 않는다.
- 주의 성분 비교는 추천·스캔 모두 NFKC 정규화 + 대소문자 무시. 성분 정보가 없는 상품은 이유 3줄에 "성분 정보 없음(주의 성분 미확인)"을 밝힌다.

예시:

```bash
uv run tint diagnose face.jpg > payload.json
# payload.json에 "consent": true를 더해 전송
curl -X POST localhost:8000/diagnoses -H "X-User-Id: demo" -H "Content-Type: application/json" -d @payload.json
curl "localhost:8000/recommendations?category=lip&context=tone" -H "X-User-Id: demo"
```

## 데이터의 출처 표기

추정값은 실측처럼 보이지 않게 필드로 출처를 밝힌다.

| 값 | 출처 필드 | 의미 |
|---|---|---|
| 쉐이드 Lab·hex | `lab_source="keyword_estimate"` | 호수명 키워드로 추정한 대표색. 실측 아님. 웜/쿨 혼재, 키워드 계절이 시트 탭·메모('봄웜 추천' 등)와 다름, 색 단어가 없어 시트 탭 키워드(`fallback_keywords`)로 추정한 경우 `needs_review=true` + `review_reasons` |
| 리뷰·인기·재고 | `metrics_source="estimated"` | 시트에 없어 중립 0.5·재고 있음으로 둔 기본값 |
| 16톤 립 앵커, 무드 앵커 | `PALETTE_SOURCE="design_estimate"` | 시트 톤 키워드를 따른 설계값 |
| 베이스 호수 | `base_hosu_source="lstar_rule_estimate"` | 피부 L* 구간 규칙 |
| 쿠폰·카드 | `source="example_policy"` | 제휴 가정의 예시 정책 |
| 구매 링크 | `partnership="assumed"` | 올리브영 공개 검색 URL |

## 검증 범위와 한계

검증한 것
- `uv run pytest`: 색 변환·ΔE2000(Sharma 2005 테스트 벡터 10쌍), 16톤, 카탈로그 로딩(38행 → 상품 15개), 호수 키워드 분류, 합성 얼굴 이미지(numpy 타원)로 품질 체크·분할·화이트밸런스·피부톤·계절 판정·파이프라인, 립 리컬러, 속성 추출·MAVE F1, 서비스 규칙, API 9개 해피패스·이미지 업로드 거부·동의·삭제, 개인정보 import 금지(정적·런타임), CLI, 추천 API p95(TestClient, 인메모리).
- `stone` 어댑터는 합성 이미지 한 장으로 `opencv-python-headless` 위에서 실제 호출까지 확인했다(얼굴 검출됨).

검증하지 못한 것
- **GAN(EleGANt·CPM·SpMT·BeautyGAN)은 실행하지 않았다.** 이 환경에 저장소·가중치·torch가 없다. 저장소가 없을 때 `EngineUnavailable`을 내는 것과, 가짜 스크립트로 subprocess 연결부(입력 저장·명령 조립·결과 읽기·임시 폴더 삭제)가 동작하는 것만 확인했다.
- **BiSeNet 파서도 실행하지 않았다.** 같은 이유로 `EngineUnavailable`만 확인했다. 라벨 번호는 face-parsing.PyTorch의 CelebAMask-HQ 19클래스 표를 따랐다.
- 실제 사람 얼굴 사진으로 정확도를 재지 않았다. 휴리스틱 파서와 계절 판정 임계값은 경험값이며, 정면·균일 조명을 전제로 한다.
- 쉐이드 Lab은 실측이 아니라 키워드 추정치라서 톤 ΔE도 추정치다.
- MAVE 원 데이터셋으로 평가하지 않았다(형식과 평가 코드만 맞췄다).
- 저장소는 인메모리라 서버를 재시작하면 기록이 사라진다. Postgres·Vector Index·Model Registry·속도 제한·실제 인증은 구현하지 않았다.
- p95 300ms는 로컬 TestClient 측정이며 배포 환경 부하 시험이 아니다.

## Claude Code 하네스 (Jira · Figma · Amplitude)

`claude-harness`의 연동 설정을 이 저장소에 적용했습니다.

| 파일 | 역할 |
|---|---|
| `.mcp.json` | Figma, Atlassian(Jira), Amplitude 원격 MCP 서버. 모두 OAuth라 비밀값이 없습니다 |
| `.claude/settings.json` | 위 3개 서버 자동 승인과 Jira 세션 기록 훅 |
| `.claude/hooks/jira-session-log.mjs` | 세션 중 이슈 키가 붙은 커밋이 생기면 그 Jira 이슈에 요약 댓글을 남기도록 요청합니다 |
| `.claude/skills/ticket/SKILL.md` | `/ticket ABC-123`: Jira 확인 → Figma 확인 → 구현 → Amplitude 확인 → 커밋 |

처음 한 번 이 저장소에서 `claude`를 실행하고 `/mcp`에서 `figma`, `atlassian`, `amplitude`에 각각 로그인합니다. 자세한 규칙은 `CLAUDE.md`의 '연결된 도구' 절에 있습니다.
