'use client';

import { Fragment, useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLanguage } from '@/contexts/LanguageContext';
import { performLogout } from '@/lib/auth-client';
import { glow } from '@/lib/ns';
import { ThemeToggle } from '@/components/ThemeToggle';
import { portalBreadcrumb } from '@/lib/portal-nav';
import {
  renderNotificationMessage,
  renderCategoryLabel,
  renderTimeAgo,
} from '@/lib/notification-i18n';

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
  /** Internal portal only: opens the Cmd+K palette from the mobile search icon. */
  onSearchOpen?: () => void;
}

interface BellNotification {
  id: string;
  category: string;
  source: string;
  message: string;
  messageKey?: string | null;
  messageParams?: Record<string, unknown> | null;
  link: string | null;
  createdAt: string;
  isRead: boolean;
}

/** The five notification categories on the colour tokens. */
const CATEGORY_COLORS_NS: Record<string, string> = {
  REGISTRATION: 'bg-line/[.08] text-ink-2',
  ONBOARDING_REMINDER: 'bg-warn-dot/[.16] text-warn',
  ONBOARDING_COMPLETE: 'bg-ok-dot/[.14] text-ok',
  ONBOARDING_SLA_BREACH: 'bg-accent/[.13] text-danger',
  ADMIN_MESSAGE: 'bg-line/[.06] text-muted',
};

const BELL_PATH =
  'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9';
const SEARCH_PATH = 'M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z';

const LANGS = ['mk', 'en', 'sq'] as const;

