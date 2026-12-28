import { AttendancePunch, BiometricFaceProfile, GeofenceStatus, GeofenceZone } from '../types/erp';

export const OFFLINE_PUNCH_QUEUE_KEY = 'classturn_offline_punch_queue_v1';

export const DEFAULT_GEOFENCE_ZONES: GeofenceZone[] = [
  {
    id: 'zone_main_campus',
    name: 'Main Campus Gate',
    latitude: 17.385,
    longitude: 78.4867,
    radiusMeters: 250,
    strictEnforce: true,
    shiftStartTime: '09:00',
    graceMinutes: 15,
  },
];

export interface FaceCaptureAnalysis {
  signature: number[];
  faceDetected: boolean;
  brightnessScore: number; // 0..100
  roiPixels: Uint8ClampedArray;
  snapshotDataUrl: string;
  ear?: number;
  leftEar?: number;
  rightEar?: number;
  noseOffset?: { x: number; y: number };
  detectionScore?: number;
  box?: { x: number; y: number; width: number; height: number };
  landmarks?: Array<{ x: number; y: number }>;
  videoWidth?: number;
  videoHeight?: number;
  engine: 'neural-128d' | 'fallback-48d';
}

export interface LiveFaceOverlayResult {
  faceDetected: boolean;
  box?: { x: number; y: number; width: number; height: number };
  landmarks?: Array<{ x: number; y: number }>;
  videoWidth: number;
  videoHeight: number;
  ear: number;
  brightnessScore: number;
  detectionScore: number;
  qualityState: 'IDLE' | 'ADJUST' | 'READY';
  guidanceHint: string;
  signature?: number[];
  engine: 'neural-128d' | 'fallback-48d';
}

export interface EyeBlinkLivenessResult {
  passed: boolean;
  blinkDetected: boolean;
  minEar: number;
  maxEar: number;
  earDelta: number;
  landmarkPoseDelta?: number;
  bestFrame: FaceCaptureAnalysis | null;
  reason: string;
  engine: 'neural-128d' | 'fallback-48d';
}

export interface FaceMatchResult {
  profile: BiometricFaceProfile | null;
  confidencePct: number;
  matched: boolean;
}

export interface GeoCheckResult {
  status: GeofenceStatus;
  zoneName: string;
  distanceMeters?: number;
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
  error?: string;
}

type FaceApiModule = typeof import('@vladmandic/face-api');

let cachedFaceApi: FaceApiModule | null = null;
let modelsLoaded = false;
let modelLoadPromise: Promise<boolean> | null = null;

function getModelsBaseUrl(): string {
  const metaEnv =
    typeof import.meta !== 'undefined'
      ? (import.meta as unknown as { env?: { BASE_URL?: string } }).env
      : undefined;
  const rawBase = metaEnv?.BASE_URL || '/';
  const normalized = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  return `${normalized}models`;
}

/**
 * Lazily loads @vladmandic/face-api and the 3 tiny neural models from `${BASE_URL}models`.
 * Singleton promise prevents duplicate concurrent downloads. Returns false on failure
 * so the app can gracefully fall back to the 48-D ROI extractor.
 */
export async function ensureFaceApiModelsLoaded(
  onStatus?: (msg: string) => void
): Promise<boolean> {
  if (modelsLoaded && cachedFaceApi) {
    return true;
  }
  if (modelLoadPromise) {
    return modelLoadPromise;
  }

  modelLoadPromise = (async () => {
    try {
      onStatus?.('Loading neural face detection engine...');
      const faceapi = await import('@vladmandic/face-api');
      const modelUrl = getModelsBaseUrl();

      onStatus?.('Loading 128-D face recognition models (offline-ready)...');
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(modelUrl),
        faceapi.nets.faceLandmark68TinyNet.loadFromUri(modelUrl),
        faceapi.nets.faceRecognitionNet.loadFromUri(modelUrl),
      ]);

      cachedFaceApi = faceapi;
      modelsLoaded = true;
      return true;
    } catch (err) {
      console.warn('face-api neural models unavailable, falling back to 48-D ROI:', err);
      modelsLoaded = false;
      modelLoadPromise = null;
      return false;
    }
  })();

  return modelLoadPromise;
}

export function isNeuralFaceEngineReady(): boolean {
  return modelsLoaded && cachedFaceApi !== null;
}

