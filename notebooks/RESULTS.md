# 논문 코드 로컬 실행 결과 (tint-theory)

- 실행 노트북: [`paper_codes.ipynb`](paper_codes.ipynb) (출력 저장됨) · 실행 로그: [`run.log`](run.log)
- 실행 환경: Windows 11, RTX 3050 Laptop 4GB, torch 2.5.1+cu121, CUDA=True (NVIDIA GeForce RTX 3050 Laptop GPU), Python 3.10.22
- 결과 이미지: [`results/`](results/) (각 1MB 이하) · 패치 diff: [`results/patches/`](results/patches/) · 요약 JSON: [`results/summary.json`](results/summary.json)
- 시간은 저장소 스크립트 실행 시간(다운로드·설치 제외). ✅ 성공 / ⚠️ 부분 성공 / ❌ 실패

| 저장소 | 종류 | 로컬 결과 | 장치 | 시간(초) | 비고·에러 요약 | 발생한 에러 → 원인 → 해결 방법 | Colab에서 할 일 |
|---|---|---|---|---|---|---|---|
| [SkinToneClassifier (CASCo)](https://github.com/ChenglongMa/SkinToneClassifier) | 피부톤 추출 | ✅ | CPU | 4.5 | stone CLI, docs/demo.png → skin #E5C8A6 라벨 CH 정확도 86.53 | 없음(첫 실행 성공) | 없음. 그대로 실행 |
| [face-parsing.PyTorch (BiSeNet)](https://github.com/zllrunning/face-parsing.PyTorch) | 얼굴·입술 분할 | ✅ | GPU | 10.5 | 116_ori.png → 19클래스 마스크, 입술(12,13) 픽셀 2972개, 입술 평균 RGB [165.0, 92.0, 99.0] | `FileNotFoundError: /home/zll/data/CelebAMask-HQ/test-img` → test.py 가 작성자 PC 경로로 고정 → 입력·출력 폴더를 인자로 받게 패치. (예방) `.cuda()` 고정 → cuda/cpu 자동 선택, 시각화가 마스크 파일을 덮어쓰는 문제 → 시각화는 .jpg 로 | 없음. GPU 런타임이면 자동으로 GPU |
| [face-makeup.PyTorch](https://github.com/zllrunning/face-makeup.PyTorch) | 입술 색 변경 | ✅ | GPU | 34.0 | 116.jpg 입술만 3색(코랄·로즈·브릭) 변경. 원본/코랄/로즈/브릭 | `TypeError: gaussian() got an unexpected keyword argument 'multichannel'` → scikit-image 0.21+ 에서 인자 제거 → `channel_axis=-1`. (예방) `cv2.imshow`+`waitKey(0)` 은 창을 띄우고 멈춤 → `imwrite`. 입술색 `--lip-bgr` 인자 추가, 머리색 변경 제거 | 없음 |
| [EleGANt (ECCV22)](https://github.com/Chenyu-Yang-2000/EleGANt) | VTO | ✅ | GPU | 16.9 | assets source×reference 3쌍 (원본/참조/결과) | ① `ImportError: load_state_dict_from_url ... torchvision.models.vgg` → torchvision 0.13+ 에서 제거 → `torch.hub.load_state_dict_from_url` + URL 상수 ② `AttributeError: PIL.Image has no attribute ANTIALIAS` → Pillow 10 에서 제거 → `Image.LANCZOS` ③ (예방) `np.float` → `float`, GPU 없으면 cpu | dlib 가 없으면 `pip install dlib`(빌드 수 분) |
| [CPM (CVPR21)](https://github.com/VinAIResearch/CPM) | VTO | ✅ | GPU(torch)+CPU(TF PRNet) | 190.0 | style-1 → non-makeup, 색만 / 색+패턴 (참조/입력/결과). tf.compat.v1+tf_slim, smp 0.1.3 | ① `No module named tensorflow.contrib` → PRNet 이 TF1 전용 → `tensorflow.compat.v1` + `tf_slim`, `num_outputs/2`→`//2` ② `No module named timm` → smp 0.1.3 이 import 시 요구 → `timm==0.4.12` ③ `No module named tf_keras` → TF 2.15 레거시 batch_norm → `tf-keras==2.15.1` ④ `No module named tf_keras.legacy_tf_layers` → TF 2.15 와 tf-keras 2.15 의 모듈 경로 불일치 → predictor.py 에서 별칭 등록 ⑤ (예방) pickle 된 pattern 모델 `weights_only=False`, ImageNet 인코더 다운로드 생략, `.cuda()`→DEV, albumentations import 선택화 | Colab 의 TF·tf-keras 버전 조합에서 ④ 별칭이 필요 없을 수 있음(있으면 건너뜀). PRNet 이 TF-GPU 를 쓰면 더 빨라짐 |
| [SpMT](https://github.com/AnonymScholar/SpMT) | VTO | ✅ | GPU | 65.4 | MT-Dataset 예시 normal 모드 4회(참조 무작위, 서로 다른 쌍 3개 저장: 원본/참조/결과) + 임의 이미지(beyond_mt) 모드 4장(윗줄 원본·참조, 아랫줄 결과) | ① `FileNotFoundError: ./examples/result/` → 기본 결과 폴더의 상위가 없음(`os.mkdir`) → `--result_dir` 지정 ② `AttributeError: _SingleProcessDataLoaderIter has no attribute next` → Py3 iterator → `next(dataloader)` ③ (예방) `demo_nums` 30 > 예시 4쌍 → 4, `map_location` 추가 | 가중치 1.3GB 다운로드(Drive 할당량 초과 시 잠시 후 재시도) |
| [beautygan (비공식, TF1)](https://github.com/honlan/beautygan) | VTO | ✅ | CPU | 22.2 | xfsy_0068 에 makeup 9장 각각 적용(윗줄 참조, 아랫줄 결과). tf.compat.v1 패치 | `AttributeError: module tensorflow has no attribute reset_default_graph` → TF2 에서 TF1 그래프 API 제거 → `tensorflow.compat.v1` + `disable_v2_behavior()`(TF1 meta graph 그대로 로드됨). (예방) float 배열 `imsave` → uint8, PNG 알파 제거. py3.7+TF1.15 env 는 불필요 | 없음(Colab TF2 에서 그대로) |
| [MAVE](https://github.com/google-research-datasets/MAVE) | 상품 속성 추출(데이터셋) | ✅ | CPU | 27.3 | 라벨(속성·근거 span)만 공개. 원문 paragraphs 는 Amazon 2018 메타데이터 별도 신청 필요. 립·메이크업 카테고리: {'Lip Makeup': 2} | 에러 없음. 단 원문 `paragraphs` 는 저장소에 없음 → Amazon Review Data(2018) 신청 필요(우회 안 함) | 전체 라벨이 필요하면 `git lfs pull`(약 900MB). 노트북은 기본으로 LFS 생략 |
| [CatchTone (참고)](https://github.com/YBIGTA/CatchTone) | 참고 사례(퍼스널컬러 진단) | ⚠️ | CPU | 15.3 | 부분 재현: classifier.sav·Pantone 데이터 미공개 → 앙상블 노트북 데이터로 재학습 후 Main 로직 실행. 볼 Lab(a,b)=(146.0,139.5) → cool / 눈 영역 dark, L std=23.63 → dark / 계절=winter / PCCS=dark_grayish  (피부 RGB=[161, 114, 106], S=87, V=161) | 그대로는 실행 불가: `classifier.sav`·Pantone 사진·`dark.jpg` 미공개, `from sklearn.externals import joblib` 제거(0.23), 작성자 PC 경로 → Ensemble 노트북 코드 셀로 분류기 재학습 + Main 판정 로직 이식(부분 재현) | 없음 |

## Colab 실행 결과 (2026-12-04, T4 GPU)

Claude in Chrome으로 Colab에 노트북을 올리고 런타임을 Python 3과 T4 GPU로 바꾼 뒤 '모두 실행'했다. 환경은 Python 3.13.16, torch 2.14.1+cu130, tf-keras 2.21.0, dlib 20.0.1(Colab 기본)이다. 로컬과 버전이 크게 다르지만 패치 셀은 그대로 통했다.

| 저장소 | 1차 실행 | 2차 실행(수정 후) | 장치 | 시간(초) |
|---|---|---|---|---|
| SkinToneClassifier | ✅ | ✅ | CPU | 3.9 |
| face-parsing (BiSeNet) | ✅ | ✅ | GPU | 19.6 |
| face-makeup | ✅ | ✅ | GPU | 17.4 |
| EleGANt | ✅ | ✅ | GPU | 17.5 |
| CPM | ✅ | ✅ | GPU(torch)+CPU(TF PRNet) | 81.2 |
| SpMT | ✅ | ✅ | GPU | 44.9 |
| BeautyGAN (honlan) | ✅ | ✅ | **GPU** (로컬은 Windows TF라 CPU) | 13.9 |
| MAVE | ❌ `JSONDecodeError: Expecting value: line 1 column 1` | ✅ | CPU | 8.7 |
| CatchTone | ⚠️ 부분 재현 | ⚠️ 부분 재현(로컬과 같은 판정: winter) | CPU | 15.4 |

- **MAVE 에러 → 원인 → 해결**
  - 원인: `labels/*.jsonl`이 전부 Git LFS로 관리된다. 전체 라벨(약 900MB)을 받지 않으려고 `GIT_LFS_SKIP_SMUDGE=1`로 clone하면, 샘플 파일까지 LFS 포인터 텍스트(`version https://git-lfs...`)로만 받아진다.
  - 로컬에서 드러나지 않은 이유: 앞선 디버깅 중 LFS 파일을 모두 받아 둔 상태였다.
  - 해결: MAVE 셀에서 clone한 뒤 `git lfs pull --include "labels/*_sample.jsonl"`로 샘플 두 파일(약 10KB)만 받는다. Colab에 git-lfs가 없으면 apt로 설치한다.
  - 검증: 로컬에서 LFS를 생략한 새 clone으로 에러를 재현하고, 수정 후 샘플 20개가 파싱되는 것을 확인했다. 이어서 Colab 2차 실행에서 ✅를 확인했다.

## 로컬 재실행 (2026-12-11, 경로 오류 수정 후)

- **에러 → 원인 → 해결**: 로컬 실행 시 결과(`results/`, `summary.json`)가 이 저장소가 아니라 다른 clone(`C:\Users\aaa\Documents\GitHub\tint-theory\notebooks`)에 저장됐다 → 0번 셀의 로컬 `NB_DIR` 기본값이 그 경로로 고정돼 있었다 → 노트북 폴더(Jupyter) 또는 실행 폴더의 `notebooks/`(papermill)를 쓰도록 바꿨다(`TINT_NB_DIR`로 덮어쓰기 가능).
- 첫 셀에 Colab 배지(GitHub에서 바로 열기)를 추가했다. 저장소가 비공개라 처음 열 때 Colab의 GitHub 권한 승인이 필요하다.
- 같은 env(`tint-papers`, RTX 3050)에서 papermill로 '모두 실행': 8개 ✅, CatchTone ⚠️(부분 재현, 이전과 같음), 에러 셀 0개. 시간(초): CASCo 3.3 · BiSeNet 7.4 · face-makeup 21.1 · EleGANt 11.8 · CPM 97.5 · SpMT 54.2 · BeautyGAN 16.1 · MAVE 18.7 · CatchTone 8.5.
- SpMT는 참조를 무작위로 고르므로 저장된 예시 3장이 바뀌었다(`06_spmt_normal_0~2_demo.jpg`). 이번 실행에서 만들어지지 않은 이전 `06_spmt_normal_3_demo.jpg`는 지웠다.
- 이 노트북의 입력은 각 저장소의 예시 이미지이며 028 한국인 사진이 아니다. 028은 [`kr028_korean_skin.ipynb`](kr028_korean_skin.ipynb)에서 본인 드라이브의 zip으로 돌린다.

## 결과 이미지

| 파일 | 내용 |
|---|---|
| `01_stone_demo-1.jpg` | CASCo 디버그 리포트(얼굴 검출·피부 클러스터·톤 라벨) |
| `02_faceparsing_116_compare.jpg` | 원본 · 19클래스 분할 · 입술 마스크 |
| `03_facemakeup_116_lips.jpg` | 원본 · 코랄 · 로즈 · 브릭 립 |
| `04_elegant_result_0~2.jpg` | EleGANt 원본 · 참조 · 결과 |
| `05_cpm_color.jpg`, `05_cpm_color_pattern.jpg` | CPM 참조 · 입력 · 결과(색만 / 색+패턴) |
| `06_spmt_normal_*_demo.jpg`, `06_spmt_general_strip.jpg` | SpMT 원본 · 참조 · 결과(참조는 저장소 코드가 무작위로 고름) / 임의 이미지 모드 |
| `07_beautygan_result.jpg` | BeautyGAN 윗줄 참조 9장, 아랫줄 결과 |
| `09_catchtone_116.jpg` | CatchTone 볼 샘플 위치·눈 crop·판정 |
| `mave_sample_attributes.txt` | MAVE 샘플 속성·근거 span, 립 카테고리 |

## conda env

| env | 만든 이유 | 주요 버전 |
|---|---|---|
| `tint-papers` (Python 3.10) | 8개 저장소 공용. torch CUDA 빌드로 RTX 3050 사용, TF1 코드(CPM PRNet·BeautyGAN)는 `tf.compat.v1`로 같은 env 에서 실행 | torch 2.5.1+cu121, torchvision 0.20.1, tensorflow-cpu 2.15.1(+tf-keras 2.15.1, tf_slim 1.1.0), numpy 1.26.4, opencv-python 4.11, scikit-image 0.25, dlib-bin 20.0.1, segmentation-models-pytorch 0.1.3(+timm 0.4.12, pretrainedmodels 0.7.4, efficientnet-pytorch 0.6.3), skin-tone-classifier, fvcore, gdown, papermill, jupyterlab |

- 저장소끼리 의존성 충돌이 없어 env 는 하나만 만들었다. BeautyGAN 용 py3.7 + TF1.15 env 도 필요 없었다(tf.compat.v1 로 해결).
- Windows 네이티브 TensorFlow 는 2.11 이후 GPU 를 지원하지 않아 TF 부분(PRNet, BeautyGAN)은 CPU 로 돈다. CPM 의 시간 대부분은 dlib CNN 얼굴 검출 + PRNet(CPU)이다.

## 가중치(모두 자동 다운로드됨, 저장소 밖 `C:\Users\aaa\tint-theory-papers\weights\`)

| 저장소 | 파일 | 출처 |
|---|---|---|
| face-parsing / EleGANt(resnet.pth) | `79999_iter.pth` (53MB) | Google Drive `154JgKpzCPW82qINcVieuPH3fZ2e0P812` (face-makeup·SpMT 저장소에 든 파일과 MD5 동일: ff26a222…) |
| EleGANt | `sow_pyramid_a5_e3d2_remapped.pth` (41MB) | Google Drive 폴더 `1xzIS3Dfmsssxkk9OhhAS4svrZSPfQYRe` |
| EleGANt / CatchTone | `shape_predictor_68_face_landmarks.dat` | http://dlib.net/files/shape_predictor_68_face_landmarks.dat.bz2 |
| CPM | `color.pth`(37MB), `pattern.pth`(130MB), PRNet `256_256_resfcn256_weight.data-00000-of-00001`(160MB) | Google Drive `1xeJ26…`, `1ciy8I…`, `1UoE-X…` |
| SpMT | `latest_net_G.pth` (1.3GB) | Google Drive `1aHwv1q5MfMfrCcweFObXITyF7dv4L-w8` |
| BeautyGAN | `model.meta/.index/.data-00000-of-00001`, `checkpoint` (370MB) | Google Drive 폴더 `1pgVqnF2-rnOxcUQ3SO4JwHUFTdiSe5t9` (Baidu 링크는 미사용) |

수동 다운로드가 필요한 가중치는 없다.

## 사람이 직접 해야 하는 일(자동화하지 않음)

- MAVE 원문 문단: Amazon Review Data(2018) https://nijianmo.github.io/amazon/index.html 에서 `All_Amazon_Meta.json` 접근 신청 → 다운로드 → `clean_amazon_product_metadata_main.sh` 실행. 전체 양성 라벨 222만 개 중 립 카테고리(`Lip Makeup`)는 2개뿐이라, 립 상품 속성 추출 학습 데이터로는 부족하다.
- CatchTone 완전 재현: `classifier.sav`, Pantone Humanae 사진 1,770장이 공개돼 있지 않다(저작권). 현재는 앙상블 노트북 데이터로 재학습한 분류기로 부분 재현.

## 재현 방법

### 로컬(Windows + conda)
```powershell
conda create -n tint-papers python=3.10 -y
conda activate tint-papers
pip install torch==2.5.1 torchvision==0.20.1 --index-url https://download.pytorch.org/whl/cu121
pip install "numpy<2" opencv-python scikit-image matplotlib fvcore gdown dlib-bin skin-tone-classifier `
            "tensorflow-cpu==2.15.1" "tf-keras==2.15.1" tf_slim blend-modes scikit-learn munch imageio `
            ipykernel papermill jupyterlab pandas tqdm
pip install --no-deps segmentation-models-pytorch==0.1.3 pretrainedmodels==0.7.4 efficientnet-pytorch==0.6.3 timm==0.4.12
python -m ipykernel install --user --name tint-papers --display-name "Python (tint-papers)"
cd C:\Users\aaa\Documents\GitHub\tint-theory
$env:PYTHONIOENCODING="utf-8"
papermill notebooks\paper_codes.ipynb notebooks\paper_codes.ipynb --log-output --progress-bar -k tint-papers 2>&1 | Tee-Object notebooks\run.log
```
노트북이 clone·가중치 다운로드·패치를 모두 한다(이미 있으면 건너뜀). 저장소·가중치 위치는 환경변수 `TINT_PAPERS_DIR` 로 바꿀 수 있다.

### Colab(GPU 런타임)
1. `notebooks/paper_codes.ipynb` 를 Colab 에 업로드하고 런타임 유형을 GPU 로 바꾼다.
2. '모두 실행'. 첫 셀이 Colab 을 감지해 `/content/tint-theory-papers` 에 clone·다운로드하고, 결과는 `/content/tint-theory/notebooks/results/` 에 저장한다.
3. 커널 `tint-papers` 를 찾을 수 없다는 안내가 나오면 Python 3 을 고른다.
