// Figma 10-0 피부 진단 시작(564:56167) · 10-1 유수분 · 10-2 민감도 · 10-2b 색소 · 10-2c 주름(564:56235 · 56289 · 57878 · 57932).
// 마지막 질문(10-2c)에서 저장 동의를 받고 POST /diagnoses(type=skin, method=self)로 보낸다. 판정은 서버가 한다.
// 보조 갈래 #/skin/photo(Figma 프레임 없음, 기존 컴포넌트 재사용): 사진 → 기기 안 엔진 브리지 /ondevice/skin(파인튜닝 ResNet18)
// → 4축 확률만 POST /diagnoses(type=skin, method=model). 사진은 API 서버로 보내지 않고 응답 후 참조를 버린다.
// 순서: 만 14세 확인(셀카와 같은 00-8a 시트) → 저장 동의 → 카메라 촬영(셀카 촬영 틀 재사용) 또는 갤러리 선택.
import { useRef, useState } from "react";
import { tx } from "../lib/i18n";
import captureIcon from "../assets/figma/selfie-capture.svg";
import selfieFace from "../assets/figma/selfie-face.svg";
import faceGuideDashed from "../assets/figma/selfie-face-guide-dashed.png";
import faceGuide from "../assets/figma/selfie-face-guide.svg";
import galleryThumb from "../assets/figma/selfie-gallery.jpg";
import auraLilac from "../assets/figma/skin-aura-lilac.svg";
import auraPink from "../assets/figma/skin-aura-pink.svg";
import radioOn from "../assets/figma/skin-radio-on.svg";
import { api } from "../api/client";
import { analyzeSkinPhoto, SelfieError } from "../api/ondevice";
import { NavBar } from "../components/NavBar";
import { SEASON_ORDER } from "../data/seasons";
import { FREQUENCIES, SKIN_AXES, SKIN_LETTERS, SKIN_STEPS, stepKeys, type SkinAnswers, type SkinKey } from "../data/skin";
import { navigate } from "../lib/router";
import { clearSkinAnswers, useLastSkin, useSkinAnswers } from "../lib/store";
import { Analyzing } from "./Analyzing";
import { AgeCheckSheet, CameraShell, captureFrame, Sheet, toJpeg, useCameraStream } from "./Selfie";
import { MIN_ANALYZING_MS } from "./SelfQuestion";

/** 10-0 축 카드의 글자 알약 색(Figma 그대로, 축마다 고정 예시) */
const PAIR_TONES: [string, string][] = [
  ["ink", "ink"],
  ["berry", "ink"],
  ["berry", "line"],
  ["ink", "berry"],
];

const analyzingSteps = () => [tx("답변 4단계 정리하기", "Organizing 4 steps of answers"), tx("유수분·민감도 점수 계산하기", "Scoring oil and sensitivity"), tx("색소·주름 점수 계산하기", "Scoring pigment and wrinkles"), tx("바우만 16타입과 비교하기", "Comparing with 16 Baumann types")];
const photoAnalyzingSteps = () => [tx("얼굴 영역 찾기", "Finding the face area"), tx("유수분·민감도 확률 추정하기", "Estimating oil and sensitivity odds"), tx("색소·주름 확률 추정하기", "Estimating pigment and wrinkle odds"), tx("바우만 16타입과 비교하기", "Comparing with 16 Baumann types")];

/** 분석 중 로더: 4축 글자 타일이 계절 로더와 같은 순서로 켜진다. */
function SkinLoaderTiles() {
  return (
    <>
      {SKIN_AXES.map((axis, i) => (
        <span key={axis.no} className={`skin-loader-tile loader-unit loader-unit--${SEASON_ORDER[i]}`}>
          {axis.pair.join("")}
        </span>
      ))}
    </>
  );
}

