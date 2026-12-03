'use client';

/**
 * OnboardingDrawer — bottom-right floating guide shown to new clientAdmin users.
 *
 * Step 0 (inline): Set up 2FA — must be completed first; shows inline QR code flow.
 * Steps 1-5 (link): Profile, employee, availability, service, first booking.
 */

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLanguage } from '@/contexts/LanguageContext';
import { useSetupWarnings } from '@/contexts/SetupWarningsContext';

const STORAGE_KEY_DISMISSED = 'calendra_onboarding_dismissed_v1';
const GHOST_STORAGE_KEY = 'calendra_ghost_mode';
const ONBOARDING_REFRESH_EVENT = 'calendra:onboarding-refresh';

/** Detect impersonation (ghost) mode — set by ClientLayout in sessionStorage. */
function detectGhostMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (sessionStorage.getItem(GHOST_STORAGE_KEY)) return true;
  } catch { /* ignore */ }
  try {
    const sp = new URLSearchParams(window.location.search);
    if (sp.has('_gb') || sp.has('_gn')) return true;
  } catch { /* ignore */ }
  return false;
}

const CONFETTI_COLORS = [
  '#E80819', '#F59E0B', '#10B981', '#3B82F6',
  '#8B5CF6', '#EC4899', '#06B6D4', '#F97316',
];

interface OnboardingStep {
  id: string;
  label: string;
  description: string;
  href?: string;
  done: boolean;
  inline?: boolean;
}

interface OnboardingDrawerProps {
  role: string;
}

interface ConfettiParticle {
  id: number;
  color: string;
  left: number;
  delay: number;
  duration: number;
  size: number;
  isCircle: boolean;
  rotation: number;
  drift: number;
}

// ─── Icons ────────────────────────────────────────────────────────────────────

const RocketIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
      d="M15.59 14.37a6 6 0 01-5.84 7.38v-4.8m5.84-2.58a14.98 14.98 0 006.16-12.12A14.98 14.98 0 009.631 8.41m5.96 5.96a14.926 14.926 0 01-5.841 2.58m-.119-8.54a6 6 0 00-7.381 5.84h4.8m2.581-5.84a14.927 14.927 0 00-2.58 5.84m2.699 2.7c-.103.021-.207.041-.311.06a15.09 15.09 0 01-2.448-2.448 14.9 14.9 0 01.06-.312m-2.24 2.39a4.493 4.493 0 00-1.757 4.306 4.493 4.493 0 004.306-1.758M16.5 9a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z"
    />
  </svg>
);

const ShieldIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
      d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
    />
  </svg>
);

const CheckIcon = ({ className = 'w-3.5 h-3.5' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
  </svg>
);

const WarnIcon = ({ className = 'w-3.5 h-3.5' }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 20 20">
    <path fillRule="evenodd"
      d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
      clipRule="evenodd"
    />
  </svg>
);

const ChevronDownIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
  </svg>
);

const ChevronRightIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
  </svg>
);

const XIcon = ({ className = 'w-3.5 h-3.5' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
  </svg>
);

const ArrowLeftIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
  </svg>
);

// ─── Component ────────────────────────────────────────────────────────────────

