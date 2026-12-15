// Figma ② 진단 · 1 퍼스널컬러 셀카 갈래(729:19735): 00-8a 나이 확인 · 00-8 촬영 · 00-9 분석 · 00-9r 셀카 참고 결과 ·
// 00-9e 분석 실패 · 00-8p 카메라 권한 거부 (+ 00-9n 네트워크 오류는 RecommendRetry).
// 셀카는 선택 보조 지표다. 최종 톤은 질문 진단 결과이고, 여기서는 웜/쿨 참고값만 기기 안에 저장한다(서버 전송 없음).
// 사진은 캡처 → 브리지 요청 → 응답 후 참조를 버린다(저장하지 않음). 화면 위 수치 문구는 모델 추정 결과로만 만든다.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { analyzeSelfie, SelfieError, type CalibrationDevice, type SelfieReference } from "../api/ondevice";
import faceGuideDashed from "../assets/figma/selfie-face-guide-dashed.png";
import faceGuide from "../assets/figma/selfie-face-guide.svg";
import face from "../assets/figma/selfie-face.svg";
import gallery from "../assets/figma/selfie-gallery.jpg";
import capture from "../assets/figma/selfie-capture.svg";
import dot from "../assets/figma/selfie-dot.svg";
import sheetCoral from "../assets/figma/selfie-sheet-coral.svg";
import sheetRose from "../assets/figma/selfie-sheet-rose.svg";
import iconCamera from "../assets/figma/icon-camera.svg";
import { SEASONS, seasonOf } from "../data/seasons";
import { navigate } from "../lib/router";
import { useLastDiagnosis, useSelfieReference } from "../lib/store";
import { useAddRecommendations } from "./Result";

/** 기준 기기. 셀카는 폰 카메라 기준값으로 비교한다(Figma 00-9r "기준 · 폰 카메라"). PC 웹캠 확인 때도 같은 값을 보낸다. */
const SELFIE_DEVICE: CalibrationDevice = "phone";
/** 캡처 JPEG의 긴 변 상한. 브리지 크기 제한(8MB) 아래로 유지하고, 모델은 얼굴 영역을 다시 잘라 쓴다. */
const MAX_EDGE = 1280;

type Phase = "age" | "minor" | "camera" | "denied" | "analyzing" | "result" | "failed";

export const DEVICE_LABEL: Record<CalibrationDevice, string> = {
  phone: "폰 카메라",
  camera: "카메라",
  pad: "태블릿",
  all: "전체 기기",
};
export const CONFIDENCE_LABEL: Record<SelfieReference["confidence_level"], string> = {
  high: "높음",
  medium: "보통",
  low: "낮음",
};
export const UNDERTONE_SIDE: Record<SelfieReference["undertone"], string> = { warm: "웜", cool: "쿨", neutral: "중립" };
const LIGHTNESS_LABEL: Record<SelfieReference["lightness"], string> = {
  brighter: "평균보다 밝음",
  average: "평균 정도",
  deeper: "평균보다 어두움",
};

/** 캔버스에 그려 JPEG로 만든다(긴 변 MAX_EDGE). 원본 프레임·파일은 보관하지 않는다. */
export async function toJpeg(source: CanvasImageSource, width: number, height: number): Promise<Blob> {
  const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext("2d")?.drawImage(source, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  canvas.width = canvas.height = 0; // 캔버스 픽셀도 바로 비운다
  if (!blob) throw new Error("capture_failed");
  return blob;
}

/** 카메라 스트림. active일 때 켜고 꺼지면 트랙을 멈춘다. 권한 거부·카메라 없음이면 onDenied.
 * 셀카(#/selfie)와 사진 피부 진단(#/skin/photo)이 같이 쓴다. 프레임은 캡처할 때만 읽고 보관하지 않는다. */
export function useCameraStream(active: boolean, facing: "user" | "environment", onDenied: () => void) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const deniedRef = useRef(onDenied);
  useEffect(() => {
    deniedRef.current = onDenied;
  });

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    if (!navigator.mediaDevices?.getUserMedia) {
      deniedRef.current();
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 } }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
      })
      .catch(() => {
        // NotAllowedError(권한 거부)·NotFoundError(카메라 없음) 등 → 00-8p
        if (!cancelled) deniedRef.current();
      });
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [active, facing]);

  return { videoRef, stopCamera };
}