function pointDistance(
  p1: { x: number; y: number },
  p2: { x: number; y: number }
): number {
  const dx = p1.x - p2.x;
  const dy = p1.y - p2.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Computes the Eye Aspect Ratio (EAR) for 6-point eye landmarks
 * (indices 36..41 for left eye, 42..47 for right eye):
 *   EAR = (dist(p2, p6) + dist(p3, p5)) / (2 * dist(p1, p4))
 */
export function computeEyeAspectRatio(
  eyePoints: Array<{ x: number; y: number }>
): number {
  if (!Array.isArray(eyePoints) || eyePoints.length < 6) {
    return 0;
  }
  const [p1, p2, p3, p4, p5, p6] = eyePoints;
  const verticalA = pointDistance(p2, p6);
  const verticalB = pointDistance(p3, p5);
  const horizontal = pointDistance(p1, p4);
  if (!Number.isFinite(horizontal) || horizontal <= 1e-6) {
    return 0;
  }
  const ear = (verticalA + verticalB) / (2 * horizontal);
  return Number.isFinite(ear) ? Math.round(ear * 10000) / 10000 : 0;
}

interface NativeFaceDetectorLike {
  detect: (source: CanvasImageSource) => Promise<Array<{ boundingBox: DOMRectReadOnly }>>;
}

function getNativeFaceDetector(): NativeFaceDetectorLike | null {
  try {
    const win = window as unknown as {
      FaceDetector?: new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => NativeFaceDetectorLike;
    };
    if (typeof win.FaceDetector === 'function') {
      return new win.FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
    }
  } catch {
    // Fallback to guided oval ROI
  }
  return null;
}

function sampleRoiAndThumbnail(
  video: HTMLVideoElement,
  cropX: number,
  cropY: number,
  cropW: number,
  cropH: number
): {
  pixels: Uint8ClampedArray;
  lum: Float32Array;
  meanLum: number;
  stdLum: number;
  skinRatio: number;
  snapshotDataUrl: string;
} | null {
  const workSize = 64;
  const canvas = document.createElement('canvas');
  canvas.width = workSize;
  canvas.height = workSize;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(video, cropX, cropY, Math.max(1, cropW), Math.max(1, cropH), 0, 0, workSize, workSize);
  const imgData = ctx.getImageData(0, 0, workSize, workSize);
  const pixels = imgData.data;

  const lum = new Float32Array(workSize * workSize);
  let lumSum = 0;
  let skinLikePixels = 0;
  let totalCenterPixels = 0;

  for (let y = 0; y < workSize; y++) {
    for (let x = 0; x < workSize; x++) {
      const idx = (y * workSize + x) * 4;
      const r = pixels[idx];
      const g = pixels[idx + 1];
      const b = pixels[idx + 2];
      const yVal = 0.299 * r + 0.587 * g + 0.114 * b;
      lum[y * workSize + x] = yVal;
      lumSum += yVal;

      const nx = (x - workSize / 2) / (workSize * 0.42);
      const ny = (y - workSize / 2) / (workSize * 0.48);
      if (nx * nx + ny * ny <= 1) {
        totalCenterPixels += 1;
        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
        if (yVal > 35 && cb >= 72 && cb <= 135 && cr >= 128 && cr <= 182) {
          skinLikePixels += 1;
        }
      }
    }
  }

  const meanLum = lumSum / (workSize * workSize);
  let varSum = 0;
  for (let i = 0; i < lum.length; i++) {
    const d = lum[i] - meanLum;
    varSum += d * d;
  }
  const stdLum = Math.sqrt(varSum / lum.length);
  const skinRatio = totalCenterPixels > 0 ? skinLikePixels / totalCenterPixels : 0;

  // Compact preview thumbnail for instant confirmation UI (never stored in Firestore)
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = 160;
  thumbCanvas.height = 160;
  const tCtx = thumbCanvas.getContext('2d');
  let snapshotDataUrl = '';
  if (tCtx) {
    tCtx.drawImage(video, cropX, cropY, Math.max(1, cropW), Math.max(1, cropH), 0, 0, 160, 160);
    snapshotDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.72);
  }

  return { pixels, lum, meanLum, stdLum, skinRatio, snapshotDataUrl };
}

/**
 * Analyzes a live video frame using @vladmandic/face-api (TinyFaceDetector +
 * 68-point tiny landmarks + 128-D neural face descriptor).
 * If neural models fail to load (e.g. WebGL disabled), falls back gracefully
 * to the compact 48-D illumination-normalized ROI extractor.
 * If neural models ARE loaded and no face is detected, returns faceDetected: false
 * with an empty signature (never fakes a match from an empty frame).
 */
