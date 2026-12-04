# Tint Theory — Agent & Human Shipyard

## 프로젝트 규칙
- 기술 스택: Python ≥3.11(검증 3.14) · 패키지 매니저 uv · 빌드 hatchling · `src/tint_theory/` 레이아웃 · FastAPI + uvicorn + pydantic v2 · numpy · extras `vision`(opencv-python-headless <5), `skin`(skin-tone-classifier + opencv-python-headless), `dev`(pytest, httpx, ruff) · OpenCV는 headless 하나만: `[tool.uv] override-dependencies`로 `opencv-python`을 해석에서 뺀다(두 배포판이 같은 `cv2/`를 덮어써 충돌) · GAN/torch는 의존성에 넣지 않고 외부 저장소를 subprocess로 호출 · 저장소 계층은 프로토콜 + 인메모리(Postgres는 이후). 네이밍: 모듈·함수 snake_case, 클래스 PascalCase, API 경로는 Figma 04 그대로, 도메인 용어는 GLOSSARY.md. 문서·주석·docstring은 한국어, 식별자는 영어. 검사: `uv run pytest`, `uv run ruff check .`. (이유: 정해지지 않은 스택을 추측해 쓰면 에이전트가 틀린 도구를 고른다)

## 아키텍처 원칙
- 아직 없음. 같은 지적이 리뷰에서 두 번 나오면 그때 원칙으로 올린다. 이곳에는 가장 자주 어기는 원칙 3~5개만 둔다. (이유: 겪어 보지 않은 원칙은 지켜지지 않는다)

## 공유 배경
- 용어집: GLOSSARY.md

## 문서 색인 (`docs/`)
- `docs/architecture.md`: Figma 03·04(계층·서비스 8개·파이프라인 3개·데이터·API·개인정보 원칙) ↔ 코드 모듈 매핑과 구현 상태
- `docs/research-map.md`: 시트 '퍼컬 ppt' 48–58행 논문 표 → 종류 → 모듈 · 라이선스 확인 상태 · 구현 방식(직접 구현/어댑터), 외부 엔진 환경변수

## 에이전트 가이드
- 작업은 plan → execute → review → verify 순서로 진행한다. `/oh-my-claudecode:launch`는 거버넌스가 붙은 배포 파이프라인으로, 원할 때만 명시적으로 호출한다.
- 용어가 충돌하면 GLOSSARY.md를 따른다. 새 용어는 뜻이 확정되는 즉시 GLOSSARY.md에 기록한다. (이유: 명세·티켓·코드가 같은 단어를 같은 뜻으로 쓰게 하기 위해)
- 아래 공간(규범 `docs/standards/`, 결정 기록 `docs/adr/`, 비즈니스 지식 `docs/business/`, 프로젝트 스킬 `.omc/skills/`, 디자인 시스템 `design-system/`)은 첫 내용이 생기는 순간에 만들고, 같은 변경에서 이 파일에 색인 섹션을 추가한다. 미리 빈 폴더를 만들지 않는다. (이유: 빈 공간은 정보 없이 탐색 비용만 늘린다)