export default function OnboardingDrawer({ role }: OnboardingDrawerProps) {
  const { t } = useLanguage();
  const warnings = useSetupWarnings();
  const pathname = usePathname();

  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [isGhost, setIsGhost] = useState(false);
  const [profileDone, setProfileDone] = useState<boolean | null>(null);
  const [bookingDone, setBookingDone] = useState<boolean | null>(null);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState<boolean | null>(null);
  const [twoFactorConfigured, setTwoFactorConfigured] = useState<boolean | null>(null);
  const [serverCompleted, setServerCompleted] = useState<boolean | null>(null);
  const [showCongrats, setShowCongrats] = useState(false);
  const [particles, setParticles] = useState<ConfettiParticle[]>([]);
  const [refreshTick, setRefreshTick] = useState(0);

  // Inline 2FA setup state
  const [twoFaActive, setTwoFaActive] = useState(false);
  const [twoFaPhase, setTwoFaPhase] = useState<'idle' | 'loading' | 'qr' | 'verifying'>('idle');
  const [twoFaSetupData, setTwoFaSetupData] = useState<{ qrDataUrl: string; secret: string } | null>(null);
  const [twoFaCode, setTwoFaCode] = useState(['', '', '', '', '', '']);
  const [twoFaError, setTwoFaError] = useState<string | null>(null);
  const twoFaInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const congratsFiredRef = useRef(false);
  const shouldShow = role === 'clientAdmin';

  useEffect(() => {
    if (!shouldShow) return;
    setMounted(true);
    const ghost = detectGhostMode();
    setIsGhost(ghost);
    try {
      // In ghost mode, always show the onboarding drawer for the impersonated
      // client — do NOT honor the admin's dismissed flag (it lives in the same
      // localStorage origin so it would otherwise leak across users).
      const isDismissed = !ghost && localStorage.getItem(STORAGE_KEY_DISMISSED) === 'true';
      setDismissed(isDismissed);
    } catch { /* ignore */ }
  }, [shouldShow]);

  // Listen for window-level refresh signals so steps update without page reload
  useEffect(() => {
    if (!shouldShow) return;
    function bump() { setRefreshTick((t) => t + 1); }
    window.addEventListener(ONBOARDING_REFRESH_EVENT, bump);
    function onVisibility() { if (document.visibilityState === 'visible') bump(); }
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', bump);
    return () => {
      window.removeEventListener(ONBOARDING_REFRESH_EVENT, bump);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', bump);
    };
  }, [shouldShow]);

  // NOTE: this effect intentionally does NOT bail on `dismissed`. The server
  // flag (onboardingCompletedAt) is the source of truth — we must always
  // fetch it so we can self-heal when localStorage and the server are out of
  // sync (e.g. a previous POST /auth/me/onboarding-complete silently failed,
  // leaving localStorage stuck "true" while the server stays null).
  useEffect(() => {
    if (!shouldShow || !mounted) return;

    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((json) => {
        setTwoFactorEnabled(json?.data?.twoFactorEnabled === true);
        setTwoFactorConfigured(json?.data?.twoFactorConfigured === true);
        setServerCompleted(json?.data?.onboardingCompletedAt != null);
      })
      .catch(() => {
        setTwoFactorEnabled(false);
        setTwoFactorConfigured(false);
        setServerCompleted(false);
      });

    fetch('/api/client/business')
      .then((r) => r.json())
      .then((json) => {
        const d = json?.data;
        const hasLogo  = !!(d?.logoUrl);
        const hasName  = typeof d?.name === 'string' && d.name.trim().length > 0;
        const hasDesc  = typeof d?.description === 'string' && d.description.trim().length >= 5;
        const hasPhone = (typeof d?.phone === 'string' && d.phone.trim().length > 0) ||
                         (typeof d?.phone2 === 'string' && d.phone2.trim().length > 0);
        setProfileDone(hasLogo && hasName && hasDesc && hasPhone);
      })
      .catch(() => setProfileDone(false));

    fetch('/api/client/appointments?showPast=true')
      .then((r) => r.json())
      .then((json) => {
        const list = Array.isArray(json?.data) ? json.data : [];
        setBookingDone(list.length > 0);
      })
      .catch(() => setBookingDone(false));
  }, [shouldShow, mounted, pathname, refreshTick]);

  const steps: OnboardingStep[] = [
    {
      id: '2fa',
      label: t.onboardingStep2fa ?? 'Enable two-factor authentication',
      description: t.onboardingStep2faDesc ?? 'Protect your account with Microsoft Authenticator or any TOTP app.',
      inline: true,
      // Treat as done if 2FA is enabled, or it was previously configured but
      // an admin disabled it (we don't want to nag the client to redo a step
      // the admin took away — task 11).
      done: twoFactorEnabled === true || twoFactorConfigured === true,
    },
    {
      id: 'profile',
      label: t.onboardingStep1 ?? 'Configure your landing page',
      description: t.onboardingStep1Desc ?? 'Add a logo, description and phone number to complete your profile.',
      href: '/client/business/profile',
      done: profileDone === true,
    },
    {
      id: 'employee',
      label: t.onboardingStep2 ?? 'Add an employee',
      description: t.onboardingStep2Desc ?? 'Add at least one team member to handle appointments.',
      href: '/client/business/employees',
      done: !warnings.noActiveStaff,
    },
    {
      id: 'availability',
      label: t.onboardingStep3 ?? 'Configure availability',
      description: t.onboardingStep3Desc ?? 'Set your working hours so customers can book.',
      href: '/client/config/availability',
      done: !warnings.noHours,
    },
    {
      id: 'service',
      label: t.onboardingStep4 ?? 'Add a service',
      description: t.onboardingStep4Desc ?? 'Define what you offer so customers can book.',
      href: '/client/config/services',
      done: !warnings.noServices,
    },
    {
      id: 'booking',
      label: t.onboardingStep5 ?? 'Create your first reservation',
      description: t.onboardingStep5Desc ?? 'Add your first appointment to get started.',
      href: '/client/business/appointments',
      done: bookingDone === true,
    },
  ];

  const doneCount = steps.filter((s) => s.done).length;
  const allDone = doneCount === steps.length;
  const progressPct = (doneCount / steps.length) * 100;
  const checksReady =
    profileDone !== null &&
    bookingDone !== null &&
    twoFactorEnabled !== null &&
    twoFactorConfigured !== null &&
    serverCompleted !== null;

  // Once the server records that the user finished onboarding, never show the
  // drawer again — this is the source of truth so localStorage wipes /
  // different browsers / admin actions like resetting 2FA can't bring it back.
  useEffect(() => {
    if (serverCompleted && !dismissed) {
      setDismissed(true);
    }
  }, [serverCompleted, dismissed]);

  // Self-heal: localStorage and the server can drift out of sync. The drawer
  // writes localStorage="true" optimistically and then fires a best-effort
  // POST /auth/me/onboarding-complete — if that POST fails (network blip,
  // server timeout, deploy in flight) the silent .catch leaves localStorage
  // stuck "true" while the server stays null. That state used to hide the
  // drawer forever on the affected browser. When we detect the mismatch
  // (server explicitly says null AND we're hiding from localStorage AND not
  // in ghost mode), clear the stale flag and re-show the drawer so the user
  // can complete onboarding properly. Ghost mode is excluded because that
  // localStorage belongs to the admin, not the impersonated client.
  useEffect(() => {
    if (isGhost) return;
    if (serverCompleted !== false) return;
    if (!dismissed) return;
    try {
      if (localStorage.getItem(STORAGE_KEY_DISMISSED) === 'true') {
        localStorage.removeItem(STORAGE_KEY_DISMISSED);
      }
    } catch { /* ignore */ }
    setDismissed(false);
  }, [serverCompleted, isGhost, dismissed]);

  useEffect(() => {
    if (!mounted || dismissed || !shouldShow || !checksReady) return;
    if (!allDone && !congratsFiredRef.current) {
      setOpen(true);
    }
  }, [mounted, dismissed, shouldShow, checksReady, allDone]);

  useEffect(() => {
    if (!mounted || dismissed || !shouldShow || !checksReady) return;
    if (allDone && !congratsFiredRef.current) {
      congratsFiredRef.current = true;
      generateConfetti();
      setShowCongrats(true);
      setOpen(false);
      // Persist immediately so the confetti is never shown twice — even if the
      // user closes the tab without clicking "Start accepting bookings"
      // (task 6). Skip persistence in ghost mode so the admin's storage stays
      // untouched.
      if (!isGhost) {
        try { localStorage.setItem(STORAGE_KEY_DISMISSED, 'true'); } catch { /* ignore */ }
      }
      // Mark complete on the server too so the drawer never reappears, even
      // if the admin later resets 2FA or the user opens a new browser.
      fetch('/api/auth/me/onboarding-complete', { method: 'POST' }).catch(() => {});
    }
  }, [mounted, dismissed, shouldShow, checksReady, allDone, isGhost]);

  function generateConfetti() {
    const arr: ConfettiParticle[] = Array.from({ length: 90 }, (_, i) => ({
      id: i,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      left: Math.random() * 100,
      delay: Math.random() * 1.2,
      duration: 2.6 + Math.random() * 1.8,
      size: 6 + Math.random() * 8,
      isCircle: Math.random() > 0.5,
      rotation: Math.random() * 360,
      drift: (Math.random() - 0.5) * 240,
    }));
    setParticles(arr);
  }

  function handleClose() {
    setOpen(false);
    setTwoFaActive(false);
  }

  function handleOpen() {
    setOpen(true);
  }

  function handleDismissForever() {
    setShowCongrats(false);
    setDismissed(true);
    // Optimistically mirror the user's intent into serverCompleted so the
    // self-heal effect doesn't immediately undo this dismissal. The drawer
    // already POSTed onboarding-complete in the allDone effect; if that POST
    // genuinely failed, the next mount/refetch will observe serverCompleted
    // false again and self-heal will correctly recover then.
    setServerCompleted(true);
    // In ghost mode we leave the admin's storage alone — the impersonated
    // session ends with the tab.
    if (!isGhost) {
      try {
        localStorage.setItem(STORAGE_KEY_DISMISSED, 'true');
      } catch { /* ignore */ }
    }
  }

  async function startTwoFaSetup() {
    setTwoFaActive(true);
    setTwoFaPhase('loading');
    setTwoFaError(null);
    setTwoFaCode(['', '', '', '', '', '']);
    try {
      const res = await fetch('/api/auth/2fa/setup');
      const json = await res.json();
      if (!res.ok || !json.success) {
        setTwoFaError(json.error?.message ?? 'Failed to load setup');
        setTwoFaPhase('idle');
        return;
      }
      setTwoFaSetupData({ qrDataUrl: json.data.qrDataUrl, secret: json.data.secret });
      setTwoFaPhase('qr');
      setTimeout(() => twoFaInputRefs.current[0]?.focus(), 100);
    } catch {
      setTwoFaError('Unable to reach the server');
      setTwoFaPhase('idle');
    }
  }

  function handle2FaCodeChange(index: number, value: string) {
    if (!/^\d*$/.test(value)) return;
    const digit = value.slice(-1);
    const newCode = [...twoFaCode];
    newCode[index] = digit;
    setTwoFaCode(newCode);

    if (digit && index < 5) {
      twoFaInputRefs.current[index + 1]?.focus();
    }

    if (digit && index === 5 && newCode.every((d) => d !== '')) {
      submit2FaVerify(newCode.join(''));
    } else if (newCode.every((d) => d !== '')) {
      submit2FaVerify(newCode.join(''));
    }
  }

  function handle2FaKeyDown(index: number, e: React.KeyboardEvent) {
    if (e.key === 'Backspace' && !twoFaCode[index] && index > 0) {
      twoFaInputRefs.current[index - 1]?.focus();
    }
  }

  function handle2FaPaste(e: React.ClipboardEvent) {
    e.preventDefault();
    const text = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (text.length === 6) {
      setTwoFaCode(text.split(''));
      submit2FaVerify(text);
    }
  }

  async function submit2FaVerify(code: string) {
    setTwoFaPhase('verifying');
    setTwoFaError(null);
    try {
      const res = await fetch('/api/auth/2fa/verify-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setTwoFaError(t.invalidCode ?? 'Invalid code. Please try again.');
        setTwoFaCode(['', '', '', '', '', '']);
        setTwoFaPhase('qr');
        setTimeout(() => twoFaInputRefs.current[0]?.focus(), 50);
        return;
      }
      setTwoFactorEnabled(true);
      setTwoFactorConfigured(true);
      setTwoFaActive(false);
      setTwoFaPhase('idle');
      // Refresh other onboarding state too, in case backend updated anything
      // else (task 4).
      try {
        window.dispatchEvent(new CustomEvent(ONBOARDING_REFRESH_EVENT));
      } catch { /* ignore */ }
    } catch {
      setTwoFaError('Unable to reach the server');
      setTwoFaCode(['', '', '', '', '', '']);
      setTwoFaPhase('qr');
    }
  }

  if (!mounted || !shouldShow || dismissed) return null;

  return (
    <>
      <style>{`
        @keyframes onboardingConfettiFall {
          0%   { transform: translateY(-40px) translateX(0) rotate(0deg); opacity: 1; }
          100% { transform: translateY(110vh) translateX(var(--drift, 0px)) rotate(720deg); opacity: 0; }
        }
        @keyframes onboardingDrawerSlideUp {
          0%   { transform: translateY(24px); opacity: 0; }
          100% { transform: translateY(0); opacity: 1; }
        }
        @keyframes onboardingModalPop {
          0%   { transform: scale(0.85); opacity: 0; }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes onboardingTriggerPulse {
          0%, 100% { box-shadow: 0 12px 30px -8px rgba(0,0,0,0.4), 0 0 0 0 rgba(232,8,25,0); }
          50%      { box-shadow: 0 12px 30px -8px rgba(0,0,0,0.4), 0 0 0 10px rgba(232,8,25,0.15); }
        }
      `}</style>

      {/* ── Congratulations modal + confetti ──────────────────────────────── */}
      {showCongrats && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-gray-900/60 backdrop-blur-sm" />
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            {particles.map((p) => (
              <span
                key={p.id}
                style={{
                  position: 'absolute',
                  left: `${p.left}%`,
                  top: '-40px',
                  width: p.size,
                  height: p.size,
                  backgroundColor: p.color,
                  borderRadius: p.isCircle ? '50%' : '2px',
                  transform: `rotate(${p.rotation}deg)`,
                  animation: `onboardingConfettiFall ${p.duration}s ${p.delay}s ease-in forwards`,
                  ['--drift' as string]: `${p.drift}px`,
                } as React.CSSProperties}
              />
            ))}
          </div>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="onboarding-congrats-title"
            className="relative z-10 bg-white rounded-2xl shadow-2xl p-7 sm:p-8 max-w-md w-full text-center"
            style={{ animation: 'onboardingModalPop 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)' }}
          >
            <div className="relative w-20 h-20 mx-auto mb-5">
              <div className="absolute inset-0 bg-gradient-to-br from-emerald-400 to-emerald-600 rounded-full opacity-30 animate-ping" />
              <div className="relative w-full h-full bg-gradient-to-br from-emerald-400 to-emerald-600 rounded-full flex items-center justify-center shadow-lg shadow-emerald-500/40">
                <span className="text-4xl" role="img" aria-label="celebration">🎉</span>
              </div>
            </div>
            <h2 id="onboarding-congrats-title" className="text-2xl font-bold text-gray-900 mb-2">
              {t.onboardingCongratsTitle ?? "You're all set!"}
            </h2>
            <p className="text-gray-600 mb-6 leading-relaxed text-sm">
              {t.onboardingCongratsDesc ?? "You've completed the setup. Your business is ready to accept bookings!"}
            </p>
            <button
              onClick={handleDismissForever}
              className="w-full py-3 px-6 bg-gradient-to-br from-[#E80819] to-[#c10615] text-white font-semibold rounded-xl hover:from-[#c10615] hover:to-[#a30513] transition-all shadow-lg shadow-red-500/25 hover:shadow-red-500/40 hover:-translate-y-0.5 active:translate-y-0"
            >
              {t.onboardingCongratsBtn ?? 'Start accepting bookings'}
            </button>
          </div>
        </div>
      )}

      {/* ── Click-outside backdrop ───────────────────────────────────────── */}
      {open && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* ── Drawer container (anchored bottom-right) ─────────────────────── */}
      <div className="fixed bottom-0 right-3 sm:right-6 z-50 flex flex-col items-end max-w-[calc(100vw-1.5rem)] pointer-events-none">
        {open && (
          <div
            className="pointer-events-auto bg-white rounded-t-2xl shadow-2xl border border-b-0 border-gray-200 overflow-hidden w-[360px] max-w-full"
            style={{ animation: 'onboardingDrawerSlideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1)' }}
          >
            {/* Header */}
            <div className="relative bg-gradient-to-br from-gray-900 via-gray-800 to-indigo-950 px-5 pt-5 pb-4">
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center shrink-0 shadow-md shadow-indigo-500/30">
                    {twoFaActive
                      ? <ShieldIcon className="w-5 h-5 text-white" />
                      : <RocketIcon className="w-5 h-5 text-white" />
                    }
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-white font-bold text-base leading-tight">
                      {twoFaActive
                        ? (t.onboardingStep2fa ?? 'Two-factor authentication')
                        : (t.onboardingTitle ?? 'Getting Started')
                      }
                    </h3>
                    <p className="text-white/60 text-xs mt-0.5">
                      {twoFaActive
                        ? (t.onboardingSetup2faSubtitle ?? 'Scan the QR code with your authenticator app')
                        : `${doneCount}/${steps.length} ${t.onboardingSubtitlePending ?? 'completed'}`
                      }
                    </p>
                  </div>
                </div>

                {!twoFaActive && (
                  <div className="relative w-11 h-11 shrink-0">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
                      <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="3" />
                      <circle
                        cx="18" cy="18" r="15" fill="none"
                        stroke={allDone ? '#10b981' : '#f59e0b'}
                        strokeWidth="3"
                        strokeDasharray={`${(progressPct / 100) * 94.25} 94.25`}
                        strokeLinecap="round"
                        style={{ transition: 'stroke-dasharray 0.7s ease, stroke 0.3s ease' }}
                      />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="text-white text-[10px] font-bold tracking-tight">
                        {Math.round(progressPct)}%
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between">
                {twoFaActive
                  ? (
                    <button
                      type="button"
                      onClick={() => { setTwoFaActive(false); setTwoFaError(null); }}
                      className="flex items-center gap-1 text-[10px] uppercase tracking-[0.12em] font-semibold text-white/50 hover:text-white/80 transition-colors"
                    >
                      <ArrowLeftIcon className="w-3 h-3" />
                      {t.onboardingBackToSteps ?? 'Back to steps'}
                    </button>
                  )
                  : (
                    <span className="text-[10px] uppercase tracking-[0.12em] font-semibold text-white/50">
                      {t.onboardingMandatory ?? 'Required'}
                    </span>
                  )
                }
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label={t.onboardingCollapseAria ?? 'Minimize guide'}
                  className="text-white/50 hover:text-white p-1 -m-1 rounded transition-colors"
                >
                  <ChevronDownIcon />
                </button>
              </div>
            </div>

            {/* ── Inline 2FA setup panel ─────────────────────────────────── */}
            {twoFaActive && (
              <div className="px-5 py-4 space-y-4 max-h-[60vh] overflow-y-auto">
                {twoFaPhase === 'loading' && (
                  <div className="flex justify-center py-8">
                    <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#E80819] border-t-transparent" />
                  </div>
                )}

                {(twoFaPhase === 'qr' || twoFaPhase === 'verifying') && twoFaSetupData && (
                  <>
                    <div className="flex justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={twoFaSetupData.qrDataUrl}
                        alt="2FA QR code"
                        className="rounded-xl border border-gray-200"
                        width={180}
                        height={180}
                      />
                    </div>

                    <div>
                      <p className="text-xs text-gray-600 text-center mb-3">
                        {t.onboardingEnterCode ?? 'Enter the 6-digit code shown in your app'}
                      </p>
                      <div className="flex justify-center gap-1.5" onPaste={handle2FaPaste}>
                        {twoFaCode.map((digit, i) => (
                          <input
                            key={i}
                            ref={(el) => { twoFaInputRefs.current[i] = el; }}
                            type="text"
                            inputMode="numeric"
                            maxLength={1}
                            value={digit}
                            onChange={(e) => handle2FaCodeChange(i, e.target.value)}
                            onKeyDown={(e) => handle2FaKeyDown(i, e)}
                            disabled={twoFaPhase === 'verifying'}
                            className="w-12 h-12 text-center text-xl font-bold rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-transparent disabled:opacity-50"
                          />
                        ))}
                      </div>
                    </div>

                    {twoFaPhase === 'verifying' && (
                      <div className="flex justify-center">
                        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#E80819] border-t-transparent" />
                      </div>
                    )}

                    {twoFaError && (
                      <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600 text-center">
                        {twoFaError}
                      </p>
                    )}
                  </>
                )}

                {twoFaPhase === 'idle' && twoFaError && (
                  <div className="text-center py-4 space-y-3">
                    <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{twoFaError}</p>
                    <button
                      onClick={startTwoFaSetup}
                      className="text-sm text-[#E80819] font-medium hover:underline"
                    >
                      {t.tryAgain ?? 'Try again'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* ── Steps list ────────────────────────────────────────────── */}
            {!twoFaActive && (
              <ul className="max-h-[60vh] overflow-y-auto divide-y divide-gray-100">
                {steps.map((step, idx) => (
                  <li key={step.id}>
                    {step.done ? (
                      <div className="flex items-start gap-3 px-5 py-3.5">
                        <div className="shrink-0 mt-0.5">
                          <div className="w-6 h-6 bg-emerald-100 rounded-full flex items-center justify-center">
                            <span className="text-[11px] font-bold text-emerald-600">{idx + 1}</span>
                          </div>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold leading-snug line-through text-gray-400">
                            {step.label}
                          </p>
                        </div>
                      </div>
                    ) : step.inline ? (
                      <button
                        type="button"
                        onClick={startTwoFaSetup}
                        className="w-full flex items-start gap-3 px-5 py-3.5 cursor-pointer hover:bg-gray-50 active:bg-gray-100 group transition-colors text-left"
                      >
                        <div className="shrink-0 mt-0.5">
                          <div className="w-6 h-6 bg-amber-100 rounded-full flex items-center justify-center group-hover:bg-amber-200 transition-colors">
                            <span className="text-[11px] font-bold text-amber-700">{idx + 1}</span>
                          </div>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold leading-snug text-gray-900">
                            {step.label}
                          </p>
                          <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">
                            {step.description}
                          </p>
                        </div>
                        <ChevronRightIcon className="w-4 h-4 text-gray-300 shrink-0 mt-1 group-hover:text-gray-700 group-hover:translate-x-0.5 transition-all" />
                      </button>
                    ) : (
                      <Link
                        href={step.href!}
                        onClick={handleClose}
                        className="flex items-start gap-3 px-5 py-3.5 cursor-pointer hover:bg-gray-50 active:bg-gray-100 group transition-colors"
                      >
                        <div className="shrink-0 mt-0.5">
                          <div className="w-6 h-6 bg-amber-100 rounded-full flex items-center justify-center group-hover:bg-amber-200 transition-colors">
                            <span className="text-[11px] font-bold text-amber-700">{idx + 1}</span>
                          </div>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold leading-snug text-gray-900">
                            {step.label}
                          </p>
                          <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">
                            {step.description}
                          </p>
                        </div>
                        <ChevronRightIcon className="w-4 h-4 text-gray-300 shrink-0 mt-1 group-hover:text-gray-700 group-hover:translate-x-0.5 transition-all" />
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {/* Footer close button */}
            <button
              type="button"
              onClick={handleClose}
              className="w-full flex items-center justify-center gap-2 py-3 text-sm font-semibold text-gray-700 bg-gray-50 hover:bg-gray-100 border-t border-gray-100 transition-colors"
            >
              <XIcon />
              {t.onboardingCloseGuide ?? 'Close guide'}
            </button>
          </div>
        )}

        {/* Trigger (collapsed state) */}
        {!open && (
          <button
            type="button"
            onClick={handleOpen}
            aria-label={t.onboardingExpandAria ?? 'Open setup guide'}
            className="pointer-events-auto flex items-center gap-2.5 rounded-t-2xl px-4 py-3 bg-gradient-to-br from-gray-900 via-gray-800 to-indigo-950 text-white hover:from-gray-800 hover:to-indigo-900 transition-colors"
            style={{
              boxShadow: '0 12px 30px -8px rgba(0,0,0,0.4)',
              animation: !allDone ? 'onboardingTriggerPulse 2.5s ease-in-out infinite' : undefined,
            }}
          >
            <span className="w-6 h-6 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-md flex items-center justify-center shadow-sm">
              <RocketIcon className="w-3.5 h-3.5 text-white" />
            </span>
            <span className="text-sm font-semibold whitespace-nowrap">
              {t.onboardingTitle ?? 'Getting Started'}
            </span>
            <span className={[
              'flex h-5 min-w-[30px] px-1.5 items-center justify-center rounded-full text-[11px] font-bold',
              allDone ? 'bg-emerald-500 text-white' : 'bg-[#E80819] text-white',
            ].join(' ')}>
              {allDone ? '✓' : `${doneCount}/${steps.length}`}
            </span>
            <ChevronDownIcon className="w-4 h-4 rotate-180" />
          </button>
        )}
      </div>
    </>
  );
}
