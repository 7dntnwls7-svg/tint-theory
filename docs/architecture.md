# 아키텍처 매핑: Figma 03 · 04 ↔ 코드

출처는 Figma「퍼스널컬러 립 추천 앱」 '설계' 페이지의 `03 · System Architecture`(169:8327)와 `04 · System Design`(170:8201)이다. 이 문서는 그 설계를 그대로 따르면서, 각 블록이 코드의 어디에 있는지와 지금 어디까지 구현됐는지를 적는다.

## 1. 계층

| Figma 계층 | 구성 요소 | 코드 위치 | 상태 |
|---|---|---|---|
| CLIENT · 온디바이스 ML | 얼굴 검출·피부 영역 분할 | `tint_theory.vision` (`parsing`, `pipeline`) | 파이썬 라이브러리로 구현. 모바일 이식은 범위 밖 |
| CLIENT · 앱 화면 | 홈·진단(퍼스널컬러·감정·피부·체형)·결과·공유·MY 뷰티(찜·장바구니) UI | `web/`(React·Vite, Figma 'App Screens · tint theory 2') | 핵심 흐름(셀프 진단 → 결과 → 추천), MOOD PICK, 피부·체형 진단, 결과 카드 공유, MY 뷰티 연결. 화면별 상태와 미연결 항목은 README '웹 UI (Figma 연동)' 표. 찜은 기기 저장 + 피드백 like, 공유 링크는 톤 값만 |
| CLIENT · 카메라 모듈 | 가이드·품질 체크·사진 미저장 | `vision/quality.py`, `cli.py`(분석 후 `del image`) | 품질 체크 구현. 촬영 가이드 UI는 범위 밖 |
| CLIENT · 기기 안 엔진 브리지(로컬 개발용) | 웹 셀카 → 모델 추정 → 셀카 참고 결과 | `vision/bridge.py`(`tint ondevice serve`, 127.0.0.1:8001 고정, API 서버와 별개 프로세스), `vision/selfie.py` | 실제 앱의 온디바이스 엔진 역할을 PC에서 대신한다. 아래 3절 파이프라인 1-b |
| CLIENT · 바코드 | 바코드 인식 | 범위 밖(클라이언트가 GTIN 문자열만 보냄) | `POST /scans` barcode 모드가 GTIN을 받음 |
| EDGE · API Gateway/BFF | 인증·속도제한·응답 조합 | `api/deps.py`(`X-User-Id`), `api/app.py`(이미지 차단·본문 크기 제한) | 인증은 헤더로 대신함. 속도 제한·CDN은 구현하지 않음 |
| SERVICES | 도메인 서비스 8개 | `tint_theory.services` | 아래 2절 |
| DATA · ML | User DB, Product DB, Vector Index, Model Registry, Event Log, Object Storage | `repositories/memory.py`(인메모리), `services/events.py` | 아래 4절 |
| EXTERNAL | 올리브영·카드사·YouTube·리뷰·푸시 | `services/catalog.py`(링크), `services/promotion.py`(예시 정책), `extraction/`(설명란 파싱) | 모두 "제휴 가정". 실제 외부 호출 없음 |
| EXTERNAL · LLM | Gemini(임베딩·답변 생성, 선택: 구글 검색 그라운딩) | `services/gemini.py`(표준 라이브러리 urllib, 키는 백엔드 환경변수 `GEMINI_API_KEY`만) | 신상 립 RAG에서만 호출. 보내는 것은 상품 자료·톤 이름·사용자가 입력한 질문뿐 |

## 2. 도메인 서비스 8개

| Figma 서비스 | 역할 | 모듈 |
|---|---|---|
| Profile · Beauty ID | 톤·피부·호수·체형 | `services/profile.py` |
| Diagnosis | 퍼스널컬러·피부 분석 | `services/diagnosis.py` |
| Recommendation | 후보·필터·점수·설명 | `services/recommendation.py` |
| Catalog & Search | 상품·쉐이드·리뷰 집계 | `services/catalog.py`, `catalog/loader.py`, `catalog/shade_classifier.py` |
| Scan & Match | 바코드·이미지·OCR | `services/scan.py`(+ `extraction/attributes.py`) |
| Shade Conversion | 호수·쉐이드 매핑 | `services/shade_conversion.py` |
| Promotion & Benefit | 쿠폰·카드·혜택 계산 | `services/promotion.py` |
| Mood Log | MOOD PICK 기록·패턴 | `services/mood_log.py` |