export async function analyzeVideoFrameForFace(
  video: HTMLVideoElement
): Promise<FaceCaptureAnalysis | null> {
  if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return null;
  }

  const vw = video.videoWidth;
  const vh = video.videoHeight;

  // Default guided center oval ROI (portrait-friendly)
  let cropW = Math.round(Math.min(vw, vh) * 0.56);
  let cropH = Math.round(cropW * 1.12);
  if (cropH > vh) {
    cropH = Math.round(vh * 0.8);
    cropW = Math.round(cropH * 0.88);
  }
  let cropX = Math.round((vw - cropW) / 2);
  let cropY = Math.round((vh - cropH) / 2);

  // Attempt 128-D neural face detection & embedding
  const neuralReady = await ensureFaceApiModelsLoaded();
  if (neuralReady && cachedFaceApi) {
    try {
      const faceapi = cachedFaceApi;
      const detection = await faceapi
        .detectSingleFace(
          video,
          new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.45 })
        )
        .withFaceLandmarks(true)
        .withFaceDescriptor();

      if (!detection) {
        const emptySample = sampleRoiAndThumbnail(video, cropX, cropY, cropW, cropH);
        return {
          signature: [],
          faceDetected: false,
          brightnessScore: emptySample
            ? Math.min(100, Math.round((emptySample.meanLum / 220) * 100))
            : 0,
          roiPixels: emptySample?.pixels ?? new Uint8ClampedArray(0),
          snapshotDataUrl: '',
          engine: 'neural-128d',
        };
      }

      const box = detection.detection.box;
      const padX = Math.round(box.width * 0.12);
      const padY = Math.round(box.height * 0.15);
      cropX = Math.max(0, Math.round(box.x - padX));
      cropY = Math.max(0, Math.round(box.y - padY));
      cropW = Math.min(vw - cropX, Math.round(box.width + padX * 2));
      cropH = Math.min(vh - cropY, Math.round(box.height + padY * 2));

      const positions = detection.landmarks.positions;
      const leftEye = positions.slice(36, 42);
      const rightEye = positions.slice(42, 48);
      const leftEar = computeEyeAspectRatio(leftEye);
      const rightEar = computeEyeAspectRatio(rightEye);
      const ear =
        leftEar > 0 && rightEar > 0
          ? Math.round(((leftEar + rightEar) / 2) * 10000) / 10000
          : Math.max(leftEar, rightEar);

      const noseTip = positions[30];
      const noseOffset = noseTip
        ? {
            x: Math.round(((noseTip.x - box.x) / Math.max(1, box.width)) * 10000) / 10000,
            y: Math.round(((noseTip.y - box.y) / Math.max(1, box.height)) * 10000) / 10000,
          }
        : undefined;

      const sample = sampleRoiAndThumbnail(video, cropX, cropY, cropW, cropH);

      return {
        signature: Array.from(detection.descriptor),
        faceDetected: true,
        brightnessScore: sample
          ? Math.min(100, Math.round((sample.meanLum / 220) * 100))
          : 50,
        roiPixels: sample?.pixels ?? new Uint8ClampedArray(0),
        snapshotDataUrl: sample?.snapshotDataUrl ?? '',
        ear,
        leftEar,
        rightEar,
        noseOffset,
        detectionScore: Math.round(detection.detection.score * 1000) / 1000,
        box: {
          x: Math.round(box.x),
          y: Math.round(box.y),
          width: Math.round(box.width),
          height: Math.round(box.height),
        },
        landmarks: positions.map((pt) => ({ x: pt.x, y: pt.y })),
        videoWidth: vw,
        videoHeight: vh,
        engine: 'neural-128d',
      };
    } catch (err) {
      console.warn('Neural face inference error, falling back to 48-D ROI:', err);
    }
  }

  // Fallback: compact 48-D illumination-normalized ROI descriptor
  let nativeDetected = false;
  const detector = getNativeFaceDetector();
  if (detector) {
    try {
      const faces = await detector.detect(video);
      if (faces.length > 0) {
        const box = faces[0].boundingBox;
        cropX = Math.max(0, Math.round(box.x));
        cropY = Math.max(0, Math.round(box.y));
        cropW = Math.min(vw - cropX, Math.round(box.width));
        cropH = Math.min(vh - cropY, Math.round(box.height));
        nativeDetected = true;
      }
    } catch {
      // Ignore browser-specific FaceDetector failure
    }
  }

  const sample = sampleRoiAndThumbnail(video, cropX, cropY, cropW, cropH);
  if (!sample) return null;

  const { pixels, lum, meanLum, stdLum, skinRatio, snapshotDataUrl } = sample;
  const workSize = 64;

  // Face presence: either native detector confirmed OR enough contrast & central facial tone
  const faceDetected = nativeDetected || (meanLum > 28 && stdLum > 12 && skinRatio > 0.14);

  // 4x4 grid features = 16 luminance + 16 structural gradient + 16 chroma = 48 dims
  const grid = 4;
  const cell = workSize / grid;
  const lumBins: number[] = [];
  const edgeBins: number[] = [];
  const chromaBins: number[] = [];

  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      let cLum = 0;
      let cEdge = 0;
      let cChroma = 0;
      let count = 0;

      for (let y = gy * cell; y < (gy + 1) * cell; y++) {
        for (let x = gx * cell; x < (gx + 1) * cell; x++) {
          const p = y * workSize + x;
          const idx = p * 4;
          cLum += lum[p];
          const right = x + 1 < workSize ? lum[p + 1] : lum[p];
          const down = y + 1 < workSize ? lum[p + workSize] : lum[p];
          cEdge += Math.abs(lum[p] - right) + Math.abs(lum[p] - down);
          const r = pixels[idx];
          const g = pixels[idx + 1];
          const b = pixels[idx + 2];
          cChroma += (r - b) / 255 + (r - g) / 510;
          count += 1;
        }
      }
      lumBins.push(count > 0 ? (cLum / count - meanLum) / (stdLum || 1) : 0);
      edgeBins.push(count > 0 ? cEdge / count / 40 : 0);
      chromaBins.push(count > 0 ? cChroma / count : 0);
    }
  }

  const rawVec = [...lumBins, ...edgeBins, ...chromaBins];
  const norm = Math.sqrt(rawVec.reduce((acc, v) => acc + v * v, 0)) || 1;
  const signature = rawVec.map((v) => Math.round((v / norm) * 1000) / 1000);

  return {
    signature,
    faceDetected,
    brightnessScore: Math.min(100, Math.round((meanLum / 220) * 100)),
    roiPixels: pixels,
    snapshotDataUrl,
    engine: 'fallback-48d',
  };
}

