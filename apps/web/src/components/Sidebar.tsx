'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { useLanguage } from '@/contexts/LanguageContext';
import { useSetupWarnings } from '@/contexts/SetupWarningsContext';
import { performLogout } from '@/lib/auth-client';
import { glow, shade } from '@/lib/ns';

interface SidebarUser {
  firstName: string;
  lastName: string;
  role: string;
  avatar?: string | null;
}

interface SidebarProps {
  role: string;
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen: boolean;
  onMobileClose: () => void;
  portal: 'internal' | 'client';
  topOffset?: number;
  onActivityLogOpen?: () => void;
  /** Internal portal only: opens the Cmd+K palette from the search row. */
  onSearchOpen?: () => void;
  /** Internal portal only: fills the user card at the bottom of the rail. */
  user?: SidebarUser | null;
}

// Icons
const IconDashboard = () => (
  <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
    />
  </svg>
);

const IconBusinesses = () => (
  <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"
    />
  </svg>
);

const IconCustomers = () => (
  <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"
    />
  </svg>
);

const IconPayouts = () => (
  <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
    />
  </svg>
);

const IconSubscriptions = () => (
  <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"
    />
  </svg>
);

const IconConfig = () => (
  <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
    />
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
  </svg>
);

const IconBuilding = () => (
  <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
  </svg>
);

const IconFinance = () => (
  <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 00-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 01-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 003 15h-.75M15 10.5a3 3 0 11-6 0 3 3 0 016 0zm3 0h.008v.008H18V10.5zm-12 0h.008v.008H6V10.5z" />
  </svg>
);

const IconCalendar = () => (
  <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
  </svg>
);

const IconClock = () => (
  <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);

const IconSearch = () => (
  <svg className="w-[18px] h-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
  </svg>
);