공통: `services/events.py`(Event Log), `services/errors.py`(HTTP 상태로 옮겨지는 서비스 예외).

## 3. 파이프라인

### 파이프라인 1 카메라 진단 (온디바이스, `vision/pipeline.py::run_camera_diagnosis`)

| 단계 | 구현 |
|---|---|
| ① 촬영·품질체크 | `vision/quality.py::assess_quality` — 밝기, 좌우 조명 차, 라플라시안 분산(흔들림), 얼굴 크기(거리), 좌우 대칭(정면). 실패 시 재촬영 사유 반환 |
| ② 얼굴 검출·랜드마크 | 파서의 얼굴 상자(`face_box_from_mask`)로 대신한다. 랜드마크 모델은 쓰지 않음 |
| ③ 색 보정 | `vision/white_balance.py` — 기준 패치 우선, 없으면 얼굴 밖 배경 gray-world(게인 0.8~1.25 제한) |
| ④ 영역 분할 | `vision/parsing.py` — `HeuristicFaceParser`(기본), `BiSeNetFaceParser`(외부 저장소 어댑터). T존·볼·턱·눈가 + 입술·눈 |
| ⑤ 지표 추출 | `vision/skin_tone.py`(k-means 주색 → Lab·ITA·색상각, 광택·홍조·색소), `vision/lip_color.py`(입술 Lab·광택, 눈 밝기) |
| ⑥ 분류·신뢰도 | `vision/season.py::classify_season(features, device="all")` — 웜/쿨 투표 앙상블 + 밝기·채도·대비 → 16톤, 신뢰도 < 0.6이면 낮음. 피부 기준(색상각·b*·a*/b*·L*·채도)은 `vision/calibration.py`가 `data/korean_skin_calibration.json`에서 읽는 **한국인 기준값**(028 기기별 중앙값, 스케일은 사분위 범위). 결과에 `device`·`calibration_source`. 입술·눈 대비 기준은 028에 없어 경험값. 선택: `run_camera_diagnosis(..., skin_model=KoreanSkinToneModel())`이면 판정에 ResNet18 추정 Lab(`vision/skintone_model.py`, `lab_source="resnet18_kr_estimate"`)을 쓰고, metrics의 skin_*는 파이프라인 측정값 그대로 둔다 |
| ⑦ Beauty ID 저장(수치만) | `PipelineResult.to_api_payload()`(metrics에 `device` 포함) → `POST /diagnoses` → `services/profile.py::apply_personal_color` |

### 파이프라인 1-b 셀카 참고 결과 (웹 → 기기 안 엔진 브리지, `vision/bridge.py`)

셀카는 선택 보조 지표다. 최종 톤(계절·16톤)은 질문 진단이 정하고, 셀카는 웜/쿨 참고값만 낸다. 판정은 **모델 기준만** 쓴다: 모델을 못 쓰거나 얼굴을 못 찾으면 휴리스틱 측정(파이프라인 1)으로 대신 판정하지 않고 실패로 돌려준다.