/**
 * Computes frame-to-frame motion delta inside the face ROI for active liveness verification.
 * Rejects frozen static photos (delta < 2.2) while accepting natural blinks/head micro-motion.
 */
export function computeLivenessMotionScore(
  prevPixels: Uint8ClampedArray,
  nextPixels: Uint8ClampedArray
): number {
  const len = Math.min(prevPixels.length, nextPixels.length);
  if (len === 0) return 0;
  let diffTotal = 0;
  let samples = 0;
  for (let i = 0; i < len; i += 16) {
    const dr = Math.abs(prevPixels[i] - nextPixels[i]);
    const dg = Math.abs(prevPixels[i + 1] - nextPixels[i + 1]);
    const db = Math.abs(prevPixels[i + 2] - nextPixels[i + 2]);
    diffTotal += (dr + dg + db) / 3;
    samples += 1;
  }
  return samples > 0 ? Math.round((diffTotal / samples) * 10) / 10 : 0;
}

/**
 * Runs an active Eye-Blink Liveness Challenge (68-point EAR) up to 16 frames (~150ms apart, ~2.4s max).
 * Stops early as soon as a real eye blink is verified.
 * Rejects static photos/screens using EAR drop/reopen, nose landmark pose delta, and ROI pixel motion.
 * Falls back cleanly to pixel motion liveness if neural models are unavailable.
 */
