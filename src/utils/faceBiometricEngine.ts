import { AttendancePunch, BiometricFaceProfile, GeofenceStatus, GeofenceZone } from '../types/erp';

export const OFFLINE_PUNCH_QUEUE_KEY = 'classturn_offline_punch_queue_v1';

export const DEFAULT_GEOFENCE_ZONES: GeofenceZone[] = [
  {
    id: 'zone_main_campus',
    name: 'Main Campus Gate',
    latitude: 17.385,
    longitude: 78.4867,
    radiusMeters: 250,
    strictEnforce: false,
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

/**
 * Extracts a compact 48-dimensional illumination-normalized facial signature
 * (4x4 luminance + 4x4 structural gradient + 4x4 chroma balance) from a live video frame.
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

  const workSize = 64;
  const canvas = document.createElement('canvas');
  canvas.width = workSize;
  canvas.height = workSize;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(video, cropX, cropY, Math.max(1, cropW), Math.max(1, cropH), 0, 0, workSize, workSize);
  const imgData = ctx.getImageData(0, 0, workSize, workSize);
  const pixels = imgData.data;

  // Build luminance & chroma maps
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

      // Center oval check for face presence
      const nx = (x - workSize / 2) / (workSize * 0.42);
      const ny = (y - workSize / 2) / (workSize * 0.48);
      if (nx * nx + ny * ny <= 1) {
        totalCenterPixels += 1;
        // Broad YCbCr skin-tone cluster spanning all human skin tones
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

  return {
    signature,
    faceDetected,
    brightnessScore: Math.min(100, Math.round((meanLum / 220) * 100)),
    roiPixels: pixels,
    snapshotDataUrl,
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

export function compareFaceSignatures(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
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
  // Calibrate cosine [-0.2..1] to 0..100% intuitive confidence
  const pct = Math.round(Math.max(0, Math.min(100, ((cosine + 0.1) / 1.1) * 100)));
  return pct;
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
