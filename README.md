# Tint Theory — 퍼스널컬러 립 추천 서비스

> 퍼스널컬러와 무드를 고려한 립 제품 추천 서비스의 FastAPI 백엔드 및 온디바이스 Python 분석 라이브러리.

## 1. 프로젝트 개요

### 목적 및 문제 정의

온라인에서 립 제품을 선택할 때 색상명과 상품 이미지만으로 자신에게 어울리는 색을 판단하기 어렵다. Tint Theory는 피부톤 분석 결과와 상품 색상 정보, 사용자의 무드를 연결하여 추천 근거를 제공하는 것을 목표로 한다.

- 대상: 자신에게 어울리는 립 제품을 찾고자 하는 10~30대 여성
- 핵심 기능: 퍼스널컬러 추정, Beauty ID, 립 추천, 기분으로 고르기(무드 기반 추천), 가상 발색, 상품 스캔·매칭, 쉐이드 변환, 구매 링크 및 혜택 안내
- 차별점: 색차 기반 추천 근거, 퍼스널컬러와 무드의 분리 반영, 얼굴 이미지의 기기 내부 처리, 실측값과 추정값의 구분

현재 저장소는 백엔드와 Python 분석 라이브러리를 중심으로 구성하고, Figma 'App Screens · tint theory 2'의 화면을 `web/`(React 웹)으로 기능별로 하나씩 연결하는 중이다(연결 현황은 5절 '웹 UI'). 모바일 앱 탑재는 아직 하지 않았다. 자동 감정 분석은 현재 문서에서 구현이 확인되지 않는다.

### 디자인 및 자료