export async function runEyeBlinkLivenessChallenge(
  video: HTMLVideoElement,
  onProgress?: (msg: string) => void
): Promise<EyeBlinkLivenessResult> {
  const neuralReady = await ensureFaceApiModelsLoaded(onProgress);
  const maxFrames = 16;
  const intervalMs = 150;

  let minEar = Number.POSITIVE_INFINITY;
  let maxEar = 0;
  let blinkPhase: 'INIT' | 'OPEN' | 'CLOSED' | 'REOPENED' = 'INIT';
  let firstNose: { x: number; y: number } | null = null;
  let maxNoseDelta = 0;
  let firstPixels: Uint8ClampedArray | null = null;
  let prevPixels: Uint8ClampedArray | null = null;
  let maxMotion = 0;
  let bestFrame: FaceCaptureAnalysis | null = null;
  let bestScore = -1;
  let detectedCount = 0;
  let activeEngine: 'neural-128d' | 'fallback-48d' = neuralReady ? 'neural-128d' : 'fallback-48d';

  for (let i = 0; i < maxFrames; i++) {
    const frame = await analyzeVideoFrameForFace(video);
    if (!frame) {
      await new Promise((r) => window.setTimeout(r, intervalMs));
      continue;
    }

    activeEngine = frame.engine;

    if (!frame.faceDetected) {
      onProgress?.('Center your face clearly inside the oval...');
      await new Promise((r) => window.setTimeout(r, intervalMs));
      continue;
    }

    detectedCount += 1;

    if (!firstPixels && frame.roiPixels.length > 0) {
      firstPixels = frame.roiPixels;
    }
    if (frame.roiPixels.length > 0) {
      if (prevPixels) {
        maxMotion = Math.max(maxMotion, computeLivenessMotionScore(prevPixels, frame.roiPixels));
      }
      if (firstPixels) {
        maxMotion = Math.max(maxMotion, computeLivenessMotionScore(firstPixels, frame.roiPixels));
      }
      prevPixels = frame.roiPixels;
    }

    const frameQuality =
      frame.engine === 'neural-128d'
        ? (frame.detectionScore ?? 0.5) * (0.5 + (frame.ear ?? 0.25))
        : frame.brightnessScore / 100;
    if (frameQuality > bestScore) {
      bestScore = frameQuality;
      bestFrame = frame;
    }

    if (frame.engine === 'neural-128d') {
      const ear = frame.ear ?? 0;
      if (ear > 0) {
        minEar = Math.min(minEar, ear);
        maxEar = Math.max(maxEar, ear);

        if (blinkPhase === 'INIT' || blinkPhase === 'OPEN') {
          if (ear >= 0.23) {
            blinkPhase = 'OPEN';
          } else if (ear < 0.22 && blinkPhase === 'OPEN') {
            blinkPhase = 'CLOSED';
          }
        } else if (blinkPhase === 'CLOSED') {
          if (ear >= 0.23 || ear - minEar >= 0.045) {
            blinkPhase = 'REOPENED';
          }
        }
      }

      if (frame.noseOffset) {
        if (!firstNose) {
          firstNose = frame.noseOffset;
        } else {
          const delta = Math.hypot(
            frame.noseOffset.x - firstNose.x,
            frame.noseOffset.y - firstNose.y
          );
          maxNoseDelta = Math.max(maxNoseDelta, delta);
        }
      }

      const earDelta = Number.isFinite(minEar) ? Math.max(0, maxEar - minEar) : 0;
      const blinkDetected =
        blinkPhase === 'REOPENED' || (Number.isFinite(minEar) && minEar < 0.22 && earDelta >= 0.055);

      if (blinkDetected && maxMotion >= 1.0) {
        onProgress?.(`Eye blink verified (EAR ${minEar.toFixed(2)} -> ${maxEar.toFixed(2)})`);
        return {
          passed: true,
          blinkDetected: true,
          minEar: Number.isFinite(minEar) ? Math.round(minEar * 1000) / 1000 : 0,
          maxEar: Math.round(maxEar * 1000) / 1000,
          earDelta: Math.round(earDelta * 1000) / 1000,
          landmarkPoseDelta: Math.round(maxNoseDelta * 1000) / 1000,
          bestFrame,
          reason: `Eye blink verified (EAR delta ${earDelta.toFixed(3)} · motion ${maxMotion.toFixed(1)}).`,
          engine: 'neural-128d',
        };
      }

      if (i === 0) {
        onProgress?.('Liveness check: blink your eyes naturally...');
      } else if (blinkPhase === 'CLOSED') {
        onProgress?.('Great! Open your eyes to complete blink check...');
      } else {
        onProgress?.(
          `Blink now (${Math.round(((i + 1) / maxFrames) * 100)}%) · EAR ${ear > 0 ? ear.toFixed(2) : '--'}`
        );
      }
    } else {
      // Fallback 48-D mode: pixel motion liveness
      if (detectedCount >= 3 && maxMotion >= 1.8) {
        return {
          passed: true,
          blinkDetected: false,
          minEar: 0,
          maxEar: 0,
          earDelta: 0,
          bestFrame,
          reason: `Fallback motion liveness passed (motion score ${maxMotion.toFixed(1)}).`,
          engine: 'fallback-48d',
        };
      }
      onProgress?.('Liveness check (fallback): blink or tilt head slightly...');
    }

    await new Promise((r) => window.setTimeout(r, intervalMs));
  }

  const finalMinEar = Number.isFinite(minEar) ? Math.round(minEar * 1000) / 1000 : 0;
  const finalMaxEar = Math.round(maxEar * 1000) / 1000;
  const finalEarDelta = Number.isFinite(minEar)
    ? Math.round(Math.max(0, maxEar - minEar) * 1000) / 1000
    : 0;
  const finalPoseDelta = Math.round(maxNoseDelta * 1000) / 1000;

  if (detectedCount === 0 || !bestFrame) {
    return {
      passed: false,
      blinkDetected: false,
      minEar: finalMinEar,
      maxEar: finalMaxEar,
      earDelta: finalEarDelta,
      landmarkPoseDelta: finalPoseDelta,
      bestFrame: null,
      reason: 'No face detected inside the frame. Ensure good lighting and retry.',
      engine: activeEngine,
    };
  }

  if (activeEngine === 'fallback-48d') {
    const passed = maxMotion >= 1.8;
    return {
      passed,
      blinkDetected: false,
      minEar: 0,
      maxEar: 0,
      earDelta: 0,
      bestFrame,
      reason: passed
        ? `Fallback motion liveness passed (motion ${maxMotion.toFixed(1)}).`
        : `Static frame rejected (motion score ${maxMotion.toFixed(1)} < 1.8). Move slightly and retry.`,
      engine: 'fallback-48d',
    };
  }

  const blinkDetected =
    blinkPhase === 'REOPENED' || (Number.isFinite(minEar) && minEar < 0.22 && finalEarDelta >= 0.055);
  const poseVerified = finalPoseDelta >= 0.045 && maxMotion >= 2.0;

  if (blinkDetected && maxMotion >= 1.0) {
    return {
      passed: true,
      blinkDetected: true,
      minEar: finalMinEar,
      maxEar: finalMaxEar,
      earDelta: finalEarDelta,
      landmarkPoseDelta: finalPoseDelta,
      bestFrame,
      reason: `Eye blink verified (EAR delta ${finalEarDelta.toFixed(3)}).`,
      engine: 'neural-128d',
    };
  }

  if (poseVerified) {
    return {
      passed: true,
      blinkDetected: false,
      minEar: finalMinEar,
      maxEar: finalMaxEar,
      earDelta: finalEarDelta,
      landmarkPoseDelta: finalPoseDelta,
      bestFrame,
      reason: `Live 3D head movement verified (pose delta ${finalPoseDelta.toFixed(3)} · motion ${maxMotion.toFixed(1)}).`,
      engine: 'neural-128d',
    };
  }

  return {
    passed: false,
    blinkDetected: false,
    minEar: finalMinEar,
    maxEar: finalMaxEar,
    earDelta: finalEarDelta,
    landmarkPoseDelta: finalPoseDelta,
    bestFrame,
    reason: blinkDetected
      ? `Insufficient live frame motion (${maxMotion.toFixed(1)}). Possible spoof photo/screen blocked.`
      : `No eye blink detected (EAR ${finalMinEar.toFixed(2)}..${finalMaxEar.toFixed(2)}, delta ${finalEarDelta.toFixed(3)}, motion ${maxMotion.toFixed(1)}). Blink naturally to prove liveness.`,
    engine: 'neural-128d',
  };
}

