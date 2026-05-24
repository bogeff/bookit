'use client';

import { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import type { BusinessStatus } from '@bookit/types';
import { useLanguage } from '@/contexts/LanguageContext';
import { HoverTooltip } from '@/components/HoverTooltip';
import { InviteBusinessButton } from './InviteBusinessButton';
import { AddBusinessModal } from './AddBusinessModal';

interface BusinessItem {
  id: string;
  name: string;
  city: string | null;
  phone: string | null;
  email: string | null;
  status: BusinessStatus;
  createdAt: string;
  logoUrl?: string | null;
  owner: { id: string; firstName: string; lastName: string; email: string; phone: string; twoFactorEnabled: boolean; twoFactorConfigured: boolean };
  _count: { staff: number; services: number; bookings: number };
  collectedDeposits?: number;
  totalEarnings?: number;
  /** Authoritative onboarding-completed flag from the API (task 16). */
  onboardingCompleted?: boolean;
  subscription?: {
    plan: string;
    status: string;
    startDate: string;
    trialEndDate: string | null;
    subscriptionModel?: { trialDays: number } | null;
  } | null;
}

interface ListResponse {
  items: BusinessItem[];
  total: number;
  page: number;
  totalPages: number;
}

function initials(name: string) {
  return name.split(' ').map((w) => w[0] ?? '').join('').toUpperCase().slice(0, 2) || '?';
}

/**
 * Onboarding-completed check — prefers the authoritative flag from the API
 * (computed server-side from hours / active staff / services / bookings /
 * profile fields / 2FA), and falls back to a client-side approximation if an
 * older API build is still deployed.
 */
function isOnboardingCompleted(b: BusinessItem): boolean {
  if (typeof b.onboardingCompleted === 'boolean') return b.onboardingCompleted;
  return (
    b.owner.twoFactorConfigured === true &&
    b._count.staff > 0 &&
    b._count.services > 0 &&
    b._count.bookings > 0
  );
}

/* ── Localized status badge ── */
const STATUS_COLOR: Record<BusinessStatus, string> = {
  pending: 'bg-yellow-100 text-yellow-700',
  approved: 'bg-green-100 text-green-700',
  suspended: 'bg-red-100 text-red-700',
};
function LocalizedStatusBadge({ status }: { status: BusinessStatus }) {
  const { t } = useLanguage();
  const label =
    status === 'pending' ? t.statusPending :
    status === 'approved' ? t.statusApproved :
    t.statusSuspended;
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_COLOR[status]}`}>
      {label}
    </span>
  );
}

/* ── Column resize ── */
const DEFAULT_WIDTHS = {
  business: 260, city: 110, owner: 185, status: 110,
  staff: 70, bookings: 80, earnings: 120, subscription: 130, actions: 56,
};
type ColKey = keyof typeof DEFAULT_WIDTHS;
const LS_KEY = 'calendra_biz_col_widths_v2';

function loadWidths(): typeof DEFAULT_WIDTHS {
  if (typeof window === 'undefined') return { ...DEFAULT_WIDTHS };
  try {
    const s = localStorage.getItem(LS_KEY);
    if (s) return { ...DEFAULT_WIDTHS, ...JSON.parse(s) };
  } catch { /* ignore */ }
  return { ...DEFAULT_WIDTHS };
}

/* ── Password generator ── */
function generatePassword(length = 12): string {
  const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const lower = 'abcdefghijklmnopqrstuvwxyz';
  const digits = '0123456789';
  const special = '!@#$%^&*()-_=+[]{}';
  const all = upper + lower + digits + special;
  // Guarantee at least one from each character class
  const required = [
    upper[Math.floor(Math.random() * upper.length)],
    lower[Math.floor(Math.random() * lower.length)],
    digits[Math.floor(Math.random() * digits.length)],
    special[Math.floor(Math.random() * special.length)],
  ];
  const arr = new Uint32Array(length - required.length);
  crypto.getRandomValues(arr);
  const rest = Array.from(arr).map((v) => all[v % all.length]);
  // Shuffle required + rest
  const combined = [...required, ...rest];
  for (let i = combined.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [combined[i], combined[j]] = [combined[j], combined[i]];
  }
  return combined.join('');
}

/* ── Toast ── */
interface Toast { id: number; type: 'success' | 'error'; text: string }

/* ── Confirm modal ── */
function ConfirmStatusModal({
  open, business, action, onCancel, onConfirm, loading,
}: {
  open: boolean;
  business: BusinessItem | null;
  action: 'approved' | 'suspended' | null;
  onCancel: () => void;
  onConfirm: () => void;
  loading: boolean;
}) {
  const { t } = useLanguage();
  if (!open || !business || !action) return null;
  const isApprove = action === 'approved';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl ring-1 ring-gray-200 p-6 animate-in fade-in zoom-in-95 duration-150">
        <div className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4 ${isApprove ? 'bg-emerald-100' : 'bg-red-100'}`}>
          {isApprove ? (
            <svg className="w-6 h-6 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          ) : (
            <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
            </svg>
          )}
        </div>
        <h3 className="text-center text-base font-semibold text-gray-900 mb-1">
          {isApprove ? (t.confirmApproveTitle ?? 'Approve this business?') : (t.confirmSuspendTitle ?? 'Suspend this business?')}
        </h3>
        <p className="text-center text-sm font-medium text-gray-700 mb-1">{business.name}</p>
        <p className="text-center text-xs text-gray-400 mb-5 leading-relaxed">
          {isApprove
            ? (t.confirmApproveDesc ?? 'The business will be approved and the owner will be able to log in.')
            : (t.confirmSuspendDesc ?? 'The business will be suspended and the owner will lose access.')}
        </p>
        <div className="flex gap-2">
          <button
            onClick={onCancel}
            className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors"
          >
            {t.cancel ?? 'Cancel'}
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className={`flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold text-white transition-colors disabled:opacity-60 ${isApprove ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-500 hover:bg-red-600'}`}
          >
            {loading ? '…' : isApprove ? (t.approve ?? 'Approve') : (t.suspend ?? 'Suspend')}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Reset password result modal ── */