/** 지금 비디오 프레임을 JPEG로 캡처한다. 영상이 아직 준비되지 않았으면 null. */
export async function captureFrame(video: HTMLVideoElement | null): Promise<Blob | null> {
  if (!video || !video.videoWidth) return null;
  try {
    return await toJpeg(video, video.videoWidth, video.videoHeight);
  } catch {
    return null;
  }
}

export function Selfie() {
  const [last] = useLastDiagnosis();
  const [, setSaved] = useSelfieReference();
  const [phase, setPhase] = useState<Phase>("age");
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [reference, setReference] = useState<SelfieReference | null>(null);
  const [failure, setFailure] = useState<SelfieError["code"]>("face_not_found");
  const fileRef = useRef<HTMLInputElement>(null);
  const { videoRef, stopCamera } = useCameraStream(phase === "camera", facing, () => setPhase("denied"));

  useEffect(() => {
    if (!last) navigate("/result"); // 질문 진단 결과가 있어야 비교할 수 있다
  }, [last]);
  if (!last) return null;
  const questionUndertone = last.response.result.undertone;
  const seasonName = SEASONS[seasonOf(last.response.result.tone_id)].name;
  const close = () => navigate("/result");

  const analyze = async (photo: Blob | null) => {
    stopCamera();
    setReference(null);
    setSaved(null);
    setPhase("analyzing");
    try {
      if (!photo) throw new SelfieError("face_not_found");
      setReference(await analyzeSelfie(photo, SELFIE_DEVICE, questionUndertone));
      setPhase("result");
    } catch (e) {
      setFailure(e instanceof SelfieError ? e.code : "engine_unavailable");
      setPhase("failed");
    }
    // photo는 이 함수가 끝나면 참조가 사라진다(저장·재사용하지 않음).
  };

  const shoot = async () => {
    if (!videoRef.current?.videoWidth) return;
    await analyze(await captureFrame(videoRef.current));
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

  const saveAndClose = () => {
    if (reference) setSaved({ diagnosisId: last.response.id, reference });
    navigate("/result");
  };

  const camera = phase === "camera";
  return (
    <CameraShell
      onClose={close}
      viewfinder={
        <>
          {camera ? (
            <video ref={videoRef} className="selfie-video" autoPlay playsInline muted />
          ) : (
            <img src={face} alt="" width={200} height={260} className="selfie-face" />
          )}
          <img
            src={camera ? faceGuideDashed : faceGuide}
            alt=""
            width={240}
            height={310}
            className="selfie-guide"
          />
          <ViewfinderOverlay phase={phase} reference={reference} failure={failure} />
        </>
      }
      controls={
        <>
          <button
            type="button"
            className="selfie-gallery"
            aria-label="사진 선택"
            disabled={!camera}
            onClick={() => fileRef.current?.click()}
          >
            <img src={gallery} alt="" />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png"
            hidden
            onChange={(e) => pickFile(e.target.files?.[0])}
          />
          <button type="button" className="selfie-capture" aria-label="촬영" disabled={!camera} onClick={shoot}>
            <img src={capture} alt="" width={84} height={84} />
          </button>
          <button
            type="button"
            className="selfie-flip t-micro-b"
            aria-label="카메라 전환"
            disabled={!camera}
            onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))}
          >
            전환
          </button>
        </>
      }
      sheet={
        phase === "age" || phase === "minor" ? (
          <AgeCheckSheet
            minor={phase === "minor"}
            onAdult={() => setPhase("camera")}
            onMinor={() => setPhase("minor")}
            exit={{ label: "질문 결과 보기", onClick: close }}
          />
        ) : phase === "denied" ? (
          <Sheet
            title="카메라를 쓸 수 없어요"
            body={["카메라 분석은 아직 진행되지 않았어요. 사진을 선택해 분석하거나 권한을 설정한 뒤 다시 열어 주세요.", "질문으로 받은 결과는 사진 분석 결과와 별개예요."]}
            perks={["사진 선택", "기기 내 분석", "질문 결과 유지"]}
            primary={{ label: "사진 업로드로 분석하기", onClick: () => fileRef.current?.click() }}
            secondary={{ label: "질문 진단 결과만 보기", onClick: close }}
            note="사진은 기기 내 분석에만 사용하고 저장하지 않아요."
          />
        ) : phase === "failed" ? (
          failure === "face_not_found" ? (
            <Sheet
              title={["얼굴을 잘 찾지 못했어요", "한 번만 다시 찍어볼까요?"]}
              body={["조명이 어둡거나 얼굴이 가이드 밖에 있었어요.", "창가 자연광에서 정면으로 찍으면 정확해져요."]}
              perks={["창가 자연광", "정면 · 맨얼굴", "안경 벗기"]}
              primary={{ label: "다시 찍기", onClick: () => setPhase("camera") }}
              secondary={{ label: "질문으로만 진단하기", onClick: close }}
              note="질문으로만 진단해도 결과를 받을 수 있어요. 사진은 분석 후 바로 지워요."
            />
          ) : (
            <Sheet
              title={["지금은 셀카를 분석할 수 없어요", "질문 결과는 그대로 쓸 수 있어요"]}
              body={["기기 안 분석 엔진을 불러오지 못했어요.", "사진은 분석하지 못한 채 바로 지웠어요."]}
              perks={["기기 안에서만 분석", "서버 전송 없음", "분석 후 바로 삭제"]}
              primary={{ label: "다시 찍기", onClick: () => setPhase("camera") }}
              secondary={{ label: "질문으로만 진단하기", onClick: close }}
              note="질문으로만 진단해도 결과를 받을 수 있어요. 사진은 분석 후 바로 지워요."
            />
          )
        ) : phase === "result" && reference ? (
          <Sheet
            title={resultTitle(reference, seasonName)}
            body={[
              `한국인 858명 얼굴 사진으로 학습한 모델이 ${DEVICE_LABEL[reference.device]} 기준으로 비교했어요. 같은 사람도 기기·조명이 바뀌면 10명 중 2~4명은 웜/쿨이 달라져요.`,
            ]}
            perks={[
              `확신도 · ${CONFIDENCE_LABEL[reference.confidence_level]}`,
              `기준 · ${DEVICE_LABEL[reference.device]}`,
              "계절은 질문 결과로",
            ]}
            primary={{ label: "결과에 참고로 함께 보기", onClick: saveAndClose }}
            secondary={{ label: "같은 조명에서 다시 찍기", onClick: () => setPhase("camera") }}
            note="셀카는 참고용 보조 지표예요. 최종 톤은 질문 답변 4개로 정해요."
          />
        ) : null
      }
    />
  );
}

