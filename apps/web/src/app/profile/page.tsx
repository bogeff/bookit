'use client';

import { useEffect, useState, useRef, FormEvent } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';

interface Me {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  twoFactorEnabled: boolean;
  twoFactorConfigured?: boolean;
}

const AVATAR_KEY = 'calendra_avatar';

function loadAvatar(): string | null {
  try { return localStorage.getItem(AVATAR_KEY); } catch { return null; }
}

function saveAvatar(dataUrl: string) {
  try { localStorage.setItem(AVATAR_KEY, dataUrl); } catch { /* ignore */ }
}

function compressImage(file: File, maxWidth = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) { reject(new Error('canvas error')); return; }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = reject;
    img.src = url;
  });
}

export default function ProfilePage() {
  const { t } = useLanguage();
  const [me, setMe] = useState<Me | null>(null);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Basic info — autosaved
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '' });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Password — manual save
  const [pwForm, setPwForm] = useState({ password: '', confirmPassword: '' });
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');

  // Inline 2FA setup (for users who completed onboarding but admin reset 2FA — task 9)
  const [twoFaPhase, setTwoFaPhase] = useState<'idle' | 'loading' | 'qr' | 'verifying'>('idle');
  const [twoFaSetupData, setTwoFaSetupData] = useState<{ qrDataUrl: string; secret: string } | null>(null);
  const [twoFaCode, setTwoFaCode] = useState(['', '', '', '', '', '']);
  const [twoFaError, setTwoFaError] = useState<string | null>(null);
  const twoFaInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const roleLabel: Record<string, string> = {
    internalAdmin: t.roleInternalAdmin,
    internalManager: t.roleInternalManager,
    clientAdmin: t.roleClientAdmin,
    clientManager: t.roleClientManager,
    user: t.roleUser,
  };

  useEffect(() => {
    setAvatar(loadAvatar());
    fetch('/api/profile')
      .then((r) => r.json())
      .then((json) => {
        if (json.success) {
          const data: Me = json.data;
          setMe(data);
          setForm({ firstName: data.firstName, lastName: data.lastName, email: data.email });
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  function scheduleAutosave(next: typeof form) {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => persistBasicInfo(next), 800);
  }

  function setField(key: keyof typeof form, value: string) {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      scheduleAutosave(next);
      return next;
    });
  }

  async function persistBasicInfo(current: typeof form) {
    setSaving(true);
    setSaved(false);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: current.firstName.trim(),
          lastName: current.lastName.trim(),
          email: current.email.trim().toLowerCase(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message ?? t.somethingWentWrong);
      setMe(json.data);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch {
      /* silently fail autosave — user can retry */
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarUploading(true);
    try {
      const dataUrl = await compressImage(file, 256);
      saveAvatar(dataUrl);
      setAvatar(dataUrl);
      // Notify server so the change is audit-logged (avatar lives in localStorage, not DB)
      fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ avatarChanged: true }),
      }).catch(() => {});
    } catch {
      /* ignore */
    } finally {
      setAvatarUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function startTwoFaSetup() {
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
      setTimeout(() => twoFaInputRefs.current[0]?.focus(), 80);
    } catch {
      setTwoFaError(t.somethingWentWrong ?? 'Unable to reach the server');
      setTwoFaPhase('idle');
    }
  }

  function handle2FaCodeChange(index: number, value: string) {
    if (!/^\d*$/.test(value)) return;
    const digit = value.slice(-1);
    const newCode = [...twoFaCode];
    newCode[index] = digit;
    setTwoFaCode(newCode);
    if (digit && index < 5) twoFaInputRefs.current[index + 1]?.focus();
    if (newCode.every((d) => d !== '')) submit2FaVerify(newCode.join(''));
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
      // Success — refresh user record and exit setup view
      setMe((prev) => prev ? { ...prev, twoFactorEnabled: true, twoFactorConfigured: true } : prev);
      setTwoFaPhase('idle');
      setTwoFaSetupData(null);
      try { window.dispatchEvent(new CustomEvent('calendra:onboarding-refresh')); } catch { /* ignore */ }
    } catch {
      setTwoFaError(t.somethingWentWrong ?? 'Unable to reach the server');
      setTwoFaPhase('qr');
    }
  }

  async function handlePasswordSave(e: FormEvent) {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');
    if (pwForm.password !== pwForm.confirmPassword) {
      setPwError(t.passwordsDoNotMatch ?? 'Passwords do not match');
      return;
    }
    if (pwForm.password.length < 8) {
      setPwError(t.passwordTooShort ?? 'Password must be at least 8 characters');
      return;
    }
    setPwSaving(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: pwForm.password }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message ?? t.somethingWentWrong);
      setPwSuccess(t.profileSaved);
      setPwForm({ password: '', confirmPassword: '' });
    } catch (err: unknown) {
      setPwError(err instanceof Error ? err.message : t.somethingWentWrong);
    } finally {
      setPwSaving(false);
    }
  }

  if (loading) return <div className="card py-12 text-center text-slate-400">Loading...</div>;

  return (
    <div className="mx-auto max-w-2xl w-full space-y-4 px-4 py-4 sm:px-6 sm:py-6">
      {/* Avatar + info card */}
      {me && (
        <div className="card">
          <div className="flex flex-row items-center gap-4">
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden bg-[#E80819] flex items-center justify-center text-white text-xl sm:text-2xl font-bold hover:opacity-90 transition-opacity"
                title={t.clickToChangeAvatar}
              >
                {avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatar} alt="avatar" className="w-full h-full object-cover" />
                ) : (
                  <span>{me.firstName[0]}{me.lastName[0]}</span>
                )}
                <div className="absolute inset-0 bg-black/30 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                  <svg className="w-5 h-5 sm:w-6 sm:h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                </div>
              </button>
              {avatarUploading && (
                <div className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center">
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                </div>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarChange}
              />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-base sm:text-lg font-semibold text-slate-900 truncate">{me.firstName} {me.lastName}</p>
              <p className="text-sm text-slate-600">{roleLabel[me.role] ?? me.role}</p>
              <p className="text-sm text-slate-500 mt-0.5 break-all">{me.email}</p>
              <p className="text-xs text-slate-400 mt-1">{t.clickToChangeAvatar}</p>
            </div>
          </div>
        </div>
      )}

      {/* Basic info — autosaved */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-semibold text-slate-900">{t.editProfile}</h3>
          <div className="h-5 flex items-center">
            {saving && (
              <span className="flex items-center gap-1.5 text-xs text-gray-400">
                <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                {t.autoSaving}
              </span>
            )}
            {!saving && saved && (
              <span className="flex items-center gap-1.5 text-xs text-emerald-600">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                </svg>
                {t.autoSaved}
              </span>
            )}
          </div>
        </div>
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">{t.firstName}</label>
              <input
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-[#E80819]"
                value={form.firstName}
                onChange={(e) => setField('firstName', e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">{t.lastName}</label>
              <input
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-[#E80819]"
                value={form.lastName}
                onChange={(e) => setField('lastName', e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">{t.email}</label>
            <input
              type="email"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-[#E80819]"
              value={form.email}
              onChange={(e) => setField('email', e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Password — explicit save */}
      <div className="card">
        <h3 className="text-base font-semibold text-slate-900 mb-1">{t.newPassword}</h3>
        <p className="text-xs text-slate-400 mb-4">{t.leavePasswordEmpty}</p>
        <form onSubmit={handlePasswordSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">{t.newPassword}</label>
            <input
              type="password"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-[#E80819]"
              placeholder={t.enterNewPassword}
              value={pwForm.password}
              onChange={(e) => setPwForm((f) => ({ ...f, password: e.target.value }))}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">{t.confirmPassword}</label>
            <input
              type="password"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-[#E80819]"
              placeholder={t.confirmNewPassword}
              value={pwForm.confirmPassword}
              onChange={(e) => setPwForm((f) => ({ ...f, confirmPassword: e.target.value }))}
            />
          </div>
          {pwError && <p className="text-sm text-red-600">{pwError}</p>}
          {pwSuccess && <p className="text-sm text-emerald-600">{pwSuccess}</p>}
          {(pwForm.password || pwForm.confirmPassword) && (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={pwSaving}
                className="px-4 py-2 bg-[#E80819] text-white rounded-lg hover:bg-[#cc0614] disabled:opacity-50 transition-colors font-medium text-sm"
              >
                {pwSaving ? '...' : t.saveChanges}
              </button>
            </div>
          )}
        </form>
      </div>

      {/* ── Two-factor authentication card ────────────────────────────────
          Sits below the password card per task 9. Renders three different
          states depending on the backend flags returned by /api/profile. */}
      {me && (
        <div className="card">
          <h3 className="text-base font-semibold text-slate-900 mb-1">
            {t.twoFactorTitle ?? 'Two-factor authentication'}
          </h3>

          {/* 1. 2FA active — configured AND enabled → locked, contact admin */}
          {me.twoFactorEnabled && me.twoFactorConfigured && (
            <>
              <p className="text-xs text-slate-400 mb-4">
                {t.twoFaConfiguredHelp ?? 'Two-factor authentication is active on your account.'}
              </p>
              <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3">
                <svg className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
                <p className="text-sm text-blue-700">
                  {t.twoFaLockedNotice ?? '2FA is set up and cannot be changed. Contact the administrator to change this setting.'}
                </p>
              </div>
            </>
          )}

          {/* 2. Configured but disabled by admin → task 12 message */}
          {!me.twoFactorEnabled && me.twoFactorConfigured && (
            <>
              <p className="text-xs text-slate-400 mb-4">
                {t.twoFaDisabledByAdminHelp ?? 'Your two-factor authentication is currently turned off.'}
              </p>
              <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
                <svg className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
                <p className="text-sm text-amber-700">
                  {t.twoFaDisabledByAdminNotice ?? '2FA has been disabled by the administrator. If you want to turn it back on, please contact the administrator.'}
                </p>
              </div>
            </>
          )}

          {/* 3. Not configured → inline setup button (no 2FA history) */}
          {!me.twoFactorConfigured && (
            <>
              <p className="text-xs text-slate-400 mb-4">
                {t.twoFaSetupHelp ?? 'Add an extra layer of security to your account by enabling two-factor authentication.'}
              </p>
              {twoFaPhase === 'idle' && !twoFaSetupData && (
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-start gap-2.5 text-sm text-slate-600">
                    <svg className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                    </svg>
                    <span>{t.twoFaNotSetUp ?? 'Two-factor authentication is not set up.'}</span>
                  </div>
                  <button
                    type="button"
                    onClick={startTwoFaSetup}
                    className="self-start px-4 py-2 bg-[#E80819] text-white rounded-lg hover:bg-[#cc0614] transition-colors font-medium text-sm"
                  >
                    {t.twoFaSetupBtn ?? 'Set up 2FA'}
                  </button>
                </div>
              )}

              {twoFaPhase === 'loading' && (
                <div className="flex justify-center py-8">
                  <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#E80819] border-t-transparent" />
                </div>
              )}

              {(twoFaPhase === 'qr' || twoFaPhase === 'verifying') && twoFaSetupData && (
                <div className="space-y-4">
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
                  <p className="text-xs text-slate-500 text-center">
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
                  {twoFaPhase === 'verifying' && (
                    <div className="flex justify-center">
                      <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#E80819] border-t-transparent" />
                    </div>
                  )}
                </div>
              )}

              {twoFaError && (
                <p className="mt-3 text-sm text-red-600 text-center">{twoFaError}</p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