| 단계 | 구현 |
|---|---|
| ① 촬영 | 웹 `#/selfie`(Figma 00-8a 나이 → 00-8 촬영): `getUserMedia` 영상 → 캔버스 JPEG(긴 변 1280), 또는 파일 선택. 권한 거부·카메라 없음 → 00-8p. 만 14세 미만은 보호자 동의 절차가 없어 셀카를 막는다 |
| ② 전송(기기 안) | `POST /ondevice/selfie?device=phone&question_undertone=warm\|cool`, 본문은 원본 바이트(image/jpeg·png, 8MB 이하). Vite가 `/ondevice`를 브리지로 프록시한다. API 서버로는 가지 않는다 |
| ③ 모델 추정 | 브리지가 임시 파일에 쓰고 `KoreanSkinToneModel.estimate_file(path, device)` → predict.py가 jpg·png를 직접 읽는다(이 저장소 환경은 이미지를 디코딩하지 않음). finally에서 임시 파일 삭제 |
| ④ 참고 결과 | `vision/selfie.py::selfie_reference(lab, device, question_undertone)` — `classify_season(SeasonFeatures(skin_lab=모델 Lab), device)`의 웜/쿨·warmth·확신도만 쓴다. 확신도 구간: 낮음 < `LOW_CONFIDENCE`(0.6) ≤ 보통 < `HIGH_CONFIDENCE`(0.8, 설계 추정치) ≤ 높음. 질문 결과와 same·different(어느 쪽이 neutral이면 unclear). 밝기는 lightness 축 ±0.5(대략 사분위)로 평균보다 밝음/평균/어두움. 계절은 응답에 넣지 않는다 |
| ⑤ 응답 | 숫자와 출처만: undertone, warmth, confidence, confidence_level, lightness, direction, device, skin_lab(모델 추정), lab_source=`resnet18_kr_estimate`, calibration_source. 오류는 `{code, message}`: 422 face_not_found, 503 engine_unavailable(내부 사유 미포함), 415 unsupported_media_type, 413 too_large, 400 empty_body·invalid_device·invalid_undertone |
| 피부진단 4축(별도 경로) | `POST /ondevice/skin`(본문 규칙·오류 코드는 selfie와 공통 함수 `_run_on_image`) → `KoreanSkin4Model.estimate_file(path)`(`vision/skin4_model.py`, predict_skin4.py) → `{scores: oily·sensitive·pigmented·wrinkled 0~1, source: "resnet18_skin4_kr", note}`. 웹 `#/skin/photo`가 받은 숫자만 API `POST /diagnoses`(type=skin, method=model)로 보내고, 서버 `judge_skin_model`이 self와 같은 모양(bauman·axes·scores·ingredients·confidence)으로 판정한다 |
| ⑥ 화면 | 00-9r(웜/쿨·확신도·기준 기기·같은/다른 방향). "결과에 참고로 함께 보기"는 localStorage(`tint.selfie_reference`, 질문 진단 ID와 함께)에만 저장하고 결과 화면에 참고 행으로 표시한다. 서버 전송·API 명세 변경 없음. 실패 → 00-9e |

### 파이프라인 4 신상 립 RAG (`services/new_arrivals.py::NewArrivalService`)

`GET /recommendations?category=lip&context=new_arrivals[&q=질문][&lang=ko|en]`. 기존 추천(파이프라인 3)과 데이터 성격이 달라(호수 색은 이름 추정, 리뷰·인기 없음) 한 목록에 섞지 않는다.

| 단계 | 구현 |
|---|---|
| ① 수집 | `NewArrivalCollector` 프로토콜. 기본 `SeedFileCollector` ← `data/new_arrivals_source.csv`(`catalog/loader.py::load_new_arrivals`, 립 행만, 판촉 태그 제거, 톤별 추천 호수 파싱). `GeminiSearchCollector`는 `TINT_NEW_ARRIVALS_COLLECTOR=gemini`일 때(검색 한도 필요). https가 아닌 URL·출시일 없는 행은 버리거나 제외 목록으로 |
| ② 색인 | 수집일(`seen_date`, 오늘을 넘지 않음) 기준 31일 안의 판매시작일만. 같은 브랜드·상품명은 하나로. 호수(+추천 호수명)를 `classify_shade`로 색 추정. 문서 본문을 `gemini-embedding-001`(RETRIEVAL_DOCUMENT, 768차원)로 임베딩, 본문이 같으면 이전 벡터 재사용. `repositories/new_arrivals.py::JsonNewArrivalStore`(원자적 쓰기, 형식 버전) |
| ③ 검색 | 톤: 내 계절 추천 호수가 있으면 그 중, 없으면 전체 호수 중 16톤 립 앵커와 ΔE2000 최소 → `closeness`(scale 50). 톤 점수 = 0.7 × 그 값 + 0.3 × 추천 호수 일치. 질문: RETRIEVAL_QUERY 임베딩 코사인. 질문이 있으면 0.6 × 질문 + 0.4 × 톤 |
| ④ 생성 | `q`가 있을 때만. 상위 5개 본문을 [자료]로 넣고 "자료에 있는 상품만, [번호] 인용, 추정 색은 단정하지 않기" 지시. 인용 번호 → 상품 id(`answer.citations`). 실패 시 템플릿. `lang=en`이면 영어로 답하라고 지시하고 이유·안내·템플릿 문구도 영어(순위·점수는 언어와 무관). (스냅샷 시각, 톤, 질문, 언어) 키로 64개 캐시 |
| ⑤ 갱신 | 색인 없으면 첫 요청에서 동기 수집(실패 시 503). 24시간(`DEFAULT_MAX_AGE`) 지나면 백그라운드 스레드 1개로 다시 수집하고 응답은 기존 색인(`stale=true`). 수집 실패 시 이전 색인 유지 + `last_error` |