function resultTitle(reference: SelfieReference, seasonName: string): string[] {
  const first =
    reference.undertone === "neutral"
      ? "셀카로는 웜/쿨이 뚜렷하지 않아요"
      : `셀카로 보면 ${UNDERTONE_SIDE[reference.undertone]} 쪽이에요`;
  const second =
    reference.direction === "same"
      ? `질문 결과(${seasonName})와 같은 방향이에요`
      : reference.direction === "different"
        ? `질문 결과(${seasonName})와 다른 방향이에요`
        : `질문 결과(${seasonName})를 기준으로 보세요`;
  return [first, second];
}

/** 뷰파인더 위 안내. 분석 중에는 결과 수치가 아직 없으므로 수치 라벨을 띄우지 않는다. */
function ViewfinderOverlay({
  phase,
  reference,
  failure,
}: {
  phase: Phase;
  reference: SelfieReference | null;
  failure: SelfieError["code"];
}) {
  const guide: Record<Phase, string> = {
    age: "촬영 전 확인",
    minor: "촬영 전 확인",
    camera: "흰 종이를 얼굴 옆에 · 창가 자연광",
    denied: "카메라를 사용할 수 없어요",
    analyzing: "분석 중 · 움직이지 마세요",
    result: "분석 완료 · 사진은 지웠어요",
    failed: failure === "face_not_found" ? "얼굴을 찾지 못했어요" : "분석 엔진 연결 안 됨",
  };
  const progress: Partial<Record<Phase, string>> = {
    age: "촬영 대기 중",
    minor: "촬영 대기 중",
    denied: "카메라 연결 안 됨",
    analyzing: "피부 영역 분석 중",
    result: "100% · 피부 영역 분석 완료",
    failed: failure === "face_not_found" ? "분석 멈춤 · 얼굴 없음" : "분석 멈춤 · 엔진 없음",
  };
  const label = progress[phase];
  return (
    <>
      <p className={`selfie-pill t-body-b${phase === "camera" ? " c-white" : ""}`}>{guide[phase]}</p>
      {phase === "analyzing" && <span className="selfie-scan" />}
      {phase === "result" && reference && (
        <>
          <img src={dot} alt="" width={10} height={10} className="selfie-dot selfie-dot--top" />
          <span className="selfie-tag selfie-tag--top t-body-b">
            피부 밝기 · {LIGHTNESS_LABEL[reference.lightness]}
          </span>
          <span className="selfie-tag selfie-tag--mid t-micro-b">
            언더톤 · {UNDERTONE_SIDE[reference.undertone]} 쪽
          </span>
        </>
      )}
      {(phase === "analyzing" || phase === "result") && (
        <>
          <img src={dot} alt="" width={10} height={10} className="selfie-dot selfie-dot--bottom" />
          <span className="selfie-tag selfie-tag--bottom t-micro-b">사진은 저장하지 않아요</span>
        </>
      )}
      {phase === "camera" ? (
        <div className="selfie-quality">
          <span className="t-caption-b">창가 자연광</span>
          <span className="t-caption-b">정면</span>
          <span className="t-caption-b c-ochre">맨얼굴이면 더 정확해요</span>
        </div>
      ) : (
        label && (
          <div className="selfie-progress">
            <div className={`selfie-progress__track${phase === "analyzing" ? " is-running" : ""}`}>
              <div
                className="selfie-progress__fill"
                style={{ width: phase === "result" ? "100%" : phase === "analyzing" ? undefined : "72%" }}
              />
            </div>
            <p className={phase === "analyzing" || phase === "result" || phase === "failed" ? "t-body-b" : "t-caption-b"}>
              {label}
            </p>
          </div>
        )
      )}
    </>
  );
}

