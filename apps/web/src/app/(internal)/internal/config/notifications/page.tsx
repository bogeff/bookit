'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/contexts/LanguageContext';

interface AdminNotification {
  id: string;
  message: string;
  targetType: 'all' | 'specific';
  targetBusinessId: string | null;
  targetBusinessName?: string;
  isActive: boolean;
  createdAt: string;
  expiresAt: string | null;
}

interface BusinessOption {
  id: string;
  name: string;
}

type Toast = { msg: string; ok: boolean };

export default function NotificationsConfigPage() {
  const { t } = useLanguage();

  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [businesses, setBusinesses] = useState<BusinessOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<Toast | null>(null);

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

      {/* Actions */}
      <div className="flex justify-end mb-6">
        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors shadow-sm"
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
            <div key={i} className="h-20 bg-gray-100 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : notifications.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-6 py-16 text-center">
          <svg className="w-10 h-10 text-gray-200 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
          </svg>
          <p className="text-sm text-gray-400">{t.noNotificationsYet ?? 'No notifications sent yet'}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`bg-white rounded-2xl border shadow-sm p-5 flex items-start gap-4 ${
                n.isActive ? 'border-red-200' : 'border-gray-100 opacity-60'
              }`}
            >
              <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${n.isActive ? 'bg-red-50' : 'bg-gray-100'}`}>
                <svg className={`w-4 h-4 ${n.isActive ? 'text-red-500' : 'text-gray-400'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900">{n.message}</p>
                <div className="flex items-center gap-3 mt-1 text-xs text-gray-400">
                  <span>{n.targetType === 'all' ? (t.allClients ?? 'All clients') : (n.targetBusinessName ?? t.specificClient ?? 'Specific client')}</span>
                  <span>{new Date(n.createdAt).toLocaleDateString()}</span>
                  {n.expiresAt && <span>{t.expiresLabel ?? 'Expires'}: {new Date(n.expiresAt).toLocaleDateString()}</span>}
                </div>
              </div>
              <button
                onClick={() => toggleActive(n.id, !n.isActive)}
                className={`relative w-10 h-5 rounded-full transition-colors shrink-0 ${n.isActive ? 'bg-red-500' : 'bg-gray-200'}`}
              >
                <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${n.isActive ? 'translate-x-5' : ''}`} />
              </button>
            </div>
          ))}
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
              <p className="text-xs text-gray-400 mt-0.5">{t.notificationDesc ?? 'Send a red banner notification to clients'}</p>
            </div>

            <form onSubmit={handleSend} className="px-6 py-5 space-y-4">
              {/* Message */}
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
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-none"
                />
              </div>

              {/* Target */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">{t.targetLabel ?? 'Target'}</label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setFormTarget('all')}
                    className={`flex-1 py-2 rounded-xl text-sm font-medium transition-colors ${
                      formTarget === 'all' ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' : 'bg-gray-50 text-gray-500 border border-gray-200'
                    }`}
                  >
                    {t.allClients ?? 'All clients'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormTarget('specific')}
                    className={`flex-1 py-2 rounded-xl text-sm font-medium transition-colors ${
                      formTarget === 'specific' ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' : 'bg-gray-50 text-gray-500 border border-gray-200'
                    }`}
                  >
                    {t.specificClient ?? 'Specific client'}
                  </button>
                </div>
              </div>

              {/* Business select (when specific) */}
              {formTarget === 'specific' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">{t.selectBusiness ?? 'Select business'}</label>
                  <select
                    value={formBusinessId}
                    onChange={(e) => setFormBusinessId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  >
                    <option value="">{t.selectBusiness ?? 'Select business'}...</option>
                    {businesses.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Expiry */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">{t.expiryDateLabel ?? 'Expiry date'} ({t.optional ?? 'optional'})</label>
                <input
                  type="date"
                  value={formExpiry}
                  onChange={(e) => setFormExpiry(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>

              {/* Footer */}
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
