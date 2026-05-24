'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/contexts/LanguageContext';

interface NotificationRead {
  userId: string;
  readAt: string;
  userName: string;
  userRole: string;
}

interface AdminNotification {
  id: string;
  source: string;
  category: string;
  message: string;
  link: string | null;
  targetAudience: string;
  targetType: 'all' | 'specific';
  targetBusinessId: string | null;
  targetBusinessName?: string | null;
  isActive: boolean;
  createdAt: string;
  expiresAt: string | null;
  reads: NotificationRead[];
}

interface BusinessOption {
  id: string;
  name: string;
}

type Toast = { msg: string; ok: boolean };

const CATEGORY_LABELS: Record<string, string> = {
  ADMIN_MESSAGE: 'Message',
  REGISTRATION: 'Registration',
  ONBOARDING_REMINDER: 'Onboarding',
  ONBOARDING_COMPLETE: 'Onboarding Done',
  ONBOARDING_SLA_BREACH: 'SLA Breach',
};

const CATEGORY_COLORS: Record<string, string> = {
  ADMIN_MESSAGE: 'bg-gray-100 text-gray-600',
  REGISTRATION: 'bg-blue-100 text-blue-700',
  ONBOARDING_REMINDER: 'bg-amber-100 text-amber-700',
  ONBOARDING_COMPLETE: 'bg-emerald-100 text-emerald-700',
  ONBOARDING_SLA_BREACH: 'bg-red-100 text-red-700',
};

const SOURCE_LABELS: Record<string, string> = {
  ADMIN: 'Manual',
  SYSTEM: 'System',
};