/** 셀카 갈래 공통 틀: 어두운 상단바 · 뷰파인더 · 촬영 컨트롤 · (선택) 바텀시트 */
export function CameraShell({
  onClose,
  viewfinder,
  controls,
  sheet,
  title = "피부톤 진단",
}: {
  onClose: () => void;
  viewfinder: ReactNode;
  controls: ReactNode;
  sheet?: ReactNode;
  title?: string;
}) {
  return (
    <div className="screen selfie">
      <header className="selfie-nav">
        <button type="button" aria-label="닫기" className="t-title-m c-white" onClick={onClose}>
          ✕
        </button>
        <h1 className="t-title-s c-white">{title}</h1>
        <span className="t-body c-white">플래시</span>
      </header>
      <div className="selfie-viewfinder">{viewfinder}</div>
      <div className="selfie-controls">
        <div className="selfie-modes" aria-hidden>
          <span className="selfie-mode selfie-mode--on t-body-b">피부</span>
          <span className="selfie-mode t-body c-white">퍼스널컬러</span>
          <span className="selfie-mode t-body c-white">호수</span>
        </div>
        <div className="selfie-buttons">{controls}</div>
      </div>
      {sheet && (
        <>
          <div className="selfie-dim" />
          {sheet}
        </>
      )}
    </div>
  );
}

/** Figma 00-8a 만 14세 확인과 미만 안내. 얼굴 사진을 쓰는 갈래(셀카 #/selfie · 사진 피부 진단 #/skin/photo)가 같이 쓴다.
 * 보호자 동의 절차는 아직 없으므로 미만이면 사진을 막고 exit(질문 쪽)으로 돌려보낸다. */
export function AgeCheckSheet({
  minor,
  onAdult,
  onMinor,
  exit,
}: {
  minor: boolean;
  onAdult: () => void;
  onMinor: () => void;
  exit: { label: string; onClick: () => void };
}) {
  const body = ["만 14세 미만은 보호자 동의 후에 셀카를 쓸 수 있어요.", "질문 진단 결과는 동의 없이도 볼 수 있어요."];
  const perks = ["기기 안에서만 분석", "서버 전송 없음", "분석 후 바로 삭제"];
  const note = "나이는 셀카 사용 여부 확인에만 쓰고 저장하지 않아요.";
  return minor ? (
    <Sheet title="보호자 동의 후에 셀카를 쓸 수 있어요" body={body} perks={perks} primary={exit} note={note} />
  ) : (
    <Sheet
      title="만 14세 이상인가요?"
      body={body}
      perks={perks}
      primary={{ label: "네, 만 14세 이상이에요", onClick: onAdult }}
      secondary={{ label: "만 14세 미만이에요 · 보호자 동의", onClick: onMinor }}
      note={note}
    />
  );
}

