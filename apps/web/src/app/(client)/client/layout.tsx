'use client';

import { useState, useEffect, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import Header from '@/components/Header';
import Sidebar from '@/components/Sidebar';
import ActivityLogDrawer from '@/components/ActivityLogDrawer';
import OnboardingDrawer from '@/components/OnboardingDrawer';
import PageTitleManager from '@/components/PageTitleManager';
import { useLanguage } from '@/contexts/LanguageContext';
import { SetupWarningsContext } from '@/contexts/SetupWarningsContext';

interface JwtUser {
  firstName: string;
  lastName: string;
  role: string;
  avatar?: string | null;
}

interface GhostMode {
  bizName: string;
  ownerName: string;
}

const GHOST_BANNER_H = 40; // px — banner height
const GHOST_STORAGE_KEY = 'calendra_ghost_mode';

export default function ClientLayout({ children }: { children: React.ReactNode }) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activityLogOpen, setActivityLogOpen] = useState(false);
  const [user, setUser] = useState<JwtUser | null>(null);
  // Always start null so server and client HTML agree (no hydration mismatch).
  // The real value is read from sessionStorage / URL params in the effect below.
  const [ghost, setGhost] = useState<GhostMode | null>(null);
  const [noHoursWarning, setNoHoursWarning] = useState(false);
  const [noActiveStaffWarning, setNoActiveStaffWarning] = useState(false);
  const [noServicesWarning, setNoServicesWarning] = useState(false);
  const pathname = usePathname();
  const { t } = useLanguage();

  // Detect impersonation mode after mount — reads browser-only APIs.
  // Persists across client-side navigations via sessionStorage.
  useEffect(() => {
    // 1. Already have a stored ghost session (navigated within the tab)
    try {
      const stored = sessionStorage.getItem(GHOST_STORAGE_KEY);
      if (stored) {
        setGhost(JSON.parse(stored) as GhostMode);
        return;
      }
    } catch { /* ignore */ }

    // 2. First load — banner params come from the "Login as" window.open call
    const params = new URLSearchParams(window.location.search);
    const ghostBiz = params.get('_gb');
    const ghostName = params.get('_gn');
    if (!ghostBiz && !ghostName) return;

    const info: GhostMode = {
      bizName: ghostBiz ? decodeURIComponent(ghostBiz) : '',
      ownerName: ghostName ? decodeURIComponent(ghostName) : '',
    };
    try { sessionStorage.setItem(GHOST_STORAGE_KEY, JSON.stringify(info)); } catch { /* ignore */ }
    setGhost(info);

    // Strip the params from the URL bar
    const url = new URL(window.location.href);
    url.searchParams.delete('_gb');
    url.searchParams.delete('_gn');
    window.history.replaceState({}, '', url.toString());
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // run once on mount only

  useEffect(() => {
    if (ghost) {
      // In ghost mode: derive the header user from the banner data so it shows
      // the impersonated client rather than the admin (whose access_token is
      // still in the cookie jar but irrelevant for the client portal).
      const parts = ghost.ownerName.trim().split(/\s+/);
      setUser({
        firstName: parts[0] ?? '',
        lastName: parts.slice(1).join(' '),
        role: 'clientAdmin',
        avatar: null,
      });
      return;
    }

    // On the very first render ghost=null but the ghost detection effect hasn't
    // run yet — check for ghost signals directly so we never fetch admin profile
    // data into an impersonation tab.
    try {
      if (sessionStorage.getItem(GHOST_STORAGE_KEY)) return;
    } catch { /* ignore */ }
    const sp = new URLSearchParams(window.location.search);
    if (sp.has('_gb') || sp.has('_gn')) return;

    const avatar = (() => { try { return localStorage.getItem('calendra_avatar'); } catch { return null; } })();

    // Show cached profile instantly (stored at login time)
    try {
      const cached = localStorage.getItem('calendra_user');
      if (cached) {
        const parsed = JSON.parse(cached);
        setUser({ firstName: parsed.firstName, lastName: parsed.lastName, role: parsed.role, avatar });
      }
    } catch { /* ignore */ }

    // Fetch fresh data in background and keep cache up to date
    fetch('/api/profile')
      .then((r) => r.json())
      .then((json) => {
        if (json.success) {
          const fresh = { firstName: json.data.firstName, lastName: json.data.lastName, role: json.data.role };
          setUser({ ...fresh, avatar });
          try { localStorage.setItem('calendra_user', JSON.stringify(fresh)); } catch { /* ignore */ }
        }
      })
      .catch(() => {});
  }, [pathname, ghost]);

  // Re-fetch setup warnings on every navigation so icons disappear as soon as
  // the user configures hours / activates staff / adds services and moves to
  // another page — plus on demand when a page dispatches the refresh event
  // (so the onboarding drawer counter updates without a reload — task 4).
  const refreshSetupWarnings = useCallback(() => {
    Promise.all([
      fetch('/api/client/business/hours').then((r) => r.json()).catch(() => null),
      fetch('/api/client/staff').then((r) => r.json()).catch(() => null),
      fetch('/api/client/services').then((r) => r.json()).catch(() => null),
    ]).then(([hoursJson, staffJson, servicesJson]) => {
      if (hoursJson?.success) {
        setNoHoursWarning(!hoursJson.data.hours || hoursJson.data.hours.length === 0);
      }
      if (staffJson?.success) {
        const staffList = staffJson.data as Array<{ isActive: boolean }>;
        setNoActiveStaffWarning(staffList.length === 0 || staffList.every((s) => !s.isActive));
      }
      if (servicesJson?.success) {
        const svcList = servicesJson.data as Array<unknown>;
        setNoServicesWarning(!svcList || svcList.length === 0);
      }
    });
  }, []);

  useEffect(() => { refreshSetupWarnings(); }, [pathname, refreshSetupWarnings]);

  useEffect(() => {
    function onRefresh() { refreshSetupWarnings(); }
    window.addEventListener('calendra:onboarding-refresh', onRefresh);
    return () => window.removeEventListener('calendra:onboarding-refresh', onRefresh);
  }, [refreshSetupWarnings]);

  // Auto-broadcast an onboarding refresh after any successful client-portal
  // mutation (POST/PATCH/PUT/DELETE). This wakes both this layout's setup
  // warnings and the OnboardingDrawer's step state, so the counter updates the
  // moment a step is completed — task 4.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const res = await originalFetch(input, init);
      try {
        const method = (init?.method ?? 'GET').toUpperCase();
        if (method !== 'GET' && res.ok) {
          const url =
            typeof input === 'string' ? input :
            input instanceof URL ? input.toString() :
            input instanceof Request ? input.url : '';
          if (/\/api\/(client|profile|auth\/2fa)/.test(url)) {
            window.dispatchEvent(new CustomEvent('calendra:onboarding-refresh'));
          }
        }
      } catch { /* ignore */ }
      return res;
    };
    return () => { window.fetch = originalFetch; };
  }, []);

  function exitGhostMode() {
    try { sessionStorage.removeItem(GHOST_STORAGE_KEY); } catch { /* ignore */ }
    setGhost(null);
    // Clear the ghost_token cookie so subsequent requests use the admin's real session
    fetch('/api/auth/exit-ghost', { method: 'POST' }).catch(() => {});
    // Try to close the tab, fallback to navigating back to internal
    if (window.history.length <= 1) {
      window.close();
    } else {
      window.location.href = '/internal/businesses';
    }
  }

  const role = user?.role ?? 'clientAdmin';
  const ghostBannerOffset = ghost ? GHOST_BANNER_H : 0;

  const setupWarnings = {
    noHours: noHoursWarning,
    noActiveStaff: noActiveStaffWarning,
    noServices: noServicesWarning,
  };

  return (
    <SetupWarningsContext.Provider value={setupWarnings}>
    <div className="min-h-screen">
      <PageTitleManager portal="client" />
      {/* ── Ghost / impersonation banner ── */}
      {ghost && (
        <div
          className="fixed top-0 left-0 right-0 z-[70] flex items-center justify-between px-4 shadow-sm"
          style={{ height: GHOST_BANNER_H, backgroundColor: '#111827' }}
        >
          <div className="flex items-center gap-2 text-white min-w-0">
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
            </svg>
            <span className="text-sm font-semibold truncate">
              {t.impersonatingBanner ?? 'You are viewing in client mode'}
            </span>
            {ghost.bizName && (
              <span className="text-sm text-white/70 truncate">· {ghost.bizName}</span>
            )}
            {ghost.ownerName && (
              <span className="text-sm text-white/70 truncate hidden sm:inline">· {ghost.ownerName}</span>
            )}
          </div>
          <button
            onClick={exitGhostMode}
            className="flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-semibold px-3 py-1 transition-colors shrink-0"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
            {t.exitImpersonation ?? 'Exit'}
          </button>
        </div>
      )}

      <Header
        user={user}
        collapsed={sidebarCollapsed}
        onMobileMenuClick={() => setMobileMenuOpen(true)}
        topOffset={ghostBannerOffset}
      />
      <ActivityLogDrawer
        open={activityLogOpen}
        onClose={() => setActivityLogOpen(false)}
        userRole={user?.role ?? 'clientAdmin'}
      />
      <Sidebar
        role={role}
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed((s) => !s)}
        mobileOpen={mobileMenuOpen}
        onMobileClose={() => setMobileMenuOpen(false)}
        portal="client"
        topOffset={ghostBannerOffset}
        onActivityLogOpen={() => setActivityLogOpen(true)}
      />
      <main
        className={`transition-all duration-200 ${
          sidebarCollapsed ? 'lg:ml-16' : 'lg:ml-64'
        } bg-gray-50 min-h-screen`}
        style={{ paddingTop: 64 + ghostBannerOffset }}
      >
        {children}
      </main>

      {/* Mobile sidebar backdrop */}
      {mobileMenuOpen && (
        <div
          aria-hidden="true"
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-black/40 z-30 lg:hidden"
        />
      )}

      {/* Onboarding drawer — clientAdmin only */}
      <OnboardingDrawer role={user?.role ?? ''} />
    </div>
    </SetupWarningsContext.Provider>
  );
}
