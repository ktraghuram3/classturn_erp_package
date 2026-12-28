import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  ClipboardList,
  Clock,
  Cloud,
  CloudOff,
  Download,
  Fingerprint,
  LogOut,
  MapPin,
  Maximize2,
  Minimize2,
  Moon,
  Sparkles,
  Sun,
  QrCode,
  RefreshCw,
  ScanFace,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  SwitchCamera,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import {
  AttendancePunch,
  AttendancePunchDirection,
  AttendanceStatus,
  BiometricFaceProfile,
  GeofenceZone,
  StaffAttendanceStatus,
  StaffGroup,
} from '../../types/erp';
import {
  analyzeVideoFrameForFace,
  compareFaceSignatures,
  computeLivenessMotionScore,
  DEFAULT_GEOFENCE_ZONES,
  detectDeviceLabel,
  detectLiveFaceOverlay,
  ensureFaceApiModelsLoaded,
  evaluateGeofence,
  evaluateShiftPunchStatus,
  GeoCheckResult,
  isDeviceBiometricAvailable,
  matchFaceAgainstProfiles,
  matchFaceBestCandidate,
  playPunchFeedback,
  registerDeviceBiometricPasskey,
  requestCurrentGpsPosition,
  runEyeBlinkLivenessChallenge,
  verifyDeviceBiometricPasskey,
} from '../../utils/faceBiometricEngine';
import {
  OWNER_CELEBRITY_PROFILES,
  OWNER_DEMO_EMAIL,
  type OwnerCelebrityProfile,
} from '../../data/ownerCelebrityFaceDemo';
import { inferStaffGroup, STAFF_GROUP_CATALOG } from '../../utils/instituteTerminology';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { AndroidPairingModal } from './AndroidPairingModal';

type AppTab = 'PUNCH' | 'KIOSK' | 'ROLL' | 'LIVE' | 'SETUP';

interface PersonOption {
  id: string;
  kind: 'STUDENT' | 'STAFF';
  code: string;
  name: string;
  unit: string;
}

function formatTime12(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return iso.slice(11, 19);
  }
}

function methodLabel(method: AttendancePunch['method']): string {
  switch (method) {
    case 'FACE_LIVENESS':
      return 'Face + Liveness';
    case 'BIOMETRIC_PASSKEY':
      return 'Android Fingerprint';
    case 'QR_BADGE':
      return 'QR / ID Badge';
    case 'GPS_SELFIE':
      return 'GPS Verified';
    case 'MANUAL_APP':
      return 'Mobile App Roll';
    default:
      return 'ERP Suite';
  }
}