const AUDIENCE_LABELS: Record<string, string> = {
  internal: 'Admins',
  client: 'Clients',
};

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function ReadEyeTooltip({ reads }: { reads: NotificationRead[] }) {
  const [show, setShow] = useState(false);

  if (reads.length === 0) return null;

  return (
    <div className="relative inline-flex" onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)}>
      <button className="flex items-center gap-1 text-gray-400 hover:text-gray-600 transition-colors">
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
        </svg>
        <span className="text-xs font-medium">{reads.length}</span>
      </button>

      {show && (
        <div className="absolute bottom-full right-0 mb-2 w-64 bg-gray-900 text-white rounded-xl shadow-xl z-50 py-2 text-xs">
          <p className="px-3 pb-1.5 font-semibold text-gray-300 border-b border-gray-700 mb-1">Seen by</p>
          <div className="max-h-48 overflow-y-auto">
            {reads.map((r) => (
              <div key={r.userId} className="px-3 py-1.5 flex items-start justify-between gap-2">
                <span className="font-medium text-white truncate">{r.userName}</span>
                <span className="text-gray-400 shrink-0 text-right">
                  {formatDateTime(r.readAt)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function NotificationsConfigPage() {
  const { t } = useLanguage();

  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [businesses, setBusinesses] = useState<BusinessOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<Toast | null>(null);
  const [filter, setFilter] = useState<'all' | 'system' | 'admin'>('all');

  // Form state
  const [modalOpen, setModalOpen] = useState(false);
  const [formMessage, setFormMessage] = useState('');
  const [formTarget, setFormTarget] = useState<'all' | 'specific'>('all');
  const [formBusinessId, setFormBusinessId] = useState('');
  const [formExpiry, setFormExpiry] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch('/api/v1/internal/notifications').then((r) => r.json()).catch(() => ({ data: [] })),
      fetch('/api/v1/internal/businesses?limit=200').then((r) => r.json()).catch(() => ({ data: { items: [] } })),
    ]).then(([notifJson, bizJson]) => {
      if (notifJson.data) setNotifications(Array.isArray(notifJson.data) ? notifJson.data : []);
      const items = bizJson?.data?.items ?? bizJson?.data ?? [];
      setBusinesses(items.map((b: Record<string, string>) => ({ id: b.id, name: b.name })));
    }).finally(() => setLoading(false));
  }, []);

  function showToast(msg: string, ok: boolean) {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3000);
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!formMessage.trim()) return;
    setSending(true);

    try {
      const body: Record<string, unknown> = {
        message: formMessage.trim(),
        targetType: formTarget,
        isActive: true,
      };
      if (formTarget === 'specific' && formBusinessId) body.targetBusinessId = formBusinessId;
      if (formExpiry) body.expiresAt = formExpiry;

      const res = await fetch('/api/v1/internal/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json();

      if (res.ok && json.data) {
        setNotifications((prev) => [json.data, ...prev]);
        showToast(t.notificationSent ?? 'Notification sent', true);
        setModalOpen(false);
        setFormMessage('');
        setFormTarget('all');
        setFormBusinessId('');
        setFormExpiry('');
      } else {
        throw new Error();
      }
    } catch {
      showToast(t.saveFailed ?? 'Failed to send', false);
    } finally {
      setSending(false);
    }
  }

  async function toggleActive(id: string, active: boolean) {
    setNotifications((prev) => prev.map((n) => n.id === id ? { ...n, isActive: active } : n));
    try {
      await fetch(`/api/v1/internal/notifications/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: active }),
      });
    } catch {
      setNotifications((prev) => prev.map((n) => n.id === id ? { ...n, isActive: !active } : n));
      showToast(t.saveFailed ?? 'Failed to update', false);
    }
  }

  const filtered = notifications.filter((n) => {
    if (filter === 'system') return n.source === 'SYSTEM';
    if (filter === 'admin') return n.source === 'ADMIN';
    return true;
  });

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-gray-400 mb-6">
        <Link href="/internal/config" className="hover:text-gray-600 transition-colors">{t.configuration}</Link>
        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
        </svg>
        <span className="text-gray-600 font-medium">{t.notifications ?? 'Notifications'}</span>
      </div>

      {/* Actions + filters */}
      <div className="flex items-center justify-between mb-6 gap-4 flex-wrap">
        {/* Filter tabs */}
        <div className="flex gap-1 bg-gray-100 p-1 rounded-xl">
          {(['all', 'admin', 'system'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                filter === f ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              {f === 'all' ? 'All' : f === 'admin' ? 'Manual' : 'System'}
            </button>
          ))}
        </div>

        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 bg-[#E80819] hover:bg-[#cc0614] text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors shadow-sm"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          {t.sendNotification ?? 'Send notification'}
        </button>
      </div>

      {/* List */}
      {loading ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-24 bg-gray-100 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-6 py-16 text-center">
          <svg className="w-10 h-10 text-gray-200 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
          </svg>
          <p className="text-sm text-gray-400">{t.noNotificationsYet ?? 'No notifications sent yet'}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((n) => {
            const catColor = CATEGORY_COLORS[n.category] ?? 'bg-gray-100 text-gray-600';
            const catLabel = CATEGORY_LABELS[n.category] ?? n.category;
            const isAdminMessage = n.source === 'ADMIN' && n.category === 'ADMIN_MESSAGE';

            return (
              <div
                key={n.id}
                className={`bg-white rounded-2xl border shadow-sm p-5 flex items-start gap-4 ${
                  n.isActive ? 'border-gray-200' : 'border-gray-100 opacity-60'
                }`}
              >
                {/* Icon */}
                <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${catColor}`}>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                  </svg>
                </div>

                {/* Body */}
                <div className="flex-1 min-w-0">
                  {/* Badges row */}
                  <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${catColor}`}>{catLabel}</span>
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">
                      {SOURCE_LABELS[n.source] ?? n.source}
                    </span>
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-purple-50 text-purple-600">
                      → {AUDIENCE_LABELS[n.targetAudience] ?? n.targetAudience}
                      {n.targetType === 'specific' && n.targetBusinessName ? `: ${n.targetBusinessName}` : ''}
                    </span>
                  </div>

                  <p className="text-sm font-medium text-gray-900">{n.message}</p>

                  {/* Meta row */}
                  <div className="flex items-center gap-3 mt-1.5 text-xs text-gray-400 flex-wrap">
                    <span>{formatDateTime(n.createdAt)}</span>
                    {n.expiresAt && <span>Expires {new Date(n.expiresAt).toLocaleDateString()}</span>}
                    {n.link && (
                      <Link href={n.link} className="text-[#E80819] hover:underline flex items-center gap-0.5">
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                        </svg>
                        View
                      </Link>
                    )}
                  </div>
                </div>

                {/* Right actions */}
                <div className="flex items-center gap-3 shrink-0">
                  {/* Eye icon with read tooltip */}
                  <ReadEyeTooltip reads={n.reads} />

                  {/* Toggle (only for admin-created messages) */}
                  {isAdminMessage && (
                    <button
                      onClick={() => toggleActive(n.id, !n.isActive)}
                      className={`relative w-10 h-5 rounded-full transition-colors ${n.isActive ? 'bg-red-500' : 'bg-gray-200'}`}
                      title={n.isActive ? 'Deactivate' : 'Activate'}
                    >
                      <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${n.isActive ? 'translate-x-5' : ''}`} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Send notification modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            aria-label="Close"
            onClick={() => setModalOpen(false)}
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
          />
          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl ring-1 ring-gray-200 overflow-hidden">
            <div className="px-6 py-5 border-b border-gray-100">
              <h2 className="text-base font-semibold text-gray-900">{t.sendNotification ?? 'Send notification'}</h2>
              <p className="text-xs text-gray-400 mt-0.5">{t.notificationDesc ?? 'Send a notification to clients'}</p>
            </div>

            <form onSubmit={handleSend} className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  {t.messageLabel ?? 'Message'} <span className="text-red-400">*</span>
                </label>
                <textarea
                  value={formMessage}
                  onChange={(e) => setFormMessage(e.target.value)}
                  placeholder={t.notificationPlaceholder ?? 'Enter notification message...'}
                  rows={3}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-transparent resize-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">{t.targetLabel ?? 'Target'}</label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setFormTarget('all')}
                    className={`flex-1 py-2 rounded-xl text-sm font-medium transition-colors ${
                      formTarget === 'all' ? 'bg-red-50 text-[#E80819] border border-red-200' : 'bg-gray-50 text-gray-500 border border-gray-200'
                    }`}
                  >
                    {t.allClients ?? 'All clients'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormTarget('specific')}
                    className={`flex-1 py-2 rounded-xl text-sm font-medium transition-colors ${
                      formTarget === 'specific' ? 'bg-red-50 text-[#E80819] border border-red-200' : 'bg-gray-50 text-gray-500 border border-gray-200'
                    }`}
                  >
                    {t.specificClient ?? 'Specific client'}
                  </button>
                </div>
              </div>

              {formTarget === 'specific' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">{t.selectBusiness ?? 'Select business'}</label>
                  <select
                    value={formBusinessId}
                    onChange={(e) => setFormBusinessId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-transparent"
                  >
                    <option value="">{t.selectBusiness ?? 'Select business'}...</option>
                    {businesses.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">{t.expiryDateLabel ?? 'Expiry date'} ({t.optional ?? 'optional'})</label>
                <input
                  type="date"
                  value={formExpiry}
                  onChange={(e) => setFormExpiry(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#E80819] focus:border-transparent"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="text-sm text-gray-500 hover:text-gray-700"
                >
                  {t.cancel ?? 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={sending || !formMessage.trim()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  {sending ? (
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  ) : (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                    </svg>
                  )}
                  {t.send ?? 'Send'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-6 right-6 z-[100] flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${
          toast.ok ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
        }`}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}
