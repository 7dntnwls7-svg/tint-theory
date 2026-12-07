
# Tint Theory

## 1. 프로젝트 개요

- 목적: 퍼스널컬러 및 감정 기반 립 제품 추천
- 대상: 10~30대 여성
- 기술: Python, FastAPI, Pydantic, uv, OpenCV
- 상세 기술 및 구현 현황은 README.md 참고
- 도메인 용어는 GLOSSARY.md 기준

## 2. 코딩 규칙

- 함수, 변수, 모듈명은 snake_case 사용
- 클래스명은 PascalCase 사용
- 식별자는 영어, 문서 및 주석은 한국어 사용
- 기존 코드 우선 확인 및 최소 수정
- 공통 기능 재사용 및 중복 구현 금지
- 외부 라이브러리 추가 및 변경 전 사용자 승인
- OpenCV는 headless 4.x만 사용
- 기존 uv override-dependencies 설정 유지
- GAN 및 torch는 기본 의존성에 추가하지 않음

## 3. 아키텍처 규칙

- API → Services → Repositories 단방향 의존성 유지
- 역방향 의존성 및 순환 참조 금지
- 서버에서 vision, tryon 참조 금지
- 논문은 개별 문서로, 구현 코드는 기능별로 통합
- 불필요한 폴더 및 파일 생성 금지
- 상세 구조는 docs/architecture.md 참고
- API 경로는 Figma 04 시스템 설계 기준


## 4. 디자인

- Figma 원본:
  https://www.figma.com/design/XLpXUHm1rfuSAftHW5JfNV/tint-theory?node-id=0-1
- UI 구현 전 Figma MCP로 관련 프레임 확인
- 기존 디자인 및 컴포넌트 우선 활용
- 확정되지 않은 디자인은 사용자에게 확인
- 사용자 승인 없이 Figma 수정 금지

## 5. 작업 및 검증

- Plan → Execute → Review → Verify
- 테스트: uv run pytest
- 린트: uv run ruff check .
- 작업 범위, 변경 사항, 검증 결과 보고
- 실행하지 않은 테스트 및 모델은 완료 처리 금지
- 기술 스택, API 명세, 구조 변경 전 사용자 승인
- 기존 테스트를 임의로 삭제하거나 약화하지 않음

## 6. Git 규칙

- 기존 Git 작성자 정보 유지
- Claude 및 AI 공동 작성자 추가 금지
- Co-authored-by에 AI 정보 추가 금지
- 커밋 메시지: type: 작업 요약
- Jira 연동 시: ABC-123: 작업 요약
- 커밋 및 푸시는 각각 사용자 승인 후 진행
- 기존 커밋 이력 무단 변경 금지

## 7. 개인정보 및 금지 사항

- 민감정보는 .env로 관리하고 Git에서 제외
- 얼굴 이미지는 기기 내부에서만 처리
- 서버에는 허용된 분석 수치만 전송
- 사용자 동의 없이 진단 및 무드 기록 저장 금지
- 민감정보 로그 출력 및 외부 전송 금지
- 원본 데이터 무단 수정 금지
- 추정값을 실측값으로 표현하지 않음
- 기존 코드 무단 삭제 및 대규모 수정 금지
- 로컬 임시 이미지는 처리 후 삭제

## 8. 문서 및 외부 도구

- README.md: 기술, 구조, 실행 및 구현 현황
- GLOSSARY.md: 도메인 용어 및 정의
- docs/architecture.md: 상세 시스템 설계
- docs/research-map.md: 논문 및 구현 근거
- Jira, Figma, Amplitude 조회 허용
- 외부 도구의 생성, 수정, 삭제는 사용자 승인
- 문서 간 충돌 발견 시 사용자에게 보고
- 기능 및 용어 변경 시 관련 문서 갱신
- /ticket 실행 시에도 Git 승인 규칙 적용