const IconChevron = ({ open }: { open: boolean }) => (
  <svg
    className={`w-4 h-4 shrink-0 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
  >
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
  </svg>
);

const SubDot = () => (
  <span className="w-1.5 h-1.5 rounded-full bg-current opacity-40 shrink-0" />
);

/** Small inline amber warning triangle — shown next to nav labels */
const IconWarn = () => (
  <svg
    className="w-3 h-3 text-amber-500 shrink-0"
    fill="currentColor"
    viewBox="0 0 20 20"
    aria-hidden="true"
  >
    <path
      fillRule="evenodd"
      d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
      clipRule="evenodd"
    />
  </svg>
);

interface NavCounts {
  businesses: number;
  payouts: number;
}

export default function Sidebar({
  role,
  collapsed,
  onToggle,
  mobileOpen,
  onMobileClose,
  portal,
  topOffset = 0,
  onActivityLogOpen,
  onSearchOpen,
  user = null,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { lang, setLang, t } = useLanguage();
  const warnings = useSetupWarnings();
  const [businessesOpen, setBusinessesOpen] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [myBusinessOpen, setMyBusinessOpen] = useState(false);
  const [financeOpen, setFinanceOpen] = useState(false);
  const [clientConfigOpen, setClientConfigOpen] = useState(false);

  /**
   * "Night Shift" styling is the internal portal only for now. The client
   * portal and /profile render the same component with `portal="client"` and
   * keep their pre-redesign look until their pages move onto the colour tokens
   * (Backlog FEAT-28) — a token background behind `gray-*` cards would break
   * in dark mode. Both branches live here rather than in a forked copy:
   * ADR-0007-Shared-Portal-Chrome.
   */
  const ns = portal === 'internal';

  // Client portal only: load the business logo so we can show
  // "<client logo>  Calendra" instead of just the Calendra logo — task 15.
  const [clientLogoUrl, setClientLogoUrl] = useState<string | null>(null);
  useEffect(() => {
    if (portal !== 'client') { setClientLogoUrl(null); return; }
    let cancelled = false;
    fetch('/api/client/business')
      .then((r) => r.json())
      .then((json) => {
        if (cancelled) return;
        const url = json?.data?.logoUrl;
        setClientLogoUrl(typeof url === 'string' && url.length > 0 ? url : null);
      })
      .catch(() => { if (!cancelled) setClientLogoUrl(null); });
    return () => { cancelled = true; };
  }, [portal, pathname]);

  // Internal portal only: the two sidebar badges — businesses waiting for
  // approval (amber) and payouts waiting to be paid (red). Refetched on
  // navigation so approving a registration updates the badge.
  const [counts, setCounts] = useState<NavCounts>({ businesses: 0, payouts: 0 });
  useEffect(() => {
    if (portal !== 'internal') return;
    let cancelled = false;
    Promise.all([
      fetch('/api/v1/internal/dashboard').then((r) => r.json()).catch(() => null),
      fetch('/api/v1/internal/payouts').then((r) => r.json()).catch(() => null),
    ]).then(([dash, payouts]) => {
      if (cancelled) return;
      const stats = dash?.data ?? dash;
      const items = (payouts?.data ?? payouts)?.items;
      setCounts({
        businesses: stats?.businesses?.pending ?? 0,
        payouts: Array.isArray(items)
          ? items.filter((p: { status?: string }) => p.status === 'pending').length
          : 0,
      });
    });
    return () => { cancelled = true; };
  }, [portal, pathname]);

  useEffect(() => {
    if (pathname.startsWith(`/${portal}/businesses`)) setBusinessesOpen(true);
    if (pathname.startsWith(`/${portal}/config`)) setConfigOpen(true);
    if (pathname.startsWith('/client/business')) setMyBusinessOpen(true);
    if (pathname.startsWith('/client/finance') || pathname.startsWith('/client/payouts')) setFinanceOpen(true);
    if (pathname.startsWith('/client/config')) setClientConfigOpen(true);
  }, [pathname, portal]);

  // The user card's profile/logout menu (internal portal only)
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userCardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!userMenuOpen) return;
    function onMouseDown(e: MouseEvent) {
      if (userCardRef.current && !userCardRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setUserMenuOpen(false);
    }
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [userMenuOpen]);

  function navClick() {
    onMobileClose();
    setUserMenuOpen(false);
  }

  /** A collapsed group has nowhere to put its children, so it just navigates. */
  function groupClick(href: string, expand: () => void) {
    if (!collapsed) { expand(); return; }
    navClick();
    if (ns) router.push(href);
    else window.location.href = href;
  }

  function isActive(href: string) {
    return pathname === href || (href !== `/${portal}/dashboard` && pathname.startsWith(href + '/'));
  }

  // Labels, chevrons and badges only exist in the 256px sidebar. The internal
  // portal collapses to its rail at 900px (the design's breakpoint); the client
  // portal still uses Tailwind's `lg` until FEAT-28 moves it across.
  const hideInRail = ns ? 'min-[900px]:hidden' : 'lg:hidden';
  const railOnly = ns ? 'hidden min-[900px]:block' : 'hidden lg:block';
  const labelCls = `truncate ${collapsed ? hideInRail : ''}`;
  const flexLabelCls = `flex-1 text-left truncate ${collapsed ? hideInRail : ''}`;
  /** True where the rail is actually narrow — below 900px it is a full drawer. */
  const rail = collapsed;

  const linkCls = (active: boolean, sub = false) => {
    if (!ns) {
      return [
        'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150',
        sub ? 'pl-9' : '',
        active ? 'bg-red-50 text-[#E80819]' : 'text-gray-700 hover:text-gray-900 hover:bg-gray-50',
        collapsed && !sub ? 'justify-center' : '',
      ].join(' ');
    }
    if (sub) {
      return [
        'flex h-[34px] items-center gap-2 rounded-[9px] px-2.5 text-[13.5px] transition-colors',
        active
          ? 'bg-line/[.06] font-bold text-ink'
          : 'font-medium text-muted hover:bg-line/[.04] hover:text-ink',
      ].join(' ');
    }
    return [
      'relative flex h-[42px] items-center gap-3 rounded-[11px] text-sm transition-colors',
      rail ? 'px-[15px]' : 'px-3',
      active
        ? 'ns-nav-bar font-bold text-ink'
        : 'font-semibold text-muted hover:bg-line/[.05] hover:text-ink',
    ].join(' ');
  };

  const groupCls = (active: boolean) => {
    if (!ns) {
      return [
        'flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150',
        active ? 'text-[#E80819]' : 'text-gray-700 hover:text-gray-900 hover:bg-gray-50',
        collapsed ? 'justify-center' : '',
      ].join(' ');
    }
    return `w-full ${linkCls(active)}`;
  };

  /** The red tint behind an active item — scaled down in light mode. */
  const activeStyle = (active: boolean) =>
    ns && active ? { background: glow(0.12) } : undefined;

  const isInternalAdmin = role === 'internalAdmin';
  const isInternalManager = role === 'internalManager';
  const isInternal = isInternalAdmin || isInternalManager;
  // No client nav item is hidden by role, deliberately. `isClientAdmin` used to
  // be declared here and never read (DISC-31), which looked like an unfinished
  // gate; it is not one. The API gates client *writes*, not the reads behind
  // these links — a clientManager may open Billing, Services, Availability and
  // Documents, and is refused only when they try to change something. Hiding
  // them would take away pages they are allowed to see. The screens render
  // read-only instead, from `clientCapabilities()` in lib/client-capabilities.
  // → design handoff §9 F-1

  const roleLabel: Record<string, string> = {
    internalAdmin: t.roleInternalAdmin,
    internalManager: t.roleInternalManager,
    clientAdmin: t.roleClientAdmin,
    clientManager: t.roleClientManager,
    user: t.roleUser,
  };

  const translateClass = ns
    ? (mobileOpen ? 'translate-x-0' : '-translate-x-full min-[900px]:translate-x-0')
    : (mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0');

  const shellCls = ns
    ? [
        // The nav must scroll vertically, and `overflow-x: clip` computes to
        // `hidden` whenever the other axis scrolls, so the usual "glows go in
        // overflow-clip" rule cannot apply here. It does not need to: nothing
        // inside is a wide glow element — the active item's glow is a
        // box-shadow, which never adds to the scroll width.
        // → Theming-and-Design-Tokens §Rules
        'ns-root fixed left-0 bottom-0 z-40 flex flex-col overflow-y-auto overflow-x-hidden',
        'border-r border-line/[.07] bg-surface-lo px-3 py-4 text-ink',
        'transition-[width,transform] duration-200 ease-ns',
        collapsed ? 'w-[284px] max-w-[85vw] min-[900px]:w-[76px]' : 'w-[284px] max-w-[85vw] min-[900px]:w-64',
        translateClass,
      ].join(' ')
    : [
        'fixed left-0 bottom-0 flex flex-col bg-white border-r border-gray-200 z-40 shadow-xl lg:shadow-none',
        'transition-all duration-200',
        collapsed ? 'w-72 max-w-[85vw] lg:w-16' : 'w-72 max-w-[85vw] lg:w-64',
        translateClass,
      ].join(' ');

  return (
    <aside
      className={shellCls}
      style={{
        top: topOffset,
        ...(ns && mobileOpen ? { boxShadow: `30px 0 80px -20px ${shade(0.9)}` } : null),
      }}
    >
      {/* Logo */}
      {ns ? (
        <div className={`mb-2 flex h-10 shrink-0 items-center gap-2.5 ${rail ? 'px-[11px]' : 'px-1.5'}`}>
          <Image
            src="/logo.png"
            alt="Calendra"
            width={30}
            height={30}
            quality={100}
            className="h-[30px] w-[30px] shrink-0 rounded"
            style={{ filter: `drop-shadow(0 0 12px ${glow(0.45)})` }}
          />
          <span className={`flex min-w-0 items-center gap-2 ${rail ? hideInRail : ''}`}>
            <span className="text-lg font-extrabold tracking-[-0.03em]">Calendra</span>
            <span
              className="rounded-md px-[7px] py-1 font-jetbrains text-[10px] font-semibold leading-none tracking-[.1em] text-link"
              style={{ background: glow(0.14) }}
            >
              ADMIN
            </span>
          </span>
          <button
            onClick={onMobileClose}
            aria-label={t.close ?? 'Close'}
            className="-mr-1 ml-auto rounded-lg p-2 text-muted hover:bg-line/[.06] hover:text-ink min-[900px]:hidden"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      ) : (
        <div
          className={`h-16 flex items-center border-b border-gray-100 shrink-0 ${
            collapsed ? 'lg:justify-center px-4 lg:px-2 gap-3 lg:gap-0' : 'px-4 gap-3'
          }`}
        >
          {/* Task 15 — client portal with uploaded logo: show client logo as
              the primary mark, Calendra as a small secondary lockup. */}
          {clientLogoUrl ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={clientLogoUrl}
                alt="Business logo"
                width={48}
                height={48}
                className="w-12 h-12 rounded-lg object-cover shrink-0"
              />
              {!collapsed && (
                <span className="flex items-center gap-1.5 min-w-0">
                  <Image
                    src="/logo.png"
                    alt="Calendra"
                    width={20}
                    height={20}
                    quality={100}
                    className="rounded shrink-0"
                  />
                  <span className="font-semibold text-gray-500 text-xs tracking-wide leading-tight truncate">
                    Calendra
                  </span>
                </span>
              )}
            </>
          ) : (
            <>
              <Image
                src="/logo.png"
                alt="Calendra"
                width={48}
                height={48}
                quality={100}
                className="rounded-lg shrink-0"
              />
              {/* Task 14 — bigger wordmark so the brand reads better. */}
              <span
                className={`font-bold text-gray-900 text-xl tracking-tight leading-none font-transforma ${
                  collapsed ? 'lg:hidden' : ''
                }`}
              >
                Calendra
              </span>
            </>
          )}

          {/* Close button (mobile only) */}
          <button
            onClick={onMobileClose}
            aria-label="Close menu"
            className="ml-auto p-2 -mr-1 rounded-lg text-gray-500 hover:bg-gray-100 lg:hidden"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}

      {/* Search / command palette (internal portal) */}
      {ns && onSearchOpen && (
        <button
          onClick={() => { navClick(); onSearchOpen(); }}
          title={rail ? (t.searchOrJumpTo ?? 'Search or jump to…') : undefined}
          className={`mb-2.5 flex h-10 shrink-0 items-center gap-2.5 rounded-[11px] border border-line/[.08] bg-line/[.04] text-[13.5px] text-subtle transition-colors hover:border-line/[.16] hover:text-ink-2 ${
            rail ? 'px-[15px]' : 'px-3'
          }`}
        >
          <IconSearch />
          <span className={`flex min-w-0 flex-1 items-center gap-2 ${rail ? hideInRail : ''}`}>
            <span className="flex-1 truncate text-left">{t.searchOrJumpTo ?? 'Search or jump to…'}</span>
            <span className="rounded-md border border-line/[.12] px-1.5 py-[3px] font-jetbrains text-[10.5px] font-medium leading-none text-muted">
              {'⌘K'}
            </span>
          </span>
        </button>
      )}

      {/* Nav */}
      <nav className={ns ? 'flex flex-col gap-0.5' : 'flex-1 px-2 py-4 space-y-0.5 overflow-y-auto'}>
        {/* Dashboard */}
        <Link
          href={`/${portal}/dashboard`}
          onClick={navClick}
          title={collapsed ? t.dashboard : undefined}
          className={linkCls(isActive(`/${portal}/dashboard`))}
          style={activeStyle(isActive(`/${portal}/dashboard`))}
        >
          <IconDashboard />
          <span className={labelCls}>{t.dashboard}</span>
        </Link>

        {/* Internal Portal */}
        {isInternal && (
          <>
            {/* Businesses (collapsible) */}
            <div>
              <button
                onClick={() => groupClick('/internal/businesses', () => setBusinessesOpen((o) => !o))}
                title={collapsed ? t.businesses : undefined}
                className={groupCls(pathname.startsWith('/internal/businesses'))}
                style={activeStyle(pathname.startsWith('/internal/businesses'))}
              >
                <IconBusinesses />
                <span className={flexLabelCls}>{t.businesses}</span>
                {ns && counts.businesses > 0 && (
                  <>
                    <span
                      className={`grid h-[22px] min-w-[22px] flex-none place-items-center rounded-full bg-warn-dot/[.16] px-1.5 font-jetbrains text-[11px] font-semibold leading-none text-warn ${
                        rail ? hideInRail : ''
                      }`}
                    >
                      {counts.businesses}
                    </span>
                    {rail && (
                      <span
                        className={`absolute right-[9px] top-[9px] h-2 w-2 rounded-full bg-warn-dot ring-2 ring-surface-lo ${railOnly}`}
                        aria-hidden="true"
                      />
                    )}
                  </>
                )}
                {!collapsed && <IconChevron open={businessesOpen} />}
              </button>
              {!collapsed && businessesOpen && (
                <div className={ns ? 'ml-[22px] mb-2 mt-0.5 flex flex-col gap-px border-l border-line/[.08] pl-2.5' : 'mt-0.5 space-y-0.5'}>
                  <Link href="/internal/businesses" onClick={navClick}
                    className={linkCls(pathname === '/internal/businesses', true)}>
                    {!ns && <SubDot />}
                    <span className="truncate">{t.listOfBusinesses}</span>
                  </Link>
                </div>
              )}
            </div>

            {/* Appointments (direct link) */}
            <Link
              href="/internal/appointments"
              onClick={navClick}
              title={collapsed ? t.bookingsNav : undefined}
              className={linkCls(pathname.startsWith('/internal/appointments'))}
              style={activeStyle(pathname.startsWith('/internal/appointments'))}
            >
              <IconCustomers />
              <span className={labelCls}>
                {t.bookingsNav}
              </span>
            </Link>

            {/* Subscriptions (direct link) */}
            <Link
              href="/internal/subscriptions"
              onClick={navClick}
              title={collapsed ? t.subscriptions : undefined}
              className={linkCls(pathname.startsWith('/internal/subscriptions'))}
              style={activeStyle(pathname.startsWith('/internal/subscriptions'))}
            >
              <IconSubscriptions />
              <span className={labelCls}>
                {t.subscriptions}
              </span>
            </Link>

            {/* Payouts (direct link) */}
            <Link
              href="/internal/payouts"
              onClick={navClick}
              title={collapsed ? t.payouts : undefined}
              className={linkCls(pathname.startsWith('/internal/payouts'))}
              style={activeStyle(pathname.startsWith('/internal/payouts'))}
            >
              <IconPayouts />
              <span className={labelCls}>
                {t.payouts}
              </span>
              {ns && counts.payouts > 0 && (
                <>
                  <span
                    className={`grid h-[22px] min-w-[22px] flex-none place-items-center rounded-full px-1.5 font-jetbrains text-[11px] font-semibold leading-none text-danger ${
                      rail ? hideInRail : ''
                    }`}
                    style={{ background: glow(0.2) }}
                  >
                    {counts.payouts}
                  </span>
                  {rail && (
                    <span
                      className={`absolute right-[9px] top-[9px] h-2 w-2 rounded-full bg-accent ring-2 ring-surface-lo ${railOnly}`}
                      aria-hidden="true"
                    />
                  )}
                </>
              )}
            </Link>

            {/* Configuration with sub-items (admin only) */}
            {isInternalAdmin && (
              <div>
                <button
                  onClick={() => groupClick('/internal/config', () => setConfigOpen((o) => !o))}
                  title={collapsed ? t.configuration : undefined}
                  className={groupCls(pathname.startsWith('/internal/config'))}
                  style={activeStyle(pathname.startsWith('/internal/config'))}
                >
                  <IconConfig />
                  <span className={flexLabelCls}>
                    {t.configuration}
                  </span>
                  {!collapsed && <IconChevron open={configOpen} />}
                </button>
                {!collapsed && configOpen && (
                  <div className={ns ? 'ml-[22px] mb-2 mt-0.5 flex flex-col gap-px border-l border-line/[.08] pl-2.5' : 'mt-0.5 space-y-0.5'}>
                    <Link href="/internal/config" onClick={navClick}
                      className={linkCls(pathname === '/internal/config', true)}>
                      {!ns && <SubDot />}
                      <span className="truncate">{t.emailTemplates}</span>
                    </Link>
                    <Link href="/internal/config/subscription-models" onClick={navClick}
                      className={linkCls(pathname.startsWith('/internal/config/subscription-models'), true)}>
                      {!ns && <SubDot />}
                      <span className="truncate">{t.subscriptionModels}</span>
                    </Link>
                    <Link href="/internal/config/homepage" onClick={navClick}
                      className={linkCls(pathname.startsWith('/internal/config/homepage'), true)}>
                      {!ns && <SubDot />}
                      <span className="truncate">{t.homepage ?? 'Homepage'}</span>
                    </Link>
                    <Link href="/internal/config/notifications" onClick={navClick}
                      className={linkCls(pathname.startsWith('/internal/config/notifications'), true)}>
                      {!ns && <SubDot />}
                      <span className="truncate">{t.notifications ?? 'Notifications'}</span>
                    </Link>
                    <Link href="/internal/config/security" onClick={navClick}
                      className={linkCls(pathname.startsWith('/internal/config/security'), true)}>
                      {!ns && <SubDot />}
                      <span className="truncate">{t.security ?? 'Security'}</span>
                    </Link>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* Client Portal */}
        {!isInternal && (
          <>
            {/* My Business */}
            <div>
              <button
                onClick={() => {
                  if (collapsed) {
                    navClick();
                    window.location.href = '/client/business/profile';
                  } else {
                    setMyBusinessOpen((o) => !o);
                  }
                }}
                title={collapsed ? t.myBusiness : undefined}
                className={groupCls(pathname.startsWith('/client/business'))}
              >
                <div className="relative shrink-0">
                  <IconBuilding />
                  {warnings.noActiveStaff && collapsed && (
                    <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-amber-500 ring-1 ring-white hidden lg:block" />
                  )}
                </div>
                <span className={`flex-1 text-left truncate ${collapsed ? 'lg:hidden' : ''}`}>
                  {t.myBusiness}
                </span>
                {!collapsed && warnings.noActiveStaff && <IconWarn />}
                {!collapsed && <IconChevron open={myBusinessOpen} />}
              </button>
              {!collapsed && myBusinessOpen && (
                <div className="mt-0.5 space-y-0.5">
                  <Link
                    href="/client/business/profile"
                    onClick={navClick}
                    className={linkCls(isActive('/client/business/profile'), true)}
                  >
                    <SubDot />
                    <span className="truncate">{t.businessProfile}</span>
                  </Link>
                  <Link
                    href="/client/business/employees"
                    onClick={navClick}
                    className={linkCls(isActive('/client/business/employees'), true)}
                  >
                    <SubDot />
                    <span className="flex-1 truncate">{t.employees}</span>
                    {warnings.noActiveStaff && <IconWarn />}
                  </Link>
                  <Link
                    href="/client/business/appointments"
                    onClick={navClick}
                    className={linkCls(isActive('/client/business/appointments'), true)}
                  >
                    <SubDot />
                    <span className="truncate">{t.listOfAppointments}</span>
                  </Link>
                  <Link
                    href="/client/business/campaigns"
                    onClick={navClick}
                    className={linkCls(isActive('/client/business/campaigns'), true)}
                  >
                    <SubDot />
                    <span className="truncate">{t.promotionalCampaigns}</span>
                  </Link>
                </div>
              )}
            </div>

            {/* Schedule */}
            <Link
              href="/client/schedule"
              onClick={navClick}
              title={collapsed ? t.schedule : undefined}
              className={linkCls(isActive('/client/schedule'))}
            >
              <IconCalendar />
              <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>{t.schedule}</span>
            </Link>

            {/* Finance */}
            <div>
              <button
                onClick={() => {
                  if (collapsed) {
                    navClick();
                    window.location.href = '/client/payouts';
                  } else {
                    setFinanceOpen((o) => !o);
                  }
                }}
                title={collapsed ? (t.finance ?? 'Finance') : undefined}
                className={groupCls(pathname.startsWith('/client/payouts') || pathname.startsWith('/client/finance'))}
              >
                <IconFinance />
                <span className={`flex-1 text-left truncate ${collapsed ? 'lg:hidden' : ''}`}>
                  {t.finance ?? 'Finance'}
                </span>
                {!collapsed && <IconChevron open={financeOpen} />}
              </button>
              {!collapsed && financeOpen && (
                <div className="mt-0.5 space-y-0.5">
                  <Link
                    href="/client/payouts"
                    onClick={navClick}
                    className={linkCls(isActive('/client/payouts'), true)}
                  >
                    <SubDot />
                    <span className="truncate">{t.payouts}</span>
                  </Link>
                  <Link
                    href="/client/finance/billing"
                    onClick={navClick}
                    className={linkCls(isActive('/client/finance/billing'), true)}
                  >
                    <SubDot />
                    <span className="truncate">{t.billingAndSubscription ?? 'Billing & Subscription'}</span>
                  </Link>
                </div>
              )}
            </div>

            {/* Configuration */}
            <div>
              <button
                onClick={() => {
                  if (collapsed) {
                    navClick();
                    window.location.href = '/client/config/availability';
                  } else {
                    setClientConfigOpen((o) => !o);
                  }
                }}
                title={collapsed ? t.configuration : undefined}
                className={groupCls(pathname.startsWith('/client/config'))}
              >
                <div className="relative shrink-0">
                  <IconConfig />
                  {(warnings.noHours || warnings.noServices) && collapsed && (
                    <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-amber-500 ring-1 ring-white hidden lg:block" />
                  )}
                </div>
                <span className={`flex-1 text-left truncate ${collapsed ? 'lg:hidden' : ''}`}>
                  {t.configuration}
                </span>
                {!collapsed && (warnings.noHours || warnings.noServices) && <IconWarn />}
                {!collapsed && <IconChevron open={clientConfigOpen} />}
              </button>
              {!collapsed && clientConfigOpen && (
                <div className="mt-0.5 space-y-0.5">
                  <Link
                    href="/client/config/availability"
                    onClick={navClick}
                    className={linkCls(isActive('/client/config/availability'), true)}
                  >
                    <SubDot />
                    <span className="flex-1 truncate">{t.availability}</span>
                    {warnings.noHours && <IconWarn />}
                  </Link>
                  <Link
                    href="/client/config/services"
                    onClick={navClick}
                    className={linkCls(isActive('/client/config/services'), true)}
                  >
                    <SubDot />
                    <span className="flex-1 truncate">{t.services}</span>
                    {warnings.noServices && <IconWarn />}
                  </Link>
                  <Link
                    href="/client/config/documents"
                    onClick={navClick}
                    className={linkCls(isActive('/client/config/documents'), true)}
                  >
                    <SubDot />
                    <span className="truncate">{t.documents}</span>
                  </Link>
                </div>
              )}
            </div>
          </>
        )}
      </nav>

      {/* Bottom: activity log, collapse and the user card (internal portal) */}
      {ns ? (
        <div className="mt-auto flex shrink-0 flex-col gap-0.5 border-t border-line/[.07] pt-3">
          {onActivityLogOpen && (
            <button
              onClick={() => { navClick(); onActivityLogOpen(); }}
              title={rail ? (t.activityLog ?? 'Activity log') : undefined}
              className={`flex h-[42px] items-center gap-3 rounded-[11px] text-sm font-semibold text-muted transition-colors hover:bg-line/[.05] hover:text-ink ${
                rail ? 'px-[15px]' : 'px-3'
              }`}
            >
              <IconClock />
              <span className={labelCls}>{t.activityLog ?? 'Activity log'}</span>
            </button>
          )}

          <button
            onClick={onToggle}
            title={collapsed ? t.expand : t.collapse}
            className={`hidden h-[42px] items-center gap-3 rounded-[11px] text-sm font-semibold text-muted transition-colors hover:bg-line/[.05] hover:text-ink min-[900px]:flex ${
              rail ? 'px-[15px]' : 'px-3'
            }`}
          >
            <svg
              className={`h-5 w-5 shrink-0 transition-transform duration-200 ${collapsed ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
            </svg>
            <span className={labelCls}>{collapsed ? t.expand : t.collapse}</span>
          </button>

          {user && (
            <div className="relative mt-1.5" ref={userCardRef}>
              <button
                onClick={() => setUserMenuOpen((o) => !o)}
                aria-expanded={userMenuOpen}
                className="flex w-full items-center gap-2.5 rounded-[13px] border border-line/[.07] bg-line/[.03] p-2 transition-colors hover:border-line/[.14]"
              >
                {user.avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.avatar}
                    alt=""
                    className="h-[34px] w-[34px] flex-none rounded-[10px] object-cover"
                  />
                ) : (
                  <span
                    className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[10px] text-[13px] font-extrabold text-white"
                    style={{ background: 'linear-gradient(135deg,#E80819,#6E0410)' }}
                  >
                    {`${user.firstName[0] ?? ''}${user.lastName[0] ?? ''}`}
                  </span>
                )}
                <span className={`min-w-0 flex-1 text-left ${rail ? hideInRail : ''}`}>
                  <span className="block truncate text-[13.5px] font-bold">
                    {user.firstName} {user.lastName}
                  </span>
                  <span className="block truncate text-xs text-subtle">
                    {roleLabel[user.role] ?? user.role}
                  </span>
                </span>
              </button>

              {userMenuOpen && (
                <div className="absolute bottom-[calc(100%+8px)] left-0 z-[5] w-[220px] animate-ad-in rounded-[14px] border border-line/[.12] bg-surface-hi p-1.5"
                  style={{ boxShadow: `0 24px 60px -20px ${shade(0.9)}` }}
                >
                  <Link
                    href="/profile"
                    onClick={navClick}
                    className="flex w-full rounded-[9px] px-3 py-2.5 text-sm text-ink hover:bg-line/[.06]"
                  >
                    {t.profile}
                  </Link>
                  <button
                    onClick={() => { setUserMenuOpen(false); void performLogout(); }}
                    className="flex w-full rounded-[9px] px-3 py-2.5 text-left text-sm text-danger hover:bg-line/[.06] hover:text-danger-2"
                  >
                    {t.logout}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="px-2 py-3 border-t border-gray-100 space-y-1 shrink-0">
          {/* Full language toggle: shown on mobile always, on desktop only when expanded */}
          <div className={`flex gap-1 ${collapsed ? 'lg:hidden' : ''}`}>
            <button
              onClick={() => setLang('mk')}
              title="Македонски"
              className={`flex-1 flex items-center justify-center py-2 rounded-lg text-lg transition-colors ${
                lang === 'mk' ? 'bg-blue-50 ring-2 ring-blue-300' : 'text-gray-400 hover:bg-gray-50'
              }`}
            >
              🇲🇰
            </button>
            <button
              onClick={() => setLang('en')}
              title="English"
              className={`flex-1 flex items-center justify-center py-2 rounded-lg text-lg transition-colors ${
                lang === 'en' ? 'bg-blue-50 ring-2 ring-blue-300' : 'text-gray-400 hover:bg-gray-50'
              }`}
            >
              🇬🇧
            </button>
            <button
              onClick={() => setLang('sq')}
              title="Shqip"
              className={`flex-1 flex items-center justify-center py-2 rounded-lg text-lg transition-colors ${
                lang === 'sq' ? 'bg-blue-50 ring-2 ring-blue-300' : 'text-gray-400 hover:bg-gray-50'
              }`}
            >
              🇦🇱
            </button>
          </div>

          {/* Single language flag (collapsed desktop only) */}
          {collapsed && (
            <div className="hidden lg:flex items-center justify-center py-2 text-lg">
              {lang === 'mk' && '🇲🇰'}
              {lang === 'en' && '🇬🇧'}
              {lang === 'sq' && '🇦🇱'}
            </div>
          )}

          {/* Collapse row (desktop only): activity log icon + collapse arrow */}
          <div className="hidden lg:flex items-center w-full">
            {!collapsed && onActivityLogOpen && (
              <button
                onClick={onActivityLogOpen}
                title={t.activityLog ?? 'Activity log'}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </button>
            )}
            <button
              onClick={onToggle}
              title={collapsed ? t.expand : t.collapse}
              className="flex items-center ml-auto px-3 py-1.5 rounded-lg text-xs text-gray-700 hover:text-gray-900 hover:bg-gray-50 transition-colors"
            >
              <svg
                className={`w-4 h-4 shrink-0 transition-transform duration-200 ${collapsed ? 'rotate-180' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M11 19l-7-7 7-7m8 14l-7-7 7-7"
                />
              </svg>
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
