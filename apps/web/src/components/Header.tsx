'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/contexts/LanguageContext';

interface HeaderProps {
  user?: {
    firstName: string;
    lastName: string;
    role: string;
    avatar?: string | null;
  } | null;
  collapsed: boolean;
  onMobileMenuClick?: () => void;
  topOffset?: number;
  portal?: 'internal' | 'client';
}

interface BellNotification {
  id: string;
  category: string;
  source: string;
  message: string;
  link: string | null;
  createdAt: string;
  isRead: boolean;
}

const CATEGORY_LABELS: Record<string, string> = {
  REGISTRATION: 'New Registration',
  ONBOARDING_REMINDER: 'Onboarding',
  ONBOARDING_COMPLETE: 'Onboarding Done',
  ONBOARDING_SLA_BREACH: 'SLA Breach',
  ADMIN_MESSAGE: 'Message',
};

const CATEGORY_COLORS: Record<string, string> = {
  REGISTRATION: 'bg-blue-100 text-blue-700',
  ONBOARDING_REMINDER: 'bg-amber-100 text-amber-700',
  ONBOARDING_COMPLETE: 'bg-emerald-100 text-emerald-700',
  ONBOARDING_SLA_BREACH: 'bg-red-100 text-red-700',
  ADMIN_MESSAGE: 'bg-gray-100 text-gray-600',
};

