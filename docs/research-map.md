# 연구 지도: 시트 '퍼컬 ppt' 48–58행 → 종류 → 모듈

출처: 구글시트「자료」 탭 '퍼컬 ppt' 48–58행(코드 공개 논문 표). 저장소 확인일은 시트 58행 기준 **2026-12-01**이다. 이 문서 작성 중 외부 저장소를 다시 조회하지 않았으므로, 라이선스 열은 "사용 전 각 저장소 LICENSE 확인"으로 둔다.

원칙: 외부 논문 저장소의 코드는 이 저장소에 복사하지 않는다. 직접 구현할 수 있는 알고리즘은 우리 코드로 쓰고, 학습 모델이 필요한 것은 어댑터로 감싸 외부 저장소를 그대로 호출한다. 경로가 없으면 `EngineUnavailable`을 던진다.

## 종류별 표

| 종류 | 시트 행 | 논문 · 저장소 | 모듈 | 구현 방식 | 라이선스 | 상태 |
|---|---|---|---|---|---|---|
| ① 피부톤 추출 | 49 | CASCo · SkinToneClassifier (github.com/ChenglongMa/SkinToneClassifier) | `vision/skin_tone.py` | **직접 구현**: 피부 마스크 → Lab k-means(k-means++ 초기화, 가까운 군집 병합) → 주색 → ITA·색상각·Chardon 구간. **어댑터**: `StoneSkinToneAdapter`가 PyPI 패키지 `skin-tone-classifier`(`stone.process`)를 호출 | 사용 전 확인(패키지는 PyPI 의존성으로만 설치) | 직접 구현·어댑터 모두 테스트 통과. 어댑터는 OpenCV 5.x와 호환되지 않아 `opencv<5`로 고정 |
| ② 입술·얼굴 영역 분할 | 50 | BiSeNet face-parsing.PyTorch, face-makeup.PyTorch (zllrunning) | `vision/parsing.py`, `tryon/recolor.py` | `FaceParser` 프로토콜. **직접 구현**: YCrCb 피부 범위 + Lab a*(입술)·L*(눈) 휴리스틱 파서, Lab 공간 립 리컬러(face-makeup처럼 입술 마스크 영역만 색 치환). **어댑터**: `BiSeNetFaceParser`가 외부 저장소의 `model.BiSeNet`을 subprocess로 import·실행(`TINT_BISENET_REPO`, `TINT_BISENET_WEIGHTS`) | 사용 전 확인 | 휴리스틱 파서·리컬러 테스트 통과. BiSeNet은 경로 없음 → `EngineUnavailable`만 검증 |
| ③ 가상 발색(VTO) | 51–54 | EleGANt(ECCV 2022), CPM(CVPR 2021), SpMT, BeautyGAN(ACM MM 2018, 기준선) | `tryon/gan_adapters.py` | "향후 확장". 공통 `TryOnEngine` 프로토콜 + 어댑터 4개(`TINT_<KEY>_REPO`, `TINT_<KEY>_CMD`) → subprocess 실행, 임시 폴더는 실행 후 삭제. 저장소별 데모 명령은 추측해 넣지 않고 사용자가 템플릿으로 지정 | 사용 전 확인(벤더링 금지) | `EngineUnavailable` 동작과 subprocess 연결부(가짜 스크립트)만 검증. **실제 GAN은 실행하지 않음** |
| ④ 상품 속성 추출 | 55 | MAVE (google-research-datasets/MAVE, WSDM 2022) | `extraction/attributes.py`, `extraction/evaluate.py` | **직접 구현**: 상품명·유튜브 설명란에서 brand·category·shade_code·shade_name·finish를 규칙으로 추출, 근거 span(pid, begin, end) 기록. MAVE JSONL 형식 입출력, 값 단위 P/R/F1 | 데이터셋 사용 시 확인 | 테스트 통과. MAVE 원 데이터셋으로 평가하지는 않음(한국어 화장품 도메인이 아님) |
| ⑤ 4계절 판정 사례 | 56 | CatchTone (YBIGTA) | `vision/season.py`, `vision/calibration.py` | **직접 구현**: 웜/쿨 지표 투표 앙상블(피부 색상각·b*·a*/b*·입술 색상각) + 밝기·채도·눈 대비 → 4계절 → 16톤 + 신뢰도. 피부 기준은 한국인 기준값(AI Hub 028 train 858명, 기기별 중앙값·사분위 범위, `data/korean_skin_calibration.json`). **어댑터**: `KoreanSkinToneModel`(`vision/skintone_model.py`)이 028로 파인튜닝한 ResNet18(korean_skintone `predict.py --json-out`)을 subprocess로 실행해 피부 Lab을 추정(선택) | 해당 없음(아이디어 참고). 028은 AI Hub 이용 약관 확인 | 합성 데이터 테스트 + 028 검증 사진 1장으로 어댑터 실제 실행. 기준은 정답 라벨 없는 분포 중앙값, 입술·눈 대비 기준은 경험값 |
| 참고(코드 없음) | 57 | Deep Armocromia, Colors Matter, Alashkar et al. AAAI 2017, Kawakami et al. EMNLP 2016 | 이 문서 | 코드 없음. Kawakami(문자 단위 색 이름→색)의 아이디어를 `catalog/shade_classifier.py` 호수 키워드 → Lab 추정의 근거로 인용(학습 모델 대신 사람이 정한 키워드 표) | — | 인용만 |
| 상태 | 58 | 저장소 확인일 2026-12-01 | 이 문서 | — | — | — |