export function SkinStart() {
  return (
    <div className="screen skin-start">
      <img src={auraLilac} alt="" className="skin-aura" />
      <img src={auraPink} alt="" className="skin-aura" />
      <NavBar title={tx("피부 타입 진단", "Skin Type")} close onBack={() => navigate("/diagnosis")} />
      <div className="body stack-24 skin-start__body">
        <div className="stack-12">
          <p className="t-eyebrow c-sub">SKIN TYPE · BAUMANN 16</p>
          <h2 className="t-title-l">
            {tx("내 피부를 4가지 기준으로", "Let's find your skin type")}
            <br />
            {tx("정확하게 알아볼게요", "with 4 criteria")}
          </h2>
          <p className="t-body c-sub">{tx("피부과 전문의 바우만 박사의 분류법으로, 4개 축의 조합에 따라 16가지 타입 중 하나로 알려드려요.", "Using dermatologist Dr. Baumann's classification, we match you to one of 16 types based on 4 axes.")}</p>
        </div>
        <div className="skin-axes">
          {SKIN_AXES.map((axis, i) => (
            <div key={axis.no} className="skin-axis">
              <div className="row" style={{ gap: 8 }}>
                <span className="skin-num">{axis.no}</span>
                <span className="t-subhead nowrap">{axis.name}</span>
              </div>
              <div className="skin-pair">
                {axis.pair.map((letter, j) => (
                  <span key={letter} className={`skin-pair__side skin-pair__side--${PAIR_TONES[i][j]}`}>
                    {SKIN_LETTERS[letter].label}
                  </span>
                ))}
              </div>
              <p className="t-micro c-sub nowrap">{axis.desc}</p>
            </div>
          ))}
        </div>
        <div className="skin-meta">
          {[
            [tx("4단계", "4 steps"), tx("질문", "Questions")],
            [tx("약 2분", "~2 min"), tx("소요", "Duration")],
            [tx("16타입", "16 types"), tx("결과", "Result")],
          ].map(([value, label]) => (
            <div key={label} className="skin-meta__kv">
              <span className="t-subhead nowrap">{value}</span>
              <span className="t-micro c-sub">{label}</span>
            </div>
          ))}
        </div>
        <div className="stack-12">
          <button type="button" className="btn-primary" onClick={() => navigate("/skin/q/1")}>
            {tx("피부 진단 시작하기", "Start skin quiz")}
          </button>
          <button type="button" className="btn-secondary glass" onClick={() => navigate("/skin/photo")}>
            {tx("사진으로 진단(ResNet18 · 참고)", "Diagnose by photo (ResNet18 · reference)")}
          </button>
        </div>
      </div>
    </div>
  );
}