/**
 * Compares two face signatures:
 * - Both 128-D neural embeddings: exact Euclidean distance calibrated monotonically:
 *     d = 0.00 -> 99%
 *     d = 0.42 -> 84%
 *     d = 0.54 -> 72%
 *     d >= 0.90 -> 0%
 * - Both legacy (< 128-D, e.g., 48-D): cosine similarity.
 * - Mismatched dimensions (e.g., 128 vs 48): returns 0 so UI prompts re-enrollment.
 */
export function compareFaceSignatures(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;

  if (a.length === 128 && b.length === 128) {
    let sumSq = 0;
    for (let i = 0; i < 128; i++) {
      const diff = a[i] - b[i];
      sumSq += diff * diff;
    }
    const d = Math.sqrt(sumSq);
    if (!Number.isFinite(d) || d >= 0.9) return 0;
    let pct: number;
    if (d <= 0) {
      pct = 99;
    } else if (d <= 0.42) {
      pct = 99 - (d / 0.42) * 15; // 0.0 -> 99, 0.42 -> 84
    } else if (d <= 0.54) {
      pct = 84 - ((d - 0.42) / 0.12) * 12; // 0.42 -> 84, 0.54 -> 72
    } else {
      pct = 72 * ((0.9 - d) / 0.36); // 0.54 -> 72, 0.90 -> 0
    }
    return Math.round(Math.max(0, Math.min(99, pct)));
  }

  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  if (!denom) return 0;
  const cosine = Math.max(-1, Math.min(1, dot / denom));
  // Calibrate legacy cosine [-0.1..1] to 0..100% intuitive confidence
  const pct = Math.round(Math.max(0, Math.min(100, ((cosine + 0.1) / 1.1) * 100)));
  return pct;
}

export async function detectLiveFaceOverlay(
  video: HTMLVideoElement,
  withDescriptor = false
): Promise<LiveFaceOverlayResult | null> {
  if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return null;
  }
  const vw = video.videoWidth;
  const vh = video.videoHeight;

  const neuralReady = await ensureFaceApiModelsLoaded();
  if (!neuralReady || !cachedFaceApi) {
    return {
      faceDetected: false,
      videoWidth: vw,
      videoHeight: vh,
      ear: 0,
      brightnessScore: 50,
      detectionScore: 0,
      qualityState: 'IDLE',
      guidanceHint: 'Position face inside the oval',
      engine: 'fallback-48d',
    };
  }

  try {
    const faceapi = cachedFaceApi;
    const opts = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.42 });
    const rawDet = withDescriptor
      ? await faceapi.detectSingleFace(video, opts).withFaceLandmarks(true).withFaceDescriptor()
      : await faceapi.detectSingleFace(video, opts).withFaceLandmarks(true);

    if (!rawDet) {
      return {
        faceDetected: false,
        videoWidth: vw,
        videoHeight: vh,
        ear: 0,
        brightnessScore: 50,
        detectionScore: 0,
        qualityState: 'IDLE',
        guidanceHint: 'Align face inside oval',
        engine: 'neural-128d',
      };
    }

    const box = rawDet.detection.box;
    const positions = rawDet.landmarks.positions;
    const leftEar = computeEyeAspectRatio(positions.slice(36, 42));
    const rightEar = computeEyeAspectRatio(positions.slice(42, 48));
    const ear =
      leftEar > 0 && rightEar > 0
        ? Math.round(((leftEar + rightEar) / 2) * 10000) / 10000
        : Math.max(leftEar, rightEar);

    // Quick brightness estimate at center of detected box
    let brightnessScore = 60;
    try {
      const sample = document.createElement('canvas');
      sample.width = 24;
      sample.height = 24;
      const sctx = sample.getContext('2d', { willReadFrequently: true });
      if (sctx) {
        sctx.drawImage(video, box.x, box.y, Math.max(1, box.width), Math.max(1, box.height), 0, 0, 24, 24);
        const data = sctx.getImageData(0, 0, 24, 24).data;
        let sum = 0;
        for (let i = 0; i < data.length; i += 4) {
          sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        }
        brightnessScore = Math.min(100, Math.round((sum / (24 * 24) / 220) * 100));
      }
    } catch {
      // ignore canvas sample errors
    }

    const faceRatio = box.height / Math.max(1, vh);
    let qualityState: 'IDLE' | 'ADJUST' | 'READY' = 'READY';
    let guidanceHint = 'Hold steady · Ready';
    if (brightnessScore < 22) {
      qualityState = 'ADJUST';
      guidanceHint = 'Too dark — face a light';
    } else if (faceRatio < 0.24) {
      qualityState = 'ADJUST';
      guidanceHint = 'Move closer';
    } else if (faceRatio > 0.86) {
      qualityState = 'ADJUST';
      guidanceHint = 'Move slightly back';
    }

    const signature =
      withDescriptor && 'descriptor' in rawDet
        ? Array.from((rawDet as { descriptor: Float32Array }).descriptor)
        : undefined;

    return {
      faceDetected: true,
      box: {
        x: Math.round(box.x),
        y: Math.round(box.y),
        width: Math.round(box.width),
        height: Math.round(box.height),
      },
      landmarks: positions.map((pt) => ({ x: pt.x, y: pt.y })),
      videoWidth: vw,
      videoHeight: vh,
      ear,
      brightnessScore,
      detectionScore: Math.round(rawDet.detection.score * 1000) / 1000,
      qualityState,
      guidanceHint,
      signature,
      engine: 'neural-128d',
    };
  } catch {
    return null;
  }
}