function ResetPasswordModal({
  open, businessName, newPassword, onClose,
}: {
  open: boolean;
  businessName: string;
  newPassword: string;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  function handleCopy() {
    navigator.clipboard.writeText(newPassword).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl ring-1 ring-gray-200 p-6">
        {/* Icon */}
        <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4">
          <svg className="w-6 h-6 text-[#E80819]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
          </svg>
        </div>
        <h3 className="text-center text-base font-semibold text-gray-900 mb-1">
          {t.resetPasswordTitle ?? 'Password reset'}
        </h3>
        <p className="text-center text-xs text-gray-400 mb-4">
          {t.resetPasswordDesc ?? 'New password for'} <span className="font-medium text-gray-600">{businessName}</span>
        </p>

        {/* Password display + copy */}
        <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 mb-5">
          <code className="flex-1 text-sm font-mono text-gray-900 select-all break-all">{newPassword}</code>
          <button
            onClick={handleCopy}
            title={t.copyPassword ?? 'Copy'}
            className={`shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all duration-150 ${
              copied
                ? 'bg-emerald-100 text-emerald-700'
                : 'bg-red-100 text-[#E80819] hover:bg-red-200'
            }`}
          >
            {copied ? (
              <>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                {t.passwordCopied ?? 'Copied!'}
              </>
            ) : (
              <>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
                {t.copyPassword ?? 'Copy'}
              </>
            )}
          </button>
        </div>

        <button
          onClick={onClose}
          className="w-full px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-sm font-medium text-gray-700 transition-colors"
        >
          {t.close ?? 'Close'}
        </button>
      </div>
    </div>
  );
}

/* ── Three-dots actions menu (fixed positioning to escape overflow containers) ── */
function BusinessActionsMenu({
  business, onView, onLoginAs, onStatusChange, onResetPassword,
}: {
  business: BusinessItem;
  onView: () => void;
  onLoginAs: () => void;
  onStatusChange: (action: 'approved' | 'suspended') => void;
  onResetPassword: () => void;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 0, right: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handle(e: MouseEvent) {
      if (
        menuRef.current && !menuRef.current.contains(e.target as Node) &&
        btnRef.current && !btnRef.current.contains(e.target as Node)
      ) setOpen(false);
    }
    function handleKey(e: KeyboardEvent) { if (e.key === 'Escape') setOpen(false); }
    window.addEventListener('mousedown', handle);
    window.addEventListener('keydown', handleKey);
    return () => { window.removeEventListener('mousedown', handle); window.removeEventListener('keydown', handleKey); };
  }, [open]);

  function handleToggle(e: React.MouseEvent) {
    e.stopPropagation();
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      setMenuPos({ top: rect.bottom + 4, right: window.innerWidth - rect.right });
    }
    setOpen((o) => !o);
  }

  const menuItems = (
    <div
      ref={menuRef}
      style={{ position: 'fixed', top: menuPos.top, right: menuPos.right, zIndex: 9999 }}
      className="w-48 bg-white rounded-xl shadow-xl ring-1 ring-gray-200 py-1.5 text-sm"
    >
      {/* View */}
      <button
        onClick={() => { setOpen(false); onView(); }}
        className="w-full flex items-center gap-2.5 px-3 py-2 text-gray-700 hover:bg-gray-50 transition-colors text-left"
      >
        <svg className="w-4 h-4 text-gray-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
        </svg>
        {t.viewLabel ?? 'View'}
      </button>

      {/* Login as */}
      <button
        onClick={() => { setOpen(false); onLoginAs(); }}
        className="w-full flex items-center gap-2.5 px-3 py-2 text-gray-700 hover:bg-gray-50 transition-colors text-left"
      >
        <svg className="w-4 h-4 text-gray-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
        {t.loginAsAction ?? 'Login as'}
      </button>

      {/* Reset password */}
      <button
        onClick={() => { setOpen(false); onResetPassword(); }}
        className="w-full flex items-center gap-2.5 px-3 py-2 text-gray-700 hover:bg-gray-50 transition-colors text-left"
      >
        <svg className="w-4 h-4 text-gray-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
        </svg>
        {t.resetPasswordAction ?? 'Reset password'}
      </button>

      <div className="my-1 border-t border-gray-100" />

      {/* Approve */}
      {business.status !== 'approved' && (
        <button
          onClick={() => { setOpen(false); onStatusChange('approved'); }}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-emerald-600 hover:bg-emerald-50 transition-colors text-left"
        >
          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          {t.approve ?? 'Approve'}
        </button>
      )}

      {/* Suspend / Ban */}
      {business.status !== 'suspended' && (
        <button
          onClick={() => { setOpen(false); onStatusChange('suspended'); }}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-red-500 hover:bg-red-50 transition-colors text-left"
        >
          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
          </svg>
          {t.suspend ?? 'Suspend'}
        </button>
      )}
    </div>
  );

  return (
    <div className="flex justify-center">
      <button
        ref={btnRef}
        onClick={handleToggle}
        className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
        title="Actions"
      >
        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
          <circle cx="12" cy="5" r="1.5" />
          <circle cx="12" cy="12" r="1.5" />
          <circle cx="12" cy="19" r="1.5" />
        </svg>
      </button>

      {open && menuItems}
    </div>
  );
}