function timeAgo(isoDate: string): string {
  const seconds = Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function Header({ user, collapsed, onMobileMenuClick, topOffset = 0, portal = 'internal' }: HeaderProps) {
  const { t } = useLanguage();
  const [profileOpen, setProfileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [notifications, setNotifications] = useState<BellNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [bellLoading, setBellLoading] = useState(false);

  const profileDropRef = useRef<HTMLDivElement>(null);
  const profileBtnRef = useRef<HTMLButtonElement>(null);
  const bellDropRef = useRef<HTMLDivElement>(null);
  const bellBtnRef = useRef<HTMLButtonElement>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const leftClass = collapsed ? 'left-0 lg:left-16' : 'left-0 lg:left-64';

  const bellApiBase = portal === 'internal'
    ? '/api/v1/internal/notifications'
    : '/api/client/notifications';

  // ── Fetch unread count (lightweight poll) ─────────────────────────────────
  const fetchUnreadCount = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch(`${bellApiBase}/bell`);
      if (!res.ok) return;
      const json = await res.json();
      if (json.success) setUnreadCount(json.data.unreadCount ?? 0);
    } catch { /* ignore */ }
  }, [bellApiBase, user]);

  useEffect(() => {
    fetchUnreadCount();
    pollRef.current = setInterval(fetchUnreadCount, 30_000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [fetchUnreadCount]);

  // ── Click-outside handlers ─────────────────────────────────────────────────
  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (
        profileDropRef.current && !profileDropRef.current.contains(e.target as Node) &&
        profileBtnRef.current && !profileBtnRef.current.contains(e.target as Node)
      ) {
        setProfileOpen(false);
      }
      if (
        bellDropRef.current && !bellDropRef.current.contains(e.target as Node) &&
        bellBtnRef.current && !bellBtnRef.current.contains(e.target as Node)
      ) {
        setBellOpen(false);
      }
    }
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, []);

  // ── Open bell: fetch full list + mark all read ─────────────────────────────
  async function openBell() {
    if (bellOpen) { setBellOpen(false); return; }
    setBellOpen(true);
    setBellLoading(true);
    try {
      const res = await fetch(`${bellApiBase}/bell`);
      if (!res.ok) return;
      const json = await res.json();
      if (json.success) {
        setNotifications(json.data.notifications ?? []);
        setUnreadCount(json.data.unreadCount ?? 0);
      }

      // Mark all as read
      if ((json.data?.unreadCount ?? 0) > 0) {
        await fetch(`${bellApiBase}/read-all`, { method: 'POST' });
        setUnreadCount(0);
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      }
    } catch { /* ignore */ }
    finally { setBellLoading(false); }
  }

  const roleLabel: Record<string, string> = {
    internalAdmin: t.roleInternalAdmin,
    internalManager: t.roleInternalManager,
    clientAdmin: t.roleClientAdmin,
    clientManager: t.roleClientManager,
    user: t.roleUser,
  };

  async function handleLogout() {
    setLoggingOut(true);
    setProfileOpen(false);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch { /* ignore */ }
    localStorage.removeItem('calendra_avatar');
    localStorage.removeItem('calendra_user');
    window.location.href = '/';
  }

  const initials = user ? `${user.firstName[0]}${user.lastName[0]}` : '?';

  return (
    <>
    {/* Logout overlay */}
    {loggingOut && (
      <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-white/80 backdrop-blur-md">
        <div className="flex flex-col items-center gap-4">
          <svg className="animate-spin h-10 w-10 text-[#E80819]" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-20" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
            <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <p className="text-base font-semibold text-gray-700 tracking-wide">
            {t.loggingOut ?? 'Logging out…'}
          </p>
        </div>
      </div>
    )}

    <header
      className={`h-16 bg-white border-b border-gray-200 flex items-center gap-3 px-4 fixed right-0 ${leftClass} z-30 transition-all duration-200`}
      style={{ top: topOffset }}
    >
      {/* Hamburger (mobile only) */}
      {onMobileMenuClick && (
        <button
          onClick={onMobileMenuClick}
          className="lg:hidden p-2 rounded-lg text-gray-500 hover:bg-gray-100 shrink-0"
          aria-label="Menu"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
      )}

      <div className="flex-1" />

      {/* ── Notification Bell ── */}
      {user && (
        <div className="relative shrink-0">
          <button
            ref={bellBtnRef}
            onClick={openBell}
            className="relative p-2 rounded-lg text-gray-500 hover:bg-gray-100 transition-colors"
            aria-label="Notifications"
          >
            <svg
              className={`w-5 h-5 ${unreadCount > 0 ? 'animate-[wiggle_1s_ease-in-out_infinite]' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
              />
            </svg>
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] bg-[#E80819] rounded-full flex items-center justify-center text-white text-[10px] font-bold px-1 leading-none">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {/* Bell dropdown */}
          {bellOpen && (
            <div
              ref={bellDropRef}
              className="absolute right-0 top-full mt-2 w-80 bg-white border border-gray-200 rounded-xl shadow-xl z-50 overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                <p className="text-sm font-semibold text-gray-900">{t.notifications ?? 'Notifications'}</p>
                {portal === 'internal' && (
                  <Link
                    href="/internal/config/notifications"
                    onClick={() => setBellOpen(false)}
                    className="text-xs text-[#E80819] hover:underline font-medium"
                  >
                    {t.viewAll ?? 'View all'}
                  </Link>
                )}
              </div>

              <div className="max-h-96 overflow-y-auto">
                {bellLoading ? (
                  <div className="px-4 py-8 flex justify-center">
                    <div className="w-5 h-5 border-2 border-gray-200 border-t-[#E80819] rounded-full animate-spin" />
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center">
                    <svg className="w-8 h-8 text-gray-200 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                    </svg>
                    <p className="text-xs text-gray-400">{t.noNotificationsYet ?? 'No notifications'}</p>
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div key={n.id} className={`group border-b border-gray-50 last:border-0 ${!n.isRead ? 'bg-red-50/40' : ''}`}>
                      {n.link ? (
                        <Link
                          href={n.link}
                          onClick={() => setBellOpen(false)}
                          className="flex items-start gap-3 px-4 py-3 hover:bg-gray-50 transition-colors"
                        >
                          <NotificationIcon category={n.category} />
                          <NotificationBody n={n} />
                        </Link>
                      ) : (
                        <div className="flex items-start gap-3 px-4 py-3">
                          <NotificationIcon category={n.category} />
                          <NotificationBody n={n} />
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Avatar + profile dropdown ── */}
      {user && (
        <div className="relative shrink-0">
          <button
            ref={profileBtnRef}
            onClick={() => setProfileOpen((o) => !o)}
            className="flex items-center gap-2 hover:opacity-80 transition-opacity"
          >
            <div className="text-right hidden md:block">
              <p className="text-sm font-medium text-gray-900">
                {user.firstName} {user.lastName}
              </p>
              <p className="text-xs text-gray-600">{roleLabel[user.role] ?? user.role}</p>
            </div>
            {user.avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.avatar}
                alt="avatar"
                className="w-9 h-9 rounded-full object-cover border-2 border-gray-100 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-[#E80819] flex items-center justify-center text-white text-sm font-semibold shrink-0">
                {initials}
              </div>
            )}
          </button>

          {/* Profile dropdown */}
          {profileOpen && (
            <div
              ref={profileDropRef}
              className="absolute right-0 top-full mt-2 w-52 bg-white border border-gray-200 rounded-xl shadow-lg z-50 overflow-hidden py-1"
            >
              <div className="px-4 py-3 border-b border-gray-100">
                <p className="text-sm font-semibold text-gray-900">
                  {user.firstName} {user.lastName}
                </p>
                <p className="text-xs text-gray-600 mt-0.5">
                  {roleLabel[user.role] ?? user.role}
                </p>
              </div>
              <Link
                href="/profile"
                onClick={() => setProfileOpen(false)}
                className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-900 hover:bg-gray-50 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5.121 17.804A13.937 13.937 0 0112 16c2.5 0 4.847.655 6.879 1.804M15 10a3 3 0 11-6 0 3 3 0 016 0m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
                {t.profile}
              </Link>
              <button
                onClick={handleLogout}
                className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                  />
                </svg>
                {t.logout}
              </button>
            </div>
          )}
        </div>
      )}
    </header>
    </>
  );
}

function NotificationIcon({ category }: { category: string }) {
  const color = CATEGORY_COLORS[category] ?? 'bg-gray-100 text-gray-500';
  return (
    <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${color}`}>
      {category === 'ONBOARDING_SLA_BREACH' ? (
        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
      ) : category === 'REGISTRATION' ? (
        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
        </svg>
      ) : category === 'ONBOARDING_COMPLETE' ? (
        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ) : (
        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
      )}
    </div>
  );
}

function NotificationBody({ n }: { n: BellNotification }) {
  const label = CATEGORY_LABELS[n.category] ?? n.category;
  const color = CATEGORY_COLORS[n.category] ?? 'bg-gray-100 text-gray-600';
  return (
    <div className="flex-1 min-w-0">
      <div className="flex items-center gap-1.5 mb-0.5">
        <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${color}`}>{label}</span>
        {!n.isRead && <span className="w-1.5 h-1.5 bg-[#E80819] rounded-full shrink-0" />}
      </div>
      <p className="text-xs text-gray-700 leading-snug line-clamp-2">{n.message}</p>
      <p className="text-[10px] text-gray-400 mt-1">{timeAgo(n.createdAt)}</p>
    </div>
  );
}