export function matchFaceBestCandidate<T extends { signature: number[] }>(
  signature: number[],
  profiles: T[],
  minConfidencePct = 66,
  minMarginPct = 6
): { candidate: T | null; confidencePct: number; runnerUpPct: number; matched: boolean } {
  let best: T | null = null;
  let bestPct = 0;
  let secondPct = 0;
  for (const p of profiles) {
    const score = compareFaceSignatures(signature, p.signature);
    if (score > bestPct) {
      secondPct = bestPct;
      bestPct = score;
      best = p;
    } else if (score > secondPct) {
      secondPct = score;
    }
  }
  const marginOk = profiles.length <= 1 || bestPct - secondPct >= minMarginPct || bestPct >= 82;
  const matched = Boolean(best && bestPct >= minConfidencePct && marginOk);
  return {
    candidate: matched ? best : null,
    confidencePct: bestPct,
    runnerUpPct: secondPct,
    matched,
  };
}

export function matchFaceAgainstProfiles(
  signature: number[],
  profiles: BiometricFaceProfile[],
  thresholdPct = 76
): FaceMatchResult {
  let bestProfile: BiometricFaceProfile | null = null;
  let bestConfidence = 0;

  for (const profile of profiles) {
    const score = compareFaceSignatures(signature, profile.signature);
    if (score > bestConfidence) {
      bestConfidence = score;
      bestProfile = profile;
    }
  }

  return {
    profile: bestConfidence >= thresholdPct ? bestProfile : null,
    confidencePct: bestConfidence,
    matched: Boolean(bestProfile && bestConfidence >= thresholdPct),
  };
}

// ============================================================================
// ANDROID / DEVICE BIOMETRIC PASSKEY (WebAuthn Platform Authenticator)
// ============================================================================

export async function isDeviceBiometricAvailable(): Promise<boolean> {
  try {
    if (
      typeof window === 'undefined' ||
      !window.PublicKeyCredential ||
      typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function'
    ) {
      return false;
    }
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

function toBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function registerDeviceBiometricPasskey(params: {
  personId: string;
  personCode: string;
  personName: string;
}): Promise<{ ok: boolean; credentialId?: string; message: string }> {
  try {
    if (!window.PublicKeyCredential || !navigator.credentials) {
      return {
        ok: false,
        message: 'Device biometric API is unavailable in this browser. Use Face Recognition or QR Badge.',
      };
    }
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const userIdBytes = new TextEncoder().encode(params.personId.slice(0, 60));

    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: {
          name: 'ClassTurn Attendance',
        },
        user: {
          id: userIdBytes,
          name: params.personCode,
          displayName: params.personName,
        },
        pubKeyCredParams: [
          { alg: -7, type: 'public-key' },
          { alg: -257, type: 'public-key' },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 45000,
      },
    })) as PublicKeyCredential | null;

    if (!cred) {
      return { ok: false, message: 'Biometric enrollment was cancelled.' };
    }

    return {
      ok: true,
      credentialId: toBase64Url(cred.rawId),
      message: 'Android fingerprint / device biometric enrolled cleanly.',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      message: msg.includes('NotAllowedError')
        ? 'Biometric prompt cancelled or blocked inside embedded frame. Open directly on Android Chrome to use Fingerprint.'
        : `Device biometric unavailable here (${msg.slice(0, 80)}). Use Face Recognition instead.`,
    };
  }
}