/* ── Resizable column header ── */
function ResizableTh({
  colKey, width, onResizeStart, children, className = '',
}: {
  colKey: ColKey;
  width: number;
  onResizeStart: (col: ColKey, x: number) => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <th
      style={{ width, minWidth: width }}
      className={`relative px-4 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide bg-gray-50/50 border-b border-gray-100 select-none ${className}`}
    >
      {children}
      {/* Drag handle */}
      <div
        onMouseDown={(e) => { e.preventDefault(); onResizeStart(colKey, e.clientX); }}
        className="absolute right-0 top-1 bottom-1 w-1.5 cursor-col-resize hover:bg-red-300/60 rounded transition-colors group"
      >
        <div className="h-full w-px mx-auto bg-gray-200 group-hover:bg-red-400 transition-colors" />
      </div>
    </th>
  );
}

/* ── Filter dropdown container ── */
function FilterDropdown({
  label,
  children,
}: {
  label: string;
  children: (close: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handle(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    }
    function handleKey(e: KeyboardEvent) { if (e.key === 'Escape') setOpen(false); }
    window.addEventListener('mousedown', handle);
    window.addEventListener('keydown', handleKey);
    return () => { window.removeEventListener('mousedown', handle); window.removeEventListener('keydown', handleKey); };
  }, [open]);

  const isActive = label.includes(':');

  return (
    <div ref={containerRef} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-sm font-medium transition-colors ${
          isActive
            ? 'border-red-200 bg-red-50 text-[#E80819]'
            : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
        }`}
      >
        {label}
        <svg
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {open && (
        <div className="absolute top-full mt-1.5 left-0 z-40 min-w-[11rem] bg-white rounded-xl shadow-xl ring-1 ring-gray-200 py-1.5 overflow-hidden">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════
   Main content — uses useSearchParams
═══════════════════════════════════════════════ */
function BusinessesContent() {
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const router = useRouter();

  const statusParam = searchParams.get('status') ?? '';
  const pageParam = searchParams.get('page') ?? '1';
  const subscriptionModelParam = searchParams.get('subscriptionModelId') ?? '';

  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [inputVal, setInputVal] = useState(searchParams.get('search') ?? '');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [subscriptionModels, setSubscriptionModels] = useState<Array<{ id: string; name: string; isActive: boolean }>>([]);

  // Derived: current selected statuses as array
  const selectedStatuses = statusParam ? statusParam.split(',').filter(Boolean) : [];

  // Status confirmation modal
  const [confirmTarget, setConfirmTarget] = useState<BusinessItem | null>(null);
  const [confirmAction, setConfirmAction] = useState<'approved' | 'suspended' | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<BusinessItem | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  // Column widths
  const [colWidths, setColWidths] = useState<typeof DEFAULT_WIDTHS>(DEFAULT_WIDTHS);
  const colWidthsRef = useRef<typeof DEFAULT_WIDTHS>(DEFAULT_WIDTHS);
  const draggingRef = useRef<{ col: ColKey; startX: number; startWidth: number } | null>(null);

  // Load widths from localStorage on mount
  useEffect(() => {
    const w = loadWidths();
    setColWidths(w);
    colWidthsRef.current = w;
  }, []);

  // Global mouse events for column resize
  useEffect(() => {
    function onMove(e: MouseEvent) {
      if (!draggingRef.current) return;
      const { col, startX, startWidth } = draggingRef.current;
      const newWidth = Math.max(60, startWidth + (e.clientX - startX));
      setColWidths((prev) => {
        const next = { ...prev, [col]: newWidth };
        colWidthsRef.current = next;
        return next;
      });
    }
    function onUp() {
      if (!draggingRef.current) return;
      draggingRef.current = null;
      try { localStorage.setItem(LS_KEY, JSON.stringify(colWidthsRef.current)); } catch { /* ignore */ }
    }
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
  }, []);

  function startResize(col: ColKey, startX: number) {
    draggingRef.current = { col, startX, startWidth: colWidthsRef.current[col] };
  }

  // Fetch subscription models once on mount
  useEffect(() => {
    fetch('/api/v1/internal/config/subscription-models')
      .then((r) => r.json())
      .then((json) => { if (json.success) setSubscriptionModels(json.data ?? []); })
      .catch(() => {});
  }, []);

  // Build query string
  const buildHref = useCallback(
    (overrides: Record<string, string>) => {
      const search = searchParams.get('search') ?? '';
      const merged = { search, status: statusParam, subscriptionModelId: subscriptionModelParam, page: pageParam, ...overrides };
      const qs = new URLSearchParams();
      if (merged.search) qs.set('search', merged.search);
      if (merged.status) qs.set('status', merged.status);
      if (merged.subscriptionModelId) qs.set('subscriptionModelId', merged.subscriptionModelId);
      if (merged.page && merged.page !== '1') qs.set('page', merged.page);
      const str = qs.toString();
      return `/internal/businesses${str ? `?${str}` : ''}`;
    },
    [searchParams, statusParam, subscriptionModelParam, pageParam]
  );

  // Fetch data
  useEffect(() => {
    setLoading(true);
    const search = searchParams.get('search') ?? '';
    const qs = new URLSearchParams();
    if (search) qs.set('search', search);
    if (statusParam) qs.set('status', statusParam);
    if (subscriptionModelParam) qs.set('subscriptionModelId', subscriptionModelParam);
    qs.set('page', pageParam);
    fetch(`/api/v1/internal/businesses?${qs.toString()}`)
      .then((r) => r.json())
      .then((d) => { const payload = d?.data ?? d; setData(Array.isArray(payload?.items) ? payload : null); })
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [searchParams, statusParam, subscriptionModelParam, pageParam]);

  // Auto-search with 350ms debounce
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  function handleSearchInput(value: string) {
    setInputVal(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      router.push(buildHref({ search: value, page: '1' }));
    }, 350);
  }

  // Toast helpers
  function addToast(type: 'success' | 'error', text: string) {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3500);
  }

  // Status change
  async function handleStatusConfirm() {
    if (!confirmTarget || !confirmAction) return;
    setConfirmLoading(true);
    try {
      const res = await fetch('/api/internal/registrations/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ businessId: confirmTarget.id, status: confirmAction }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error?.message ?? 'Failed');
      // Update local data
      setData((prev) => prev ? {
        ...prev,
        items: prev.items.map((b) => b.id === confirmTarget.id ? { ...b, status: confirmAction! } : b),
      } : prev);
      addToast('success', t.statusChangedSuccess ?? 'Status updated');
    } catch {
      addToast('error', t.saveFailed ?? 'Failed to update status');
    } finally {
      setConfirmLoading(false);
      setConfirmTarget(null);
      setConfirmAction(null);
    }
  }

  // Login as (impersonate)
  async function handleLoginAs(business: BusinessItem) {
    try {
      // 1. Ask the backend for a client-scoped access token
      const impRes = await fetch('/api/v1/internal/impersonate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: business.owner.id }),
      });
      const impJson = await impRes.json();
      if (!impRes.ok || !impJson.success || !impJson.data?.token) {
        addToast('error', t.impersonateFailed ?? 'Could not log in as this business');
        return;
      }

      // 2. Store that token in an httpOnly ghost_token cookie
      const ghostRes = await fetch('/api/auth/start-ghost', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: impJson.data.token }),
      });
      if (!ghostRes.ok) {
        addToast('error', t.impersonateFailed ?? 'Could not log in as this business');
        return;
      }

      // 3. Open the client portal in a new tab — ghost_token cookie will be sent
      //    automatically, so the client proxy will use the client's JWT.
      const ghostBiz = encodeURIComponent(business.name);
      const ghostName = encodeURIComponent(`${business.owner.firstName} ${business.owner.lastName}`);
      window.open(`/client/dashboard?_gb=${ghostBiz}&_gn=${ghostName}`, '_blank');
    } catch {
      addToast('error', t.impersonateFailed ?? 'Could not log in as this business');
    }
  }

  // Reset password
  async function handleResetPassword(business: BusinessItem) {
    const newPwd = generatePassword(12);
    setResetLoading(true);
    try {
      const res = await fetch(`/api/v1/internal/users/${business.owner.id}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword: newPwd }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error('Failed');
      setResetTarget(business);
      setResetPassword(newPwd);
    } catch {
      addToast('error', t.resetPasswordFailed ?? 'Could not reset password');
    } finally {
      setResetLoading(false);
    }
  }

  const emptyMessage = t.noBusinessesFound;

  return (
    <div className="p-6 sm:p-8">
      {/* Toast notifications */}
      <div className="fixed bottom-5 right-5 z-50 space-y-2 pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-sm font-medium pointer-events-auto ${
              toast.type === 'success'
                ? 'bg-emerald-600 text-white'
                : 'bg-red-500 text-white'
            }`}
          >
            {toast.type === 'success' ? (
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            ) : (
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            )}
            {toast.text}
          </div>
        ))}
      </div>

      {/* Confirm status modal */}
      <ConfirmStatusModal
        open={!!confirmTarget}
        business={confirmTarget}
        action={confirmAction}
        onCancel={() => { setConfirmTarget(null); setConfirmAction(null); }}
        onConfirm={handleStatusConfirm}
        loading={confirmLoading}
      />

      <AddBusinessModal open={addModalOpen} onClose={() => setAddModalOpen(false)} />

      {/* Reset password result modal */}
      <ResetPasswordModal
        open={!!resetTarget}
        businessName={resetTarget?.name ?? ''}
        newPassword={resetPassword}
        onClose={() => { setResetTarget(null); setResetPassword(''); }}
      />

      {/* Top bar: counter — always rendered to prevent layout shift */}
      <p className="text-sm text-gray-500 mb-3 min-h-[20px]">
        {data != null ? `${data.total} ${t.businesses.toLowerCase()}` : ''}
      </p>

      {/* Search + filters + buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-5">
        {/* Auto-search input */}
        <div className="relative flex-1 sm:max-w-sm">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            value={inputVal}
            onChange={(e) => handleSearchInput(e.target.value)}
            placeholder={t.searchBusinessesPlaceholder}
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-gray-200 bg-white text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-transparent placeholder-gray-400"
          />
        </div>

        {/* Filter dropdowns */}
        <div className="flex items-center gap-2">
          {/* Status */}
          <FilterDropdown
            label={
              selectedStatuses.length === 0
                ? (t.statusCol ?? 'Status')
                : selectedStatuses.length === 1
                ? `${t.statusCol ?? 'Status'}: ${
                    selectedStatuses[0] === 'pending' ? t.statusPending :
                    selectedStatuses[0] === 'approved' ? t.statusApproved :
                    t.statusSuspended
                  }`
                : `${t.statusCol ?? 'Status'}: ${selectedStatuses.length}`
            }
          >
            {(close) => (
              <>
                {(['pending', 'approved', 'suspended'] as const).map((s) => {
                  const label = s === 'pending' ? t.statusPending : s === 'approved' ? t.statusApproved : t.statusSuspended;
                  const checked = selectedStatuses.includes(s);
                  return (
                    <label key={s} className="flex items-center gap-2.5 px-3 py-2 hover:bg-gray-50 cursor-pointer transition-colors">
                      <div className={`w-4 h-4 rounded border-2 flex items-center justify-center shrink-0 transition-colors ${checked ? 'bg-[#E80819] border-[#E80819]' : 'border-gray-300 bg-white'}`}>
                        {checked && (
                          <svg className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </div>
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={checked}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...selectedStatuses, s]
                            : selectedStatuses.filter((x) => x !== s);
                          router.push(buildHref({ status: next.join(','), page: '1' }));
                        }}
                      />
                      <span className="text-sm text-gray-700">{label}</span>
                    </label>
                  );
                })}
                {selectedStatuses.length > 0 && (
                  <>
                    <div className="my-1 border-t border-gray-100" />
                    <button
                      onClick={() => { router.push(buildHref({ status: '', page: '1' })); close(); }}
                      className="w-full text-left px-3 py-1.5 text-xs text-gray-400 hover:text-gray-600 hover:bg-gray-50 transition-colors"
                    >
                      {t.clearFilter}
                    </button>
                  </>
                )}
              </>
            )}
          </FilterDropdown>

          {/* Subscription */}
          <FilterDropdown
            label={
              !subscriptionModelParam
                ? (t.subscriptionCol ?? 'Subscription')
                : subscriptionModelParam === 'none'
                ? `${t.subscriptionCol ?? 'Subscription'}: ${t.noPlan ?? 'No plan'}`
                : `${t.subscriptionCol ?? 'Subscription'}: ${subscriptionModels.find((m) => m.id === subscriptionModelParam)?.name ?? '…'}`
            }
          >
            {(close) => (
              <>
                <button
                  onClick={() => { router.push(buildHref({ subscriptionModelId: '', page: '1' })); close(); }}
                  className={`w-full flex items-center gap-2 px-3 py-2 text-sm transition-colors text-left ${!subscriptionModelParam ? 'text-[#E80819] font-medium bg-red-50' : 'text-gray-700 hover:bg-gray-50'}`}
                >
                  {!subscriptionModelParam && (
                    <svg className="w-3.5 h-3.5 text-[#E80819] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                  <span className={!subscriptionModelParam ? '' : 'pl-5'}>{t.allStatusLabel ?? 'All'}</span>
                </button>
                {subscriptionModels.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => { router.push(buildHref({ subscriptionModelId: m.id, page: '1' })); close(); }}
                    className={`w-full flex items-center gap-2 px-3 py-2 text-sm transition-colors text-left ${subscriptionModelParam === m.id ? 'text-[#E80819] font-medium bg-red-50' : 'text-gray-700 hover:bg-gray-50'}`}
                  >
                    {subscriptionModelParam === m.id && (
                      <svg className="w-3.5 h-3.5 text-[#E80819] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                    <span className={subscriptionModelParam === m.id ? '' : 'pl-5'}>{m.name}</span>
                  </button>
                ))}
                <div className="my-1 border-t border-gray-100" />
                <button
                  onClick={() => { router.push(buildHref({ subscriptionModelId: 'none', page: '1' })); close(); }}
                  className={`w-full flex items-center gap-2 px-3 py-2 text-sm transition-colors text-left ${subscriptionModelParam === 'none' ? 'text-[#E80819] font-medium bg-red-50' : 'text-gray-500 hover:bg-gray-50'}`}
                >
                  {subscriptionModelParam === 'none' && (
                    <svg className="w-3.5 h-3.5 text-[#E80819] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                  <span className={subscriptionModelParam === 'none' ? '' : 'pl-5'}>{t.noPlan ?? 'No plan'}</span>
                </button>
              </>
            )}
          </FilterDropdown>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2 sm:ml-auto shrink-0">
          <InviteBusinessButton triggerClassName="inline-flex items-center gap-2 border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-sm font-medium px-4 py-2.5 rounded-xl transition-colors" />
          <button
            onClick={() => setAddModalOpen(true)}
            className="inline-flex items-center gap-2 bg-[#E80819] hover:bg-[#cc0614] active:bg-[#9b0010] text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors shadow-sm"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            {t.addBusinessBtn ?? 'Add a business'}
          </button>
        </div>
      </div>

      {/* Mobile card list */}
      {!loading && (
        <div className="sm:hidden space-y-2 mb-4">
          {data?.items?.map((b) => (
            <div
              key={b.id}
              className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4"
            >
              <div className="flex items-start gap-3">
                {b.logoUrl ? (
                  <img src={b.logoUrl} alt={b.name} className="w-10 h-10 rounded-xl object-cover shrink-0" />
                ) : (
                  <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center text-[#E80819] text-xs font-bold shrink-0">
                    {initials(b.name)}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="font-semibold text-gray-900 truncate">{b.name}</p>
                    {isOnboardingCompleted(b) && (
                      <HoverTooltip
                        label={t.onboardingCompletedTooltip ?? 'Onboarding has been completed'}
                        className="shrink-0"
                      >
                        <svg
                          className="w-4 h-4 text-emerald-500"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                          aria-hidden="true"
                        >
                          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                        </svg>
                      </HoverTooltip>
                    )}
                    {!b.owner.twoFactorEnabled && b.owner.twoFactorConfigured && (
                      <svg
                        className="w-3.5 h-3.5 text-amber-500 shrink-0"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                        aria-hidden="true"
                      >
                        <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                      </svg>
                    )}
                  </div>
                  {!b.owner.twoFactorEnabled && (
                    <p className="text-[11px] font-medium text-amber-600 leading-tight mt-0.5">
                      {b.owner.twoFactorConfigured
                        ? (t.twoFaDisabledWarning ?? '2FA was disabled')
                        : (t.twoFaNeverConfigured ?? '2FA not configured')}
                    </p>
                  )}
                  <p className="text-xs text-gray-400">{b.city ?? '–'}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <LocalizedStatusBadge status={b.status} />
                  <BusinessActionsMenu
                    business={b}
                    onView={() => router.push(`/internal/registrations/${b.id}`)}
                    onLoginAs={() => handleLoginAs(b)}
                    onStatusChange={(action) => { setConfirmTarget(b); setConfirmAction(action); }}
                    onResetPassword={() => handleResetPassword(b)}
                  />
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <div className="flex gap-4 text-xs text-gray-400">
                  <span><strong className="text-gray-700">{b._count.staff}</strong> {t.staffCol.toLowerCase()}</span>
                  <span><strong className="text-gray-700">{b._count.bookings}</strong> {t.bookingsCol.toLowerCase()}</span>
                </div>
              </div>
            </div>
          ))}
          {!data || data.items.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-6 py-12 text-center">
              <p className="text-sm text-gray-400">{emptyMessage}</p>
            </div>
          ) : null}
        </div>
      )}

      {/* Desktop table */}
      {!loading && (!data || data.items.length === 0) && (
        <div className="hidden sm:block bg-white rounded-2xl border border-gray-100 shadow-sm px-6 py-14 text-center">
          <svg className="w-10 h-10 text-gray-200 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
          </svg>
          <p className="text-sm text-gray-400">{emptyMessage}</p>
        </div>
      )}
      <div className={`hidden sm:block bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden ${!loading && (!data || data.items.length === 0) ? '!hidden' : ''}`}>
        <div className="overflow-x-auto">
          <table className="w-full table-fixed text-sm" style={{ minWidth: Object.values(colWidths).reduce((a, b) => a + b, 0) }}>
            <colgroup>
              {(Object.entries(colWidths) as [ColKey, number][]).map(([k, w]) => (
                <col key={k} style={{ width: w }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                <ResizableTh colKey="business" width={colWidths.business} onResizeStart={startResize}>
                  {t.businessCol}
                </ResizableTh>
                <ResizableTh colKey="city" width={colWidths.city} onResizeStart={startResize}>
                  {t.cityCol}
                </ResizableTh>
                <ResizableTh colKey="owner" width={colWidths.owner} onResizeStart={startResize}>
                  {t.ownerCol}
                </ResizableTh>
                <ResizableTh colKey="status" width={colWidths.status} onResizeStart={startResize}>
                  {t.statusCol}
                </ResizableTh>
                <ResizableTh colKey="staff" width={colWidths.staff} onResizeStart={startResize} className="text-center">
                  {t.staffCol}
                </ResizableTh>
                <ResizableTh colKey="bookings" width={colWidths.bookings} onResizeStart={startResize} className="text-center">
                  {t.bookingsCol}
                </ResizableTh>
                <ResizableTh colKey="earnings" width={colWidths.earnings} onResizeStart={startResize}>
                  {t.totalEarningsCol ?? 'Total Earnings'}
                </ResizableTh>
                <ResizableTh colKey="subscription" width={colWidths.subscription} onResizeStart={startResize}>
                  {t.subscriptionCol ?? 'Subscription'}
                </ResizableTh>
                <th
                  style={{ width: colWidths.actions }}
                  className="px-4 py-3.5 bg-gray-50/50 border-b border-gray-100"
                />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                [...Array(5)].map((_, i) => (
                  <tr key={i}>
                    <td colSpan={9} className="px-4 py-4">
                      <div className="h-4 bg-gray-100 rounded animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : (
                <>
                  {data?.items?.map((b) => (
                    <tr key={b.id} className="hover:bg-gray-50/60 transition-colors duration-100">
                      {/* Business column: logo + name + earnings */}
                      <td className="px-4 py-3.5 overflow-hidden">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {b.logoUrl ? (
                            <img
                              src={b.logoUrl}
                              alt={b.name}
                              className="w-8 h-8 rounded-lg object-cover shrink-0 ring-1 ring-gray-100"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-lg bg-red-100 flex items-center justify-center text-[#E80819] text-xs font-bold shrink-0">
                              {initials(b.name)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="font-medium text-gray-900 truncate leading-tight">{b.name}</p>
                              {isOnboardingCompleted(b) && (
                                <HoverTooltip
                                  label={t.onboardingCompletedTooltip ?? 'Onboarding has been completed'}
                                  className="shrink-0"
                                >
                                  <svg className="w-4 h-4 text-emerald-500" fill="currentColor" viewBox="0 0 20 20">
                                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                                  </svg>
                                </HoverTooltip>
                              )}
                              {!b.owner.twoFactorEnabled && b.owner.twoFactorConfigured && (
                                <HoverTooltip
                                  label={t.twoFaDisabledWarning ?? '2FA was disabled for this account'}
                                  className="shrink-0"
                                >
                                  <svg className="w-3.5 h-3.5 text-amber-500" fill="currentColor" viewBox="0 0 20 20">
                                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                  </svg>
                                </HoverTooltip>
                              )}
                            </div>
                            {!b.owner.twoFactorEnabled && (
                              <p className="text-[11px] font-medium text-amber-600 leading-tight mt-0.5">
                                {b.owner.twoFactorConfigured
                                  ? (t.twoFaDisabledWarning ?? '2FA was disabled')
                                  : (t.twoFaNeverConfigured ?? '2FA not configured')}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* City */}
                      <td className="px-4 py-3.5 text-gray-500 text-sm overflow-hidden">
                        <span className="block truncate">{b.city ?? '–'}</span>
                      </td>

                      {/* Owner */}
                      <td className="px-4 py-3.5 overflow-hidden">
                        <p className="text-gray-700 font-medium truncate leading-tight">{b.owner.firstName} {b.owner.lastName}</p>
                        <p className="text-xs text-gray-400 truncate leading-tight">{b.owner.email}</p>
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3.5 overflow-hidden">
                        <LocalizedStatusBadge status={b.status} />
                      </td>

                      {/* Staff */}
                      <td className="px-4 py-3.5 text-center overflow-hidden">
                        <span className="text-gray-700 font-medium">{b._count.staff}</span>
                      </td>

                      {/* Bookings */}
                      <td className="px-4 py-3.5 text-center overflow-hidden">
                        <span className="text-gray-700 font-medium">{b._count.bookings}</span>
                      </td>

                      {/* Total Earnings */}
                      <td className="px-4 py-3.5 overflow-hidden">
                        {b.totalEarnings && b.totalEarnings > 0
                          ? <span className="text-emerald-600 font-medium text-sm">{b.totalEarnings.toLocaleString()} MKD</span>
                          : <span className="text-gray-300 text-sm">—</span>}
                      </td>

                      {/* Subscription */}
                      <td className="px-4 py-3.5 overflow-hidden">
                        {b.subscription ? (
                          <div className="flex items-center gap-1.5">
                            <span className="inline-flex items-center rounded-full bg-red-50 text-[#E80819] px-2.5 py-0.5 text-xs font-medium truncate max-w-fit">
                              {b.subscription.plan}
                            </span>
                            {b.subscription.trialEndDate && new Date(b.subscription.trialEndDate) > new Date() && (
                              <HoverTooltip
                                label={(() => {
                                  const days = Math.max(0, Math.ceil((new Date(b.subscription.trialEndDate!).getTime() - Date.now()) / 86400000));
                                  return `${t.trialEndsIn ?? 'Trial ends in'} ${days} ${t.days ?? 'days'}`;
                                })()}
                                className="w-fit shrink-0"
                              >
                                <svg className="w-3.5 h-3.5 text-gray-900 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                              </HoverTooltip>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">{t.noPlan ?? 'No plan'}</span>
                        )}
                      </td>

                      {/* Actions (three dots) */}
                      <td className="px-4 py-3.5 overflow-visible">
                        <BusinessActionsMenu
                          business={b}
                          onView={() => router.push(`/internal/registrations/${b.id}`)}
                          onLoginAs={() => handleLoginAs(b)}
                          onStatusChange={(action) => { setConfirmTarget(b); setConfirmAction(action); }}
                          onResetPassword={() => handleResetPassword(b)}
                        />
                      </td>
                    </tr>
                  ))}
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {data && data.totalPages > 1 && (
        <div className="mt-5 flex justify-center gap-1">
          {Array.from({ length: data.totalPages }, (_, i) => i + 1).map((p) => (
            <Link
              key={p}
              href={buildHref({ page: String(p) })}
              className={`w-9 h-9 flex items-center justify-center rounded-lg text-sm font-medium transition-all ${
                p === data.page
                  ? 'bg-[#E80819] text-white shadow-sm'
                  : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
              }`}
            >
              {p}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════
   Outer page — wraps in Suspense
═══════════════════════════════════════════════ */
export default function BusinessesPage() {
  return (
    <Suspense fallback={
      <div className="p-6 sm:p-8">
        <div className="h-8 w-40 bg-gray-100 rounded-xl animate-pulse mb-5" />
        <div className="space-y-2">
          {[...Array(5)].map((_, i) => <div key={i} className="h-14 bg-gray-100 rounded-2xl animate-pulse" />)}
        </div>
      </div>
    }>
      <BusinessesContent />
    </Suspense>
  );
}