### 파이프라인 2 상품 스캔 (`services/scan.py::ScanService.scan`)

| 단계 | 구현 |
|---|---|
| ① 입력 | `barcode`(GTIN) · `text`(OCR·상품명) · `color`(Lab/hex). 사진은 받지 않음 |
| ② 식별 | GTIN 조회 / 속성 추출 후 텍스트 매칭 점수 / ΔE2000 최근접. 이미지 임베딩 Top-3는 색 매칭으로 대신함 |
| ③ 확신도 | `_decide_ranked`: 1위 ≥ 0.9(`AUTO_CONFIRM`) **그리고** 1·2위 차이 ≥ 0.05(`AUTO_CONFIRM_MARGIN`)일 때만 자동 확정. `color`는 비교 쉐이드 `lab_source == "measured"`일 때만. 막히면 후보 최대 3개 + `notes`에 사유. `_decide_barcode`: 쉐이드 1개면 확정, 여럿이면 `product_confirmed` + 그 상품 쉐이드 전부를 후보로 |
| ④ 카탈로그 매칭 | 확정 시 `product_id`·`shade_id`, 결과·후보에 `lab_source`. `add_to_pouch`는 쉐이드 확정 시에만(`pouch_added`) |
| ⑤ 내 정보 연결 | 톤 ΔE·판정, 주의 성분(`services/catalog.py::matched_ingredients`, NFKC·대소문자 무시, 성분 정보 없으면 `unknown`), 베이스 호수, 파우치 중복(ΔE < 5) |
| ⑥ 구매처 정렬 | 재고 → 가격 순. 지금은 제휴 가정 1곳(올리브영 검색 링크) |
| ⑦ 이벤트 로그 | `scan` 이벤트 |

### 파이프라인 3 추천 (`services/recommendation.py::RecommendationService`)

| 단계 | 구현 |
|---|---|
| ① 후보 | 카테고리 + 재고 + **신상 필터**: 출시일이 기준일(`RecommendationConfig.reference_date`, 기본 오늘)로부터 60일(`new_arrival_days`) 안. 가점 방식은 40/25/15/10/10 가중치를 바꾸게 되어 필터를 골랐다. 남는 후보가 없으면 전체로 넓히고 `candidate_scope="all"` |
| ② 하드 필터 | 품절, 주의 성분(성분 정보가 있을 때만, 스캔과 같은 `matched_ingredients`), '안 어울려요' 표시 쉐이드 |
| ③ 점수 | 톤 ΔE 40 · 리뷰 25 · 인기 15 · 가격 10 · 무드 10 (`RecommendationConfig.weights`). `context=mood`는 `MOOD_CONTEXT_WEIGHTS`(무드 35 · 톤 25 · 리뷰 20 · 인기 10 · 가격 10, 설계 추정치, 학습 제외). Figma 04의 '무드 10'은 기본 추천 기준 |
| ④ 다양성 재정렬 | 탐욕적 선택, 이미 고른 브랜드·피니시 수만큼 감점 |
| ⑤ 이유 3줄 | 톤(또는 무드) ΔE 근거 · 호수 키워드(색 단어가 없으면 "호수명에 색 단어 없음 → 시트 탭 키워드로 추정") · 가격/할인(+리뷰·인기 추정, 무드 기록 없음, "성분 정보 없음(주의 성분 미확인)" 고지) |
| ⑥ A/B 버킷 | `ab_bucket(user_id)` — B는 다양성 감점 2배 |
| ⑦ 피드백 | `POST /recommendations/{id}/feedback` → 사용자별 가중치 조정, 싫어요 쉐이드 제외. 같은 (추천 ID, 쉐이드, action)은 한 번만(`applied: false`). 지표가 추정 기본값인 상품이면 리뷰·인기 가중치는 고정(`frozen_components`)하고 나머지끼리 합을 맞춘다 |