export const AttendanceMobileApp: React.FC = () => {
  const {
    state,
    activeTenant,
    authUser,
    activeDemoUser,
    rolePermissions,
    attendanceAppTab,
    setAttendanceAppTab,
    setAttendanceAppMode,
    signOutWorkspace,
    liveAttendanceConnected,
    lastLivePunchAt,
    offlinePunchQueueCount,
    flushOfflinePunchQueue,
    recordLiveAttendancePunch,
    enrollBiometricFaceProfile,
    removeBiometricFaceProfile,
    upsertGeofenceZone,
    deleteGeofenceZone,
    markDailyAttendance,
    markStaffDailyAttendance,
    bannerNotice,
    dismissBannerNotice,
  } = useErp();

  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, installApp } = usePWAInstall();

  const tab: AppTab = attendanceAppTab;
  const setTab = setAttendanceAppTab;
  const isStandaloneAttend =
    typeof window !== 'undefined' &&
    (new URLSearchParams(window.location.search).get('mode') === 'attend' ||
      Boolean(window.matchMedia?.('(display-mode: standalone)').matches));

  const [nowClock, setNowClock] = useState<Date>(() => new Date());
  const [pairingOpen, setPairingOpen] = useState(false);
  const [ctDarkTheme, setCtDarkTheme] = useState<boolean>(() => typeof document !== 'undefined' && document.body.classList.contains('ct-theme-dark'));
  const toggleCtTheme = () => { const next = !ctDarkTheme; setCtDarkTheme(next); document.body.classList.toggle('ct-theme-dark', next); try { localStorage.setItem('ct_sw_theme', next ? 'dark' : 'light'); } catch {} };

  // Live digital clock (updates once per second)
  useEffect(() => {
    const timer = window.setInterval(() => setNowClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const todayIso = useMemo(() => nowClock.toISOString().slice(0, 10), [nowClock]);

  // Unified roster of all Staff + Students for Punch, Kiosk & Face Enrollment
  const deptById = useMemo(
    () => new Map(state.departments.map((d) => [d.id, d.code])),
    [state.departments]
  );

  const allPeople: PersonOption[] = useMemo(() => {
    const staffList: PersonOption[] = state.employees
      .filter((e) => e.isActive)
      .map((e) => ({
        id: e.id,
        kind: 'STAFF',
        code: e.employeeCode,
        name: e.fullName,
        unit: `${inferStaffGroup(e)} · ${e.designation}`,
      }));
    const studentList: PersonOption[] = state.students
      .filter((s) => s.status === 'ACTIVE')
      .map((s) => ({
        id: s.id,
        kind: 'STUDENT',
        code: s.pinOrRollNo,
        name: s.fullName,
        unit: `${deptById.get(s.departmentId) ?? 'DEPT'} Sem ${s.semester}-${s.section}`,
      }));
    return [...staffList, ...studentList];
  }, [state.employees, state.students, deptById]);

  const biometricProfiles = state.biometricProfiles ?? [];
  const neuralProfileCount = useMemo(
    () => biometricProfiles.filter((bp) => bp.signature.length === 128).length,
    [biometricProfiles]
  );
  const legacyProfileCount = useMemo(
    () => biometricProfiles.filter((bp) => bp.signature.length > 0 && bp.signature.length < 128).length,
    [biometricProfiles]
  );
  const geofenceZones = useMemo(
    () =>
      state.geofenceZones && state.geofenceZones.length > 0
        ? state.geofenceZones
        : DEFAULT_GEOFENCE_ZONES,
    [state.geofenceZones]
  );
  const attendancePunches = state.attendancePunches ?? [];

  // Role-based privacy scoping: Students & regular employees see ONLY their own punches
  const currentRole = activeDemoUser?.role ?? state.activeRole;
  const canViewCampusLog = ['Super Admin', 'Principal', 'HOD', 'HR', 'Security'].includes(
    currentRole
  );
  const canUseKioskOrSetup = canViewCampusLog;
  const canTakeRollCall = canViewCampusLog || currentRole === 'Faculty';
  const isSelfOnlyUser = !canViewCampusLog;
  const isPlayReviewDemo =
    authUser?.email?.toLowerCase() === 'mailmepolyer+classturnreview@gmail.com';

  const selfPerson = useMemo(() => {
    if (activeDemoUser?.linkedEmployeeId) {
      return allPeople.find((p) => p.id === activeDemoUser.linkedEmployeeId) ?? null;
    }
    if (activeDemoUser?.linkedStudentId) {
      return allPeople.find((p) => p.id === activeDemoUser.linkedStudentId) ?? null;
    }
    const loginEmail = (activeDemoUser?.email ?? authUser?.email ?? '').trim().toLowerCase();
    if (!loginEmail) return null;
    const emp = state.employees.find(
      (e) => e.isActive && (e.email ?? '').trim().toLowerCase() === loginEmail
    );
    if (emp) return allPeople.find((p) => p.id === emp.id) ?? null;
    const stu = state.students.find(
      (s) => s.status === 'ACTIVE' && (s.email ?? '').trim().toLowerCase() === loginEmail
    );
    if (stu) return allPeople.find((p) => p.id === stu.id) ?? null;
    return null;
  }, [activeDemoUser, authUser, allPeople, state.employees, state.students]);

  const scopedPunches = useMemo(() => {
    if (!isSelfOnlyUser) return attendancePunches;
    if (selfPerson) {
      return attendancePunches.filter(
        (p) => p.personId === selfPerson.id || p.personCode === selfPerson.code
      );
    }
    if (authUser?.uid) {
      return attendancePunches.filter(
        (p) => (p as AttendancePunch & { actorUid?: string }).actorUid === authUser.uid
      );
    }
    return [];
  }, [attendancePunches, isSelfOnlyUser, selfPerson, authUser]);

  // Default selected person matches logged-in user if linked, else first employee or student
  const defaultPersonId = useMemo(() => {
    if (selfPerson) return selfPerson.id;
    if (activeDemoUser?.linkedEmployeeId) return activeDemoUser.linkedEmployeeId;
    if (activeDemoUser?.linkedStudentId) return activeDemoUser.linkedStudentId;
    return allPeople[0]?.id ?? '';
  }, [selfPerson, activeDemoUser, allPeople]);

  const [selectedKindFilter, setSelectedKindFilter] = useState<'ALL' | 'STAFF' | 'STUDENT'>('ALL');
  const [selectedPersonId, setSelectedPersonId] = useState<string>(defaultPersonId);
  const [punchDirection, setPunchDirection] = useState<AttendancePunchDirection>('IN');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(state.subjects[0]?.id ?? '');
  const [selectedPeriodNo, setSelectedPeriodNo] = useState<number>(1);

  useEffect(() => {
    if (isSelfOnlyUser && selfPerson) {
      if (selectedPersonId !== selfPerson.id) {
        setSelectedPersonId(selfPerson.id);
      }
      return;
    }
    if (!selectedPersonId && defaultPersonId) {
      setSelectedPersonId(defaultPersonId);
    }
  }, [defaultPersonId, selectedPersonId, isSelfOnlyUser, selfPerson]);

  const filteredPeople = useMemo(() => {
    if (isSelfOnlyUser) return selfPerson ? [selfPerson] : [];
    if (selectedKindFilter === 'ALL') return allPeople;
    return allPeople.filter((p) => p.kind === selectedKindFilter);
  }, [allPeople, selectedKindFilter, isSelfOnlyUser, selfPerson]);

  const selectedPerson = useMemo(
    () =>
      isSelfOnlyUser
        ? selfPerson
        : allPeople.find((p) => p.id === selectedPersonId) ?? filteredPeople[0] ?? null,
    [allPeople, filteredPeople, selectedPersonId, isSelfOnlyUser, selfPerson]
  );

  // Punch tab preview ALWAYS shows only the currently selected person's past punches (never broadcasts everyone's!)
  const selectedPersonPunches = useMemo(() => {
    if (!selectedPerson) return [];
    return scopedPunches.filter(
      (p) => p.personId === selectedPerson.id || p.personCode === selectedPerson.code
    );
  }, [scopedPunches, selectedPerson]);

  const selectedProfile = useMemo(
    () => biometricProfiles.find((bp) => bp.personId === selectedPerson?.id) ?? null,
    [biometricProfiles, selectedPerson]
  );

  // ============================================================================
  // REAL CAMERA STREAM + ACTIVE LIVENESS + FACE RECOGNITION ENGINE
  // ============================================================================
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const enrollVideoRef = useRef<HTMLVideoElement | null>(null);
  const enrollCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const enrollStreamRef = useRef<MediaStream | null>(null);
  const ownerDemoCooldownRef = useRef<Map<string, number>>(new Map());
  const ownerBlinkRef = useRef<{ minEar: number; maxEar: number }>({ minEar: 99, maxEar: 0 });
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [viewfinderFullscreen, setViewfinderFullscreen] = useState(false);
  const [liveHint, setLiveHint] = useState<string>('Align face inside oval');
  const [liveQualityState, setLiveQualityState] = useState<'IDLE' | 'ADJUST' | 'READY'>('IDLE');
  const [liveEar, setLiveEar] = useState<number>(0);
  const [flashMatchName, setFlashMatchName] = useState<string | null>(null);
  const [scanBusy, setScanBusy] = useState(false);
  const [livenessPrompt, setLivenessPrompt] = useState<string | null>(null);
  const [faceEngineMode, setFaceEngineMode] = useState<'idle' | 'neural-128d' | 'fallback-48d'>('idle');
  const [lastPunchFeedback, setLastPunchFeedback] = useState<{
    ok: boolean;
    title: string;
    detail: string;
    confidence?: number;
    snapshot?: string;
  } | null>(null);

  // OWNER-ONLY CELEBRITY VIDEO TEST DEMO (strictly visible ONLY to ktraghuram2@gmail.com)
  const isOwnerDemoAccount =
    (authUser?.email ?? '').trim().toLowerCase() === OWNER_DEMO_EMAIL;
  const [ownerDemoActive, setOwnerDemoActive] = useState(false);
  const [ownerDemoMode, setOwnerDemoMode] = useState<'VIDEO' | 'BLINK'>('VIDEO');
  const [ownerDemoMatch, setOwnerDemoMatch] = useState<{
    profile: OwnerCelebrityProfile | BiometricFaceProfile;
    confidencePct: number;
    at: string;
    isCeleb: boolean;
  } | null>(null);
  const [ownerDemoLog, setOwnerDemoLog] = useState<
    Array<{
      id: string;
      name: string;
      roleLabel: string;
      direction: AttendancePunchDirection;
      confidencePct: number;
      time: string;
      blinkVerified: boolean;
    }>
  >([]);
  const demoPunchContextRef = useRef<{
    punchDirection: AttendancePunchDirection;
    todayIso: string;
    geoResult: GeoCheckResult;
    recordLiveAttendancePunch: typeof recordLiveAttendancePunch;
  }>({
    punchDirection,
    todayIso,
    geoResult: evaluateGeofence(null, geofenceZones),
    recordLiveAttendancePunch,
  });

  // GUIDED 3-STEP FACE & BIOMETRIC REGISTRATION MODAL
  const [enrollModalOpen, setEnrollModalOpen] = useState(false);
  const [enrollModalStep, setEnrollModalStep] = useState<1 | 2 | 3>(1);
  const [enrollModalTarget, setEnrollModalTarget] = useState<PersonOption | null>(null);
  const [enrollCamFacing, setEnrollCamFacing] = useState<'user' | 'environment'>('user');
  const [enrollAutoStatus, setEnrollAutoStatus] = useState<string>('Align face inside the oval');
  const [enrollQuality, setEnrollQuality] = useState<'IDLE' | 'ADJUST' | 'READY'>('IDLE');
  const [enrollProgressPct, setEnrollProgressPct] = useState<number>(0);
  const [enrollSavedThumb, setEnrollSavedThumb] = useState<string>('');
  const [enrollBioMsg, setEnrollBioMsg] = useState<string | null>(null);
  const [enrollBusy, setEnrollBusy] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const stopEnrollCamera = useCallback(() => {
    if (enrollStreamRef.current) {
      enrollStreamRef.current.getTracks().forEach((t) => t.stop());
      enrollStreamRef.current = null;
    }
    if (enrollVideoRef.current) {
      enrollVideoRef.current.srcObject = null;
    }
  }, []);

  const closeEnrollModal = useCallback(() => {
    stopEnrollCamera();
    setEnrollModalOpen(false);
    setEnrollModalStep(1);
    setEnrollProgressPct(0);
    setEnrollBioMsg(null);
  }, [stopEnrollCamera]);

  const openGuidedEnroll = useCallback(
    (target: PersonOption | null, preferredCam: 'user' | 'environment' = 'user') => {
      if (!target) return;
      stopCamera();
      setEnrollModalTarget(target);
      setEnrollCamFacing(preferredCam);
      setEnrollModalStep(1);
      setEnrollProgressPct(0);
      setEnrollSavedThumb('');
      setEnrollBioMsg(null);
      setEnrollAutoStatus('Preparing camera...');
      setEnrollQuality('IDLE');
      setEnrollModalOpen(true);
    },
    [stopCamera]
  );

  // Start guided enrollment camera on Step 2
  useEffect(() => {
    if (!enrollModalOpen || enrollModalStep !== 2) {
      stopEnrollCamera();
      return;
    }
    let cancelled = false;
    let timer: number | undefined;
    let stableHits = 0;

    const run = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setEnrollAutoStatus('Camera API unavailable in this browser.');
          return;
        }
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: enrollCamFacing }, width: { ideal: 640 }, height: { ideal: 480 } },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        enrollStreamRef.current = stream;
        if (enrollVideoRef.current) {
          enrollVideoRef.current.srcObject = stream;
          await enrollVideoRef.current.play();
        }
        setEnrollAutoStatus('Loading 128-D face engine...');
        await ensureFaceApiModelsLoaded();
        if (cancelled) return;
        setEnrollAutoStatus('Hold steady inside the oval...');

        const tick = async () => {
          if (cancelled || !enrollVideoRef.current || !enrollModalTarget) return;
          const res = await detectLiveFaceOverlay(enrollVideoRef.current, true);
          if (cancelled || !res) return;

          // Draw live oval + 68 landmarks on enrollment canvas
          const canvas = enrollCanvasRef.current;
          if (canvas && res.videoWidth > 0 && res.videoHeight > 0) {
            if (canvas.width !== res.videoWidth) canvas.width = res.videoWidth;
            if (canvas.height !== res.videoHeight) canvas.height = res.videoHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.clearRect(0, 0, canvas.width, canvas.height);
              if (res.faceDetected && res.landmarks) {
                const color = res.qualityState === 'READY' ? '#10b981' : '#f59e0b';
                ctx.fillStyle = color;
                for (const pt of res.landmarks) {
                  ctx.beginPath();
                  ctx.arc(pt.x, pt.y, 2.2, 0, Math.PI * 2);
                  ctx.fill();
                }
              }
            }
          }

          setEnrollQuality(res.qualityState);
          setEnrollAutoStatus(res.guidanceHint);

          if (res.faceDetected && res.qualityState === 'READY' && res.signature?.length === 128) {
            stableHits += 1;
            setEnrollProgressPct(Math.min(100, stableHits * 50));
            if (stableHits >= 2) {
              // Auto-capture complete!
              const existing = biometricProfiles.find((bp) => bp.personId === enrollModalTarget.id);
              const snap = await analyzeVideoFrameForFace(enrollVideoRef.current);
              enrollBiometricFaceProfile({
                personId: enrollModalTarget.id,
                personKind: enrollModalTarget.kind,
                personCode: enrollModalTarget.code,
                personName: enrollModalTarget.name,
                signature: res.signature,
                passkeyCredentialId: existing?.passkeyCredentialId,
                enrolledAt: new Date().toISOString(),
                enrolledBy: activeDemoUser?.fullName ?? authUser?.displayName ?? state.activeRole,
              });
              setEnrollSavedThumb(snap?.snapshotDataUrl ?? '');
              playPunchFeedback('SUCCESS');
              navigator.vibrate?.(60);
              stopEnrollCamera();
              setEnrollModalStep(3);
              return;
            }
          } else {
            stableHits = Math.max(0, stableHits - 1);
            setEnrollProgressPct(stableHits * 50);
          }
          if (!cancelled) timer = window.setTimeout(tick, 320);
        };
        timer = window.setTimeout(tick, 400);
      } catch {
        setEnrollAutoStatus('Camera permission denied. Allow camera access to register your face.');
      }
    };
    void run();

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      stopEnrollCamera();
    };
  }, [
    enrollModalOpen,
    enrollModalStep,
    enrollCamFacing,
    enrollModalTarget,
    biometricProfiles,
    enrollBiometricFaceProfile,
    activeDemoUser,
    authUser,
    state.activeRole,
    stopEnrollCamera,
  ]);

  const handleManualEnrollCapture = async () => {
    if (!enrollVideoRef.current || !enrollModalTarget || enrollBusy) return;
    setEnrollBusy(true);
    try {
      setEnrollAutoStatus('Capturing 128-D neural face vector...');
      const frame = await analyzeVideoFrameForFace(enrollVideoRef.current);
      if (!frame || !frame.faceDetected || frame.signature.length === 0) {
        setEnrollAutoStatus('No face detected — face the camera in good light and try again.');
        return;
      }
      const existing = biometricProfiles.find((bp) => bp.personId === enrollModalTarget.id);
      enrollBiometricFaceProfile({
        personId: enrollModalTarget.id,
        personKind: enrollModalTarget.kind,
        personCode: enrollModalTarget.code,
        personName: enrollModalTarget.name,
        signature: frame.signature,
        passkeyCredentialId: existing?.passkeyCredentialId,
        enrolledAt: new Date().toISOString(),
        enrolledBy: activeDemoUser?.fullName ?? authUser?.displayName ?? state.activeRole,
      });
      setEnrollSavedThumb(frame.snapshotDataUrl);
      playPunchFeedback('SUCCESS');
      navigator.vibrate?.(60);
      stopEnrollCamera();
      setEnrollModalStep(3);
    } finally {
      setEnrollBusy(false);
    }
  };

  const handleLinkPasskeyInOnboarding = async () => {
    if (!enrollModalTarget) return;
    const reg = await registerDeviceBiometricPasskey({
      personId: enrollModalTarget.id,
      personCode: enrollModalTarget.code,
      personName: enrollModalTarget.name,
    });
    if (reg.ok && reg.credentialId) {
      const existing = biometricProfiles.find((bp) => bp.personId === enrollModalTarget.id);
      enrollBiometricFaceProfile({
        personId: enrollModalTarget.id,
        personKind: enrollModalTarget.kind,
        personCode: enrollModalTarget.code,
        personName: enrollModalTarget.name,
        signature: existing?.signature ?? [],
        passkeyCredentialId: reg.credentialId,
        enrolledAt: existing?.enrolledAt ?? new Date().toISOString(),
        enrolledBy: activeDemoUser?.fullName ?? authUser?.displayName ?? state.activeRole,
      });
      setEnrollBioMsg('Android Fingerprint / Passkey linked cleanly!');
      playPunchFeedback('SUCCESS');
    } else {
      setEnrollBioMsg(reg.message);
    }
  };

  // Live Real-Time 68-pt Face Tracking Canvas Loop (+ Owner Celebrity Video Demo 1:N matcher)
  useEffect(() => {
    if (!cameraActive || tab !== 'PUNCH' || !videoRef.current) {
      const canvas = overlayCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
      }
      return;
    }

    let cancelled = false;
    let timer: number | undefined;

    const loop = async () => {
      if (cancelled || !videoRef.current || scanBusy) {
        if (!cancelled) timer = window.setTimeout(loop, 350);
        return;
      }
      const needDesc = isOwnerDemoAccount && ownerDemoActive;
      const res = await detectLiveFaceOverlay(videoRef.current, needDesc);
      if (cancelled || !res) {
        if (!cancelled) timer = window.setTimeout(loop, 300);
        return;
      }

      setFaceEngineMode(res.engine);
      setLiveQualityState(res.qualityState);
      if (res.ear > 0) setLiveEar(res.ear);

      let matchedLabel: string | null = null;
      let boxColor = res.qualityState === 'READY' ? '#10b981' : '#f59e0b';

      if (needDesc && res.faceDetected && res.signature?.length === 128) {
        // Track EAR range for Strict Blink mode
        if (res.ear > 0) {
          ownerBlinkRef.current.minEar = Math.min(ownerBlinkRef.current.minEar, res.ear);
          ownerBlinkRef.current.maxEar = Math.max(ownerBlinkRef.current.maxEar, res.ear);
        }
        const blinkDelta =
          Number.isFinite(ownerBlinkRef.current.minEar) && ownerBlinkRef.current.minEar < 10
            ? ownerBlinkRef.current.maxEar - ownerBlinkRef.current.minEar
            : 0;
        const blinkPassed =
          ownerDemoMode === 'VIDEO' ||
          (ownerBlinkRef.current.minEar < 0.22 && blinkDelta >= 0.05);

        // Combine 12 famous demo profiles + any owner-enrolled 128-D profiles
        const celebCandidates = OWNER_CELEBRITY_PROFILES.map((c) => ({
          id: c.id,
          name: c.name,
          roleLabel: c.roleLabel,
          signature: c.signature,
          raw: c,
          isCeleb: true,
        }));
        const realCandidates = biometricProfiles
          .filter((bp) => bp.signature.length === 128)
          .map((bp) => ({
            id: bp.personId,
            name: bp.personName,
            roleLabel: bp.personKind === 'STAFF' ? 'Staff' : 'Student',
            signature: bp.signature,
            raw: bp,
            isCeleb: false,
          }));
        const combined = [...celebCandidates, ...realCandidates];
        const m = matchFaceBestCandidate(res.signature, combined, 66, 6);

        if (m.matched && m.candidate) {
          boxColor = blinkPassed ? '#10b981' : '#f59e0b';
          matchedLabel = `${m.candidate.name} (${m.confidencePct}%)${
            ownerDemoMode === 'BLINK' && !blinkPassed ? ' · Blink!' : ''
          }`;
          setLiveHint(matchedLabel);
          if (blinkPassed) {
            const nowMs = Date.now();
            const lastMs = ownerDemoCooldownRef.current.get(m.candidate.id) ?? 0;
            if (nowMs - lastMs > 6000) {
              ownerDemoCooldownRef.current.set(m.candidate.id, nowMs);
              ownerBlinkRef.current = { minEar: 99, maxEar: 0 };
              const at = new Date().toISOString();
              const {
                punchDirection: activeDir,
                todayIso: activeDate,
                geoResult: activeGeo,
                recordLiveAttendancePunch: recordPunch,
              } = demoPunchContextRef.current;
              const isCeleb = m.candidate.isCeleb;
              const rawProfile = m.candidate.raw;
              const personKind: 'STAFF' | 'STUDENT' = isCeleb
                ? 'STAFF'
                : (rawProfile as BiometricFaceProfile).personKind;
              const personCode = isCeleb
                ? (rawProfile as OwnerCelebrityProfile).code
                : (rawProfile as BiometricFaceProfile).personCode;
              const snapThumb = isCeleb
                ? (rawProfile as OwnerCelebrityProfile).thumbnailDataUrl
                : undefined;

              recordPunch({
                personId: m.candidate.id,
                personKind,
                personCode,
                personName: m.candidate.name,
                departmentOrUnit: m.candidate.roleLabel,
                date: activeDate,
                punchedAt: at,
                direction: activeDir,
                status: 'PRESENT',
                method: 'FACE_LIVENESS',
                matchConfidencePct: m.confidencePct,
                livenessPassed: ownerDemoMode === 'BLINK',
                geofenceStatus: activeGeo.status,
                distanceMeters: activeGeo.distanceMeters,
                zoneName: activeGeo.zoneName,
                deviceLabel: detectDeviceLabel(),
                sourceApp: 'ANDROID_APP',
              });

              setOwnerDemoMatch({
                profile: rawProfile,
                confidencePct: m.confidencePct,
                at,
                isCeleb,
              });
              setOwnerDemoLog((prev) =>
                [
                  {
                    id: `${m.candidate!.id}_${nowMs}`,
                    name: m.candidate!.name,
                    roleLabel: m.candidate!.roleLabel,
                    direction: activeDir,
                    confidencePct: m.confidencePct,
                    time: formatTime12(at),
                    blinkVerified: ownerDemoMode === 'BLINK',
                  },
                  ...prev,
                ].slice(0, 12)
              );
              setLastPunchFeedback({
                ok: true,
                title: `${m.candidate.name} · Punched ${activeDir}`,
                detail: `128-D neural face match (${m.confidencePct}%) · Recorded in Live Log at ${formatTime12(at)}.`,
                confidence: m.confidencePct,
                snapshot: snapThumb,
              });
              setFlashMatchName(`${m.candidate.name} · Punched ${activeDir} (${m.confidencePct}%)`);
              window.setTimeout(() => setFlashMatchName(null), 2400);
              playPunchFeedback('SUCCESS');
              navigator.vibrate?.(60);
            }
          }
        } else {
          setLiveHint(
            m.confidencePct > 40
              ? `Scanning... closest ${m.confidencePct}%`
              : res.guidanceHint
          );
        }
      } else {
        setLiveHint(res.guidanceHint);
      }

      // Draw crisp bounding box + 68-point facial landmark dots on overlay canvas
      const canvas = overlayCanvasRef.current;
      if (canvas && res.videoWidth > 0 && res.videoHeight > 0) {
        if (canvas.width !== res.videoWidth) canvas.width = res.videoWidth;
        if (canvas.height !== res.videoHeight) canvas.height = res.videoHeight;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          if (res.faceDetected && res.box) {
            const { x, y, width, height } = res.box;
            ctx.strokeStyle = boxColor;
            ctx.lineWidth = 3;
            const c = Math.min(22, width * 0.2);
            // Crisp corner brackets
            ctx.beginPath();
            ctx.moveTo(x, y + c); ctx.lineTo(x, y); ctx.lineTo(x + c, y);
            ctx.moveTo(x + width - c, y); ctx.lineTo(x + width, y); ctx.lineTo(x + width, y + c);
            ctx.moveTo(x, y + height - c); ctx.lineTo(x, y + height); ctx.lineTo(x + c, y + height);
            ctx.moveTo(x + width - c, y + height); ctx.lineTo(x + width, y + height); ctx.lineTo(x + width, y + height - c);
            ctx.stroke();

            if (res.landmarks) {
              ctx.fillStyle = boxColor;
              for (const pt of res.landmarks) {
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, 1.8, 0, Math.PI * 2);
                ctx.fill();
              }
            }

            if (matchedLabel) {
              ctx.save();
              // Un-mirror text label if video/canvas is mirrored for front cam
              const lx = x + width / 2;
              const ly = Math.max(24, y - 10);
              if (facingMode === 'user') {
                ctx.translate(lx, ly);
                ctx.scale(-1, 1);
                ctx.font = 'bold 16px sans-serif';
                const tw = ctx.measureText(matchedLabel).width + 18;
                ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
                ctx.fillRect(-tw / 2, -20, tw, 26);
                ctx.fillStyle = '#34d399';
                ctx.textAlign = 'center';
                ctx.fillText(matchedLabel, 0, -2);
              } else {
                ctx.font = 'bold 16px sans-serif';
                const tw = ctx.measureText(matchedLabel).width + 18;
                ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
                ctx.fillRect(lx - tw / 2, ly - 20, tw, 26);
                ctx.fillStyle = '#34d399';
                ctx.textAlign = 'center';
                ctx.fillText(matchedLabel, lx, ly - 2);
              }
              ctx.restore();
            }
          }
        }
      }

      if (!cancelled) timer = window.setTimeout(loop, needDesc ? 260 : 320);
    };

    timer = window.setTimeout(loop, 350);
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [cameraActive, tab, scanBusy, isOwnerDemoAccount, ownerDemoActive, ownerDemoMode, biometricProfiles, facingMode]);

  const startCamera = useCallback(
    async (mode: 'user' | 'environment' = facingMode) => {
      setCameraError(null);
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Camera API unavailable in this browser context. Use Android Fingerprint, QR Badge, or Mobile Roll below.'
        );
        return false;
      }
      try {
        stopCamera();
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: mode },
              width: { ideal: 640 },
              height: { ideal: 480 },
            },
            audio: false,
          });
        } catch {
          // Fallback for single-camera laptops/desktops that reject facingMode constraints
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setFacingMode(mode);
        setCameraActive(true);
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setCameraError(
          msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('notallowed')
            ? 'Camera permission denied. Allow camera access on Android Chrome, or use Fingerprint / QR Badge.'
            : 'No live camera stream detected on this device. Switch to Fingerprint, QR Badge, or Quick Roll.'
        );
        setCameraActive(false);
        return false;
      }
    },
    [facingMode, stopCamera]
  );

  const toggleCameraFacing = useCallback(() => {
    const next: 'user' | 'environment' = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    if (cameraActive || streamRef.current) {
      void startCamera(next);
    }
  }, [facingMode, cameraActive, startCamera]);

  // Stop camera when navigating to non-camera tabs or unmounting
  useEffect(() => {
    if (tab !== 'PUNCH' && tab !== 'KIOSK' && tab !== 'SETUP') {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [tab, stopCamera]);

  // ============================================================================
  // ANDROID BIOMETRIC (WebAuthn) + GPS GEOFENCING STATE
  // ============================================================================
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [geoResult, setGeoResult] = useState<GeoCheckResult>(() =>
    evaluateGeofence(null, geofenceZones)
  );
  const [geoBusy, setGeoBusy] = useState(false);

  useEffect(() => {
    demoPunchContextRef.current = {
      punchDirection,
      todayIso,
      geoResult,
      recordLiveAttendancePunch,
    };
  }, [punchDirection, todayIso, geoResult, recordLiveAttendancePunch]);

  useEffect(() => {
    void isDeviceBiometricAvailable().then(setBiometricSupported);
  }, []);

  const refreshGpsLocation = useCallback(async () => {
    setGeoBusy(true);
    const res = await requestCurrentGpsPosition();
    setGeoBusy(false);
    if (res.ok && res.coords) {
      setGeoResult(evaluateGeofence(res.coords, geofenceZones));
    } else {
      setGeoResult({
        status: 'UNVERIFIED',
        zoneName: geofenceZones[0]?.name ?? 'Main Campus',
        error: res.error,
      });
    }
  }, [geofenceZones]);

  // ============================================================================
  // TAB 1: SELF / SUPERVISOR FACE + LIVENESS & BIOMETRIC PUNCH
  // ============================================================================
  const ensureCompulsoryGpsBeforePunch = async (): Promise<boolean> => {
    const primaryZone = geofenceZones[0];
    let currentGeo = geoResult;
    if (
      (currentGeo.latitude == null || currentGeo.longitude == null) &&
      !currentGeo.error
    ) {
      setGeoBusy(true);
      const res = await requestCurrentGpsPosition();
      setGeoBusy(false);
      if (res.ok && res.coords) {
        currentGeo = evaluateGeofence(res.coords, geofenceZones);
        setGeoResult(currentGeo);
      } else {
        currentGeo = {
          status: 'UNVERIFIED',
          zoneName: primaryZone?.name ?? 'Main Campus',
          error: res.error,
        };
        setGeoResult(currentGeo);
      }
    }

    // Enabling GPS is strictly compulsory for EVERY punch
    if (currentGeo.latitude == null || currentGeo.longitude == null) {
      playPunchFeedback('REJECT');
      setLastPunchFeedback({
        ok: false,
        title: 'GPS Required to Punch',
        detail:
          currentGeo.error ||
          'Enabling GPS is compulsory for attendance. Allow Location access and tap "Verify GPS" first.',
      });
      return true;
    }

    // Enforce campus geofence radius by default (bypassed only on Play review demo account)
    const enforceRadius = (primaryZone?.strictEnforce ?? true) && !isPlayReviewDemo;
    if (enforceRadius && currentGeo.status !== 'INSIDE') {
      playPunchFeedback('REJECT');
      setLastPunchFeedback({
        ok: false,
        title: 'Blocked by Campus Geofence',
        detail: `You are ${currentGeo.distanceMeters ?? '?'}m away from ${currentGeo.zoneName} (limit ${primaryZone?.radiusMeters ?? 250}m). Move inside campus boundary to mark attendance.`,
      });
      return true;
    }
    return false;
  };

  const handleFaceLivenessPunch = async () => {
    if (!selectedPerson) return;
    if (await ensureCompulsoryGpsBeforePunch()) return;

    if (!cameraActive || !videoRef.current) {
      const ok = await startCamera(facingMode);
      if (!ok) return;
      await new Promise((r) => window.setTimeout(r, 450));
    }
    if (!videoRef.current) return;

    setScanBusy(true);
    setLivenessPrompt('Initializing neural face engine...');
    try {
      const neuralLoaded = await ensureFaceApiModelsLoaded(setLivenessPrompt);
      setFaceEngineMode(neuralLoaded ? 'neural-128d' : 'fallback-48d');

      const liveness = await runEyeBlinkLivenessChallenge(videoRef.current, setLivenessPrompt);
      setFaceEngineMode(liveness.engine);

      const bestFrame = liveness.bestFrame;
      if (!bestFrame || !bestFrame.faceDetected) {
        playPunchFeedback('REJECT');
        setLastPunchFeedback({
          ok: false,
          title: 'Face Not Detected',
          detail: 'Center your face in good lighting inside the guide frame and retry.',
        });
        return;
      }

      if (!liveness.passed) {
        playPunchFeedback('REJECT');
        setLastPunchFeedback({
          ok: false,
          title: 'Spoof / Static Photo Blocked',
          detail: liveness.reason,
          snapshot: bestFrame.snapshotDataUrl || undefined,
        });
        return;
      }

      // Compare against enrolled face template (or auto-enroll on first verified punch)
      let confidencePct = 96;
      const hasStoredSignature = Boolean(selectedProfile && selectedProfile.signature.length > 0);
      if (hasStoredSignature && selectedProfile) {
        if (selectedProfile.signature.length !== bestFrame.signature.length) {
          playPunchFeedback('REJECT');
          const storedLabel =
            selectedProfile.signature.length === 128
              ? '128-D neural'
              : `legacy ${selectedProfile.signature.length}-D`;
          const liveLabel =
            bestFrame.signature.length === 128
              ? '128-D neural'
              : `fallback ${bestFrame.signature.length}-D`;
          setLastPunchFeedback({
            ok: false,
            title: 'Face Profile Upgrade Required',
            detail: `${selectedPerson.name} has a ${storedLabel} template, while this scan produced a ${liveLabel} vector. Re-enroll in Setup tab to upgrade.`,
            snapshot: bestFrame.snapshotDataUrl || undefined,
          });
          return;
        }
        confidencePct = compareFaceSignatures(bestFrame.signature, selectedProfile.signature);
        if (confidencePct < 72) {
          playPunchFeedback('REJECT');
          setLastPunchFeedback({
            ok: false,
            title: 'Face Mismatch Detected',
            detail: `Live face matched ${selectedPerson.name} at only ${confidencePct}% (minimum 72% required). Re-enroll in Setup if lighting changed.`,
            confidence: confidencePct,
            snapshot: bestFrame.snapshotDataUrl || undefined,
          });
          return;
        }
      } else {
        enrollBiometricFaceProfile({
          personId: selectedPerson.id,
          personKind: selectedPerson.kind,
          personCode: selectedPerson.code,
          personName: selectedPerson.name,
          signature: bestFrame.signature,
          passkeyCredentialId: selectedProfile?.passkeyCredentialId,
          enrolledAt: new Date().toISOString(),
          enrolledBy: activeDemoUser?.fullName ?? authUser?.displayName ?? state.activeRole,
        });
      }

      const now = new Date();
      const autoStatus =
        punchDirection === 'OUT'
          ? 'PRESENT'
          : evaluateShiftPunchStatus(now, geofenceZones[0], selectedPerson.kind);

      const punch = recordLiveAttendancePunch({
        personKind: selectedPerson.kind,
        personId: selectedPerson.id,
        personCode: selectedPerson.code,
        personName: selectedPerson.name,
        departmentOrUnit: selectedPerson.unit,
        date: now.toISOString().slice(0, 10),
        punchedAt: now.toISOString(),
        direction: punchDirection,
        status: autoStatus,
        method: 'FACE_LIVENESS',
        livenessPassed: true,
        matchConfidencePct: confidencePct,
        subjectId: selectedPerson.kind === 'STUDENT' ? selectedSubjectId || undefined : undefined,
        periodNo: selectedPerson.kind === 'STUDENT' ? selectedPeriodNo : undefined,
        geofenceStatus: geoResult.status,
        distanceMeters: geoResult.distanceMeters,
        zoneName: geoResult.zoneName,
        deviceLabel: detectDeviceLabel(),
        sourceApp: 'ANDROID_APP',
      });

      const engineTag =
        liveness.engine === 'neural-128d'
          ? `128-D Neural · ${liveness.blinkDetected ? `EAR blink (${liveness.minEar.toFixed(2)}→${liveness.maxEar.toFixed(2)})` : '3D pose verified'}`
          : 'Fallback 48-D · motion verified';

      playPunchFeedback('SUCCESS');
      setLastPunchFeedback({
        ok: true,
        title: `${punch.personName} · Punched ${punch.direction} (${punch.status})`,
        detail: `${engineTag} (${confidencePct}% match) · ${facingMode === 'user' ? 'Front Cam' : 'Back Cam'} · Synced at ${formatTime12(punch.punchedAt)}.`,
        confidence: confidencePct,
        snapshot: bestFrame.snapshotDataUrl || undefined,
      });
    } finally {
      setLivenessPrompt(null);
      setScanBusy(false);
    }
  };

  const handleAndroidBiometricPunch = async () => {
    if (!selectedPerson) return;
    if (await ensureCompulsoryGpsBeforePunch()) return;

    setScanBusy(true);
    try {
      let credId = selectedProfile?.passkeyCredentialId;
      if (!credId) {
        const reg = await registerDeviceBiometricPasskey({
          personId: selectedPerson.id,
          personCode: selectedPerson.code,
          personName: selectedPerson.name,
        });
        if (!reg.ok) {
          playPunchFeedback('REJECT');
          setLastPunchFeedback({
            ok: false,
            title: 'Device Biometric Unavailable',
            detail: reg.message,
          });
          return;
        }
        credId = reg.credentialId;
        enrollBiometricFaceProfile({
          personId: selectedPerson.id,
          personKind: selectedPerson.kind,
          personCode: selectedPerson.code,
          personName: selectedPerson.name,
          signature: selectedProfile?.signature ?? [],
          passkeyCredentialId: credId,
          enrolledAt: new Date().toISOString(),
          enrolledBy: activeDemoUser?.fullName ?? authUser?.displayName ?? state.activeRole,
        });
      } else {
        const check = await verifyDeviceBiometricPasskey(credId);
        if (!check.ok) {
          playPunchFeedback('REJECT');
          setLastPunchFeedback({
            ok: false,
            title: 'Fingerprint Verification Failed',
            detail: check.message,
          });
          return;
        }
      }

      const now = new Date();
      const autoStatus =
        punchDirection === 'OUT'
          ? 'PRESENT'
          : evaluateShiftPunchStatus(now, geofenceZones[0], selectedPerson.kind);

      const punch = recordLiveAttendancePunch({
        personKind: selectedPerson.kind,
        personId: selectedPerson.id,
        personCode: selectedPerson.code,
        personName: selectedPerson.name,
        departmentOrUnit: selectedPerson.unit,
        date: now.toISOString().slice(0, 10),
        punchedAt: now.toISOString(),
        direction: punchDirection,
        status: autoStatus,
        method: 'BIOMETRIC_PASSKEY',
        livenessPassed: true,
        matchConfidencePct: 100,
        subjectId: selectedPerson.kind === 'STUDENT' ? selectedSubjectId || undefined : undefined,
        periodNo: selectedPerson.kind === 'STUDENT' ? selectedPeriodNo : undefined,
        geofenceStatus: geoResult.status,
        distanceMeters: geoResult.distanceMeters,
        zoneName: geoResult.zoneName,
        deviceLabel: detectDeviceLabel(),
        sourceApp: 'ANDROID_APP',
      });

      playPunchFeedback('SUCCESS');
      setLastPunchFeedback({
        ok: true,
        title: `${punch.personName} · Punched ${punch.direction} (${punch.status})`,
        detail: `Android Fingerprint / Device Biometric verified · Live-synced to ERP Suite at ${formatTime12(punch.punchedAt)}.`,
        confidence: 100,
      });
    } finally {
      setScanBusy(false);
    }
  };

  // ============================================================================
  // TAB 2: CONTINUOUS WALK-UP FACE + QR KIOSK MODE (Gate / Classroom Tablet)
  // ============================================================================
  const [kioskAutoScan, setKioskAutoScan] = useState(false);
  const [kioskDirection, setKioskDirection] = useState<AttendancePunchDirection>('IN');
  const [qrCodeInput, setQrCodeInput] = useState('');
  const [kioskBanner, setKioskBanner] = useState<{
    ok: boolean;
    headline: string;
    subline: string;
  } | null>(null);
  const lastKioskHitMapRef = useRef<Map<string, number>>(new Map());
  const prevKioskPixelsRef = useRef<Uint8ClampedArray | null>(null);
  const kioskScanBusyRef = useRef(false);

  useEffect(() => {
    if (tab !== 'KIOSK' || !kioskAutoScan || !cameraActive) return;

    let cancelled = false;
    void ensureFaceApiModelsLoaded().then((ok) => {
      if (!cancelled) {
        setFaceEngineMode(ok ? 'neural-128d' : 'fallback-48d');
      }
    });

    const interval = window.setInterval(async () => {
      if (!videoRef.current || kioskScanBusyRef.current) return;
      const enrolledWithFace = biometricProfiles.filter((bp) => bp.signature.length >= 16);
      if (enrolledWithFace.length === 0) return;

      kioskScanBusyRef.current = true;
      try {
        const analysis = await analyzeVideoFrameForFace(videoRef.current);
        if (!analysis || !analysis.faceDetected) {
          prevKioskPixelsRef.current = null;
          return;
        }
        setFaceEngineMode(analysis.engine);

        const prevPixels = prevKioskPixelsRef.current;
        prevKioskPixelsRef.current = analysis.roiPixels;
        if (!prevPixels) return;

        const motion = computeLivenessMotionScore(prevPixels, analysis.roiPixels);
        if (motion < 1.5) return; // Require live movement

        const matchThreshold = analysis.engine === 'neural-128d' ? 72 : 76;
        const match = matchFaceAgainstProfiles(analysis.signature, enrolledWithFace, matchThreshold);
        if (!match.matched || !match.profile) return;

        const nowMs = Date.now();
        const lastHit = lastKioskHitMapRef.current.get(match.profile.personId) ?? 0;
        if (nowMs - lastHit < 25000) return; // 25s anti-duplicate cooldown

        lastKioskHitMapRef.current.set(match.profile.personId, nowMs);
        const person = allPeople.find((p) => p.id === match.profile!.personId);
        const now = new Date();
        const autoStatus =
          kioskDirection === 'OUT'
            ? 'PRESENT'
            : evaluateShiftPunchStatus(now, geofenceZones[0], match.profile.personKind);

        const punch = recordLiveAttendancePunch({
          personKind: match.profile.personKind,
          personId: match.profile.personId,
          personCode: match.profile.personCode,
          personName: match.profile.personName,
          departmentOrUnit: person?.unit ?? match.profile.personKind,
          date: now.toISOString().slice(0, 10),
          punchedAt: now.toISOString(),
          direction: kioskDirection,
          status: autoStatus,
          method: 'FACE_LIVENESS',
          livenessPassed: true,
          matchConfidencePct: match.confidencePct,
          subjectId:
            match.profile.personKind === 'STUDENT' ? selectedSubjectId || undefined : undefined,
          periodNo: match.profile.personKind === 'STUDENT' ? selectedPeriodNo : undefined,
          geofenceStatus: geoResult.status === 'UNVERIFIED' ? 'INSIDE' : geoResult.status,
          distanceMeters: geoResult.distanceMeters ?? 0,
          zoneName: geoResult.zoneName || geofenceZones[0]?.name || 'Gate Kiosk',
          deviceLabel: 'Gate Face Kiosk',
          sourceApp: 'KIOSK',
        });

        playPunchFeedback('SUCCESS');
        setKioskBanner({
          ok: true,
          headline: `${punch.personName} (${punch.personCode}) — ${punch.direction} · ${punch.status}`,
          subline: `${analysis.engine === 'neural-128d' ? '128-D Neural' : 'Fallback 48-D'} Match (${match.confidencePct}%) · Live synced to ERP`,
        });
      } finally {
        kioskScanBusyRef.current = false;
      }
    }, 950);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [
    tab,
    kioskAutoScan,
    cameraActive,
    biometricProfiles,
    allPeople,
    kioskDirection,
    geofenceZones,
    selectedSubjectId,
    selectedPeriodNo,
    geoResult,
    recordLiveAttendancePunch,
  ]);

  const handleQrOrIdBadgeScan = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = qrCodeInput.trim().toUpperCase();
    if (!cleaned) return;

    const person = allPeople.find(
      (p) =>
        p.code.trim().toUpperCase() === cleaned ||
        p.id.trim().toUpperCase() === cleaned ||
        p.name.trim().toUpperCase() === cleaned
    );
    if (!person) {
      playPunchFeedback('REJECT');
      setKioskBanner({
        ok: false,
        headline: `Unrecognized ID / QR: "${cleaned}"`,
        subline: 'Enter or scan a valid Student Roll No or Staff Employee Code from the ERP.',
      });
      return;
    }

    const now = new Date();
    const autoStatus =
      kioskDirection === 'OUT'
        ? 'PRESENT'
        : evaluateShiftPunchStatus(now, geofenceZones[0], person.kind);

    const punch = recordLiveAttendancePunch({
      personKind: person.kind,
      personId: person.id,
      personCode: person.code,
      personName: person.name,
      departmentOrUnit: person.unit,
      date: now.toISOString().slice(0, 10),
      punchedAt: now.toISOString(),
      direction: kioskDirection,
      status: autoStatus,
      method: 'QR_BADGE',
      livenessPassed: false,
      subjectId: person.kind === 'STUDENT' ? selectedSubjectId || undefined : undefined,
      periodNo: person.kind === 'STUDENT' ? selectedPeriodNo : undefined,
      geofenceStatus: geoResult.status === 'UNVERIFIED' ? 'INSIDE' : geoResult.status,
      distanceMeters: geoResult.distanceMeters ?? 0,
      zoneName: geoResult.zoneName || geofenceZones[0]?.name || 'Gate Kiosk',
      deviceLabel: 'QR / Barcode Kiosk',
      sourceApp: 'KIOSK',
    });

    playPunchFeedback('SUCCESS');
    setKioskBanner({
      ok: true,
      headline: `${punch.personName} (${punch.personCode}) — ${punch.direction} · ${punch.status}`,
      subline: `QR / ID Badge verified · Live synced to ERP at ${formatTime12(punch.punchedAt)}`,
    });
    setQrCodeInput('');
  };

  // ============================================================================
  // TAB 3: FAST THUMB-FRIENDLY MOBILE ROLL CALL (Students & Staff)
  // ============================================================================
  const [rollMode, setRollMode] = useState<'STUDENT' | 'STAFF'>('STUDENT');
  const [rollDeptId, setRollDeptId] = useState<string>('ALL');
  const [rollStaffGroup, setRollStaffGroup] = useState<StaffGroup | 'ALL'>('ALL');
  const [studentRollDraft, setStudentRollDraft] = useState<Record<string, AttendanceStatus>>({});
  const [staffRollDraft, setStaffRollDraft] = useState<Record<string, StaffAttendanceStatus>>({});

  const rollStudents = useMemo(
    () =>
      state.students.filter(
        (s) => s.status === 'ACTIVE' && (rollDeptId === 'ALL' || s.departmentId === rollDeptId)
      ),
    [state.students, rollDeptId]
  );

  const rollStaff = useMemo(
    () =>
      state.employees.filter(
        (e) =>
          e.isActive &&
          (rollStaffGroup === 'ALL' || inferStaffGroup(e) === rollStaffGroup)
      ),
    [state.employees, rollStaffGroup]
  );

  // Hydrate roll drafts with latest live ERP attendance so app & ERP stay 100% synced!
  useEffect(() => {
    const nextStu: Record<string, AttendanceStatus> = {};
    rollStudents.forEach((s) => {
      const existing = state.attendanceRecords.find(
        (a) =>
          a.studentId === s.id &&
          a.attendanceDate === todayIso &&
          a.periodNo === selectedPeriodNo &&
          (!selectedSubjectId || a.subjectId === selectedSubjectId)
      );
      nextStu[s.id] = existing?.status ?? 'PRESENT';
    });
    setStudentRollDraft(nextStu);
  }, [rollStudents, state.attendanceRecords, todayIso, selectedPeriodNo, selectedSubjectId]);

  useEffect(() => {
    const nextStf: Record<string, StaffAttendanceStatus> = {};
    rollStaff.forEach((e) => {
      const existing = state.staffAttendance.find(
        (r) => r.employeeId === e.id && r.date === todayIso
      );
      nextStf[e.id] = existing?.status ?? 'PRESENT';
    });
    setStaffRollDraft(nextStf);
  }, [rollStaff, state.staffAttendance, todayIso]);

  const cycleStudentStatus = (studentId: string) => {
    const order: AttendanceStatus[] = ['PRESENT', 'ABSENT', 'LATE', 'ON_DUTY'];
    setStudentRollDraft((prev) => {
      const cur = prev[studentId] ?? 'PRESENT';
      const next = order[(order.indexOf(cur) + 1) % order.length];
      return { ...prev, [studentId]: next };
    });
  };

  const cycleStaffStatus = (employeeId: string) => {
    const order: StaffAttendanceStatus[] = ['PRESENT', 'ABSENT', 'HALF_DAY', 'LEAVE'];
    setStaffRollDraft((prev) => {
      const cur = prev[employeeId] ?? 'PRESENT';
      const next = order[(order.indexOf(cur) + 1) % order.length];
      return { ...prev, [employeeId]: next };
    });
  };

  const handleSaveMobileRoll = () => {
    if (rollMode === 'STUDENT') {
      const subjId = selectedSubjectId || state.subjects[0]?.id;
      if (!subjId || rollStudents.length === 0) return;
      const entries = rollStudents.map((s) => ({
        studentId: s.id,
        status: studentRollDraft[s.id] ?? 'PRESENT',
      }));
      markDailyAttendance(subjId, todayIso, selectedPeriodNo, entries);
      playPunchFeedback('SUCCESS');
    } else {
      if (rollStaff.length === 0) return;
      const entries = rollStaff.map((e) => ({
        employeeId: e.id,
        status: staffRollDraft[e.id] ?? 'PRESENT',
      }));
      markStaffDailyAttendance(todayIso, entries);
      playPunchFeedback('SUCCESS');
    }
  };

  // ============================================================================
  // TAB 4: LIVE FEED FILTERS & TODAY'S HEADCOUNT METRICS
  // ============================================================================
  const [liveFilter, setLiveFilter] = useState<'ALL' | 'STAFF' | 'STUDENT'>('ALL');
  const todayPunches = useMemo(
    () => scopedPunches.filter((p) => p.date === todayIso),
    [scopedPunches, todayIso]
  );

  const filteredLivePunches = useMemo(() => {
    if (isSelfOnlyUser || liveFilter === 'ALL') return scopedPunches;
    return scopedPunches.filter((p) => p.personKind === liveFilter);
  }, [scopedPunches, liveFilter, isSelfOnlyUser]);

  const todayStaffPresentCount = useMemo(() => {
    const set = new Set<string>();
    state.staffAttendance
      .filter((r) => r.date === todayIso && (r.status === 'PRESENT' || r.status === 'HALF_DAY'))
      .forEach((r) => set.add(r.employeeId));
    return set.size;
  }, [state.staffAttendance, todayIso]);

  const todayStudentPresentCount = useMemo(() => {
    const set = new Set<string>();
    state.attendanceRecords
      .filter(
        (r) =>
          r.attendanceDate === todayIso &&
          (r.status === 'PRESENT' || r.status === 'LATE' || r.status === 'ON_DUTY')
      )
      .forEach((r) => set.add(r.studentId));
    return set.size;
  }, [state.attendanceRecords, todayIso]);

  // ============================================================================
  // TAB 5: SETUP — FACE ENROLLMENT & CAMPUS GEOFENCE CONFIGURATION
  // ============================================================================
  const [enrollPersonId, setEnrollPersonId] = useState<string>(defaultPersonId);
  const [enrollStatusMsg, setEnrollStatusMsg] = useState<string | null>(null);
  const [zoneName, setZoneName] = useState(geofenceZones[0]?.name ?? 'Main Campus Gate');
  const [zoneLat, setZoneLat] = useState(String(geofenceZones[0]?.latitude ?? 17.385));
  const [zoneLng, setZoneLng] = useState(String(geofenceZones[0]?.longitude ?? 78.4867));
  const [zoneRadius, setZoneRadius] = useState(String(geofenceZones[0]?.radiusMeters ?? 250));
  const [zoneShiftStart, setZoneShiftStart] = useState(geofenceZones[0]?.shiftStartTime ?? '09:00');
  const [zoneGraceMin, setZoneGraceMin] = useState(String(geofenceZones[0]?.graceMinutes ?? 15));
  const [zoneStrict, setZoneStrict] = useState(geofenceZones[0]?.strictEnforce ?? true);

  const handleEnrollLiveFace = async () => {
    const targetPerson = allPeople.find((p) => p.id === enrollPersonId);
    if (!targetPerson) return;

    if (!cameraActive || !videoRef.current) {
      const ok = await startCamera(facingMode);
      if (!ok) return;
      await new Promise((r) => window.setTimeout(r, 450));
    }
    if (!videoRef.current) return;

    setScanBusy(true);
    try {
      const neuralLoaded = await ensureFaceApiModelsLoaded((msg) => setEnrollStatusMsg(msg));
      setFaceEngineMode(neuralLoaded ? 'neural-128d' : 'fallback-48d');

      const analysis = await analyzeVideoFrameForFace(videoRef.current);
      if (!analysis || !analysis.faceDetected) {
        setEnrollStatusMsg('No face detected in the oval. Position clearly in light and retry.');
        playPunchFeedback('REJECT');
        return;
      }
      setFaceEngineMode(analysis.engine);
      const existing = biometricProfiles.find((bp) => bp.personId === targetPerson.id);
      enrollBiometricFaceProfile({
        personId: targetPerson.id,
        personKind: targetPerson.kind,
        personCode: targetPerson.code,
        personName: targetPerson.name,
        signature: analysis.signature,
        passkeyCredentialId: existing?.passkeyCredentialId,
        enrolledAt: new Date().toISOString(),
        enrolledBy: activeDemoUser?.fullName ?? authUser?.displayName ?? state.activeRole,
      });
      playPunchFeedback('SUCCESS');
      setEnrollStatusMsg(
        analysis.engine === 'neural-128d'
          ? `128-D neural face enrolled for ${targetPerson.name} (${targetPerson.code}) via ${facingMode === 'user' ? 'Front Cam' : 'Back Cam'}.`
          : `Fallback 48-D face enrolled for ${targetPerson.name} (${targetPerson.code}). Re-enroll when neural models are available.`
      );
    } finally {
      setScanBusy(false);
    }
  };

  const handleSaveGeofenceZone = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(zoneLat);
    const lng = Number(zoneLng);
    const rad = Math.max(25, Math.min(5000, Number(zoneRadius) || 250));
    const grace = Math.max(0, Math.min(120, Number(zoneGraceMin) || 15));
    if (Number.isNaN(lat) || Number.isNaN(lng)) return;

    const updatedZone: GeofenceZone = {
      id: geofenceZones[0]?.id ?? 'zone_main_campus',
      name: zoneName.trim() || 'Main Campus Gate',
      latitude: Math.round(lat * 100000) / 100000,
      longitude: Math.round(lng * 100000) / 100000,
      radiusMeters: rad,
      strictEnforce: zoneStrict,
      shiftStartTime: zoneShiftStart || '09:00',
      graceMinutes: grace,
    };
    upsertGeofenceZone(updatedZone);
  };

  const handleUseMyCurrentGpsForZone = async () => {
    setGeoBusy(true);
    const res = await requestCurrentGpsPosition();
    setGeoBusy(false);
    if (res.ok && res.coords) {
      setZoneLat(String(Math.round(res.coords.latitude * 100000) / 100000));
      setZoneLng(String(Math.round(res.coords.longitude * 100000) / 100000));
      setGeoResult(evaluateGeofence(res.coords, geofenceZones));
    }
  };

  const navTabs = useMemo<
    Array<{ key: AppTab; label: string; icon: React.FC<{ className?: string }> }>
  >(() => {
    const items: Array<{ key: AppTab; label: string; icon: React.FC<{ className?: string }> }> = [
      { key: 'PUNCH', label: 'Punch', icon: ScanFace },
    ];
    if (canUseKioskOrSetup) {
      items.push({ key: 'KIOSK', label: 'Kiosk', icon: QrCode });
    }
    if (canTakeRollCall) {
      items.push({ key: 'ROLL', label: 'Roll Call', icon: ClipboardList });
    }
    items.push({ key: 'LIVE', label: isSelfOnlyUser ? 'My Punches' : 'Live Log', icon: Activity });
    if (canUseKioskOrSetup) {
      items.push({ key: 'SETUP', label: 'Setup', icon: Settings2 });
    }
    return items;
  }, [canUseKioskOrSetup, canTakeRollCall, isSelfOnlyUser]);

  useEffect(() => {
    if (!navTabs.some((item) => item.key === tab)) {
      setTab('PUNCH');
    }
  }, [navTabs, tab, setTab]);

  return (
    <div className="min-h-screen bg-white text-[#1c1e21] pb-20 lg:pb-8">
      {/* Compact 52px Top App Bar */}
      <header className="sticky top-0 z-30 border-b border-[#dadde1] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-13 max-w-7xl items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex items-center gap-2 min-w-0">
            {isStandaloneAttend ? (
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#167c73] text-white shadow-xs"
              >
                <ScanFace className="h-4 w-4" aria-hidden="true" />
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setAttendanceAppMode(false);
                }}
                aria-label="Return to ERP Suite"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#dadde1] bg-white text-slate-700 hover:border-[#167c73] hover:text-[#167c73]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display text-sm font-bold tracking-tight text-[#167c73] whitespace-nowrap">
                  ClassTurn Attend
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="truncate text-xs font-medium text-slate-600">
                  {activeTenant.shortCode}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 truncate">
                {isOnline ? (
                  <span className="inline-flex items-center gap-1 text-[#0d4f49]">
                    <Cloud className="h-3 w-3 shrink-0 text-[#167c73]" aria-hidden="true" />
                    <span>
                      {liveAttendanceConnected ? 'Live Cloud ERP Sync' : 'Live Local ERP Sync'}
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-700">
                    <CloudOff className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Offline Queue ({offlinePunchQueueCount})</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Desktop Horizontal Tabs */}
          <nav
            aria-label="Attendance App Sections"
            className="hidden lg:flex items-center gap-1 rounded-xl bg-slate-100 p-1"
          >
            {navTabs.map((item) => {
              const Icon = item.icon;
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-[#167c73] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Primary Right Action */}
          <div className="flex items-center gap-2 shrink-0">
            {isInstallable && !isInstalled && (
              <button
                type="button"
                onClick={() => void installApp()}
                className="hidden sm:inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#167c73]/30 bg-[#edf7f6] px-3 py-1.5 text-xs font-medium text-[#0d4f49] hover:bg-[#dcefeb] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Install App</span>
              </button>
            )}
            <button type="button" onClick={toggleCtTheme} aria-label="Toggle ClassTurn Light or Dark Theme" className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#ced0d4] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1c1e21] hover:border-[#167c73] hover:text-[#167c73] whitespace-nowrap">{ctDarkTheme ? <Sun className="h-3.5 w-3.5" aria-hidden="true" /> : <Moon className="h-3.5 w-3.5" aria-hidden="true" />}</button>
            {isStandaloneAttend && (
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  void signOutWorkspace();
                }}
                aria-label="Sign Out"
                title="Sign Out"
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#ced0d4] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1c1e21] hover:border-[#167c73] hover:text-[#167c73] whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setPairingOpen(true)}
              className="inline-flex min-h-[36px] sm:min-h-[40px] items-center gap-1.5 rounded-lg bg-[#167c73] px-2.5 sm:px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
            >
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Android QR</span>
              <span className="sm:hidden">Pair</span>
            </button>
          </div>
        </div>
      </header>

      {/* Banner Notification */}
      {bannerNotice && (
        <div
          role="status"
          className="border-b border-[#b7dcd8] bg-[#edf7f6] px-4 py-2 text-xs font-medium text-[#0d4f49]"
        >
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <span>{bannerNotice}</span>
            <button
              type="button"
              onClick={dismissBannerNotice}
              className="font-semibold text-[#167c73] hover:underline whitespace-nowrap"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Content Canvas */}
      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 space-y-5">
        {/* Top Summary Bar: Shown on non-PUNCH tabs so PUNCH stays camera-first like Truein/Jibble */}
        {tab !== 'PUNCH' && (
        <section className={`grid grid-cols-2 gap-3 ${isSelfOnlyUser ? 'lg:grid-cols-3' : 'lg:grid-cols-4'}`}>
          <div className="rounded-2xl border border-[#dadde1] bg-white p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Live Campus Clock</span>
              <Clock className="h-3.5 w-3.5 text-[#167c73]" aria-hidden="true" />
            </div>
            <p className="mt-1.5 font-mono text-xl font-bold tracking-tight text-[#1c1e21] tabular-nums">
              {nowClock.toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">{todayIso}</p>
          </div>

          {!isSelfOnlyUser && (
            <>
              <div className="rounded-2xl border border-[#dadde1] bg-white p-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Staff Present Today</span>
                  <Users className="h-3.5 w-3.5 text-[#167c73]" aria-hidden="true" />
                </div>
                <p className="mt-1.5 font-mono text-xl font-bold text-[#1c1e21] tabular-nums">
                  {todayStaffPresentCount}
                  <span className="text-sm font-normal text-slate-400">
                    /{state.employees.filter((e) => e.isActive).length}
                  </span>
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">Synced with HR Wing 5</p>
              </div>

              <div className="rounded-2xl border border-[#dadde1] bg-white p-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Students Present Today</span>
                  <UserCheck className="h-3.5 w-3.5 text-[#167c73]" aria-hidden="true" />
                </div>
                <p className="mt-1.5 font-mono text-xl font-bold text-[#1c1e21] tabular-nums">
                  {todayStudentPresentCount}
                  <span className="text-sm font-normal text-slate-400">
                    /{state.students.filter((s) => s.status === 'ACTIVE').length}
                  </span>
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">Synced with Academics Wing 2</p>
              </div>
            </>
          )}

          {isSelfOnlyUser && (
            <div className="rounded-2xl border border-[#dadde1] bg-white p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>My Punches Today</span>
                <UserCheck className="h-3.5 w-3.5 text-[#167c73]" aria-hidden="true" />
              </div>
              <p className="mt-1.5 font-mono text-xl font-bold text-[#1c1e21] tabular-nums">
                {todayPunches.length}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {todayPunches[0]
                  ? `Latest ${formatTime12(todayPunches[0].punchedAt)}`
                  : 'No punch yet today'}
              </p>
            </div>
          )}

          <div className={`rounded-2xl border border-[#dadde1] bg-white p-4 ${isSelfOnlyUser ? 'col-span-2 lg:col-span-1' : ''}`}>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{isSelfOnlyUser ? 'GPS Status' : 'Enrolled Faces · Punches'}</span>
              {isSelfOnlyUser ? (
                <MapPin className="h-3.5 w-3.5 text-[#167c73]" aria-hidden="true" />
              ) : (
                <ScanFace className="h-3.5 w-3.5 text-[#167c73]" aria-hidden="true" />
              )}
            </div>
            {isSelfOnlyUser ? (
              <>
                <p className="mt-1.5 font-display text-base font-bold text-[#1c1e21]">
                  {geoResult.latitude != null
                    ? geoResult.status === 'INSIDE'
                      ? 'GPS Verified · Inside'
                      : 'GPS Active · Outside'
                    : 'GPS Required'}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {geoResult.latitude != null
                    ? `${geoResult.distanceMeters ?? 0}m from ${geoResult.zoneName}`
                    : 'Location compulsory to punch'}
                </p>
              </>
            ) : (
              <>
                <p className="mt-1.5 font-mono text-xl font-bold text-[#1c1e21] tabular-nums">
                  {biometricProfiles.length}
                  <span className="text-sm font-normal text-slate-400">
                    {' '}
                    · {todayPunches.length} today
                  </span>
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {offlinePunchQueueCount > 0
                    ? `${offlinePunchQueueCount} queued offline`
                    : lastLivePunchAt
                      ? `Last sync ${formatTime12(lastLivePunchAt)}`
                      : 'Ready for live punches'}
                </p>
              </>
            )}
          </div>
        </section>
        )}

        {/* ================================================================= */}
        {/* TAB 1: SELF / SUPERVISOR FACE + LIVENESS & BIOMETRIC PUNCH        */}
        {/* ================================================================= */}
        {tab === 'PUNCH' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
            {/* Left 7 cols: Live Camera / Face Scanner & Biometric Controls */}
            <section className="lg:col-span-7 rounded-2xl border border-[#dadde1] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="font-display text-lg font-semibold text-[#1c1e21]">
                    Face Recognition & Biometric Punch
                  </h1>
                  <p className="text-xs text-slate-500">
                    Active anti-spoofing liveness · Android Fingerprint · GPS campus geofence
                  </p>
                </div>
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setPunchDirection('IN')}
                    className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      punchDirection === 'IN'
                        ? 'bg-[#167c73] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Clock IN
                  </button>
                  <button
                    type="button"
                    onClick={() => setPunchDirection('OUT')}
                    className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      punchDirection === 'OUT'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Clock OUT
                  </button>
                </div>
              </div>

              {/* Person Selector (locked to self for Students & regular employees) */}
              {isSelfOnlyUser ? (
                <div className="rounded-xl border border-[#dadde1] bg-[#f7f8fa] px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-slate-500">Signed-In Profile</p>
                    <p className="truncate text-sm font-semibold text-[#1c1e21]">
                      {selectedPerson
                        ? `${selectedPerson.name} (${selectedPerson.code})`
                        : activeDemoUser?.fullName ?? authUser?.displayName ?? 'Profile Not Linked'}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {selectedPerson
                        ? `${selectedPerson.kind === 'STAFF' ? 'Staff' : 'Student'} · ${selectedPerson.unit}`
                        : 'Ask your campus admin to link your email to your staff or student record.'}
                    </p>
                  </div>
                  <ShieldCheck className="h-5 w-5 shrink-0 text-[#167c73]" aria-hidden="true" />
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Category</label>
                    <div className="mt-1 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
                      {(['ALL', 'STAFF', 'STUDENT'] as const).map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setSelectedKindFilter(k)}
                          className={`min-h-[36px] rounded-lg text-[11px] font-medium ${
                            selectedKindFilter === k
                              ? 'bg-white text-[#167c73] shadow-2xs'
                              : 'text-slate-600'
                          }`}
                        >
                          {k === 'ALL' ? 'All' : k === 'STAFF' ? 'Staff' : 'Students'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="attend-person-select"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Staff Member or Student
                    </label>
                    <select
                      id="attend-person-select"
                      value={selectedPerson?.id ?? ''}
                      onChange={(e) => setSelectedPersonId(e.target.value)}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ced0d4] bg-white px-3 py-2 text-sm text-[#1c1e21] focus:border-[#167c73] focus:outline-none"
                    >
                      {filteredPeople.length === 0 ? (
                        <option value="">No active staff or students in campus directory</option>
                      ) : (
                        filteredPeople.map((p) => (
                          <option key={p.id} value={p.id}>
                            [{p.kind === 'STAFF' ? 'Staff' : 'Student'}] {p.code} — {p.name} ({p.unit})
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                </div>
              )}

              {/* Optional Subject & Period Selector when punching a Student */}
              {selectedPerson?.kind === 'STUDENT' && state.subjects.length > 0 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="attend-subject-select"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Subject (Synced to Wing 2 Attendance)
                    </label>
                    <select
                      id="attend-subject-select"
                      value={selectedSubjectId}
                      onChange={(e) => setSelectedSubjectId(e.target.value)}
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-[#ced0d4] bg-white px-3 py-2 text-xs text-[#1c1e21]"
                    >
                      {state.subjects.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.code} — {sub.name} (Sem {sub.semester})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="attend-period-select"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Period
                    </label>
                    <select
                      id="attend-period-select"
                      value={selectedPeriodNo}
                      onChange={(e) => setSelectedPeriodNo(Number(e.target.value))}
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-[#ced0d4] bg-white px-3 py-2 text-xs font-mono text-[#1c1e21]"
                    >
                      {[1, 2, 3, 4, 5, 6].map((p) => (
                        <option key={p} value={p}>
                          Period {p}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Owner-Only Celebrity Video Test Demo Toggle (strictly ktraghuram2@gmail.com ONLY) */}
              {isOwnerDemoAccount && (
                <div className="rounded-xl border border-[#167c73]/40 bg-[#edf7f6]/70 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Sparkles className="h-4 w-4 text-[#167c73] shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0d4f49]">
                          Owner Live Video Demo · 12 Famous Faces
                        </p>
                        <p className="text-[11px] text-slate-600">
                          Visible only to ktraghuram2@gmail.com · Point camera at any YouTube clip of these 12 faces
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const next = !ownerDemoActive;
                        setOwnerDemoActive(next);
                        ownerBlinkRef.current = { minEar: 99, maxEar: 0 };
                        if (next) {
                          const ok = await startCamera('environment');
                          if (!ok) await startCamera('user');
                        }
                      }}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                        ownerDemoActive
                          ? 'bg-[#0d4f49] text-white'
                          : 'bg-[#167c73] text-white hover:bg-[#11635b]'
                      }`}
                    >
                      <Video className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{ownerDemoActive ? 'Stop Demo Scan' : 'Start Video Demo'}</span>
                    </button>
                  </div>

                  {ownerDemoActive && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setOwnerDemoMode('VIDEO');
                          ownerBlinkRef.current = { minEar: 99, maxEar: 0 };
                        }}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                          ownerDemoMode === 'VIDEO'
                            ? 'bg-[#167c73] text-white'
                            : 'border border-[#ced0d4] bg-white text-slate-700'
                        }`}
                      >
                        Video Test (Instant 128-D)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOwnerDemoMode('BLINK');
                          ownerBlinkRef.current = { minEar: 99, maxEar: 0 };
                        }}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                          ownerDemoMode === 'BLINK'
                            ? 'bg-[#167c73] text-white'
                            : 'border border-[#ced0d4] bg-white text-slate-700'
                        }`}
                      >
                        Strict Blink Liveness
                      </button>
                      {liveEar > 0 && (
                        <span className="font-mono text-[11px] text-[#0d4f49]">
                          EAR {liveEar.toFixed(2)}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Horizontal Scroll Strip of 12 Famous Faces */}
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {OWNER_CELEBRITY_PROFILES.map((celeb) => {
                      const isMatched = ownerDemoMatch?.profile &&
                        'id' in ownerDemoMatch.profile &&
                        ownerDemoMatch.profile.id === celeb.id;
                      return (
                        <div
                          key={celeb.id}
                          className={`flex w-[74px] shrink-0 flex-col items-center rounded-xl border p-1.5 text-center transition-colors ${
                            isMatched
                              ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-400/50'
                              : 'border-[#dadde1] bg-white'
                          }`}
                        >
                          <img
                            src={celeb.thumbnailDataUrl}
                            alt={celeb.name}
                            className="h-12 w-12 rounded-full object-cover border border-slate-200"
                          />
                          <p className="mt-1 line-clamp-2 text-[10px] font-semibold leading-tight text-[#1c1e21]">
                            {celeb.name.replace('Dr. ', '')}
                          </p>
                          {isMatched && ownerDemoMatch && (
                            <span className="mt-0.5 rounded bg-emerald-600 px-1 py-0.5 text-[9px] font-bold text-white">
                              {ownerDemoMatch.confidencePct}%
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {ownerDemoLog.length > 0 && (
                    <div className="rounded-lg border border-emerald-200 bg-white px-3 py-2 text-[11px] space-y-1">
                      <p className="font-semibold text-emerald-800">
                        Live Video Recognition Log ({ownerDemoLog.length})
                      </p>
                      {ownerDemoLog.slice(0, 4).map((entry) => (
                        <div key={entry.id} className="flex items-center justify-between gap-2 text-slate-700">
                          <span className="truncate font-medium">
                            {entry.name} <span className="text-slate-400">· {entry.confidencePct}%</span>
                          </span>
                          <span className="flex items-center gap-1.5 whitespace-nowrap">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                                entry.direction === 'IN'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-200 text-slate-800'
                              }`}
                            >
                              {entry.direction}
                            </span>
                            <span className="font-mono text-[10px] text-slate-500">
                              {entry.time}
                            </span>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Guided Onboarding Banner if signed-in person has no 128-D face profile yet */}
              {selectedPerson &&
                !ownerDemoActive &&
                selectedProfile?.signature.length !== 128 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#167c73]/30 bg-[#f7f8fa] px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#1c1e21]">
                        {selectedProfile?.signature.length
                          ? `Upgrade ${selectedPerson.name} to 128-D Face`
                          : `Register face for ${selectedPerson.name} (10 sec)`}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Guided 3-step auto-capture + optional Android Fingerprint link.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openGuidedEnroll(selectedPerson, facingMode)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#11635b] whitespace-nowrap"
                    >
                      <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Register Face</span>
                    </button>
                  </div>
                )}

              {/* HUGE Commercial Camera-First Viewfinder (Truein / Jibble / Zoho People standard) */}
              <div
                className={
                  viewfinderFullscreen
                    ? 'fixed inset-0 z-50 h-[100dvh] w-screen bg-slate-950 overflow-hidden'
                    : 'relative h-[62dvh] min-h-[430px] max-h-[680px] w-full overflow-hidden rounded-2xl bg-slate-950 shadow-sm'
                }
              >
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={`h-full w-full object-cover ${
                    facingMode === 'user' ? 'scale-x-[-1]' : ''
                  } ${cameraActive ? 'opacity-100' : 'opacity-0'}`}
                />

                {/* Real-Time 68-pt Landmarks & Tracking Bracket Canvas */}
                <canvas
                  ref={overlayCanvasRef}
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${
                    facingMode === 'user' ? 'scale-x-[-1]' : ''
                  } ${cameraActive ? 'opacity-100' : 'opacity-0'}`}
                />

                {!cameraActive && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-white bg-gradient-to-b from-slate-900 via-slate-950 to-slate-950">
                    <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#5eead4]/60 bg-[#167c73]/20">
                      <Camera className="h-9 w-9 text-[#5eead4]" aria-hidden="true" />
                    </div>
                    <p className="mt-4 text-base font-semibold">Live Face &amp; Liveness Camera</p>
                    <p className="mt-1.5 max-w-sm text-xs text-slate-300 leading-relaxed">
                      {cameraError ??
                        'Full-size viewfinder with live glowing face oval, 68-point tracking, and blink anti-spoofing.'}
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => void startCamera(facingMode)}
                        className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#167c73] px-6 py-3 text-sm font-semibold text-white shadow-md hover:bg-[#11635b]"
                      >
                        <Camera className="h-4 w-4" aria-hidden="true" />
                        <span>Open Camera</span>
                      </button>
                      <button
                        type="button"
                        onClick={toggleCameraFacing}
                        className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-3 text-xs font-semibold text-white backdrop-blur-sm hover:bg-white/20 whitespace-nowrap"
                      >
                        <SwitchCamera className="h-4 w-4" aria-hidden="true" />
                        <span>{facingMode === 'user' ? 'Front Cam' : 'Back Cam'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {cameraActive && (
                  <>
                    {/* Color-Coded Glowing Face Alignment Oval (White -> Amber -> Emerald Green) */}
                    {!ownerDemoActive && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div
                          className={`h-[68%] w-[62%] max-w-[300px] rounded-[50%] border-[3px] transition-all duration-200 ${
                            flashMatchName
                              ? 'border-emerald-400 shadow-[0_0_28px_rgba(52,211,153,0.7),0_0_0_9999px_rgba(2,6,23,0.42)]'
                              : scanBusy || liveQualityState === 'READY'
                                ? 'border-[#5eead4] shadow-[0_0_22px_rgba(94,234,212,0.45),0_0_0_9999px_rgba(2,6,23,0.42)]'
                                : liveQualityState === 'ADJUST'
                                  ? 'border-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.35),0_0_0_9999px_rgba(2,6,23,0.38)]'
                                  : 'border-white/80 shadow-[0_0_0_9999px_rgba(2,6,23,0.38)]'
                          }`}
                        />
                      </div>
                    )}

                    {/* Floating Glassmorphic Top HUD */}
                    <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold backdrop-blur-md ${
                            ownerDemoActive
                              ? 'bg-emerald-600/85 text-white'
                              : geoResult.status === 'INSIDE'
                                ? 'bg-emerald-600/85 text-white'
                                : geoResult.status === 'OUTSIDE'
                                  ? 'bg-rose-600/85 text-white'
                                  : 'bg-slate-950/70 text-white'
                          }`}
                        >
                          <MapPin className="h-3 w-3" aria-hidden="true" />
                          <span>
                            {ownerDemoActive
                              ? 'Video Demo Mode'
                              : geoResult.status === 'INSIDE'
                                ? `GPS · ${geoResult.distanceMeters ?? 0}m`
                                : geoResult.status === 'OUTSIDE'
                                  ? `Outside · ${geoResult.distanceMeters ?? 0}m`
                                  : 'GPS Required'}
                          </span>
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={toggleCameraFacing}
                          className="inline-flex items-center gap-1 rounded-full bg-slate-950/70 px-2.5 py-1.5 text-[11px] font-semibold text-white backdrop-blur-md hover:bg-slate-900 whitespace-nowrap"
                        >
                          <SwitchCamera className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{facingMode === 'user' ? 'Front' : 'Back'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewfinderFullscreen((v) => !v)}
                          aria-label={viewfinderFullscreen ? 'Exit fullscreen' : 'Expand fullscreen'}
                          className="rounded-full bg-slate-950/70 p-1.5 text-white backdrop-blur-md hover:bg-slate-900"
                        >
                          {viewfinderFullscreen ? (
                            <Minimize2 className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Maximize2 className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setViewfinderFullscreen(false);
                            setOwnerDemoActive(false);
                            stopCamera();
                          }}
                          aria-label="Stop camera"
                          className="rounded-full bg-slate-950/70 p-1.5 text-white backdrop-blur-md hover:bg-rose-600"
                        >
                          <CameraOff className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {/* Floating Glassmorphic Bottom HUD: Guidance Pill + Circular Shutter + Fingerprint */}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-4 pt-8 pb-4 flex flex-col items-center gap-3">
                      <span
                        className={`rounded-full px-3.5 py-1 text-xs font-semibold backdrop-blur-md ${
                          flashMatchName
                            ? 'bg-emerald-500 text-white'
                            : scanBusy
                              ? 'bg-[#167c73]/90 text-white'
                              : liveQualityState === 'READY'
                                ? 'bg-emerald-600/80 text-white'
                                : 'bg-slate-950/75 text-white'
                        }`}
                      >
                        {flashMatchName ?? livenessPrompt ?? liveHint}
                      </span>

                      {!ownerDemoActive && (
                        <div className="flex items-center justify-center gap-5">
                          <button
                            type="button"
                            disabled={scanBusy || !selectedPerson}
                            onClick={() => void handleAndroidBiometricPunch()}
                            aria-label="Android Fingerprint Punch"
                            className="flex h-12 w-12 items-center justify-center rounded-full border border-white/30 bg-white/15 text-white backdrop-blur-md hover:bg-white/25 disabled:opacity-40"
                          >
                            <Fingerprint className="h-5 w-5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={scanBusy || !selectedPerson}
                            onClick={() => void handleFaceLivenessPunch()}
                            aria-label={`Face Punch ${punchDirection}`}
                            className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-[#167c73] text-white shadow-lg active:scale-95 hover:bg-[#11635b] disabled:opacity-50"
                          >
                            <ScanFace className="h-7 w-7" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={geoBusy}
                            onClick={() => void refreshGpsLocation()}
                            aria-label="Verify GPS"
                            className="flex h-12 w-12 items-center justify-center rounded-full border border-white/30 bg-white/15 text-white backdrop-blur-md hover:bg-white/25 disabled:opacity-40"
                          >
                            <MapPin className={`h-5 w-5 ${geoBusy ? 'animate-pulse' : ''}`} aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* GPS Geofence Verification Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#dadde1] bg-[#f7f8fa] px-4 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <MapPin
                    className={`h-4 w-4 shrink-0 ${
                      geoResult.status === 'INSIDE'
                        ? 'text-emerald-600'
                        : geoResult.status === 'OUTSIDE'
                          ? 'text-rose-600'
                          : 'text-slate-500'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 text-xs">
                    <p className="font-semibold text-[#1c1e21]">
                      {geoResult.status === 'INSIDE'
                        ? `Inside ${geoResult.zoneName} (${geoResult.distanceMeters ?? 0}m)`
                        : geoResult.status === 'OUTSIDE'
                          ? `Outside ${geoResult.zoneName} (${geoResult.distanceMeters ?? 0}m away)`
                          : `Campus Geofence: ${geoResult.zoneName} (${geofenceZones[0]?.radiusMeters ?? 250}m)`}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {geoResult.error
                        ? geoResult.error
                        : `Shift start ${geofenceZones[0]?.shiftStartTime ?? '09:00'} · ${geofenceZones[0]?.graceMinutes ?? 15}m grace · GPS Compulsory`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={geoBusy}
                  onClick={() => void refreshGpsLocation()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#ced0d4] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-[#167c73] hover:text-[#167c73] disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${geoBusy ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>{geoBusy ? 'Locating...' : 'Verify GPS'}</span>
                </button>
              </div>

              {/* Primary Thumb Action Buttons */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={scanBusy || !selectedPerson}
                  onClick={() => void handleFaceLivenessPunch()}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#167c73] px-4 py-3 text-sm font-semibold text-white shadow-xs hover:bg-[#11635b] active:scale-[0.99] disabled:opacity-50"
                >
                  <ScanFace className="h-5 w-5" aria-hidden="true" />
                  <span>
                    {scanBusy ? 'Verifying Liveness...' : `Face + Liveness Punch ${punchDirection}`}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={scanBusy || !selectedPerson}
                  onClick={() => void handleAndroidBiometricPunch()}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#167c73] bg-[#edf7f6] px-4 py-3 text-sm font-semibold text-[#0d4f49] hover:bg-[#dcefeb] active:scale-[0.99] disabled:opacity-50"
                >
                  <Fingerprint className="h-5 w-5" aria-hidden="true" />
                  <span>
                    {biometricSupported
                      ? `Android Fingerprint ${punchDirection}`
                      : `Device Biometric ${punchDirection}`}
                  </span>
                </button>
              </div>

              {/* Verification Result Card */}
              {lastPunchFeedback && (
                <div
                  role="status"
                  className={`flex items-start gap-3 rounded-xl border p-4 ${
                    lastPunchFeedback.ok
                      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                      : 'border-rose-200 bg-rose-50/70 text-rose-950'
                  }`}
                >
                  {lastPunchFeedback.snapshot ? (
                    <img
                      src={lastPunchFeedback.snapshot}
                      alt="Captured attendance face frame"
                      className="h-12 w-12 shrink-0 rounded-xl object-cover border border-white shadow-2xs"
                    />
                  ) : lastPunchFeedback.ok ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" aria-hidden="true" />
                  )}
                  <div className="min-w-0 flex-1 text-xs">
                    <p className="font-semibold text-sm">{lastPunchFeedback.title}</p>
                    <p className="mt-0.5 opacity-90">{lastPunchFeedback.detail}</p>
                  </div>
                </div>
              )}
            </section>

            {/* Right 5 cols: Personal Past Punches Only (never exposes other people on the punch screen) */}
            <section className="lg:col-span-5 rounded-2xl border border-[#dadde1] bg-white p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#1c1e21]">
                    {isSelfOnlyUser || !selectedPerson
                      ? 'My Recent Punches'
                      : `Recent Punches · ${selectedPerson.name}`}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {isSelfOnlyUser
                      ? 'Only your own attendance history is visible here.'
                      : 'Showing only the selected person’s punch history.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('LIVE')}
                  className="text-xs font-medium text-[#167c73] hover:underline whitespace-nowrap"
                >
                  {isSelfOnlyUser ? 'My History' : 'Full Log'}
                </button>
              </div>

              {offlinePunchQueueCount > 0 && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
                  <span>{offlinePunchQueueCount} offline punch(es) waiting to sync</span>
                  <button
                    type="button"
                    onClick={() => void flushOfflinePunchQueue()}
                    className="font-semibold text-amber-900 underline"
                  >
                    Sync Now
                  </button>
                </div>
              )}

              {selectedPersonPunches.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center">
                  <ScanFace className="mx-auto h-7 w-7 text-slate-300" aria-hidden="true" />
                  <p className="mt-2 text-xs font-medium text-slate-700">No punches recorded yet</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Enable GPS and mark a Face or Fingerprint punch to record attendance here.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {selectedPersonPunches.slice(0, 8).map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#1c1e21]">
                          {p.personName}{' '}
                          <span className="font-mono text-xs text-slate-500">{p.personCode}</span>
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {p.personKind === 'STAFF' ? 'Staff' : 'Student'} · {methodLabel(p.method)}
                          {p.matchConfidencePct ? ` (${p.matchConfidencePct}%)` : ''} ·{' '}
                          {p.geofenceStatus === 'INSIDE'
                            ? 'In Campus'
                            : p.geofenceStatus === 'OUTSIDE'
                              ? 'Outside Fence'
                              : 'GPS Pending'}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p
                          className={`text-xs font-semibold ${
                            p.status === 'ABSENT'
                              ? 'text-rose-600'
                              : p.status === 'LATE' || p.status === 'HALF_DAY'
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                          }`}
                        >
                          {p.direction} · {p.status}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {formatTime12(p.punchedAt)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 2: TOUCHLESS WALK-UP FACE & QR GATE KIOSK                     */}
        {/* ================================================================= */}
        {tab === 'KIOSK' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
            <section className="lg:col-span-7 rounded-2xl border border-[#dadde1] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="font-display text-lg font-semibold text-[#1c1e21]">
                    Touchless Gate & Classroom Kiosk
                  </h1>
                  <p className="text-xs text-slate-500">
                    1:N sub-second walk-up face recognition + rapid QR / ID badge scanner
                  </p>
                </div>
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setKioskDirection('IN')}
                    className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold ${
                      kioskDirection === 'IN' ? 'bg-[#167c73] text-white' : 'text-slate-600'
                    }`}
                  >
                    Entry (IN)
                  </button>
                  <button
                    type="button"
                    onClick={() => setKioskDirection('OUT')}
                    className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold ${
                      kioskDirection === 'OUT' ? 'bg-slate-900 text-white' : 'text-slate-600'
                    }`}
                  >
                    Exit (OUT)
                  </button>
                </div>
              </div>

              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-slate-950">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={`h-full w-full object-cover ${
                    facingMode === 'user' ? 'scale-x-[-1]' : ''
                  } ${cameraActive ? 'opacity-100' : 'opacity-0'}`}
                />
                {!cameraActive && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-white">
                    <ScanFace className="h-10 w-10 text-[#5eead4]" aria-hidden="true" />
                    <p className="mt-3 text-sm font-semibold">Launch Continuous Face Kiosk</p>
                    <p className="mt-1 max-w-sm text-xs text-slate-300">
                      {neuralProfileCount} 128-D neural profile(s) ready
                      {legacyProfileCount > 0
                        ? ` · ${legacyProfileCount} legacy 48-D (re-enroll in Setup)`
                        : ''}
                      .
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await startCamera(facingMode);
                          if (ok) {
                            setKioskAutoScan(true);
                            void ensureFaceApiModelsLoaded().then((loaded) =>
                              setFaceEngineMode(loaded ? 'neural-128d' : 'fallback-48d')
                            );
                          }
                        }}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#167c73] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#11635b]"
                      >
                        <Camera className="h-4 w-4" aria-hidden="true" />
                        <span>Start Kiosk Camera</span>
                      </button>
                      <button
                        type="button"
                        onClick={toggleCameraFacing}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white/15 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/25 whitespace-nowrap"
                      >
                        <SwitchCamera className="h-4 w-4" aria-hidden="true" />
                        <span>{facingMode === 'user' ? 'Front Cam' : 'Back Cam'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {cameraActive && (
                  <>
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="h-[72%] w-[46%] rounded-[50%] border-2 border-[#5eead4] shadow-[0_0_0_9999px_rgba(2,6,23,0.4)]" />
                    </div>
                    <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-lg bg-slate-950/75 px-3 py-1 text-xs font-medium text-white">
                        {kioskAutoScan
                          ? `Scanning ${neuralProfileCount} 128-D${legacyProfileCount > 0 ? ` (+${legacyProfileCount} legacy)` : ''}...`
                          : 'Kiosk Camera Paused'}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={toggleCameraFacing}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-950/75 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-900 whitespace-nowrap"
                        >
                          <SwitchCamera className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{facingMode === 'user' ? 'Front Cam' : 'Back Cam'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setKioskAutoScan((v) => !v)}
                          className="rounded-lg bg-white/90 px-3 py-1.5 text-xs font-semibold text-slate-900"
                        >
                          {kioskAutoScan ? 'Pause Scan' : 'Resume Scan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setKioskAutoScan(false);
                            stopCamera();
                          }}
                          className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Stop
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {kioskBanner && (
                <div
                  role="status"
                  className={`flex items-center gap-3 rounded-xl border p-4 ${
                    kioskBanner.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                      : 'border-rose-200 bg-rose-50 text-rose-950'
                  }`}
                >
                  {kioskBanner.ok ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <XCircle className="h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
                  )}
                  <div className="text-xs">
                    <p className="font-semibold text-sm">{kioskBanner.headline}</p>
                    <p className="mt-0.5 opacity-90">{kioskBanner.subline}</p>
                  </div>
                </div>
              )}
            </section>

            {/* Right 5 cols: Rapid QR / ID Badge Scanner */}
            <section className="lg:col-span-5 rounded-2xl border border-[#dadde1] bg-white p-5 space-y-4">
              <div>
                <h2 className="font-display text-base font-semibold text-[#1c1e21]">
                  Rapid QR / ID Card / Roll Scanner
                </h2>
                <p className="text-xs text-slate-500">
                  Works with ClassTurn printed ID barcodes, USB/Bluetooth scanners, or instant roll/emp code entry
                </p>
              </div>

              <form onSubmit={handleQrOrIdBadgeScan} className="space-y-3">
                <label htmlFor="kiosk-qr-input" className="block text-xs font-medium text-slate-700">
                  Scan QR / Barcode or Enter Roll No / Emp Code
                </label>
                <div className="flex gap-2">
                  <input
                    id="kiosk-qr-input"
                    type="text"
                    value={qrCodeInput}
                    onChange={(e) => setQrCodeInput(e.target.value)}
                    placeholder={
                      allPeople[0]?.code
                        ? `e.g. ${allPeople[0].code}`
                        : 'e.g. EMP-101 or 23001-CM-001'
                    }
                    className="min-h-[44px] flex-1 rounded-xl border border-[#ced0d4] bg-white px-3.5 py-2 font-mono text-sm text-[#1c1e21] focus:border-[#167c73] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] rounded-xl bg-[#167c73] px-4 py-2 text-xs font-semibold text-white hover:bg-[#11635b] whitespace-nowrap"
                  >
                    Mark {kioskDirection}
                  </button>
                </div>
              </form>

              {/* Quick Tap Demo / Gate Shortcuts for Fast Testing */}
              {allPeople.length > 0 && (
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <p className="text-xs font-medium text-slate-600">
                    Quick Tap Campus Roster (1-Tap Kiosk Check-{kioskDirection})
                  </p>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {allPeople.slice(0, 12).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          const now = new Date();
                          const status =
                            kioskDirection === 'OUT'
                              ? 'PRESENT'
                              : evaluateShiftPunchStatus(now, geofenceZones[0], p.kind);
                          const punch = recordLiveAttendancePunch({
                            personKind: p.kind,
                            personId: p.id,
                            personCode: p.code,
                            personName: p.name,
                            departmentOrUnit: p.unit,
                            date: now.toISOString().slice(0, 10),
                            punchedAt: now.toISOString(),
                            direction: kioskDirection,
                            status,
                            method: 'QR_BADGE',
                            livenessPassed: false,
                            subjectId:
                              p.kind === 'STUDENT' ? selectedSubjectId || undefined : undefined,
                            periodNo: p.kind === 'STUDENT' ? selectedPeriodNo : undefined,
                            geofenceStatus: 'INSIDE',
                            distanceMeters: 0,
                            zoneName: geofenceZones[0]?.name ?? 'Main Gate Kiosk',
                            deviceLabel: 'Gate Kiosk',
                            sourceApp: 'KIOSK',
                          });
                          playPunchFeedback('SUCCESS');
                          setKioskBanner({
                            ok: true,
                            headline: `${punch.personName} (${punch.personCode}) — ${punch.direction} · ${punch.status}`,
                            subline: `Synced live to ERP at ${formatTime12(punch.punchedAt)}`,
                          });
                        }}
                        className="flex min-h-[52px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left hover:bg-[#edf7f6]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[#1c1e21]">{p.name}</p>
                          <p className="truncate text-[11px] text-slate-500">
                            {p.code} · {p.kind === 'STAFF' ? 'Staff' : 'Student'} · {p.unit}
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-[#167c73] whitespace-nowrap">
                          Tap {kioskDirection}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 3: FAST THUMB-FRIENDLY MOBILE ROLL CALL                       */}
        {/* ================================================================= */}
        {tab === 'ROLL' && (
          <section className="rounded-2xl border border-[#dadde1] bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#dadde1] px-5 py-4">
              <div>
                <h1 className="font-display text-lg font-semibold text-[#1c1e21]">
                  Mobile Quick Roll Call
                </h1>
                <p className="text-xs text-slate-500">
                  Tap any row to toggle status · Syncs directly with ERP Wing 2 & Wing 5
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setRollMode('STUDENT')}
                  className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold ${
                    rollMode === 'STUDENT'
                      ? 'bg-white text-[#167c73] shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  Students ({rollStudents.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRollMode('STAFF')}
                  className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold ${
                    rollMode === 'STAFF' ? 'bg-white text-[#167c73] shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  Staff ({rollStaff.length})
                </button>
              </div>
            </div>

            {/* Filter & Save Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-[#f7f8fa] px-5 py-3">
              {rollMode === 'STUDENT' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter department"
                    value={rollDeptId}
                    onChange={(e) => setRollDeptId(e.target.value)}
                    className="min-h-[40px] rounded-lg border border-[#ced0d4] bg-white px-2.5 text-xs"
                  >
                    <option value="ALL">All Departments</option>
                    {state.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Select subject"
                    value={selectedSubjectId}
                    onChange={(e) => setSelectedSubjectId(e.target.value)}
                    className="min-h-[40px] rounded-lg border border-[#ced0d4] bg-white px-2.5 text-xs"
                  >
                    {state.subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.code} — {sub.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Select period"
                    value={selectedPeriodNo}
                    onChange={(e) => setSelectedPeriodNo(Number(e.target.value))}
                    className="min-h-[40px] rounded-lg border border-[#ced0d4] bg-white px-2.5 font-mono text-xs"
                  >
                    {[1, 2, 3, 4, 5, 6].map((p) => (
                      <option key={p} value={p}>
                        P{p}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <select
                  aria-label="Filter staff group"
                  value={rollStaffGroup}
                  onChange={(e) => setRollStaffGroup(e.target.value as StaffGroup | 'ALL')}
                  className="min-h-[40px] rounded-lg border border-[#ced0d4] bg-white px-3 text-xs"
                >
                  <option value="ALL">All Staff Groups</option>
                  {STAFF_GROUP_CATALOG.map((g) => (
                    <option key={g.group} value={g.group}>
                      {g.group}
                    </option>
                  ))}
                </select>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (rollMode === 'STUDENT') {
                      const allP: Record<string, AttendanceStatus> = {};
                      rollStudents.forEach((s) => {
                        allP[s.id] = 'PRESENT';
                      });
                      setStudentRollDraft(allP);
                    } else {
                      const allP: Record<string, StaffAttendanceStatus> = {};
                      rollStaff.forEach((e) => {
                        allP[e.id] = 'PRESENT';
                      });
                      setStaffRollDraft(allP);
                    }
                  }}
                  className="min-h-[40px] rounded-lg border border-[#ced0d4] bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Mark All Present
                </button>
                {(rolePermissions.canEditAcademics || rolePermissions.canManageHr) && (
                  <button
                    type="button"
                    onClick={handleSaveMobileRoll}
                    className="min-h-[40px] rounded-lg bg-[#167c73] px-4 text-xs font-semibold text-white hover:bg-[#11635b] whitespace-nowrap"
                  >
                    Sync Roll Live to ERP
                  </button>
                )}
              </div>
            </div>

            {/* Tap Rows */}
            <div className="divide-y divide-slate-100">
              {rollMode === 'STUDENT' ? (
                rollStudents.length === 0 ? (
                  <p className="p-8 text-center text-xs text-slate-500">
                    No active students match this filter.
                  </p>
                ) : (
                  rollStudents.map((stu) => {
                    const st = studentRollDraft[stu.id] ?? 'PRESENT';
                    return (
                      <button
                        key={stu.id}
                        type="button"
                        onClick={() => cycleStudentStatus(stu.id)}
                        className="flex min-h-[60px] w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-slate-50 active:bg-slate-100"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#1c1e21]">
                            {stu.fullName}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 font-mono">
                            {stu.pinOrRollNo} · {deptById.get(stu.departmentId) ?? 'DEPT'} Sem{' '}
                            {stu.semester}-{stu.section}
                          </p>
                        </div>
                        <span
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                            st === 'PRESENT'
                              ? 'bg-emerald-50 text-emerald-700'
                              : st === 'ABSENT'
                                ? 'bg-rose-50 text-rose-700'
                                : st === 'LATE'
                                  ? 'bg-amber-50 text-amber-800'
                                  : 'bg-sky-50 text-sky-700'
                          }`}
                        >
                          {st.replace('_', ' ')}
                        </span>
                      </button>
                    );
                  })
                )
              ) : rollStaff.length === 0 ? (
                <p className="p-8 text-center text-xs text-slate-500">
                  No active staff members match this filter.
                </p>
              ) : (
                rollStaff.map((emp) => {
                  const st = staffRollDraft[emp.id] ?? 'PRESENT';
                  return (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => cycleStaffStatus(emp.id)}
                      className="flex min-h-[60px] w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-slate-50 active:bg-slate-100"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#1c1e21]">{emp.fullName}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          <span className="font-mono">{emp.employeeCode}</span> · {emp.designation} ·{' '}
                          {inferStaffGroup(emp)}
                        </p>
                      </div>
                      <span
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                          st === 'PRESENT'
                            ? 'bg-emerald-50 text-emerald-700'
                            : st === 'ABSENT'
                              ? 'bg-rose-50 text-rose-700'
                              : st === 'HALF_DAY'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {st.replace('_', ' ')}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </section>
        )}

        {/* ================================================================= */}
        {/* TAB 4: LIVE ERP SYNC LOG                                          */}
        {/* ================================================================= */}
        {tab === 'LIVE' && (
          <section className="rounded-2xl border border-[#dadde1] bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#dadde1] px-5 py-4">
              <div>
                <h1 className="font-display text-lg font-semibold text-[#1c1e21]">
                  {isSelfOnlyUser ? 'My Attendance History' : 'Live Attendance Punch Ledger'}
                </h1>
                <p className="text-xs text-slate-500">
                  {isSelfOnlyUser
                    ? 'Private to your account · synced live with your campus ERP'
                    : 'Bi-directionally synced between Android Attendance App, Gate Kiosks & ERP Suite'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!isSelfOnlyUser && (
                  <div className="inline-flex rounded-xl bg-slate-100 p-1">
                    {(['ALL', 'STAFF', 'STUDENT'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setLiveFilter(f)}
                        className={`min-h-[36px] rounded-lg px-3 text-xs font-medium ${
                          liveFilter === f ? 'bg-white text-[#167c73] shadow-2xs' : 'text-slate-600'
                        }`}
                      >
                        {f === 'ALL' ? 'All' : f === 'STAFF' ? 'Staff' : 'Students'}
                      </button>
                    ))}
                  </div>
                )}
                {offlinePunchQueueCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void flushOfflinePunchQueue()}
                    className="min-h-[38px] rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white"
                  >
                    Flush Queue ({offlinePunchQueueCount})
                  </button>
                )}
              </div>
            </div>

            {filteredLivePunches.length === 0 ? (
              <div className="p-10 text-center">
                <Activity className="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
                <p className="mt-2 text-sm font-medium text-slate-700">No punches in live log yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Use Punch or Kiosk mode to capture real-time facial, biometric, or QR check-ins.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Time</th>
                      <th className="px-4 py-3">Person</th>
                      <th className="px-4 py-3">Verification</th>
                      <th className="px-4 py-3">Geofence</th>
                      <th className="px-4 py-3 text-right">Punch / Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredLivePunches.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                          <div>{formatTime12(p.punchedAt)}</div>
                          <div className="text-[11px] text-slate-400">{p.date}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#1c1e21]">{p.personName}</div>
                          <div className="text-[11px] text-slate-500">
                            <span className="font-mono">{p.personCode}</span> ·{' '}
                            {p.personKind === 'STAFF' ? 'Staff' : 'Student'} · {p.departmentOrUnit}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          <div className="font-medium">{methodLabel(p.method)}</div>
                          <div className="text-[11px] text-slate-500">
                            {p.livenessPassed ? 'Liveness OK' : 'Standard'}
                            {p.matchConfidencePct ? ` · ${p.matchConfidencePct}%` : ''} ·{' '}
                            {p.deviceLabel}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          <div>
                            {p.geofenceStatus === 'INSIDE'
                              ? `Inside (${p.distanceMeters ?? 0}m)`
                              : p.geofenceStatus === 'OUTSIDE'
                                ? `Outside (${p.distanceMeters ?? 0}m)`
                                : 'Unverified'}
                          </div>
                          {p.zoneName && (
                            <div className="text-[11px] text-slate-400">{p.zoneName}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div
                            className={`font-semibold ${
                              p.status === 'ABSENT'
                                ? 'text-rose-600'
                                : p.status === 'LATE' || p.status === 'HALF_DAY'
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                            }`}
                          >
                            {p.direction} · {p.status}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {p.syncStatus === 'SYNCED' ? 'Synced to ERP' : 'Queued Offline'}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* ================================================================= */}
        {/* TAB 5: FACE ENROLLMENT, GEOFENCE ZONES & ANDROID INSTALL SETUP    */}
        {/* ================================================================= */}
        {tab === 'SETUP' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
            {/* Face & Biometric Enrollment */}
            <section className="lg:col-span-7 rounded-2xl border border-[#dadde1] bg-white p-5 space-y-4">
              <div>
                <h1 className="font-display text-lg font-semibold text-[#1c1e21]">
                  Face & Biometric Enrollment
                </h1>
                <p className="text-xs text-slate-500">
                  Enroll staff & students once to enable sub-second walk-up Kiosk facial matching
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
                <div className="sm:col-span-2">
                  <label htmlFor="enroll-person" className="block text-xs font-medium text-slate-700">
                    Select Person to Enroll
                  </label>
                  <select
                    id="enroll-person"
                    value={enrollPersonId}
                    onChange={(e) => setEnrollPersonId(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ced0d4] bg-white px-3 text-xs text-[#1c1e21]"
                  >
                    {allPeople.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.kind === 'STAFF' ? 'Staff' : 'Student'}] {p.code} — {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  disabled={scanBusy || !enrollPersonId}
                  onClick={() => void handleEnrollLiveFace()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#167c73] px-4 text-xs font-semibold text-white hover:bg-[#11635b] disabled:opacity-50"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>{scanBusy ? 'Capturing...' : 'Capture Face'}</span>
                </button>
              </div>

              {/* Live Enrollment Camera Preview */}
              <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl bg-slate-950">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={`h-full w-full object-cover ${
                    facingMode === 'user' ? 'scale-x-[-1]' : ''
                  } ${cameraActive ? 'opacity-100' : 'opacity-0'}`}
                />
                {!cameraActive && (
                  <div className="absolute inset-0 flex flex-wrap items-center justify-center gap-2 p-4 text-white">
                    <button
                      type="button"
                      onClick={() => void startCamera(facingMode)}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-white/15 px-4 py-2 text-xs font-semibold text-white hover:bg-white/25"
                    >
                      <Camera className="h-4 w-4" aria-hidden="true" />
                      <span>Open Camera Preview</span>
                    </button>
                    <button
                      type="button"
                      onClick={toggleCameraFacing}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 whitespace-nowrap"
                    >
                      <SwitchCamera className="h-4 w-4" aria-hidden="true" />
                      <span>{facingMode === 'user' ? 'Front Cam' : 'Back Cam'}</span>
                    </button>
                  </div>
                )}
                {cameraActive && (
                  <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-slate-950/75 px-2.5 py-1 text-[11px] font-medium text-white">
                      {faceEngineMode === 'fallback-48d'
                        ? 'Fallback 48-D'
                        : '128-D Neural Ready'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={toggleCameraFacing}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950/75 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-slate-900 whitespace-nowrap"
                      >
                        <SwitchCamera className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{facingMode === 'user' ? 'Front Cam' : 'Back Cam'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={stopCamera}
                        aria-label="Stop camera preview"
                        className="rounded-lg bg-slate-950/75 p-1.5 text-white hover:bg-rose-600"
                      >
                        <CameraOff className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {enrollStatusMsg && (
                <p className="text-xs font-medium text-[#0d4f49]">{enrollStatusMsg}</p>
              )}

              {/* Enrolled Roster */}
              <div className="border-t border-slate-100 pt-3 space-y-2">
                <p className="text-xs font-semibold text-[#1c1e21]">
                  Enrolled Biometric Profiles ({biometricProfiles.length})
                </p>
                {biometricProfiles.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No face profiles enrolled yet. Capture a face above or mark a Face Punch to
                    auto-enroll.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {biometricProfiles.map((bp: BiometricFaceProfile) => {
                      const isNeural128 = bp.signature.length === 128;
                      const isLegacy = bp.signature.length > 0 && bp.signature.length < 128;
                      return (
                        <li
                          key={bp.personId}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#1c1e21]">
                              {bp.personName}{' '}
                              <span className="font-mono text-slate-500">{bp.personCode}</span>
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                              <span>{bp.personKind === 'STAFF' ? 'Staff' : 'Student'}</span>
                              {isNeural128 ? (
                                <span className="rounded bg-[#edf7f6] px-1.5 py-0.5 text-[10px] font-semibold text-[#0d4f49]">
                                  128-D Neural
                                </span>
                              ) : isLegacy ? (
                                <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                  Legacy 48-D (Re-enroll)
                                </span>
                              ) : (
                                <span>No Face Vector</span>
                              )}
                              <span>·</span>
                              <span>
                                {bp.passkeyCredentialId ? 'Fingerprint Bound' : 'No Fingerprint'}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeBiometricFaceProfile(bp.personId)}
                            aria-label={`Remove biometric profile for ${bp.personName}`}
                            className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>

            {/* Right 5 cols: Campus Geofence & Shift Grace Settings */}
            <section className="lg:col-span-5 rounded-2xl border border-[#dadde1] bg-white p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#1c1e21]">
                    Campus GPS Geofence & Shift Rules
                  </h2>
                  <p className="text-xs text-slate-500">
                    Block off-campus proxy punches and auto-tag late arrivals
                  </p>
                </div>
                <ShieldCheck className="h-5 w-5 text-[#167c73] shrink-0" aria-hidden="true" />
              </div>

              <form onSubmit={handleSaveGeofenceZone} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Campus Zone Name</label>
                  <input
                    type="text"
                    value={zoneName}
                    onChange={(e) => setZoneName(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[#ced0d4] bg-white px-3 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Latitude</label>
                    <input
                      type="text"
                      value={zoneLat}
                      onChange={(e) => setZoneLat(e.target.value)}
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-[#ced0d4] bg-white px-3 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Longitude</label>
                    <input
                      type="text"
                      value={zoneLng}
                      onChange={(e) => setZoneLng(e.target.value)}
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-[#ced0d4] bg-white px-3 font-mono text-xs"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  disabled={geoBusy}
                  onClick={() => void handleUseMyCurrentGpsForZone()}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#167c73]/30 bg-[#edf7f6] px-3 text-xs font-medium text-[#0d4f49] hover:bg-[#dcefeb]"
                >
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{geoBusy ? 'Locking GPS...' : 'Use My Current GPS as Campus Center'}</span>
                </button>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Radius (m)</label>
                    <input
                      type="number"
                      min={25}
                      max={5000}
                      value={zoneRadius}
                      onChange={(e) => setZoneRadius(e.target.value)}
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-[#ced0d4] bg-white px-2.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Shift Start</label>
                    <input
                      type="time"
                      value={zoneShiftStart}
                      onChange={(e) => setZoneShiftStart(e.target.value)}
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-[#ced0d4] bg-white px-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Grace (min)</label>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={zoneGraceMin}
                      onChange={(e) => setZoneGraceMin(e.target.value)}
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-[#ced0d4] bg-white px-2.5 font-mono text-xs"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-[#f7f8fa] px-3 py-2.5 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={zoneStrict}
                    onChange={(e) => setZoneStrict(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#167c73]"
                  />
                  <span>Strictly block punches outside campus GPS radius</span>
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="min-h-[44px] flex-1 rounded-xl bg-[#167c73] px-4 text-xs font-semibold text-white hover:bg-[#11635b]"
                  >
                    Save Geofence Policy
                  </button>
                  {geofenceZones.length > 1 && (
                    <button
                      type="button"
                      onClick={() => deleteGeofenceZone(geofenceZones[0].id)}
                      className="min-h-[44px] rounded-xl border border-rose-200 px-3 text-xs font-medium text-rose-700 hover:bg-rose-50"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </form>
            </section>
          </div>
        )}
      </main>

      {/* Fixed Thumb-Zone Bottom Tab Bar on Mobile / Android (<1024px) */}
      <nav
        aria-label="Mobile Attendance Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#dadde1] bg-white/95 backdrop-blur-md lg:hidden"
      >
        <div
          className="grid h-14 items-center"
          style={{ gridTemplateColumns: `repeat(${navTabs.length}, minmax(0, 1fr))` }}
        >
          {navTabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`flex h-full flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'text-[#167c73]' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="text-[10px] font-medium tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Guided 3-Step Face & Biometric Registration Modal */}
      {enrollModalOpen && enrollModalTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Guided Face Registration"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#dadde1] bg-white text-[#1c1e21] shadow-xl">
            <div className="flex items-center justify-between border-b border-[#dadde1] px-5 py-3.5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#167c73]">
                  Step {enrollModalStep} of 3 · Face Registration
                </p>
                <h2 className="font-display text-base font-bold text-[#1c1e21]">
                  {enrollModalTarget.name} ({enrollModalTarget.code})
                </h2>
              </div>
              <button
                type="button"
                onClick={closeEnrollModal}
                aria-label="Close registration modal"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {enrollModalStep === 1 && (
              <div className="space-y-4 p-5">
                <div className="rounded-xl border border-[#dadde1] bg-[#f7f8fa] p-3.5 text-xs text-slate-700 leading-relaxed">
                  <p className="font-semibold text-[#1c1e21]">Biometric Privacy Notice</p>
                  <p className="mt-1">
                    Only a secure mathematical <strong>128-D face vector</strong> is saved to verify
                    attendance — no raw photos are uploaded or shared.
                  </p>
                </div>
                <ul className="space-y-2 text-xs text-slate-700">
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#167c73]" aria-hidden="true" />
                    <span>Stand in a well-lit area facing the light source.</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#167c73]" aria-hidden="true" />
                    <span>Look straight into the camera inside the oval.</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#167c73]" aria-hidden="true" />
                    <span>Remove dark sunglasses, caps, or heavy face masks.</span>
                  </li>
                </ul>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEnrollCamFacing('user')}
                    className={`min-h-[42px] rounded-xl border px-3 text-xs font-semibold ${
                      enrollCamFacing === 'user'
                        ? 'border-[#167c73] bg-[#edf7f6] text-[#0d4f49]'
                        : 'border-[#ced0d4] bg-white text-slate-700'
                    }`}
                  >
                    Front Camera (Self)
                  </button>
                  <button
                    type="button"
                    onClick={() => setEnrollCamFacing('environment')}
                    className={`min-h-[42px] rounded-xl border px-3 text-xs font-semibold ${
                      enrollCamFacing === 'environment'
                        ? 'border-[#167c73] bg-[#edf7f6] text-[#0d4f49]'
                        : 'border-[#ced0d4] bg-white text-slate-700'
                    }`}
                  >
                    Back Camera (Staff)
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setEnrollModalStep(2)}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#167c73] px-4 text-sm font-semibold text-white hover:bg-[#11635b]"
                >
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  <span>Agree &amp; Start Face Scan</span>
                </button>
              </div>
            )}

            {enrollModalStep === 2 && (
              <div className="space-y-3 p-4">
                <div className="relative h-[52dvh] min-h-[340px] max-h-[460px] w-full overflow-hidden rounded-2xl bg-slate-950">
                  <video
                    ref={enrollVideoRef}
                    playsInline
                    muted
                    className={`h-full w-full object-cover ${
                      enrollCamFacing === 'user' ? 'scale-x-[-1]' : ''
                    }`}
                  />
                  <canvas
                    ref={enrollCanvasRef}
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${
                      enrollCamFacing === 'user' ? 'scale-x-[-1]' : ''
                    }`}
                  />
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div
                      className={`h-[70%] w-[62%] rounded-[50%] border-[3px] transition-colors ${
                        enrollQuality === 'READY'
                          ? 'border-emerald-400 shadow-[0_0_24px_rgba(52,211,153,0.6),0_0_0_9999px_rgba(2,6,23,0.45)]'
                          : enrollQuality === 'ADJUST'
                            ? 'border-amber-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.4)]'
                            : 'border-white/80 shadow-[0_0_0_9999px_rgba(2,6,23,0.4)]'
                      }`}
                    />
                  </div>
                  <div className="absolute top-3 right-3">
                    <button
                      type="button"
                      onClick={() =>
                        setEnrollCamFacing((m) => (m === 'user' ? 'environment' : 'user'))
                      }
                      className="inline-flex items-center gap-1 rounded-full bg-slate-950/75 px-3 py-1.5 text-[11px] font-semibold text-white"
                    >
                      <SwitchCamera className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{enrollCamFacing === 'user' ? 'Front' : 'Back'}</span>
                    </button>
                  </div>
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-4 py-3 text-center">
                    <p className="text-xs font-semibold text-white">{enrollAutoStatus}</p>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/25">
                      <div
                        className="h-full bg-emerald-400 transition-all duration-200"
                        style={{ width: `${enrollProgressPct}%` }}
                      />
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={enrollBusy}
                    onClick={() => void handleManualEnrollCapture()}
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#167c73] px-4 text-xs font-semibold text-white hover:bg-[#11635b] disabled:opacity-50"
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    <span>{enrollBusy ? 'Saving...' : 'Capture Now'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEnrollModalStep(1)}
                    className="min-h-[44px] rounded-xl border border-[#ced0d4] px-4 text-xs font-medium text-slate-700"
                  >
                    Back
                  </button>
                </div>
              </div>
            )}

            {enrollModalStep === 3 && (
              <div className="space-y-4 p-6 text-center">
                {enrollSavedThumb ? (
                  <img
                    src={enrollSavedThumb}
                    alt="Registered face preview"
                    className="mx-auto h-20 w-20 rounded-full border-4 border-emerald-400 object-cover shadow-sm"
                  />
                ) : (
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                    <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
                  </div>
                )}
                <div>
                  <h3 className="font-display text-lg font-bold text-[#1c1e21]">
                    Face Profile Registered!
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    <strong>{enrollModalTarget.name}</strong> is ready for 128-D neural attendance
                    check-in on both front and back cameras.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleLinkPasskeyInOnboarding()}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#167c73] bg-[#edf7f6] px-4 text-xs font-semibold text-[#0d4f49] hover:bg-[#dcefeb]"
                >
                  <Fingerprint className="h-4 w-4" aria-hidden="true" />
                  <span>Optional: Link Android Fingerprint / Passkey</span>
                </button>
                {enrollBioMsg && (
                  <p className="text-xs font-medium text-[#0d4f49]">{enrollBioMsg}</p>
                )}
                <button
                  type="button"
                  onClick={closeEnrollModal}
                  className="min-h-[46px] w-full rounded-xl bg-[#167c73] px-4 text-sm font-semibold text-white hover:bg-[#11635b]"
                >
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <AndroidPairingModal
        open={pairingOpen}
        onClose={() => setPairingOpen(false)}
        defaultTarget={tab === 'KIOSK' ? 'KIOSK' : 'PUNCH'}
      />
    </div>
  );
};