export async function verifyDeviceBiometricPasskey(
  credentialId?: string
): Promise<{ ok: boolean; message: string }> {
  try {
    if (!window.PublicKeyCredential || !navigator.credentials) {
      return {
        ok: false,
        message: 'Device fingerprint / face unlock not supported on this browser.',
      };
    }
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const allowCredentials: PublicKeyCredentialDescriptor[] | undefined = credentialId
      ? [
          {
            id: fromBase64Url(credentialId) as unknown as BufferSource,
            type: 'public-key',
            transports: ['internal'],
          },
        ]
      : undefined;

    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials,
        userVerification: 'required',
        timeout: 45000,
      },
    });

    if (!assertion) {
      return { ok: false, message: 'Biometric verification cancelled.' };
    }
    return { ok: true, message: 'Verified with Android Fingerprint / Device Biometrics.' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      message: msg.includes('NotAllowedError')
        ? 'Biometric prompt cancelled or restricted inside iframe. Open standalone Android PWA for Fingerprint.'
        : `Biometric verification failed: ${msg.slice(0, 90)}`,
    };
  }
}

// ============================================================================
// GPS GEOFENCING & SHIFT GRACE-PERIOD ENGINE
// ============================================================================

export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function evaluateGeofence(
  coords: { latitude: number; longitude: number; accuracy?: number } | null,
  zones: GeofenceZone[]
): GeoCheckResult {
  const activeZones = zones.length > 0 ? zones : DEFAULT_GEOFENCE_ZONES;
  if (!coords) {
    return {
      status: 'UNVERIFIED',
      zoneName: activeZones[0].name,
    };
  }

  let nearest = activeZones[0];
  let nearestDist = haversineDistanceMeters(
    coords.latitude,
    coords.longitude,
    nearest.latitude,
    nearest.longitude
  );

  for (const zone of activeZones) {
    const dist = haversineDistanceMeters(
      coords.latitude,
      coords.longitude,
      zone.latitude,
      zone.longitude
    );
    if (dist < nearestDist) {
      nearest = zone;
      nearestDist = dist;
    }
    if (dist <= zone.radiusMeters) {
      return {
        status: 'INSIDE',
        zoneName: zone.name,
        distanceMeters: dist,
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracyMeters: coords.accuracy ? Math.round(coords.accuracy) : undefined,
      };
    }
  }

  return {
    status: 'OUTSIDE',
    zoneName: nearest.name,
    distanceMeters: nearestDist,
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracyMeters: coords.accuracy ? Math.round(coords.accuracy) : undefined,
  };
}

export function requestCurrentGpsPosition(): Promise<{
  ok: boolean;
  coords?: { latitude: number; longitude: number; accuracy: number };
  error?: string;
}> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ ok: false, error: 'GPS geolocation is not supported on this device.' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          ok: true,
          coords: {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy),
          },
        });
      },
      (err) => {
        resolve({
          ok: false,
          error:
            err.code === err.PERMISSION_DENIED
              ? 'Location permission denied. Enable GPS in Android settings for geofence verification.'
              : 'Could not lock GPS signal. Try again near an open window.',
        });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
    );
  });
}

export function evaluateShiftPunchStatus(
  now: Date,
  zone: GeofenceZone | undefined,
  personKind: 'STUDENT' | 'STAFF'
): 'PRESENT' | 'LATE' | 'HALF_DAY' {
  const startStr = zone?.shiftStartTime || '09:00';
  const grace = zone?.graceMinutes ?? 15;
  const [hStr, mStr] = startStr.split(':');
  const shiftStartMin = (Number(hStr) || 9) * 60 + (Number(mStr) || 0);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const lateBy = nowMin - (shiftStartMin + grace);

  if (lateBy <= 0) return 'PRESENT';
  if (personKind === 'STAFF' && lateBy > 120) return 'HALF_DAY';
  return 'LATE';
}

// ============================================================================
// AUDIO CHIME + ANDROID HAPTIC FEEDBACK + OFFLINE PUNCH QUEUE
// ============================================================================

export function playPunchFeedback(kind: 'SUCCESS' | 'REJECT'): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(kind === 'SUCCESS' ? [55, 30, 75] : [140, 60, 140]);
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    if (kind === 'SUCCESS') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.setValueAtTime(990, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.09, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, ctx.currentTime);
      osc.frequency.setValueAtTime(180, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.11, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    }
  } catch {
    // Non-blocking audio feedback
  }
}

export function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Terminal';
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return 'Android Device';
  if (/iphone|ipad/i.test(ua)) return 'iOS Device';
  return 'Desktop Kiosk / Web';
}

export function loadOfflinePunchQueue(): AttendancePunch[] {
  try {
    const raw = window.localStorage.getItem(OFFLINE_PUNCH_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AttendancePunch[]) : [];
  } catch {
    return [];
  }
}

export function saveOfflinePunchQueue(queue: AttendancePunch[]): void {
  try {
    window.localStorage.setItem(OFFLINE_PUNCH_QUEUE_KEY, JSON.stringify(queue.slice(0, 200)));
  } catch {
    // Ignore storage quota issues
  }
}