tone 구성 점수의 기준 색: `context=tone`·`mood`는 16톤 립 앵커, `skin`은 피부 Lab에서 만든 기준 색. mood 구성 점수는 `context=mood`면 최근 무드, 아니면 가장 잦은 무드의 앵커. mood 컨텍스트에서도 tone 항목에 무드 앵커를 쓰지 않으므로 무드가 두 번 반영되지 않는다(이유 1줄은 무드 ΔE를 앞에 쓴다).

## 4. 데이터

| Figma 저장소 | 지금 | 이후 |
|---|---|---|
| User DB(Postgres) | `InMemoryUserRepository`, `InMemoryRecordRepository` | 같은 프로토콜(`UserRepository`, `RecordRepository`)로 Postgres 구현 |
| 한국인 기준값 | `data/korean_skin_calibration.json`(028 train 858명·정면·loops, 기기 all·camera·pad·phone별 분위수와 기준). 온디바이스 `vision/calibration.py`만 읽고 서버는 읽지 않는다 | 새 데이터로 다시 구하면 JSON만 교체(`id`가 결과의 `calibration_source`로 남음) |
| Product DB(쉐이드 Lab) | `InMemoryCatalogRepository` ← `data/catalog_source.tsv` | 실측 Lab으로 교체 시 `lab_source` 값만 바뀜 |
| 스킨케어 상품 | `InMemoryCatalogRepository.list_skincare` ← `data/skincare_source.tsv`(`load_skincare`) | 효능 키워드만 있음(전성분 미확인). 바우만 축 매칭은 `services/skincare.py::AXIS_NEEDS`(설계 추정치) |
| Vector Index | 신상 립 RAG만: `data/new_arrivals_index.json`(git 제외, 문서 수십 개라 전수 코사인). 기존 추천은 없음(쉐이드 수가 적어 ΔE 전수 비교) | 문서가 많아지면 벡터 DB |
| Model Registry | 없음 | GAN·BiSeNet 가중치 관리 시 |
| Event Log | `services/events.py` → `RecordRepository.add_event` | |
| Object Storage(임시·자동삭제) | 서버는 사진을 받지 않으므로 쓰지 않음. GAN 어댑터는 로컬 임시 폴더를 쓰고 바로 지움 | |

데이터 모델: `src/tint_theory/models.py` — User, BeautyProfile, Diagnosis, MoodLog, Product, Shade(hex, lab, finish, tone_tags …), Scan, Recommendation, Coupon, CardBenefit, Event.

## 5. API (Figma 04의 9개 + 보조)

