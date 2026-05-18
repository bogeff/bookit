'use client';

import { useState, useEffect, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import { Drawer } from '@bookit/ui';
import { Modal } from '@bookit/ui';
import { useLanguage } from '@/contexts/LanguageContext';

interface AuditActor {
  id: string;
  firstName: string;
  lastName: string;
  role: string;
}

interface AuditLogEntry {
  id: string;
  action: string;
  entityType: string | null;
  createdAt: string;
  actor: AuditActor;
  metadata: Record<string, unknown> | null;
}

interface ActivityLogDrawerProps {
  open: boolean;
  onClose: () => void;
  userRole: string;
}

const INTERNAL_ROLES = ['internalAdmin', 'internalManager'];

function entityTypeFromPath(pathname: string): string | null {
  if (pathname.includes('/business/profile')) return 'profile';
  if (pathname.includes('/business/employees')) return 'staff';
  if (pathname.includes('/business/services')) return 'service';
  if (pathname.includes('/business/appointments')) return 'booking';
  if (pathname.includes('/config/availability')) return 'availability';
  if (pathname.includes('/config/billing')) return 'subscription';
  if (pathname.includes('/config/deposit')) return 'deposit';
  if (pathname.includes('/internal/registrations')) return 'registration';
  if (pathname.includes('/internal/customers')) return 'customer';
  if (pathname.includes('/internal/subscriptions')) return 'subscription';
  if (pathname.includes('/internal/bookings')) return 'booking';
  return null;
}

const ROLE_COLORS: Record<string, string> = {
  internalAdmin: 'bg-purple-100 text-purple-700',
  internalManager: 'bg-indigo-100 text-indigo-700',
  clientAdmin: 'bg-blue-100 text-blue-700',
  clientManager: 'bg-sky-100 text-sky-700',
  user: 'bg-gray-100 text-gray-700',
};

function ActorBadge({ actor }: { actor: AuditActor }) {
  const initials = `${actor.firstName[0] ?? ''}${actor.lastName[0] ?? ''}`.toUpperCase();
  const colorClass = ROLE_COLORS[actor.role] ?? 'bg-gray-100 text-gray-700';
  return (
    <span
      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${colorClass}`}
    >
      {initials}
    </span>
  );
}

function formatTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

function getDateGroup(iso: string): string {
  try {
    const d = new Date(iso);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    if (d.toDateString() === today.toDateString()) return 'Today';
    if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return iso;
  }
}

function SkeletonRow() {
  return (
    <div className="flex items-start gap-3 px-5 py-4 border-b border-gray-100 animate-pulse">
      <div className="h-7 w-7 rounded-full bg-gray-200 shrink-0 mt-0.5" />
      <div className="flex-1 space-y-1.5">
        <div className="h-3 w-28 rounded bg-gray-200" />
        <div className="h-3 w-44 rounded bg-gray-200" />
        <div className="h-2.5 w-20 rounded bg-gray-200" />
      </div>
    </div>
  );
}

export default function ActivityLogDrawer({ open, onClose, userRole }: ActivityLogDrawerProps) {
  const { t } = useLanguage();
  const pathname = usePathname();

  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AuditLogEntry | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const isInternal = INTERNAL_ROLES.includes(userRole);
  const canDelete = userRole === 'internalAdmin';
  const entityType = entityTypeFromPath(pathname);

  const apiBase = isInternal ? '/api/v1/internal/audit-logs' : '/api/v1/client/audit-logs';

  const fetchLogs = useCallback(async (pageNum: number, reset: boolean) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(pageNum), limit: '20' });
      if (entityType) params.set('entityType', entityType);
      const res = await fetch(`${apiBase}?${params}`);
      const json = await res.json();
      if (json.success) {
        setEntries((prev) => reset ? json.data.items : [...prev, ...json.data.items]);
        setTotal(json.data.total);
      }
    } finally {
      setLoading(false);
    }
  }, [apiBase, entityType]);

  // Fetch on open or when pathname changes (re-derive entityType)
  useEffect(() => {
    if (!open) return;
    setPage(1);
    fetchLogs(1, true);
  }, [open, pathname, fetchLogs]);

  function loadMore() {
    const next = page + 1;
    setPage(next);
    fetchLogs(next, false);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/v1/internal/audit-logs/${deleteTarget.id}`, { method: 'DELETE' });
      if (res.ok) {
        setEntries((prev) => prev.filter((e) => e.id !== deleteTarget.id));
        setTotal((t) => t - 1);
        setToast(t.logEntryDeleted ?? 'Log entry deleted');
        setTimeout(() => setToast(null), 3000);
      }
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  function actionLabel(action: string): string {
    const key = `action_${action}` as keyof typeof t;
    return (t[key] as string | undefined) ?? action;
  }

  const hasMore = entries.length < total;

  const drawerTitle = entityType
    ? `${t.activityLog ?? 'Activity Log'} · ${entityType}`
    : (t.activityLog ?? 'Activity Log');

  return (
    <>
      <Drawer open={open} onClose={onClose} title={drawerTitle} width="md">
        {loading && entries.length === 0 ? (
          <div>
            {[...Array(5)].map((_, i) => <SkeletonRow key={i} />)}
          </div>
        ) : entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center px-6">
            <svg className="w-10 h-10 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-sm text-gray-500">{t.noActivityYet ?? 'No activity recorded yet'}</p>
          </div>
        ) : (
          <div>
            {(() => {
              const groups: { dateKey: string; items: AuditLogEntry[] }[] = [];
              for (const entry of entries) {
                const dk = getDateGroup(entry.createdAt);
                const last = groups[groups.length - 1];
                if (last && last.dateKey === dk) {
                  last.items.push(entry);
                } else {
                  groups.push({ dateKey: dk, items: [entry] });
                }
              }
              return groups.map((group) => (
                <div key={group.dateKey}>
                  <div className="sticky top-0 bg-gray-50 px-5 py-1.5 text-xs font-semibold text-gray-500 border-b border-gray-100 z-10">
                    {group.dateKey}
                  </div>
                  <ul>
                    {group.items.map((entry) => (
                      <li
                        key={entry.id}
                        className="flex items-start gap-3 px-5 py-4 border-b border-gray-100 hover:bg-gray-50 transition-colors group"
                      >
                        <ActorBadge actor={entry.actor} />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-gray-900 truncate">
                            {entry.actor.firstName} {entry.actor.lastName}
                          </p>
                          <p className="text-sm text-gray-700 mt-0.5 leading-snug">
                            {actionLabel(entry.action)}
                            {entry.action === 'IMPERSONATION_STARTED' && !!entry.metadata?.businessId && (
                              <> ·{' '}
                                <a
                                  href={`/internal/registrations/${entry.metadata.businessId}`}
                                  className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700 font-medium underline underline-offset-2"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {(entry.metadata.bizName as string | undefined) || (entry.metadata.targetEmail as string | undefined) || String(entry.metadata.businessId)}
                                  <svg className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                  </svg>
                                </a>
                              </>
                            )}
                          </p>
                          <p className="text-xs text-gray-400 mt-1">{formatTimestamp(entry.createdAt)}</p>
                        </div>
                        {canDelete && (
                          <button
                            onClick={() => setDeleteTarget(entry)}
                            className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded text-gray-400 hover:text-red-500 hover:bg-red-50"
                            aria-label={t.deleteLogEntry ?? 'Delete log entry'}
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ));
            })()}


            {hasMore && (
              <div className="px-5 py-4 flex justify-center">
                <button
                  onClick={loadMore}
                  disabled={loading}
                  className="text-sm text-indigo-600 hover:text-indigo-700 font-medium disabled:opacity-50"
                >
                  {loading ? '…' : (t.loadMore ?? 'Load more')}
                </button>
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Delete confirmation modal */}
      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title={t.deleteLogEntry ?? 'Delete log entry'}
        maxWidth="sm"
      >
        <p className="text-sm text-gray-600 mb-5">
          {t.confirmDeleteLogEntry ?? 'Are you sure you want to permanently delete this log entry? This action cannot be undone.'}
        </p>
        <div className="flex gap-3 justify-end">
          <button
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          >
            {t.cancel ?? 'Cancel'}
          </button>
          <button
            onClick={confirmDelete}
            disabled={deleting}
            className="px-4 py-2 rounded-lg bg-red-600 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50 transition-colors"
          >
            {deleting ? '…' : (t.delete ?? 'Delete')}
          </button>
        </div>
      </Modal>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-[9999] rounded-xl bg-gray-900 px-4 py-3 text-sm text-white shadow-lg">
          {toast}
        </div>
      )}
    </>
  );
}