export function SkinQuestion({ index }: { index: number }) {
  const step = SKIN_STEPS[index];
  const total = SKIN_STEPS.length;
  const isLast = index === total - 1;
  const [answers, setAnswers] = useSkinAnswers();
  const [, setLastSkin] = useLastSkin();
  const [consent, setConsent] = useState(false);
  const [phase, setPhase] = useState<"ask" | "analyzing">("ask");
  const [error, setError] = useState<string | null>(null);
  const answered = stepKeys(step).every((key) => answers[key]);

  const back = () => navigate(index === 0 ? "/skin" : `/skin/q/${index}`);
  const choose = (key: SkinKey, value: string) => setAnswers({ ...answers, [key]: value } as Partial<SkinAnswers>);

  const submit = async () => {
    const complete = SKIN_STEPS.every((s) => stepKeys(s).every((key) => answers[key]));
    if (!complete) {
      setError(tx("앞 질문에 답하지 않은 항목이 있어요.", "Some earlier questions are unanswered."));
      return;
    }
    setError(null);
    setPhase("analyzing");
    const started = Date.now();
    try {
      const response = await api.submitSkinDiagnosis(answers as SkinAnswers, consent);
      const wait = MIN_ANALYZING_MS - (Date.now() - started);
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      setLastSkin({ answers: answers as SkinAnswers, response });
      clearSkinAnswers();
      navigate("/skin/result");
    } catch (e) {
      setPhase("ask");
      setError((e as Error).message);
    }
  };

  if (phase === "analyzing") {
    return (
      <Analyzing
        title={tx("내 피부 타입을 분석하고 있어요", "Analyzing your skin type")}
        badge={tx("답변을 바우만 4축으로 정리하는 중", "Sorting answers into Baumann's 4 axes")}
        steps={analyzingSteps()}
        note={tx("질문 답만 보내요 · 사진은 쓰지 않아요", "Only your answers are sent · no photos used")}
        loader={<SkinLoaderTiles />}
      />
    );
  }

  return (
    <div className="screen question-screen">
      <NavBar title={tx("피부 타입 진단", "Skin Type")} onBack={back} right={<span className="t-en-small-m c-muted nowrap">{index + 1}/{total}</span>} />
      <div className="body stack-24 grow" style={{ paddingBottom: 36 }}>
        <div className="skin-stepper" aria-hidden>
          {SKIN_STEPS.map((s, i) => (
            <div
              key={s.axis}
              className={`skin-stepper__step${i <= index ? " skin-stepper__step--done" : ""}${i === index ? " skin-stepper__step--on" : ""}`}
            >
              <span className="skin-stepper__bar" />
              <span className="skin-stepper__label">{s.axis}</span>
            </div>
          ))}
        </div>
        <div className="stack-12">
          <p className="t-micro-b c-sub">{step.eyebrow}</p>
          <h2 className="t-title-l">
            {step.title[0]}
            <br />
            {step.title[1]}
          </h2>
          <p className="t-body c-sub">{step.hint}</p>
        </div>
        {step.kind === "choice" ? (
          <div className="stack-12" role="radiogroup" aria-label={step.axis}>
            {step.options.map((option) => {
              const on = answers[step.key] === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={`skin-option${on ? " skin-option--on" : ""}`}
                  onClick={() => choose(step.key, option.value)}
                >
                  <span className="grow stack-4">
                    <span className="t-subhead nowrap">{option.title}</span>
                    <span className="t-caption c-sub">{option.desc}</span>
                  </span>
                  {on ? <img src={radioOn} alt="" width={24} height={24} /> : <span className="skin-radio" aria-hidden />}
                </button>
              );
            })}
          </div>
        ) : (
          step.statements.map((statement) => (
            <div key={statement.key} className="skin-statement" role="radiogroup" aria-label={statement.text}>
              <p className="skin-statement__text">{statement.text}</p>
              <div className="skin-scale">
                {FREQUENCIES.map((freq) => {
                  const on = answers[statement.key] === freq.value;
                  return (
                    <button
                      key={freq.value}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      className={`skin-scale__opt${on ? " skin-scale__opt--on" : ""}`}
                      onClick={() => choose(statement.key, freq.value)}
                    >
                      {freq.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
        <div className="grow" />
        {isLast && (
          <label className="consent">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span className="consent__box" aria-hidden />
            <span className="t-caption c-sub">{tx("진단 결과를 내 Beauty ID에 저장하는 데 동의해요 (언제든 삭제할 수 있어요)", "I agree to save my result to my Beauty ID (you can delete it anytime)")}</span>
          </label>
        )}
        {error && <p className="error-box">{error}</p>}
        <div className="row" style={{ gap: 12 }}>
          <button type="button" className="btn-secondary glass" style={{ width: 110 }} onClick={back}>
            {tx("이전", "Back")}
          </button>
          <button
            type="button"
            className="btn-primary grow"
            disabled={!answered || (isLast && !consent)}
            onClick={() => (isLast ? submit() : navigate(`/skin/q/${index + 2}`))}
          >
            {tx("다음", "Next")}
          </button>
        </div>
      </div>
    </div>
  );
}

const PHOTO_ERRORS: Record<SelfieError["code"], () => string> = {
  face_not_found: () => tx("사진에서 얼굴을 잘 찾지 못했어요. 정면에서 밝게 찍은 사진으로 다시 골라 주세요.", "We couldn't find a face in the photo. Please pick a bright, front-facing photo."),
  engine_unavailable: () => tx("지금은 사진을 분석할 수 없어요(기기 안 분석 엔진 연결 안 됨). 질문으로 진단해도 결과를 받을 수 있어요.", "Photo analysis isn't available right now (on-device engine not connected). You can still get a result by answering the questions."),
};

/** 사진 갈래: 질문형의 보조 선택지. 결과는 파인튜닝 ResNet18의 추정 타입이며 피부 측정값이 아니다. */
export function SkinPhoto() {
  const [, setLastSkin] = useLastSkin();
  const [consent, setConsent] = useState(false);
  const [phase, setPhase] = useState<"age" | "minor" | "pick" | "camera" | "denied" | "analyzing">("age");
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { videoRef, stopCamera } = useCameraStream(phase === "camera", facing, () => setPhase("denied"));

  const openGallery = () => fileRef.current?.click();
  const fileInput = (
    <input ref={fileRef} type="file" accept="image/jpeg,image/png" hidden onChange={(e) => pickFile(e.target.files?.[0])} />
  );

  const busyRef = useRef(false); // 촬영 연타·갤러리 겹침으로 진단이 두 번 저장되지 않게 막는다
  /** 카메라 캡처든 갤러리 사진이든 같은 경로로 분석한다. photo가 null이면 읽지 못한 사진이다. */
  const analyze = async (photo: Blob | null) => {
    if (busyRef.current) return;
    busyRef.current = true;
    stopCamera();
    setError(null);
    setPhase("analyzing");
    const started = Date.now();
    try {
      if (!photo) throw new SelfieError("face_not_found"); // 읽을 수 없는 사진은 Selfie와 같이 재선택 안내
      const estimate = await analyzeSkinPhoto(photo);
      const response = await api.submitSkinModelDiagnosis(estimate, consent);
      const wait = MIN_ANALYZING_MS - (Date.now() - started);
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      setLastSkin({ response });
      navigate("/skin/result");
    } catch (e) {
      busyRef.current = false; // 실패하면 다시 찍거나 고를 수 있다
      setPhase("pick");
      setError(e instanceof SelfieError ? PHOTO_ERRORS[e.code]() : (e as Error).message);
    }
    // photo는 이 함수가 끝나면 참조가 사라진다(저장·재사용하지 않음).
  };

  const pickFile = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    let photo: Blob | null = null;
    try {
      const bitmap = await createImageBitmap(file);
      photo = await toJpeg(bitmap, bitmap.width, bitmap.height);
      bitmap.close();
    } catch {
      photo = null;
    }
    await analyze(photo);
  };

  const shoot = async () => {
    if (!videoRef.current?.videoWidth) return;
    await analyze(await captureFrame(videoRef.current));
  };

  if (phase === "camera" || phase === "denied") {
    // 셀카 촬영 틀(CameraShell) 재사용. 카메라를 못 쓰면 갤러리 선택으로 이어 준다.
    const camera = phase === "camera";
    return (
      <CameraShell
        title={tx("사진으로 피부 진단", "Skin Type by Photo")}
        onClose={() => setPhase("pick")}
        viewfinder={
          <>
            {camera ? (
              <video ref={videoRef} className="selfie-video" autoPlay playsInline muted />
            ) : (
              <img src={selfieFace} alt="" width={200} height={260} className="selfie-face" />
            )}
            <img src={camera ? faceGuideDashed : faceGuide} alt="" width={240} height={310} className="selfie-guide" />
            <p className={`selfie-pill t-body-b${camera ? " c-white" : ""}`}>
              {camera ? tx("얼굴을 가이드 안에 · 정면으로", "Face inside the guide · look straight") : tx("카메라를 사용할 수 없어요", "Camera unavailable")}
            </p>
            {camera && (
              <div className="selfie-quality">
                <span className="t-caption-b">{tx("밝은 자연광", "Bright daylight")}</span>
                <span className="t-caption-b">{tx("정면", "Front-facing")}</span>
                <span className="t-caption-b c-ochre">{tx("맨얼굴이면 더 정확해요", "Bare face is more accurate")}</span>
              </div>
            )}
          </>
        }
        controls={
          <>
            <button type="button" className="selfie-gallery" aria-label={tx("갤러리에서 사진 고르기", "Choose from gallery")} disabled={!camera} onClick={openGallery}>
              <img src={galleryThumb} alt="" />
            </button>
            {fileInput}
            <button type="button" className="selfie-capture" aria-label={tx("촬영", "Capture")} disabled={!camera} onClick={shoot}>
              <img src={captureIcon} alt="" width={84} height={84} />
            </button>
            <button
              type="button"
              className="selfie-flip t-micro-b"
              aria-label={tx("카메라 전환", "Flip camera")}
              disabled={!camera}
              onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))}
            >
              {tx("전환", "Flip")}
            </button>
          </>
        }
        sheet={
          camera ? undefined : (
            <Sheet
              title={tx("카메라를 쓸 수 없어요", "Camera unavailable")}
              body={[tx("카메라 권한이 없거나 연결된 카메라가 없어요.", "Camera permission is off or no camera is connected."), tx("갤러리에서 얼굴 사진을 골라도 똑같이 분석해요.", "You can pick a face photo from your gallery and we analyze it the same way.")]}
              perks={[tx("갤러리 사진", "Gallery photo"), tx("기기 안에서만 분석", "Analyzed on-device only"), tx("분석 후 바로 삭제", "Deleted right after")]}
              primary={{ label: tx("갤러리에서 사진 고르기", "Choose from gallery"), onClick: openGallery }}
              secondary={{ label: tx("질문으로 진단하기", "Take the quiz instead"), onClick: () => navigate("/skin/q/1") }}
              note={tx("사진은 기기 안 분석에만 쓰고 저장하지 않아요.", "Photos are used for on-device analysis only and never saved.")}
            />
          )
        }
      />
    );
  }

  if (phase === "age" || phase === "minor") {
    // 셀카와 같은 어두운 배경 위 시트(흰 글씨가 이 배경을 전제로 한다)
    return (
      <div className="screen selfie">
        <header className="selfie-nav">
          <button type="button" aria-label={tx("닫기", "Close")} className="t-title-m c-white" onClick={() => navigate("/skin")}>
            ✕
          </button>
          <h1 className="t-title-s c-white">{tx("사진으로 피부 진단", "Skin Type by Photo")}</h1>
          <span />
        </header>
        <div className="selfie-dim" />
        <AgeCheckSheet
          minor={phase === "minor"}
          onAdult={() => setPhase("pick")}
          onMinor={() => setPhase("minor")}
          exit={{ label: tx("질문으로 진단하기", "Take the quiz instead"), onClick: () => navigate("/skin/q/1") }}
        />
      </div>
    );
  }

  if (phase === "analyzing") {
    return (
      <Analyzing
        title={tx("내 피부 타입을 분석하고 있어요", "Analyzing your skin type")}
        badge={tx("ResNet18이 4개 축 확률을 계산하는 중", "ResNet18 is estimating odds for 4 axes")}
        steps={photoAnalyzingSteps()}
        note={tx("사진은 기기 안에서만 분석하고 바로 지워요 · 서버에는 숫자만 보내요", "Photos are analyzed on-device and deleted right away · only numbers go to the server")}
        loader={<SkinLoaderTiles />}
      />
    );
  }

  return (
    <div className="screen question-screen">
      <NavBar title={tx("사진으로 피부 진단", "Skin Type by Photo")} onBack={() => navigate("/skin")} />
      <div className="body stack-24 grow" style={{ paddingBottom: 36 }}>
        <div className="stack-12">
          <p className="t-eyebrow c-sub">{tx("PHOTO · RESNET18 · 참고", "PHOTO · RESNET18 · REFERENCE")}</p>
          <h2 className="t-title-l">
            {tx("얼굴 사진 한 장으로", "Estimate your skin type")}
            <br />
            {tx("피부 타입을 추정해요", "from one face photo")}
          </h2>
          <p className="t-body c-sub">
            {tx("한국인 얼굴 사진으로 파인튜닝한 ResNet18이 4개 축의 확률을 추정해요. 피부를 측정한 값이 아니라 참고값이에요. 질문으로 진단하는 쪽이 기본이에요.", "A ResNet18 fine-tuned on Korean face photos estimates odds for the 4 axes. This is a reference estimate, not a skin measurement. The quiz is the main method.")}
          </p>
        </div>
        <ul className="skin-lines t-body c-sub">
          <li>{tx("정면 · 맨얼굴 · 밝은 자연광 사진이 좋아요", "Front-facing, bare-faced photos in bright daylight work best")}</li>
          <li>{tx("사진은 기기 안 엔진에서만 분석하고 바로 지워요", "Photos are analyzed by the on-device engine only and deleted right away")}</li>
          <li>{tx("서버에는 4개 축 확률(숫자)만 보내요", "Only the 4 axis odds (numbers) are sent to the server")}</li>
        </ul>
        <div className="grow" />
        <label className="consent">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span className="consent__box" aria-hidden />
          <span className="t-caption c-sub">{tx("진단 결과를 내 Beauty ID에 저장하는 데 동의해요 (언제든 삭제할 수 있어요)", "I agree to save my result to my Beauty ID (you can delete it anytime)")}</span>
        </label>
        {error && <p className="error-box">{error}</p>}
        {fileInput}
        <div className="stack-12">
          <button type="button" className="btn-primary" disabled={!consent} onClick={() => setPhase("camera")}>
            {tx("카메라로 찍기", "Take a photo")}
          </button>
          <button type="button" className="btn-secondary glass" disabled={!consent} onClick={openGallery}>
            {tx("갤러리에서 고르기", "Choose from gallery")}
          </button>
          <button type="button" className="t-body c-sub" style={{ alignSelf: "center", padding: 8 }} onClick={() => navigate("/skin/q/1")}>
            {tx("질문으로 진단하기", "Take the quiz instead")}
          </button>
        </div>
      </div>
    </div>
  );
}