| 메서드·경로 | 라우터 | 서비스 |
|---|---|---|
| `POST /diagnoses` | `api/routers/diagnoses.py` | `DiagnosisService.submit`(personal_color+camera의 선택 필드 `device`는 `api/schemas.py`가 `core/tones.py::CalibrationDevice`(all·camera·pad·phone)로 검증하고 metrics와 함께 저장. 서버는 vision을 import하지 않는다. 피부 질문형 `skin`+`self` → `judge_skin_self`, 체형 `body`+`self`·`manual` → `judge_body_self`·`judge_body_manual` → `ProfileService.apply_body`) |
| `GET /me/beauty-id` | `api/routers/me.py` | `ProfileService.beauty_id` |
| `GET /recommendations?category=lip&context=tone\|skin\|mood\|new_arrivals` | `api/routers/recommendations.py` | `RecommendationService.recommend`. `category=skincare`(context=skin)는 `SkincareService.routine`. `context=new_arrivals`(lip만, 선택 `q`·`lang`)는 `NewArrivalService.recommend`(파이프라인 4). `lang=en`은 이 context에서만(그 밖은 422) |
| `POST /scans` | `api/routers/scans.py` | `ScanService.scan` |
| `GET /products/{id}/link` | `api/routers/products.py` | `CatalogService.product_link` |
| `POST /shade-conversions` | `api/routers/shade_conversions.py` | `ShadeConversionService.convert` |
| `GET /promotions/winter` | `api/routers/promotions.py` | `PromotionService.campaign` |
| `POST /benefits/calculate` | `api/routers/benefits.py` | `PromotionService.calculate` |
| `POST /mood-logs` | `api/routers/mood_logs.py` | `MoodLogService.add`(mood 생략 시 `resolve_mood`: 기분 1~2단계 → calm, 3~5단계는 감정 단어 매핑 `EMOTION_MOOD`, 설계 추정치). Figma 04 표기 `words`·`memo`는 이 API의 `emotions`·`note`와 같다(이름 유지 결정) |
| 보조: `PATCH /me/beauty-id` | `me.py` | 주의 성분·체형 입력(하드 필터용) |
| 보조: `GET /me/mood-logs` | `me.py` | `MoodLogService.history` + `pattern`(무드 기록 화면) |
| 보조: `DELETE /me/beauty-id`, `DELETE /me/mood-logs` | `me.py` | 동의 철회 시 삭제 |
| 보조: `POST /recommendations/{id}/feedback` | `recommendations.py` | 파이프라인 3 ⑦ |

## 6. 개인정보 원칙의 강제 지점

| 원칙 | 강제 방법 |
|---|---|
| 얼굴 사진은 온디바이스 분석 후 즉시 폐기, 서버에는 수치만 | `api/`·`services/`·`repositories/`가 `vision`·`tryon`·`cv2` 등을 import하지 않음(`tests/test_privacy.py`의 AST·런타임 검사). multipart·image/*·octet-stream 본문 415, 64KB 초과 413(`api/app.py::PrivacyGuardMiddleware`가 본문 스트림을 누적해 세므로 chunked도 차단, 통과한 본문은 다시 넘김), 모든 요청 스키마 `extra="forbid"`·`allow_inf_nan=False`·문자열 길이 상한, 422 응답에 입력값 미반사 |
| 셀카는 기기 안에서만, 처리 후 삭제 | 브리지는 `127.0.0.1`에만 바인딩(CLI에 host 옵션 없음), 접근 로그 끔, 임시 파일은 finally에서 삭제, 응답·로그에 사진·경로·내부 사유 없음(`tests/test_selfie.py`가 가짜 모델로 삭제·거부·에러 코드 확인). 웹은 응답 후 사진 참조를 버리고 숫자만 기기에 저장. API 서버는 그대로 이미지 본문 415 |
| 진단·무드 기록은 동의 기반, 언제든 삭제 | `consent=true` 없으면 403. `DELETE /me/beauty-id` → `RecordRepository.purge_user`(진단·무드·스캔·추천·가중치·'안 어울려요'·피드백·이벤트 삭제, 익명화가 아니라 삭제) + `UserRepository.delete_user`. `DELETE /me/mood-logs`는 `mood_logged` 이벤트까지 삭제. `footprint(user_id)`로 잔존 0을 테스트에서 확인 |
| 외부 토큰은 BFF에만 | 이 서버는 외부 토큰을 받지도 저장하지도 않음 |
| LLM 키는 백엔드에만, 사용자 정보는 LLM으로 보내지 않음 | `GEMINI_API_KEY`는 서버 환경변수로만 읽고 헤더(`x-goog-api-key`)로만 보내며 예외·repr에 넣지 않음. 웹 번들(`VITE_`)에 없음. 답변 프롬프트는 톤 이름·질문·상품 자료만(`tests/test_new_arrivals.py`가 사용자 ID·진단 수치 미포함 확인) |

## 7. 비기능

- 추천 API p95 300ms: `tests/test_api.py::test_recommendation_latency_p95_under_300ms`(TestClient 40회, 인메모리)로 확인. 실제 배포 환경 부하 측정은 아님.
- 외부 실패 시 캐시 대체: `CatalogService.product_link`가 제공자 실패 시 마지막 성공 링크를 `from_cache=true`로 돌려줌.