export function Sheet({
  title,
  body,
  perks,
  primary,
  secondary,
  note,
}: {
  title: string | string[];
  body: string[];
  perks: string[];
  primary: { label: string; onClick: () => void; disabled?: boolean };
  secondary?: { label: string; onClick: () => void };
  note: string;
}) {
  const titles = Array.isArray(title) ? title : [title];
  return (
    <section className="selfie-sheet" role="dialog" aria-label={titles.join(" ")}>
      <span className="selfie-sheet__handle" />
      <div className="selfie-sheet__art">
        <img src={sheetCoral} alt="" width={56} height={56} />
        <span className="selfie-sheet__bubble">
          <img src={iconCamera} alt="" width={28} height={28} />
        </span>
        <img src={sheetRose} alt="" width={56} height={56} />
      </div>
      <div className="selfie-sheet__text">
        <h2 className="t-title-m c-ink">
          {titles.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </h2>
        <p className="t-body c-white">
          {body.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </p>
      </div>
      <div className="selfie-sheet__perks">
        {perks.map((perk) => (
          <span key={perk} className="t-caption-m c-sub">
            {perk}
          </span>
        ))}
      </div>
      <div className="stack-12" style={{ width: "100%" }}>
        <button type="button" className="btn-primary" disabled={primary.disabled} onClick={primary.onClick}>
          {primary.label}
        </button>
        {secondary && (
          <button type="button" className="btn-secondary" onClick={secondary.onClick}>
            {secondary.label}
          </button>
        )}
      </div>
      <p className="selfie-sheet__note">{note}</p>
    </section>
  );
}

/** Figma 00-9n 네트워크 오류 · 결과 먼저 보기(729:20097). 결과 화면에서 추천 립을 불러오다 연결이 끊기면 온다. */
export function RecommendRetry() {
  const { busy, run } = useAddRecommendations();
  const [failed, setFailed] = useState(false);
  const retry = async () => {
    setFailed(false);
    const outcome = await run();
    if (outcome !== "ok") setFailed(true);
  };
  return (
    <CameraShell
      onClose={() => navigate("/result")}
      viewfinder={
        <>
          <img src={face} alt="" width={200} height={260} className="selfie-face" />
          <img src={faceGuide} alt="" width={240} height={310} className="selfie-guide" />
          <p className="selfie-pill t-body-b">연결이 불안정해요</p>
          <div className="selfie-progress">
            <div className="selfie-progress__track">
              <div className="selfie-progress__fill" style={{ width: "72%" }} />
            </div>
            <p className="t-caption-b">{busy ? "다시 연결하는 중" : failed ? "아직 연결되지 않았어요" : "전송 대기"}</p>
          </div>
        </>
      }
      controls={
        <>
          <span className="selfie-gallery">
            <img src={gallery} alt="" />
          </span>
          <span className="selfie-capture">
            <img src={capture} alt="" width={84} height={84} />
          </span>
          <span className="selfie-flip t-micro-b">전환</span>
        </>
      }
      sheet={
        <Sheet
          title="추천 립을 불러오지 못했어요"
          body={["진단 결과는 이 기기에 저장해 뒀어요.", "연결되면 내 톤에 맞는 립을 다시 불러올게요."]}
          perks={["결과 보관됨", "Wi-Fi 확인", "다시 시도"]}
          primary={{ label: busy ? "불러오는 중…" : "다시 시도", onClick: retry, disabled: busy }}
          secondary={{ label: "결과만 먼저 보기", onClick: () => navigate("/result") }}
          note="이 화면에서는 사진을 쓰지 않아요. 다시 시도할 때는 내 톤 정보로만 추천을 불러와요."
        />
      }
    />
  );
}