- [Figma — Tint Theory](https://www.figma.com/design/XLpXUHm1rfuSAftHW5JfNV/tint-theory?node-id=0-1): 디자인 수정 중. 03 System Architecture, 04 System Design을 기술 설계의 참조로 사용한다.
- 구글시트 「자료」: '퍼컬 ppt' 논문 표 및 계절별 상품 탭
- 상품 원본: `data/catalog_source.tsv` (원본 수정 금지)
- 한국인 기준값: `data/korean_skin_calibration.json` (AI Hub 028 한국인 피부상태 측정 데이터 train 858명·정면·white balance loops로 구한 기기별 피부 Lab 분포의 분위수와 웜/쿨·밝기 기준. 정답 라벨 없는 **분포 중앙값**이며 이미지·개인 식별 정보는 없다. 생성 2026-12-09)
- 신상 립(RAG 시드): `data/new_arrivals_source.csv` (사용자가 2026-11-30에 모은 올리브영 신상 목록 `oliveyoung_new_by_category.csv`를 그대로 복사. 판매시작일 2026-10-30~11-27, 립 34개(틴트 14·컬러립밤 13·글로스 7)에 올리브영 상품 링크·이미지·호수·톤별 추천 호수. 가격은 11.30 할인 적용가. 스킨케어·블러셔 행도 들어 있지만 RAG는 립 행만 쓴다)
- 스킨케어 상품: `data/skincare_source.tsv` (올리브영 공개 정보 10개. 올리브영 상품 페이지는 자동 조회가 막혀 검색 결과 요약과 브랜드 공식 페이지로 확인. 가격은 2026-12-09 확인한 정가로, 바뀔 수 있음. 출처는 `source` 열)

## 2. 기술 스택

| 구분 | 기술 |
|---|---|
| 언어 및 환경 | Python ≥ 3.11, 개발·검증 환경 3.14 |
| 백엔드 | FastAPI, Uvicorn, Pydantic v2 |
| 이미지·수치 처리 | NumPy, OpenCV headless 4.x |
| 패키지·빌드 | uv, Hatchling |
| 테스트·린트 | Pytest, HTTPX, Ruff |
| 웹 UI | React 19, Vite, TypeScript (`web/`, 별도 CSS 토큰 · 추가 UI 라이브러리 없음) |
| 저장소 | Repository Protocol + In-memory |
| 외부 모델 | subprocess 어댑터, 선택 패키지 `skin-tone-classifier` |

실제 의존성 및 버전은 `pyproject.toml`, `uv.lock`, `.python-version`을 기준으로 확인한다.

## 3. 시스템 아키텍처

### 온디바이스 및 서버 구조

- **온디바이스 라이브러리** (`tint_theory.vision`, `tint_theory.tryon`): 사진 → 품질 체크 → 색 보정 → 얼굴 영역 분할 → 피부·입술·눈 지표 → 16톤 추정 → 수치 JSON. 립 리컬러 및 GAN 어댑터를 포함한다.
- **서버** (`tint_theory.api`, `tint_theory.services`): 진단 수치 저장, 립 추천, 상품 스캔·매칭, 쉐이드 변환, 혜택 계산, 무드 기록을 담당한다.

### 폴더별 책임

| 경로 | 책임 |
|---|---|
| `src/tint_theory/vision/` | 얼굴 분석, 색 보정, 피부톤 추출, 퍼스널컬러 추정 |
| `src/tint_theory/tryon/` | 립 리컬러 및 외부 GAN 연동 |
| `src/tint_theory/api/` | API 요청 검증 및 응답 |
| `src/tint_theory/services/` | 서비스 및 비즈니스 로직 |
| `src/tint_theory/repositories/` | 데이터 저장 및 조회 |
| `src/tint_theory/extraction/` | 상품 속성 추출 |
| `data/` | 상품 원본 데이터, 한국인 기준값(`korean_skin_calibration.json`) |
| `tests/` | 기능·회귀·보안 테스트 |
| `docs/` | 설계 및 연구 문서 |

### 모듈 간 의존성 및 데이터 흐름

```text
온디바이스 vision → 분석 수치 JSON → API → Services → Repositories
온디바이스 tryon → 가상 발색 결과 (기기 내부)
```

서버는 `vision`·`tryon`을 참조하지 않으며, API → Services → Repositories 단방향 의존성을 유지한다. 얼굴 사진은 서버에 전달하지 않는다.

### Figma 아키텍처 매핑

자세한 표는 [docs/architecture.md](docs/architecture.md).

| Figma | 코드 |
|---|---|
| CLIENT 온디바이스 ML · 카메라 품질 체크 | `vision/` (`quality`, `white_balance`, `parsing`, `skin_tone`, `lip_color`, `calibration`, `season`, `skintone_model`, `skin4_model`, `selfie`, `bridge`, `pipeline`) |
| EDGE BFF(인증·응답 조합) | `api/deps.py`(`X-User-Id` 헤더), `api/app.py`(이미지 업로드 415, 본문 64KB 제한) |
| 서비스 8개 | `services/` — profile · diagnosis · recommendation · catalog · scan · shade_conversion · promotion · mood_log (+ events) |
| User DB · Product DB · Event Log | `repositories/memory.py`(프로토콜 + 인메모리 구현, Postgres는 이후) |
| 외부(올리브영·카드사·YouTube·리뷰) | 모두 "제휴 가정". 링크는 검색 URL, 쿠폰·카드는 예시 정책, 설명란은 `extraction/`으로 파싱 |
| 파이프라인 1 · 2 · 3 | `vision/pipeline.py` · `services/scan.py` · `services/recommendation.py` |

## 4. AI 기술 및 논문

자세한 내용과 환경변수는 [docs/research-map.md](docs/research-map.md). 외부 저장소 코드는 복사하지 않는다. 아래 자체 구현은 논문 참고 구현이며 원 논문의 모델을 그대로 재현했다는 의미가 아니다.

| 종류 | 논문 · 저장소 | 모듈 | 방식 |
|---|---|---|---|
| ① 피부톤 추출 | CASCo / SkinToneClassifier | `vision/skin_tone.py` | 자체 구현(k-means 주색 → Lab·ITA) + `stone` 패키지 어댑터 |
| ② 입술·얼굴 분할 | BiSeNet face-parsing, face-makeup | `vision/parsing.py`, `tryon/recolor.py` | 자체 구현(휴리스틱 파서, Lab 립 리컬러) + BiSeNet 어댑터 |
| ③ 가상 발색(VTO) | EleGANt · CPM · SpMT · BeautyGAN | `tryon/gan_adapters.py` | 어댑터만(외부 저장소 subprocess, 없으면 `EngineUnavailable`) |
| ④ 상품 속성 추출 | MAVE | `extraction/` | 자체 구현(규칙 추출 + MAVE JSONL + F1) |
| ⑤ 4계절 판정 | CatchTone | `vision/season.py`, `vision/calibration.py` | 자체 구현(웜/쿨 투표 앙상블 → 16톤 + 신뢰도). 피부 기준은 한국인 기준값(028 기기별 중앙값·사분위 범위) |
| 피부 Lab 추정(선택) | 028로 파인튜닝한 ResNet18(korean_skintone) | `vision/skintone_model.py` | 어댑터만(학습 폴더 `predict.py --json-out`을 subprocess, 없으면 `EngineUnavailable`). 결과는 모델 추정값 |
| 파인튜닝 ② 피부진단 4축(선택) | 028로 full fine-tune한 ImageNet 사전학습 ResNet18(korean_skintone) | `vision/skin4_model.py` | 어댑터만(학습 폴더 `predict_skin4.py --json-out`을 subprocess, 없으면 `EngineUnavailable`). 얼굴 사진 → 바우만 4축(유수분 O/D·민감도 S/R·색소 P/N·주름 W/T) 확률. 4축 조합 = 바우만 16타입(퍼스널컬러 4타입은 위 피부 Lab 추정 ResNet18 + ⑤ 규칙). 정답 라벨은 유수분·민감도가 본인 응답(028 메타), 색소·주름이 전문가 등급의 한국인 중앙값 기준. 검증(학습과 겹치지 않는 107명·321장, 20 epoch 중 평균 AUC 최고인 5 epoch 선택이라 약간 낙관적): 색소 AUC 0.92·정확도 85%, 주름 AUC 0.95·86%, 유수분 AUC 0.68·59%(다수 클래스만 찍으면 62%), 민감도 AUC 0.62·60%(다수 클래스 75%) → 유수분·민감도는 사진만으로 믿기 어렵다. 결과는 참고값(모델 추정)이며 피부 측정값이 아니다 |
| 참고 | Deep Armocromia, Colors Matter, Alashkar, Kawakami | 문서만 | Kawakami → 호수 키워드 분류 근거 |

## 5. 설치 및 실행

### 환경 설정 및 실행

**한 번에 실행(Windows)**: 저장소 폴더의 `start-dev.bat`을 더블클릭하면 API(8000)·셀카 분석 엔진(8001)·웹(5173) 창이 열리고(웹 패키지가 없으면 처음 한 번 `npm install`을 먼저 실행) 브라우저에 http://localhost:5173 이 뜬다. 셀카 엔진 경로(`TINT_SKINTONE_PYTHON`·`TINT_SKINTONE_REPO`·`TINT_SKINTONE_RUN`)는 git에서 제외된 `.env`에 적는다. 서버가 켜져 있을 때만 이 주소가 열린다(검색창이 아니라 주소창에 입력).

요구 사항: Python ≥ 3.11, [uv](https://docs.astral.sh/uv/). 개발·검증은 3.14이며 `.python-version`으로 고정했다(고정하지 않으면 uv가 설치된 다른 버전을 고를 수 있다).

```bash
uv sync --all-extras        # 필수 + vision(opencv-python-headless) + skin(skin-tone-classifier) + dev
uv run pytest               # 테스트
uv run ruff check .         # 린트
uv run tint serve           # API 서버 → http://127.0.0.1:8000/docs
uv run tint diagnose face.jpg            # 온디바이스 진단 → POST /diagnoses 본문(JSON) 출력
uv run tint diagnose face.jpg --type skin
uv run tint diagnose face.jpg --patch 0,0,40,40   # 기준 패치(y0,x0,y1,x1)로 화이트밸런스
uv run tint diagnose face.jpg --device phone      # 한국인 기준값의 기기 선택(all·camera·pad·phone, 기본 all)
```

- `tint diagnose`는 사진을 저장하거나 전송하지 않고 수치 JSON만 출력한다. 품질 체크에 걸리면 재촬영 사유를 출력하고 종료 코드 2를 돌려준다.
- `.jpg`/`.png`를 읽으려면 `vision` extra(opencv)가 필요하다. `.npy`(H×W×3 RGB uint8)는 extra 없이 읽는다.

### 노트북 (논문 코드 · 028 한국인 피부 데이터)

`notebooks/`는 패키지와 별개인 실행 기록이다(uv 의존성에 넣지 않고 ruff 대상에서도 뺀다). 로컬은 conda env `tint-papers`, Colab은 GPU 런타임 권장. 저장소가 **비공개**라 배지를 처음 열 때 Colab의 GitHub 권한 승인(비공개 저장소 포함)이 필요하다.

| 노트북 | 입력 | Colab |
|---|---|---|
| [`paper_codes.ipynb`](notebooks/paper_codes.ipynb) | 각 논문 저장소에 든 예시 이미지(028 아님). 논문 코드 8종 + 참고 사례를 clone·패치·실행, 결과 요약은 [`notebooks/RESULTS.md`](notebooks/RESULTS.md) | [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/7dntnwls7-svg/tint-theory/blob/main/notebooks/paper_codes.ipynb) |
| [`kr028_korean_skin.ipynb`](notebooks/kr028_korean_skin.ipynb) | 본인 구글 드라이브에 올린 AI Hub 028 zip(권장 `VS.zip`). BiSeNet 피부 분할 → CatchTone loops 보정 → 한국인 기준값 웜/쿨·시즌 판정, 기기별 비율·기기 간 일치율, SkinToneClassifier 라벨 | [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/7dntnwls7-svg/tint-theory/blob/main/notebooks/kr028_korean_skin.ipynb) |

028 노트북 사용법:
1. AI Hub에서 본인 계정으로 028 이용 승인을 받아 `3.개방데이터/1.데이터/Validation/01.원천데이터/VS.zip`(약 2.5GB)을 내려받아 구글 드라이브(예: `MyDrive/028/VS.zip`)에 올린다. 압축은 풀지 않는다.
2. 배지로 노트북을 열고 첫 코드 셀의 `ZIP_PATH`를 그 경로로 바꾼 뒤 '모두 실행'한다(드라이브 마운트 승인).
3. 한국인 기준값 JSON(`data/korean_skin_calibration.json`)은 저장소를 clone해 읽는다. 비공개 저장소면 Colab 보안 비밀에 `GITHUB_TOKEN`(읽기 권한)을 넣거나 JSON을 zip과 같은 드라이브 폴더에 올린다.
4. 로컬: `KR028_ZIP=<VS.zip 경로> papermill notebooks/kr028_korean_skin.ipynb notebooks/kr028_korean_skin.ipynb -k tint-papers --cwd notebooks`

AI Hub 데이터는 재배포할 수 없으므로 028 zip·얼굴 사진·얼굴이 보이는 결과 이미지는 저장소에 올리지 않는다. 노트북에 저장된 출력은 수치 요약뿐이며 사진별 측정 CSV는 저장소 밖(`OUT_DIR`)에 저장된다. 논문 모델은 028로 재학습하지 않았고(추론만), 028로 새로 학습한 것은 korean_skintone ResNet18 두 개(피부 Lab 추정, 바우만 피부진단 4축)다.

### 웹 UI (Figma 연동)

```bash
uv run tint serve                 # API 서버 (127.0.0.1:8000)
uv run tint ondevice serve        # (셀카 쓸 때) 기기 안 엔진 브리지 (127.0.0.1:8001 고정, TINT_SKINTONE_* 환경변수 필요)
cd web && npm install && npm run dev   # http://localhost:5173 — /api는 API 서버로, /ondevice는 브리지로 넘김
npm run build                     # 타입 검사 + 배포 빌드(web/dist)
```

- 출처: Figma `App Screens · tint theory 2`(node 564:48747). 색·글자 스타일은 `web/src/styles/tokens.css`, 이미지·아이콘은 `web/src/assets/figma/`에 받아 두었다.
- 사용자 식별은 기기별 임의 ID를 `X-User-Id`로 보낸다(인증 전 단계). 사진은 보내지 않는다.
- 진단 결과는 마지막 질문에서 저장 동의를 받아야 서버에 저장된다(`consent=true`, 동의 없으면 버튼 비활성).
- 셀카는 API 서버가 아니라 기기 안 엔진 브리지(`vision/bridge.py`)로만 간다. 실제 앱에서 온디바이스 엔진이 할 일을 PC에서 대신하는 로컬 개발용 별도 프로세스다.
- 화면 언어(KO/EN): 홈 상단 KO 버튼으로 바꾸고 기기(`localStorage` `tint.lang`)에만 저장한다. 번역 라이브러리 없이 `web/src/lib/i18n.ts`의 `tx("한국어", "English")`로 문구를 나란히 적고, 데이터 파일(`web/src/data/*.ts`)은 필드 모양을 그대로 둔 채 getter로 언어를 고른다. 서버로 보내는 값(무드 감정·요인 등)은 한국어 그대로이고 표시만 바뀐다. 서버 응답 문구는 신상 립 RAG(`lang`)만 영어로 오고, 그 밖의 진단·추천 이유는 아직 한국어다.

| 기능 | Figma 화면 | 웹 경로 | API | 상태 |
|---|---|---|---|---|
| 홈 | 01 홈 | `#/` | `GET /recommendations?context=new_arrivals` | 연결(퀵 진단·진단 바로가기·무드 바로가기 동작. '이번 달 신상'은 신상 립 RAG 상위 6개: 올리브영 상품 이미지, 누르면 판매처 상품 페이지를 새 탭으로, 올리브영 외 판매처는 '외부 링크 ↗', 진단했으면 '○○에 가까운 순서예요'. 머리말 월·각주 기간은 데이터 수집일에서. 상단 '스캔' 오른쪽 KO/EN 버튼으로 화면 언어 전환, 검색 아이콘은 신상 립 검색으로 이동. AI 인사이트·톤별 행은 표시만) |
| 스플래시 | 00-1 스플래시 · 무드 불러오기 (730:34699) | 앱을 처음 열어 `#/`로 들어올 때(세션당 한 번) | `GET /me/mood-logs`(마지막 기분) | 연결. 로더 한 바퀴(2초) 뒤나 누르면 홈. 무드 기록이 있으면 '지난 기분 · ○○'을 보여 주고 없으면 그 줄을 뺀다. 로고 머리 색은 무드와 관계없이 Figma 그대로. 상태 바는 웹이라 넣지 않음 |
| 홈 팝업 · 퍼스널컬러 안내 | (Figma 디자인 없음, 기존 카드·버튼으로 구성) | 홈(`#/`) 위 팝업 | 없음 | 연결. 앱을 열어 홈에 들어올 때마다(세션당 한 번) '퍼스널컬러를 알고 있나요?'를 먼저 띄운다. 진단 결과(`tint.last_diagnosis`)가 있으면 '알아요 · 내 톤 결과 보기' → `#/result`, '다시 진단할래요' → `#/diagnosis/self/1`, 없으면 '몰라요 · 1분 진단하기' → `#/diagnosis/self/1`. '나중에 할게요'·Esc·배경 → 닫고 홀리데이 팝업으로 |
| 홈 팝업 · 홀리데이 쿠폰 | ⑥ E-1 썰매 끌기 · E-2 집에 도착 · E-3 선물 도착 (730:37754 등) | 홈(`#/`) 위 팝업 | 없음 | 연결. 썰매를 끝까지 끌거나 말풍선을 누르면 도착(E-2) → 1.2초 뒤 선물 티켓(E-3) → `#/holiday`. 덜 끌면 제자리로. 좁은 화면에서는 팝업을 통째로 줄인다. 닫기는 Figma(→ MY 뷰티)와 달리 팝업만 닫는다. 세션당 한 번, 쿠폰을 받았으면 띄우지 않음 |
| 홀리데이 쿠폰팩 | ⑥ E-4 홀리데이 쿠폰팩 · E-5 받기 완료 (730:38288, 730:38382) | `#/holiday` | 없음(기기 저장 `tint.holiday_coupons`) | 연결. '쿠폰 한 번에 받기'·'전 상품 쿠폰팩 받기' → 발급 완료 도장·토스트, '내 쿠폰함 보기' → `#/my`. 쿠폰은 제휴 가정의 예시라 서버에 저장하지 않고 결제에도 쓰이지 않는다(유의사항에 안내). MY 뷰티에 쿠폰함 목록은 아직 없음. 상단 탭 3개(톤별 기획전·30% 쿠폰·실시간 랭킹)는 표시만. 뒤로는 홈으로 |
| 신상 립 검색(RAG) | (Figma 디자인 없음, 기존 NavBar·칩·카드로 구성) | `#/search` | `GET /recommendations?context=new_arrivals&q=…&lang=ko\|en` | 연결. 질문 입력·예시 질문 칩 → 신상 색인에서 질문 임베딩 + 내 톤으로 상위 6개, Gemini 근거 답변(인용된 상품에 [번호] 표시, 실패 시 자동 요약), 상품 이미지·가격·이유 2줄·판매처 링크 |
| 진단 허브 | 진단 허브 | `#/diagnosis` | `GET /me/beauty-id` | 퍼스널컬러·피부·체형 연결. 감정 카드는 표시만 |
| 퍼스널컬러 셀프 진단 | 08-q1~q4, 08-5 | `#/diagnosis/self/1~4` | `POST /diagnoses` | 연결 |
| 진단 결과 | 08-6 (4계절) | `#/result` | (진단 응답) | 연결. 웜/쿨을 계절보다 먼저 표시, 판정 근거(질문 답변 4개 요약)·확신도·"셀프 진단·사진 판정은 참고용, 기기·조명에 따라 달라질 수 있어요" 안내. 학생 추천 필터·결과 카드 공유·직접 선택하기는 미연결 |
| 장바구니(추천 립) | 장바구니 · 계절별 추천 | `#/cart`(MY 뷰티의 찜 · 장바구니와 같은 화면) | `GET /recommendations`, `GET /products/{id}/link` | 연결. 룩·호수 변환 탭은 미연결. 상품 사진 대신 쉐이드 색 |
| 기분으로 고르기(MOOD PICK) | MOOD PICK M0~M4·R·P·C·H·MH | `#/mood`(홈), `#/mood/start`·`level`·`emotion`·`factor`·`result`·`product/:index`·`added`·`history` | `POST /mood-logs`, `GET /me/mood-logs`, `GET /recommendations?context=mood` | 연결. M3에 저장 동의 체크 추가. 인사이트·주간 흐름은 실제 기록으로 계산. 제형 라이브러리(MT)·공유·제형 영상은 미연결. 상품 사진 대신 쉐이드 색 |
| 셀카 참고(선택) | 00-8a 나이 · 00-8 촬영 · 00-9 분석 · 00-9r 참고 결과 · 00-9e 실패 · 00-8p 권한 거부 · 08-6 입구 행 | `#/selfie` | 브리지 `POST /ondevice/selfie`(API 서버 아님) | 연결(PC 웹캠·파일 선택). 웜/쿨·확신도(높음/보통/낮음)·질문 결과와 같은/다른 방향만 표시, 계절은 질문 결과로. "결과에 참고로 함께 보기"는 기기 안(localStorage)에만 저장하고 결과 화면에 참고 행으로 보임(서버 전송 없음). 얼굴 못 찾음(422)·엔진 없음(503)·브리지 꺼짐 → 00-9e, 카메라 거부·없음 → 00-8p. 만 14세 미만은 보호자 동의 절차가 없어 셀카를 막고 결과로 돌려보냄. 00-8의 품질 칩은 측정하지 않으므로 ✓ 없이 안내로만, 플래시·모드 탭은 표시만 |
| 추천 연결 실패 | 00-9n | `#/result/retry` | `GET /recommendations` | 결과 화면 '추천 립 담기'가 네트워크 오류·5xx면 이동. 다시 시도·결과만 먼저 보기 동작. 자동 재시도는 없음 |
| 피부 진단(바우만 16타입) | 10-0~10-5 | `#/skin`, `#/skin/q/1~4`, `#/skin/photo`, `#/skin/result`, `#/skin/map`, `#/skin/routine` | `POST /diagnoses`(skin+self·model), 브리지 `POST /ondevice/skin`, `GET /recommendations?category=skincare&context=skin` | 연결. 마지막 질문에 저장 동의 체크 추가. 10-0 아래 보조 선택지 '사진으로 진단(ResNet18 · 참고)' → `#/skin/photo`(Figma 프레임 없음, 기존 컴포넌트 재사용): 만 14세 확인(셀카와 같은 00-8a 시트, 미만이면 질문 진단으로) → 저장 동의 → '카메라로 찍기'(셀카 촬영 틀 재사용, 카메라를 못 쓰면 갤러리 안내 시트) 또는 '갤러리에서 고르기' → 브리지가 4축 확률 → 숫자만 서버로(skin+model), 결과 화면에 '사진 기반 추정(ResNet18)' 표시. 얼굴 못 찾음·브리지 꺼짐은 안내 문구만. 상품 사진 대신 단계 이름 박스, 가격은 확인일과 함께 표시. 루틴 상단의 립·블러셔·섀도우 탭은 미연결 |
| 체형 진단 | 15-0~15-4e, 15-0b | `#/body`, `#/body/q/1~5`, `#/body/manual`, `#/body/result`, `#/body/tee` | `POST /diagnoses`(body+self·manual), `GET /me/beauty-id` | 연결. 마지막 질문·직접 선택에 저장 동의 체크 추가. 기본 티는 상품이 아닌 스타일 예시(가격·링크 없음). 티 색은 퍼스널컬러 계절로만 정함(봄·여름·가을은 Figma 색, Figma에 없는 겨울은 `web/src/data/seasons.ts` 색). '코디 보기'는 미연결 |
| 공유(결과 카드) | 공유 · 결과 카드 고르기, 08-7 | `#/share`, `#/share/me`, `#/share/card?tone=` | `GET /me/beauty-id`, `GET /me/mood-logs` | 연결(퍼스널컬러 카드). 카드 이미지는 기기에서 그려 공유·PNG 저장, 링크에는 톤 값만(사용자 ID·사진 없음, 서버 저장 없음). 감정·피부·체형 카드는 Figma 디자인이 없어 준비 중 |
| MY 뷰티 | 11-0 MY 뷰티 홈, 찜 · 장바구니 | `#/my`, `#/cart`(찜·장바구니로 확장) | `GET /me/beauty-id`, `GET /recommendations`(개수는 '추천 n개'), `POST /recommendations/{id}/feedback`(찜 → like), `GET /promotions/winter`, `POST /benefits/calculate` | 연결. 하단 '내 프로필' 탭 → `#/my`. 찜은 기기 저장(`tint.wishlist`), 찜 버튼은 무드 상품 상세(P)에 있음. 설정·통합 랭킹·편집·룩·호수 변환은 준비 중 |

### OpenCV 의존성 관리

- OpenCV는 **`opencv-python-headless` 하나만** 설치한다. `skin-tone-classifier`는 `opencv-python`(GUI판)을 요구하는데, 두 배포판은 같은 `cv2/` 폴더를 덮어써 함께 깔리면 한쪽을 지울 때 `cv2`가 통째로 사라진다. 그래서 `pyproject.toml`의 `[tool.uv] override-dependencies = ["opencv-python; sys_platform == 'never'"]`로 `opencv-python`을 해석에서 빼고, `skin` extra에 headless를 직접 넣었다. `stone`은 headless 위에서 실제로 돌려 확인했다(얼굴 검출·`CascadeClassifier` 정상).
- 확인: Bash에서는 `uv pip list | grep -i opencv`, PowerShell에서는 `uv pip list | Select-String opencv`를 사용한다. `opencv-python-headless`만 나와야 한다.
- 이 변경 전에 만든 `.venv`라면 `opencv-python`이 지워지면서 `cv2`가 깨져 있을 수 있다. `uv sync --all-extras --reinstall-package opencv-python-headless`로 다시 깐다.
- OpenCV는 4.x로 고정했다(`<5`). 기존 문서에서 `skin-tone-classifier`의 `cv2.CascadeClassifier` 호환성 문제를 피하기 위한 제약으로 설명한다.
- extra 없이 설치해도 테스트는 돈다: `cv2`·`stone`이 필요한 테스트는 `pytest.importorskip`으로 건너뛴다. `--all-extras` 환경에서는 skip 0개.

### 환경변수

| 이름 | 역할 |
|---|---|
| `TINT_CATALOG_PATH` | 카탈로그 경로 지정 |
| `TINT_<KEY>_CMD` | 외부 모델 실행 명령 템플릿 (상세: `docs/research-map.md`) |
| `TINT_SKINTONE_PYTHON`, `TINT_SKINTONE_REPO`, `TINT_SKINTONE_RUN` | 한국인 피부톤·피부진단 4축 ResNet18 어댑터: torch가 있는 파이썬, korean_skintone 폴더, 학습 결과 폴더(예: kr_wb, 피부진단은 skin4_resnet18.pt가 있는 폴더) |
| `GEMINI_API_KEY` | 신상 립 RAG의 임베딩·답변 생성(·검색 수집). **백엔드 `.env`에만** 두고 `VITE_` 접두사를 붙이지 않는다. 없으면 RAG는 톤 색차로만 찾고 답변은 템플릿 문장 |
| `GEMINI_MODEL`, `GEMINI_EMBED_MODEL` | 생성 모델(기본 `gemini-3.8-flash`), 임베딩 모델(기본 `gemini-embedding-001`, 768차원) |
| `TINT_NEW_ARRIVALS_COLLECTOR` | 신상 수집기. 기본 시드 파일, `gemini`면 Gemini + 구글 검색 그라운딩(키에 검색 한도가 있어야 함) |
| `TINT_NEW_ARRIVALS_INDEX`, `TINT_NEW_ARRIVALS_SEEN_DATE` | 색인 JSON 위치(기본 `data/new_arrivals_index.json`, git 제외), 시드 CSV 수집일(기본 2026-11-30) |
| `JIRA_SESSION_LOG=0` | Jira 세션 기록 훅 비활성화 |

실제 API Key 및 Token은 문서나 Git에 포함하지 않는다.

### Claude Code 하네스 (Jira · Figma · Amplitude)

`claude-harness`의 연동 설정을 이 저장소에 적용한 구성이다.

| 파일 | 역할 |
|---|---|
| `.mcp.json` | Figma, Atlassian(Jira), Amplitude 원격 MCP 서버. 모두 OAuth라 비밀값을 직접 작성하지 않는다 |
| `.claude/settings.json` | 위 3개 서버 자동 승인과 Jira 세션 기록 훅 |
| `.claude/hooks/jira-session-log.mjs` | 세션 중 이슈 키가 붙은 커밋이 생기면 그 Jira 이슈에 요약 댓글을 남기도록 요청한다 |
| `.claude/skills/ticket/SKILL.md` | `/ticket ABC-123`: Jira 확인 → Figma 확인 → 구현 → Amplitude 확인 → 커밋 |

처음 한 번 이 저장소에서 `claude`를 실행하고 `/mcp`에서 `figma`, `atlassian`, `amplitude`에 각각 로그인한다. Jira 훅은 Node.js 18 이상이 필요하다. 커밋·푸시 및 외부 도구 쓰기 작업은 `CLAUDE.md`의 승인 규칙을 따른다. 실제 자동 승인 및 훅 설정은 해당 설정 파일을 확인한다.

## 6. API 및 비즈니스 로직

### API 명세

모든 사용자 API는 `X-User-Id` 헤더를 사용한다. 현재는 BFF 인증을 가정한 개발용 식별 방식이며 실제 인증은 미구현이다. 요청 본문은 JSON만 받는다.


| 메서드·경로 | 설명 |
|---|---|
| `POST /diagnoses` | `{type, method, metrics, consent}`. `personal_color`+`camera`(파이프라인 지표, 선택 필드 `device`: all·camera·pad·phone — 판정에 쓴 한국인 기준값의 촬영 기기. 허용 값만 받고 지표와 함께 저장, 생략 가능), `personal_color`+`self`(셀프 진단 4문항, `lip_color`는 coral_peach·rose_pink·nude_beige·brick_brown·red_berry·fuchsia_plum·none), `skin`+`camera`(광택·홍조·색소), `skin`+`self`(피부 질문 4단계: 유수분·민감도 3문항·색소·주름 → 바우만 4축·축별 점수·찾아볼 성분), `body`+`self`(체형 5문항 다수결 → straight·wave·natural, 일치도), `body`+`manual`(체형 직접 선택). 신뢰도 < 0.6이면 `suggest_self_diagnosis: true` |
| `GET /me/beauty-id` | 톤·피부 Lab·ITA·베이스 호수(추정)·바우만·파우치 |
| `GET /recommendations?category=lip&context=tone\|skin\|mood\|new_arrivals` | `category=lip&context=new_arrivals`면 최근 1개월 신상 립 RAG 결과만 돌려준다(아래 '신상 립 RAG', 기존 추천 상품과 섞지 않음, 선택 질문 `q` 200자 이하와 응답 언어 `lang=ko`(기본)`\|en`은 이 context에서만. `lang=en`이면 AI 답변·추천 이유·안내 문구가 영어, 상품·호수 이름은 원문). `category=skincare&context=skin`이면 바우만 타입 맞춤 루틴(토너·세럼·크림·선케어, 상품명·효능 키워드 매칭, 민감(S)이면 레티놀 제외, 주의 성분 제외). 그 밖에는 신상 필터(출시 60일 안, 없으면 전체·`candidate_scope="all"`), 점수(톤 ΔE 40·리뷰 25·인기 15·가격 10·무드 10. `context=mood`는 무드 35·톤 25·리뷰 20·인기 10·가격 10 고정값, 피드백 학습 제외), 다양성 재정렬, 이유 3줄, A/B 버킷 |
| `POST /scans` | `mode=barcode\|text\|color` → `status`: `confirmed`·`product_confirmed`·`candidates`·`not_found` (아래 '스캔 확정 규칙') + 내 정보 연결 + 구매처 + `notes` |
| `GET /products/{id}/link` | 구매 링크(올리브영 제휴 가정, 외부 실패 시 캐시) |
| `POST /shade-conversions` | 쉐이드·Lab·hex와 ΔE2000이 가장 가까운 다른 쉐이드 |
| `GET /promotions/winter` | 할인율 순 상품 + 예시 쿠폰·카드 |
| `POST /benefits/calculate` | 쿠폰·카드 혜택 계산(예시 정책) |
| `POST /mood-logs` | 무드 기록(동의 필요) + 패턴. 선택 필드 `level`(기분 1~5)·`emotions`(감정 단어)·`factors`(영향 요인 9개). `mood`를 생략하면 `level`·`emotions`로 서버가 정한다(설계 추정치 매핑) |
| 보조 `PATCH /me/beauty-id` | 주의 성분·체형 입력(체형은 straight·wave·natural) |
| 보조 `DELETE /me/beauty-id` | 동의 철회: 프로필·진단·무드·스캔·추천·학습된 가중치·'안 어울려요'·피드백 기록·이벤트를 모두 삭제(익명화가 아니라 삭제). 응답에 항목별 삭제 수 |
| 보조 `GET /me/mood-logs` | 내 무드 기록(최근 것부터, `limit` 기본 30) + 패턴. 앱 무드 기록 화면의 주간 흐름용 |
| 보조 `DELETE /me/mood-logs` | 무드 기록과 `mood_logged` 이벤트 삭제 |
| 보조 `POST /recommendations/{id}/feedback` | 찜(like)·구매(purchase)·안 어울려요(dislike) → 가중치 조정(아래 '피드백 규칙') |

### 신상 립 RAG

`services/new_arrivals.py` · `services/gemini.py` · `repositories/new_arrivals.py`

| 단계 | 내용 |
|---|---|
| ① 수집 | 기본은 시드 CSV(`SeedFileCollector`). `GeminiSearchCollector`(Gemini + 구글 검색 그라운딩)도 있으나 2026-12-11 현재 키의 검색 그라운딩 한도가 없어(모든 모델 429, 일반 생성·임베딩은 정상) 꺼 두었다. 올리브영은 공개 API가 없고 자동 접속을 막아 사이트를 직접 긁지 않는다 |
| ② 색인 | 판매시작일이 **수집일 기준** 최근 1개월(31일) 안인 상품만. 호수명은 기존 키워드 분류기로 색 추정(`keyword_estimate`), 문서 본문은 Gemini 임베딩. 본문이 같으면 이전 임베딩을 다시 쓴다. 색인은 JSON 파일(git 제외)로 두고 사용자 정보는 넣지 않는다 |
| ③ 검색 | 톤 점수 = 0.7 × 내 16톤 립 앵커와 호수 색의 ΔE2000(기존 추천과 같은 `closeness`) + 0.3 × 자료의 톤별 추천 호수에 내 계절이 있는지. 질문이 있으면 질문 임베딩 코사인 0.6 + 톤 점수 0.4(가중치는 설계 추정치). 진단 전이면 최신 출시순 |
| ④ 생성 | 질문이 있을 때만 상위 5개를 근거로 Gemini가 2~3문장 답을 만들고 `[번호]`로 출처를 단다. **Gemini로 보내는 것은 톤 이름·질문·상품 자료뿐**(사용자 ID·진단 수치·무드 기록 없음). 실패하면 템플릿 문장(`answer.source="template"`). 같은 톤·질문은 캐시 |
| ⑤ 갱신 | 색인이 24시간보다 오래되면 응답은 기존 색인으로 바로 주고 뒤에서 한 번만 다시 수집(`stale`, `refreshing`). 수집이 실패하면 이전 색인을 지키고 `last_error`에 사유. `uv run tint rag refresh`로 언제든 갱신, `uv run tint rag search --tone summer_light --q "질문"`으로 확인(이 두 명령은 저장소 `.env`를 읽는다) |

응답 항목에는 판매처(`seller`, `external`), 링크(`url`, `link_kind`: 상품 페이지 또는 검색), 이미지, 호수별 추정 색, 내 톤에 가장 가까운 호수(`best_shade`), 자료의 내 계절 추천 호수(`season_picks`), 이유 문장이 붙는다.

### 추천 알고리즘

출시 60일 이내 상품을 우선 후보로 선택한다. 후보가 없으면 전체 재고 상품으로 확대하고 `candidate_scope="all"`을 반환한다. 기본 점수의 구성은 다음과 같다.

| 구성 요소 | 기본 가중치 |
|---|---:|
| 톤 ΔE | 40 |
| 리뷰 | 25 |
| 인기 | 15 |
| 가격 | 10 |
| 무드 | 10 |

가중치는 추천 점수 구성 비중이며 진단 정확도가 아니다. 다양성 재정렬, 추천 이유 3줄, A/B 버킷을 사용한다. `context=mood`에서는 무드를 톤 점수에 중복 반영하지 않는다.

### 상품 스캔 확정 규칙
- `text`·`color`: 1위 확신도 ≥ 0.9 **그리고** 1·2위 차이 ≥ 0.05일 때만 `confirmed`. 아니면 `candidates`(최대 3개).
- `color`는 비교 대상 쉐이드의 `lab_source`가 `"measured"`일 때만 자동 확정한다. 지금 카탈로그는 모두 키워드 추정치라 색 스캔에서 일치 후보가 있는 경우 자동 확정하지 않고 후보로 반환한다(같은 키워드 Lab을 공유하는 쉐이드가 여럿이라 ΔE 0 동점이 생긴다).
- `barcode`: GTIN은 상품을 식별한다. 쉐이드가 하나면 `confirmed`, 여럿이면 `product_confirmed` + 그 상품의 쉐이드 전부를 후보로.
- 후보와 결과에는 `lab_source`가 붙는다. `add_to_pouch`는 쉐이드가 확정됐을 때만 반영하고(`pouch_added`), 아니면 `notes`에 사유를 적는다.

### 피드백 및 가중치 조정
- 같은 (추천 ID, 쉐이드, action)은 한 번만 반영한다. 두 번째 요청은 `applied: false`.
- 상품 지표가 추정 기본값(`metrics_source="estimated"`)이면 리뷰·인기 가중치는 학습하지 않고 고정한다(`frozen_components`). 나머지 가중치끼리 합을 맞춘다.
- context=mood에서 tone 구성 점수는 내 톤 앵커 기준이다. 무드는 mood 구성 점수에만 들어가므로 두 번 반영되지 않는다.
- 주의 성분 비교는 추천·스캔 모두 NFKC 정규화 + 대소문자 무시. 성분 정보가 없는 상품은 이유 3줄에 "성분 정보 없음(주의 성분 미확인)"을 밝힌다.

### API 호출 예시 (Bash)

```bash
uv run tint diagnose face.jpg > payload.json
# 동의한 테스트 데이터에 한하여 payload.json에 "consent": true를 추가한 후 전송
curl -X POST http://localhost:8000/diagnoses -H "X-User-Id: demo" -H "Content-Type: application/json" -d @payload.json
curl "http://localhost:8000/recommendations?category=lip&context=tone" -H "X-User-Id: demo"
```

### 데이터의 출처 표기

추정값은 실측처럼 보이지 않게 필드로 출처를 밝힌다.

| 값 | 출처 필드 | 의미 |
|---|---|---|
| 쉐이드 Lab·hex | `lab_source="keyword_estimate"` | 호수명 또는 대체 키워드로 추정한 대표색. 실측 아님. |
| 리뷰·인기·재고 | `metrics_source="estimated"` | 시트에 없는 값의 기본값: 리뷰·인기 0.5, 재고 있음(실제 재고 확인 아님) |
| 16톤 립 앵커, 무드 앵커 | `PALETTE_SOURCE="design_estimate"` | 시트 톤 키워드를 따른 설계값 |
| 베이스 호수 | `base_hosu_source="lstar_rule_estimate"` | 피부 L* 구간 규칙 |
| 계절 판정 피부 기준 | `SeasonResult.calibration_source`(기준값 id), `device` | 028 한국인 분포 중앙값. 정답 라벨 없음 → "한국인 평균보다 웜/쿨·밝은가"이지 전문가 진단 기준이 아니다 |
| 모델 피부 Lab(선택) | `lab_source="resnet18_kr_estimate"` | ResNet18 추정값. 학습 정답도 색 측정기 값이 아닌 사진 속 피부색 |
| 모델 피부진단 4축(선택) | `source="resnet18_skin4_kr"`, `method="model"` | ResNet18 추정 확률. 정답 라벨도 본인 응답·전문가 등급 기준이며 피부 측정값이 아님 |
| 쿠폰·카드 | `source="example_policy"` | 제휴 가정의 예시 정책 |
| 구매 링크 | `partnership="assumed"` | 올리브영 공개 검색 URL |

#### 쉐이드 Lab 및 hex 추정 기준

- 상품 호수명에 포함된 색상 키워드(코랄, 로즈 등)를 기반으로 대표색을 추정한다.
- 호수명에 색상 키워드가 없으면 구글시트의 계절별 탭 분류에 대응하는 대체 키워드(`fallback_keywords`)를 사용한다. 예를 들어 색상 정보가 없는 이름이 봄 웜 탭에 있다면 해당 탭의 대체 키워드를 사용하는 방식이다. 이는 실제 색상 확인이 아니다.
- 두 방식 모두 `lab_source="keyword_estimate"`로 표기한다.

#### 추가 검토 대상

다음 조건에 해당하면 `needs_review=true`로 표시하고 `review_reasons`에 검토 사유를 기록한다.

- 웜·쿨 색상 키워드가 혼재된 경우
- 키워드 기반 계절 분류가 시트 탭 또는 메모(예: 봄웜 추천)와 다른 경우
- 색상 키워드가 없어 `fallback_keywords`를 사용한 경우

추정색은 실측색이 아니며 색차 계산과 추천 결과에 오차가 발생할 수 있다. 같은 대체 키워드를 사용하는 상품의 색이 동일하게 추정될 수 있다. `needs_review`는 검토 필요 표시이지, 자동으로 추천 후보에서 제외한다는 의미로 해석하지 않는다(실제 제외 여부는 코드 확인 필요).


## 7. 개인정보 및 보안

### 이미지 및 사용자 데이터

- 얼굴 사진은 기기 내부에서 처리하고 분석 후 폐기한다. 외부 모델 연동에 필요한 로컬 임시 파일도 처리 후 정리한다.
- 서버에는 허용된 분석 수치 JSON만 전달한다. `tests/test_privacy.py`로 서버의 `vision`·`tryon` 참조 금지 경계를 검사한다.
- 진단 및 무드 기록은 `consent=true`일 때 저장한다.
- `DELETE /me/beauty-id`로 프로필, 진단, 무드, 스캔, 추천, 학습 가중치, 피드백, 이벤트를 삭제한다(익명화가 아닌 삭제).
- `DELETE /me/mood-logs`는 무드 기록과 관련 이벤트를 삭제한다.
- 웹 셀카: 캡처 JPEG(긴 변 1280)를 기기 안 엔진 브리지(`tint ondevice serve`, 127.0.0.1 고정)에 원본 바이트로 보낸다. 브리지는 image/jpeg·png만, 8MB까지 받고, 임시 파일에 한 번 써서 모델을 돌린 뒤 finally에서 바로 지운다. 접근 로그를 끄고 사진·경로를 로그나 응답에 남기지 않으며, 응답은 숫자와 출처 문자열뿐이다. 웹은 응답 후 사진 참조를 버리고, 셀카 참고값(숫자)만 동의한 경우 localStorage에 둔다.
- 수치 JSON 및 사용자 식별 정보도 민감하게 관리한다. 실제 개인정보를 로그나 Git에 포함하지 않는다.

### API 입력 경계

- `multipart/`·`image/`·`application/octet-stream` 본문은 415.
- 본문 64KB 초과는 413. `Content-Length`만 보지 않고 본문 스트림을 누적해 세므로 chunked 전송(길이 헤더 없음)도 막힌다. 통과한 본문은 그대로 뒤 핸들러에 다시 넘긴다.
- 모든 자유 문자열에 길이 상한이 있다(스캔 텍스트 500자, 주의 성분 항목당 40자·최대 50개, 경로 ID 32자 등). 64KB 안의 6만 자 문자열도 422.
- NaN·Infinity는 422(`allow_inf_nan=False`). Lab은 L 0~100, a·b −128~128. 422 응답에는 입력값을 되돌려 주지 않는다(NaN은 JSON으로 직렬화되지 않아 500이 나던 문제 방지).

### 인증 및 운영 제한

현재 `X-User-Id`는 인증된 BFF가 전달한다고 가정한 개발용 식별자이다. 실제 인증 및 속도 제한은 구현되지 않았으며 운영 배포 전에 보완해야 한다. 이미지 형식 차단과 import 테스트만으로 모든 개인정보 유출 방지가 보장되는 것은 아니다.

## 8. 구현 현황 및 한계

아래 검증 결과는 기존 README의 기록을 정리한 것으로, 이번 문서 수정에서 테스트를 다시 실행한 것은 아니다.

### 검증한 항목

- `uv run pytest`: 색 변환·ΔE2000(Sharma 2005 테스트 벡터 10쌍), 16톤, 카탈로그 로딩(38행 → 상품 15개), 호수 키워드 분류, 합성 얼굴 이미지(numpy 타원)로 품질 체크·분할·화이트밸런스·피부톤·계절 판정·파이프라인, 립 리컬러, 속성 추출·MAVE F1, 서비스 규칙, API 9개 해피패스·이미지 업로드 거부·동의·삭제, 개인정보 import 금지(정적·런타임), CLI, 추천 API p95(TestClient, 인메모리).
- `stone` 어댑터는 합성 이미지 한 장으로 `opencv-python-headless` 위에서 실제 호출까지 확인했다(얼굴 검출됨).
- 한국인 기준값 적용(2026-12-11): 계절 판정의 피부 기준을 경험값에서 028 기기별 중앙값·사분위 범위로 바꿨다. 기존 합성 테스트는 수정 없이 통과했다.
- 피부톤 ResNet18 어댑터(2026-12-11): conda `tint-papers` 파이썬으로 028 검증 사진 1장(phone, 정면)을 실제로 돌려 Lab 추정값 (61.37, 8.32, 11.09)를 받았다(같은 사진의 학습 코드 측정값 (62.27, 8.04, 10.87)). 입력은 임시 폴더 .npy로만 쓰고 지워졌다. 자동 테스트는 가짜 스크립트로 연결부만 검증한다.

- 셀카 참고 결과·브리지(2026-12-11): `tests/test_selfie.py`(판정 함수, 가짜 predict.py로 `estimate_file`, 가짜 모델로 브리지 임시 파일 삭제·타입/크기 거부·에러 코드). 실제 모델로 028 검증 사진 2장(phone, 정면)을 `estimate_file`로 돌려 0001: 쿨(warmth −0.60, 확신도 0.76 보통), 0004: 쿨(−0.14, 0.39 낮음)을 받았다. Edge(가짜 카메라에 028 사진)로 결과 → 입구 → 나이 → 촬영 → 분석 → 00-9r → 결과 참고 행, 파일 선택, 얼굴 없음·브리지 꺼짐 → 00-9e, 권한 거부 → 00-8p, API 꺼짐 → 00-9n을 확인했다.

### 미검증 항목 및 한계

- 셀카 확신도 높음 기준(≥ 0.8)은 설계 추정치로 정답 라벨 검증이 없다. "10명 중 2~4명은 웜/쿨이 달라져요"(Figma 문구)는 028 검증의 기기 간 웜/쿨 일치율 64~80%(GLOSSARY '기기 기준')에 근거한다. 실제 폰 카메라·폰 브라우저에서는 확인하지 않았다(PC 웹캠 경로만).
- **GAN(EleGANt·CPM·SpMT·BeautyGAN)은 실행하지 않았다.** 이 환경에 저장소·가중치·torch가 없다. 저장소가 없을 때 `EngineUnavailable`을 내는 것과, 가짜 스크립트로 subprocess 연결부(입력 저장·명령 조립·결과 읽기·임시 폴더 삭제)가 동작하는 것만 확인했다.
- **BiSeNet 파서도 실행하지 않았다.** 같은 이유로 `EngineUnavailable`만 확인했다. 라벨 번호는 face-parsing.PyTorch의 CelebAMask-HQ 19클래스 표를 따랐다.
- 실제 사람 얼굴 사진으로 정확도를 재지 않았다. 휴리스틱 파서는 경험값이며, 정면·균일 조명을 전제로 한다.
- 계절 판정의 피부 기준은 한국인 분포 중앙값이라 정답 라벨로 검증한 기준이 아니다. 028 검증 split에서 기기가 바뀌면 웜/쿨 일치율 64~80%, 시즌 일치율 40~53%라 결과 화면은 웜/쿨을 먼저, 계절은 확신도와 함께 보여 준다. 입술 색상각·입술 채도·눈 대비 기준은 028에 해당 지표가 없어 경험값 그대로다.
- 기준값은 BiSeNet 마스크 + loops 보정으로 잰 Lab 분포인데, 기본 파이프라인은 휴리스틱 파서 + k-means 주색 + 배경 gray-world 보정으로 잰다. 측정 방식이 달라 치우침이 남을 수 있다(위 검증 사진: 파이프라인 측정 (68.76, 10.56, 14.74) vs 학습 코드 측정 (62.27, 8.04, 10.87)).
- 쉐이드 Lab은 실측이 아니라 키워드 추정치라서 톤 ΔE도 추정치다.
- MAVE 원 데이터셋으로 평가하지 않았다(형식과 평가 코드만 맞췄다).
- 저장소는 인메모리라 서버를 재시작하면 기록이 사라진다. Postgres·Vector Index·Model Registry·속도 제한·실제 인증은 구현하지 않았다.
- p95 300ms는 로컬 TestClient 측정이며 배포 환경 부하 시험이 아니다.

### 향후 개발 계획 (제안)

- 실제 얼굴 및 발색 데이터의 적법한 확보와 정확도 평가
- 외부 GAN 및 BiSeNet 실제 실행·성능 검증
- 모바일 앱 연동 및 확정된 Figma 디자인 구현
- 영구 저장소, 실제 인증, 속도 제한 도입
- 실제 상품 데이터·재고 확인 및 운영 환경 부하 시험

## 관련 문서

- [CLAUDE.md](CLAUDE.md): 에이전트 작업 및 승인 규칙
- [GLOSSARY.md](GLOSSARY.md): 도메인 용어 및 정의
- [docs/architecture.md](docs/architecture.md): 상세 시스템 설계
- [docs/research-map.md](docs/research-map.md): 논문 및 구현 근거
