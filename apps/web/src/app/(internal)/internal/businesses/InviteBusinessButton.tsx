'use client';

import { useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';

interface FormState {
  ownerName: string;
  businessName: string;
  businessEmail: string;
}

const EMPTY: FormState = { ownerName: '', businessName: '', businessEmail: '' };

export function InviteBusinessButton({ triggerClassName }: { triggerClassName?: string }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  function openModal() {
    setForm(EMPTY);
    setError('');
    setSuccess(false);
    setOpen(true);
  }

  function closeModal() {
    setOpen(false);
    setTimeout(() => setSuccess(false), 200);
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
    setError('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.businessName.trim()) { setError('Business name is required.'); return; }
    if (!form.businessEmail.trim()) { setError('Business email is required.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.businessEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/v1/internal/businesses/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerName: form.ownerName || null,
          businessName: form.businessName,
          businessEmail: form.businessEmail,
        }),
      });
      if (!res.ok) throw new Error('Failed');
      setSuccess(true);
    } catch {
      setError(t.inviteFailed ?? 'Failed to send invitation. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {/* Trigger button */}
      <button
        onClick={openModal}
        className={triggerClassName ?? "inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors shadow-sm"}
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
        </svg>
        {t.inviteBusinessBtn ?? 'Invite Business'}
      </button>

      {/* Modal overlay */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <button
            aria-label="Close"
            onClick={closeModal}
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
          />

          {/* Panel */}
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl ring-1 ring-gray-200 overflow-hidden">
            {success ? (
              /* ── Success state ── */
              <div className="px-8 py-10 text-center">
                <div className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center mx-auto mb-5">
                  <svg className="w-8 h-8 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <h2 className="text-lg font-semibold text-gray-900 mb-1">
                  {t.inviteSent ?? 'Invitation sent!'}
                </h2>
                <p className="text-sm text-gray-500 mb-1">
                  {t.inviteSentDesc ?? 'The invitation was sent to the provided address.'}
                </p>
                <p className="text-sm font-medium text-indigo-600 mb-7">
                  {form.businessEmail}
                </p>
                <div className="flex flex-col gap-2">
                  <button
                    onClick={() => { setSuccess(false); setForm(EMPTY); }}
                    className="w-full px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors"
                  >
                    {t.sendAnotherInvite ?? 'Send another invite'}
                  </button>
                  <button
                    onClick={closeModal}
                    className="w-full px-5 py-2.5 rounded-xl border border-gray-200 text-gray-700 text-sm font-semibold hover:bg-gray-50 transition-colors"
                  >
                    {t.cancel ?? 'Cancel'}
                  </button>
                </div>
              </div>
            ) : (
              /* ── Form state ── */
              <>
                {/* Header */}
                <div className="flex items-start justify-between px-6 py-5 border-b border-gray-100">
                  <div>
                    <h2 className="text-base font-semibold text-gray-900">
                      {t.inviteBusinessPageTitle ?? 'Invite a Business'}
                    </h2>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {t.inviteBusinessPageSubtitle ?? 'Send an invitation email so a business can register on BookIt.'}
                    </p>
                  </div>
                  <button
                    onClick={closeModal}
                    className="ml-4 w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors shrink-0"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                <form onSubmit={handleSubmit} noValidate>
                  <div className="px-6 py-5 space-y-4">
                    {/* Owner name (optional) */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">
                        {t.businessOwnerNameOptional ?? "Business owner's name"}
                        <span className="ml-1.5 text-xs font-normal text-gray-400">
                          ({t.optional ?? 'optional'})
                        </span>
                      </label>
                      <input
                        name="ownerName"
                        type="text"
                        value={form.ownerName}
                        onChange={handleChange}
                        placeholder={t.businessOwnerNamePlaceholder ?? 'e.g. Marko Ilievski'}
                        autoComplete="off"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent placeholder-gray-400 transition"
                      />
                    </div>

                    {/* Business name */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">
                        {t.businessName ?? 'Business name'}
                        <span className="ml-1 text-red-400">*</span>
                      </label>
                      <input
                        name="businessName"
                        type="text"
                        value={form.businessName}
                        onChange={handleChange}
                        placeholder="e.g. Salon Elegance"
                        autoComplete="off"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent placeholder-gray-400 transition"
                      />
                    </div>

                    {/* Business email */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">
                        {t.businessEmail ?? 'Business email'}
                        <span className="ml-1 text-red-400">*</span>
                      </label>
                      <input
                        name="businessEmail"
                        type="email"
                        value={form.businessEmail}
                        onChange={handleChange}
                        placeholder="contact@salon.mk"
                        autoComplete="off"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent placeholder-gray-400 transition"
                      />
                      <p className="mt-1.5 text-xs text-gray-400">
                        The invitation email will be sent to this address.
                      </p>
                    </div>

                    {/* Error */}
                    {error && (
                      <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-100 px-3.5 py-3 text-sm text-red-600">
                        <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        {error}
                      </div>
                    )}
                  </div>

                  {/* Footer */}
                  <div className="px-6 py-4 bg-gray-50/60 border-t border-gray-100 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={closeModal}
                      className="text-sm text-gray-500 hover:text-gray-700 transition-colors"
                    >
                      {t.cancel ?? 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors shadow-sm"
                    >
                      {loading ? (
                        <>
                          <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                          </svg>
                          {t.loadingLabel ?? 'Sending…'}
                        </>
                      ) : (
                        <>
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                          </svg>
                          {t.sendInvite ?? 'Send Invite'}
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
