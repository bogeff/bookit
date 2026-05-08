'use client';

import { useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';

type TemplateType =
  | 'invitation'
  | 'welcome'
  | 'confirmation'
  | 'reminder'
  | 'cancellation';

interface EmailTemplate {
  id: string;
  name: string;
  type: TemplateType;
  subject: string;
  body: string;
  updatedAt: string;
}

const INVITATION_BODY = `Hi {{owner_name}},

You've been personally invited to register {{business_name}} on BookIt — the appointment booking platform for businesses in Macedonia.

Getting started takes less than 5 minutes. Click the link below to create your account:

{{registration_link}}

Once registered, you'll be able to:
• Accept online bookings 24/7
• Send automatic SMS reminders to customers
• Collect deposits to protect against no-shows
• Manage your team's schedule

If you have any questions, simply reply to this email and we'll be happy to help.

Best regards,
The BookIt Team`;

const SEED_TEMPLATES: EmailTemplate[] = [
  {
    id: 'tpl_invite_001',
    name: 'Business Invitation',
    type: 'invitation',
    subject: "You're invited to join BookIt — {{business_name}}",
    body: INVITATION_BODY,
    updatedAt: new Date().toISOString(),
  },
];

type TemplateFormState = {
  name: string;
  type: TemplateType;
  subject: string;
  body: string;
};

const EMPTY_FORM: TemplateFormState = {
  name: '',
  type: 'invitation',
  subject: '',
  body: '',
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function EmailTemplatesPage() {
  const { t } = useLanguage();
  const [templates, setTemplates] = useState<EmailTemplate[]>(SEED_TEMPLATES);
  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<EmailTemplate | null>(null);
  const [previewTarget, setPreviewTarget] = useState<EmailTemplate | null>(null);
  const [form, setForm] = useState<TemplateFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [toast, setToast] = useState('');

  const TYPE_OPTIONS: { value: TemplateType; label: string }[] = [
    { value: 'invitation', label: t.templateTypeInvitation ?? 'Business Invitation' },
    { value: 'welcome', label: t.templateTypeWelcome ?? 'Welcome' },
    { value: 'confirmation', label: t.templateTypeConfirmation ?? 'Booking Confirmation' },
    { value: 'reminder', label: t.templateTypeReminder ?? 'Appointment Reminder' },
    { value: 'cancellation', label: t.templateTypeCancellation ?? 'Cancellation Notice' },
  ];

  const TYPE_COLORS: Record<TemplateType, string> = {
    invitation: 'bg-indigo-50 text-indigo-700',
    welcome: 'bg-emerald-50 text-emerald-700',
    confirmation: 'bg-blue-50 text-blue-700',
    reminder: 'bg-amber-50 text-amber-700',
    cancellation: 'bg-red-50 text-red-600',
  };

  function getTypeLabel(type: TemplateType) {
    return TYPE_OPTIONS.find((o) => o.value === type)?.label ?? type;
  }

  function openAdd() {
    setForm(EMPTY_FORM);
    setSaveError('');
    setEditTarget(null);
    setAddOpen(true);
  }

  function openEdit(tpl: EmailTemplate) {
    setForm({ name: tpl.name, type: tpl.type, subject: tpl.subject, body: tpl.body });
    setSaveError('');
    setEditTarget(tpl);
    setAddOpen(true);
  }

  function closeModal() {
    setAddOpen(false);
    setEditTarget(null);
  }

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
    setSaveError('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) { setSaveError('Template name is required.'); return; }
    if (!form.subject.trim()) { setSaveError('Subject is required.'); return; }
    if (!form.body.trim()) { setSaveError('Email body is required.'); return; }

    setSaving(true);
    setSaveError('');

    try {
      // Optimistic local save — replace with real API call when backend is ready
      await new Promise((r) => setTimeout(r, 600));

      if (editTarget) {
        setTemplates((prev) =>
          prev.map((tpl) =>
            tpl.id === editTarget.id
              ? { ...tpl, ...form, updatedAt: new Date().toISOString() }
              : tpl
          )
        );
      } else {
        const newTpl: EmailTemplate = {
          id: `tpl_${Date.now()}`,
          ...form,
          updatedAt: new Date().toISOString(),
        };
        setTemplates((prev) => [newTpl, ...prev]);
      }

      closeModal();
      setToast(t.templateSaved ?? 'Template saved');
      setTimeout(() => setToast(''), 3000);
    } catch {
      setSaveError(t.templateSaveFailed ?? 'Failed to save template');
    } finally {
      setSaving(false);
    }
  }

  function handleDelete(id: string) {
    setTemplates((prev) => prev.filter((t) => t.id !== id));
  }

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto">
      {/* Toast */}
      {toast && (
        <div className="fixed top-4 right-4 z-50 flex items-center gap-2 bg-gray-900 text-white text-sm font-medium px-4 py-3 rounded-xl shadow-lg">
          <svg className="w-4 h-4 text-emerald-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          {toast}
        </div>
      )}

      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {t.emailTemplates ?? 'Email Templates'}
          </h1>
          <p className="mt-0.5 text-sm text-gray-500">
            {t.emailTemplatesPageDesc ?? 'Manage email templates sent to businesses.'}
          </p>
        </div>
        <button
          onClick={openAdd}
          className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors shadow-sm"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          {t.addNewTemplate ?? 'New Template'}
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        {templates.length === 0 ? (
          <div className="py-16 text-center">
            <div className="w-14 h-14 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-4">
              <svg className="w-7 h-7 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <p className="text-sm font-medium text-gray-500">{t.noTemplatesYet ?? 'No templates yet.'}</p>
            <button onClick={openAdd} className="mt-3 text-sm text-indigo-600 hover:underline underline-offset-2">
              {t.addNewTemplate ?? 'Add your first template'}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/50">
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    {t.templateNameCol ?? 'Name'}
                  </th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    {t.templateTypeCol ?? 'Type'}
                  </th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    {t.templateSubjectCol ?? 'Subject'}
                  </th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    {t.templateUpdatedCol ?? 'Updated'}
                  </th>
                  <th className="px-5 py-3.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {templates.map((tpl) => (
                  <tr key={tpl.id} className="group hover:bg-gray-50/60 transition-colors duration-100">
                    <td className="px-5 py-4">
                      <p className="font-medium text-gray-900">{tpl.name}</p>
                    </td>
                    <td className="px-5 py-4">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${TYPE_COLORS[tpl.type]}`}>
                        {getTypeLabel(tpl.type)}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-gray-500 max-w-[280px] truncate">
                      {tpl.subject}
                    </td>
                    <td className="px-5 py-4 text-gray-400 text-xs whitespace-nowrap">
                      {formatDate(tpl.updatedAt)}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => setPreviewTarget(tpl)}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-gray-500 hover:bg-gray-100 hover:text-gray-700 transition-colors"
                        >
                          Preview
                        </button>
                        <button
                          onClick={() => openEdit(tpl)}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-indigo-600 hover:bg-indigo-50 transition-colors"
                        >
                          {t.editTemplate ?? 'Edit'}
                        </button>
                        <button
                          onClick={() => handleDelete(tpl.id)}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-red-500 hover:bg-red-50 transition-colors"
                        >
                          {t.deleteTemplate ?? 'Delete'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            aria-label="Close"
            onClick={closeModal}
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
          />
          <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl ring-1 ring-gray-200 overflow-hidden flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
              <h2 className="text-base font-semibold text-gray-900">
                {editTarget ? (t.editTemplate ?? 'Edit Template') : (t.addTemplateModalTitle ?? 'New Email Template')}
              </h2>
              <button
                onClick={closeModal}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
                {/* Name + Type */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      {t.templateNameLabel ?? 'Template name'} <span className="text-red-400">*</span>
                    </label>
                    <input
                      name="name"
                      value={form.name}
                      onChange={handleChange}
                      placeholder="e.g. Business Invitation"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent placeholder-gray-400"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      {t.templateTypeLabel ?? 'Template type'} <span className="text-red-400">*</span>
                    </label>
                    <select
                      name="type"
                      value={form.type}
                      onChange={handleChange}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent bg-white"
                    >
                      {TYPE_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Subject */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    {t.templateSubjectLabel ?? 'Email subject'} <span className="text-red-400">*</span>
                  </label>
                  <input
                    name="subject"
                    value={form.subject}
                    onChange={handleChange}
                    placeholder="e.g. You're invited to join BookIt"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent placeholder-gray-400"
                  />
                </div>

                {/* Body */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    {t.templateBodyLabel ?? 'Email body'} <span className="text-red-400">*</span>
                  </label>
                  <textarea
                    name="body"
                    value={form.body}
                    onChange={handleChange}
                    rows={12}
                    placeholder="Write the email body here…"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent placeholder-gray-400 resize-none font-mono leading-relaxed"
                  />
                  <p className="mt-1.5 text-xs text-gray-400">
                    {t.templateVariablesHint ?? 'Available: {{owner_name}}, {{business_name}}, {{registration_link}}'}
                  </p>
                </div>

                {saveError && (
                  <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-100 px-3.5 py-3 text-sm text-red-600">
                    <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    {saveError}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  onClick={closeModal}
                  className="text-sm text-gray-500 hover:text-gray-700 transition-colors"
                >
                  {t.cancel ?? 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors shadow-sm"
                >
                  {saving ? (
                    <>
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      {t.autoSaving ?? 'Saving…'}
                    </>
                  ) : (
                    t.saveTemplate ?? 'Save Template'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            aria-label="Close"
            onClick={() => setPreviewTarget(null)}
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
          />
          <div className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl ring-1 ring-gray-200 overflow-hidden flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
              <div>
                <h2 className="text-base font-semibold text-gray-900">{previewTarget.name}</h2>
                <p className="text-xs text-gray-400 mt-0.5">Preview — variables shown as placeholders</p>
              </div>
              <button
                onClick={() => setPreviewTarget(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              <div className="rounded-xl bg-gray-50 border border-gray-100 px-4 py-3">
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Subject</p>
                <p className="text-sm text-gray-800">{previewTarget.subject}</p>
              </div>
              <div className="rounded-xl bg-gray-50 border border-gray-100 px-4 py-4">
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">Body</p>
                <pre className="text-sm text-gray-700 whitespace-pre-wrap font-sans leading-relaxed">
                  {previewTarget.body}
                </pre>
              </div>
            </div>
            <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex justify-end shrink-0">
              <button
                onClick={() => { setPreviewTarget(null); openEdit(previewTarget); }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
                {t.editTemplate ?? 'Edit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