export default function Header({
  user,
  collapsed,
  onMobileMenuClick,
  topOffset = 0,
  portal = 'internal',
  onSearchOpen,
}: HeaderProps) {
  const { t, lang, setLang } = useLanguage();
  const pathname = usePathname();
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

  /**
   * "Night Shift" styling, and the design's 900px breakpoint, are the internal
   * portal only. The client portal and /profile render this same component with
   * `portal="client"` and keep their pre-redesign look and their `lg` (1024px)
   * breakpoint until their pages move onto the tokens (Backlog FEAT-28).
   * → ADR-0007-Shared-Portal-Chrome
   */
  // Both portals render the Night Shift header. The pre-redesign `gray-*`
  // branch and its `ns` flag are gone — Backlog IMP-31, ADR-0007. Anything
  // below still keyed on `portal` is a real difference between the two,
  // not a leftover style fork.

  const leftClass = collapsed ? 'left-0 min-[900px]:left-[76px]' : 'left-0 min-[900px]:left-64';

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
    await performLogout();
  }

  const initials = user ? `${user.firstName[0]}${user.lastName[0]}` : '?';
  const crumbs = portalBreadcrumb(portal, pathname, t);

  return (
    <>
    {/* Logout overlay */}
    {loggingOut && (
      <div
        className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center backdrop-blur-md ns-root bg-bg/80`}
      >
        <div className="flex flex-col items-center gap-4">
          <svg className="animate-spin h-10 w-10 text-brand" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-20" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
            <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <p className={`text-base font-semibold tracking-wide text-ink-2`}>
            {t.loggingOut ?? 'Logging out…'}
          </p>
        </div>
      </div>
    )}

    <header
      className={`ns-root fixed right-0 ${leftClass} z-30 flex h-16 items-center gap-3.5 border-b border-line/[.07] bg-bg/[.82] px-[clamp(16px,3vw,32px)] text-ink backdrop-blur-[14px] backdrop-saturate-150 transition-all duration-200 ease-ns`}
      style={{ top: topOffset }}
    >
      {/* Hamburger (drawer widths only) */}
      {onMobileMenuClick && (
        <button
          onClick={onMobileMenuClick}
          className="grid h-10 w-10 flex-none place-items-center rounded-[11px] border border-line/[.14] text-ink min-[900px]:hidden"
          aria-label={t.menu ?? 'Menu'}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
      )}

      {/* Breadcrumb: Calendra / {page} / {subpage} */}
      <div className="flex min-w-0 items-center gap-2.5 text-sm">
          <span className="whitespace-nowrap text-subtle max-[699px]:hidden">Calendra</span>
          {crumbs.map((crumb, i) => (
            <Fragment key={`${crumb}-${i}`}>
              <span
                className={`text-ghost ${i === 0 ? 'max-[699px]:hidden' : ''}`}
                aria-hidden="true"
              >
                /
              </span>
              <span className={`truncate font-bold ${i > 0 ? 'text-ink-2' : ''}`}>{crumb}</span>
            </Fragment>
          ))}
      </div>

      <div className={`ml-auto flex items-center gap-2.5`}>
        {/* Search (drawer widths only — the sidebar has the row above 900px) */}
        {onSearchOpen && (
          <button
            onClick={onSearchOpen}
            aria-label={t.searchOrJumpTo ?? 'Search or jump to…'}
            className="grid h-10 w-10 flex-none place-items-center rounded-[11px] border border-line/[.14] text-ink-2 min-[900px]:hidden"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-[18px] w-[18px]">
              <path d={SEARCH_PATH} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}

        {/* ── Notification Bell ── */}
        {user && (
          <div className="relative flex-none">
            <button
              ref={bellBtnRef}
              onClick={openBell}
              className="relative grid h-10 w-10 place-items-center rounded-[11px] border border-line/[.14] text-ink-2 transition-colors hover:text-ink"
              aria-label="Notifications"
            >
              <svg
                className={`w-5 h-5 ${unreadCount > 0 ? 'animate-[wiggle_1s_ease-in-out_infinite]' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={BELL_PATH} />
              </svg>
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] bg-brand rounded-full flex items-center justify-center text-white text-[10px] font-bold px-1 leading-none">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {/* Bell dropdown */}
            {bellOpen && (
              <div
                ref={bellDropRef}
                className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-[14px] border border-line/[.12] bg-surface-hi text-ink shadow-xl"
              >
                <div className={`px-4 py-3 flex items-center justify-between border-b border-line/[.08]`}>
                  <p className={`text-sm font-semibold text-ink`}>
                    {t.bellTitle ?? t.notifications ?? 'Notifications'}
                  </p>
                  {portal === 'internal' && (
                    <Link
                      href="/internal/config/notifications"
                      onClick={() => setBellOpen(false)}
                      className={`text-xs font-medium hover:underline text-accent-2`}
                    >
                      {t.bellViewAll ?? t.viewAll ?? 'View all'}
                    </Link>
                  )}
                </div>

                <div className="max-h-96 overflow-y-auto">
                  {bellLoading ? (
                    <div className="px-4 py-8 flex justify-center">
                      <div className={`w-5 h-5 border-2 rounded-full animate-spin border-line/20 border-t-accent`} />
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className="px-4 py-8 text-center">
                      <svg className={`w-8 h-8 mx-auto mb-2 text-line/20`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={BELL_PATH} />
                      </svg>
                      <p className={`text-xs text-subtle`}>
                        {t.bellEmpty ?? t.noNotificationsYet ?? 'No notifications'}
                      </p>
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        className="group border-b border-line/[.06] last:border-0"
                        style={!n.isRead ? { background: glow(0.07) } : undefined}
                      >
                        {n.link ? (
                          <Link
                            href={n.link}
                            onClick={() => setBellOpen(false)}
                            className={`flex items-start gap-3 px-4 py-3 transition-colors hover:bg-line/[.05]`}
                          >
                            <NotificationIcon category={n.category} />
                            <NotificationBody n={n} t={t} />
                          </Link>
                        ) : (
                          <div className="flex items-start gap-3 px-4 py-3">
                            <NotificationIcon category={n.category} />
                            <NotificationBody n={n} t={t} />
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

        {/* ── Light/dark toggle ──
               Client portal only. The internal portal's PAGES are still on
               `gray-*` (FEAT-25), and a toggle there would paint a token
               background behind white cards. It appears for the internal
               portal in the same change that moves those pages across.
               → [[Theming-and-Design-Tokens]] */}
        {portal === 'client' && <ThemeToggle variant="icon" />}

        {/* ── Language pill ── */}
        <div role="group" aria-label="Language" className="flex flex-none gap-0.5 rounded-full border border-line/[.12] p-[3px]">
            {LANGS.map((code) => (
              <button
                key={code}
                onClick={() => setLang(code)}
                aria-pressed={lang === code}
                className={`rounded-full px-[9px] py-1.5 font-jetbrains text-[11px] font-semibold leading-none tracking-[.06em] transition-colors ${
                  lang === code ? 'bg-brand text-white' : 'text-subtle hover:text-ink'
                }`}
              >
                {code.toUpperCase()}
              </button>
            ))}
        </div>

        {/* ── Avatar + profile dropdown ──
               Client portal only: the internal portal's user card lives at the
               bottom of its sidebar. The redesign moves it up here for BOTH
               portals, but that half is FEAT-25's to land — see FEAT-67. ── */}
        {user && portal === 'client' && (
          <div className="relative shrink-0">
            <button
              ref={profileBtnRef}
              onClick={() => setProfileOpen((o) => !o)}
              className="flex items-center gap-2 hover:opacity-80 transition-opacity"
            >
              <div className="text-right hidden md:block">
                <p className="text-sm font-medium text-ink">
                  {user.firstName} {user.lastName}
                </p>
                <p className="text-xs text-muted">{roleLabel[user.role] ?? user.role}</p>
              </div>
              {user.avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.avatar}
                  alt="avatar"
                  className="w-9 h-9 rounded-full object-cover border-2 border-line/10 shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-brand flex items-center justify-center text-white text-sm font-semibold shrink-0">
                  {initials}
                </div>
              )}
            </button>

            {/* Profile dropdown */}
            {profileOpen && (
              <div
                ref={profileDropRef}
                className="absolute right-0 top-full z-50 mt-2 w-52 overflow-hidden rounded-[14px] border border-line/[.12] bg-surface-hi py-1 text-ink shadow-xl"
              >
                <div className="px-4 py-3 border-b border-line/[.08]">
                  <p className="text-sm font-semibold text-ink">
                    {user.firstName} {user.lastName}
                  </p>
                  <p className="text-xs text-muted mt-0.5">
                    {roleLabel[user.role] ?? user.role}
                  </p>
                </div>
                <Link
                  href="/profile"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-ink transition-colors hover:bg-line/[.05]"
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
                  className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-danger transition-colors hover:bg-danger/10"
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
      </div>
    </header>
    </>
  );
}

function NotificationIcon({ category }: { category: string }) {
  const color = CATEGORY_COLORS_NS[category] ?? 'bg-line/[.06] text-muted';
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
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={BELL_PATH} />
        </svg>
      )}
    </div>
  );
}

function NotificationBody({ n, t }: { n: BellNotification; t: Record<string, string> }) {
  const label = renderCategoryLabel(n.category, t);
  const color = CATEGORY_COLORS_NS[n.category] ?? 'bg-line/[.06] text-muted';
  const text = renderNotificationMessage(n, t);
  return (
    <div className="flex-1 min-w-0">
      <div className="flex items-center gap-1.5 mb-0.5">
        <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${color}`}>{label}</span>
        {!n.isRead && <span className="w-1.5 h-1.5 bg-brand rounded-full shrink-0" />}
      </div>
      <p className={`text-xs leading-snug line-clamp-2 text-ink-2`}>{text}</p>
      <p className={`text-[10px] mt-1 text-subtle`}>{renderTimeAgo(n.createdAt, t)}</p>
    </div>
  );
}