## 시트 '퍼컬 ppt' 9행: AI 호수 분류

"호수명 키워드(코랄·피치·로즈·브릭·베리 등) 룰 + 애매하면 LLM 2차 + 사람 검수" → `catalog/shade_classifier.py`.

- 키워드 표(색 키워드 34개 + 밝기·채도 수식어 7개) → 대표 LCh → Lab·hex, tone_tags(웜/쿨/뉴트럴 + 계절).
- 긴 단어 우선 매칭, 수식어 먼저 소거('클라우드'의 '우드', '스트로베리'의 '베리' 오매칭 방지).
- 키워드가 없으면 시트의 톤 키워드 열로 대체(신뢰도 0.3), 웜·쿨 키워드가 섞이면 신뢰도 0.5 — 둘 다 `needs_review=True`.
- LLM 2차는 `SecondPassClassifier` 프로토콜만 있고 기본 구성에서는 호출하지 않는다.
- 결과 Lab은 항상 `lab_source="keyword_estimate"`.

## 외부 엔진 환경변수 요약

| 엔진 | 필수 | 선택 |
|---|---|---|
| BiSeNet 파서 | `TINT_BISENET_REPO`(model.py 있는 루트), `TINT_BISENET_WEIGHTS`(.pth) | `TINT_BISENET_PYTHON` |
| 한국인 피부톤 ResNet18 | `TINT_SKINTONE_PYTHON`(torch 있는 파이썬), `TINT_SKINTONE_REPO`(predict.py 있는 korean_skintone), `TINT_SKINTONE_RUN`(skintone_resnet18.pt·calibration.json 폴더) | — |
| 한국인 피부진단 4축 ResNet18 | 같은 `TINT_SKINTONE_*`. REPO에 predict_skin4.py, RUN에 skin4_resnet18.pt 필요(`vision/skin4_model.py`) | — |
| EleGANt | `TINT_ELEGANT_REPO`, `TINT_ELEGANT_CMD` | `TINT_ELEGANT_PYTHON` |
| CPM | `TINT_CPM_REPO`, `TINT_CPM_CMD` | `TINT_CPM_PYTHON` |
| SpMT | `TINT_SPMT_REPO`, `TINT_SPMT_CMD` | `TINT_SPMT_PYTHON` |
| BeautyGAN | `TINT_BEAUTYGAN_REPO`, `TINT_BEAUTYGAN_CMD` | `TINT_BEAUTYGAN_PYTHON` |

`*_CMD` 템플릿 자리표시자: `{python}` `{repo}` `{source}` `{reference}` `{output_dir}`. 예(형식 설명용이며 실제 인자는 저장소 README를 따른다): `{python} demo.py --source {source} --reference {reference} --save_dir {output_dir}`.
