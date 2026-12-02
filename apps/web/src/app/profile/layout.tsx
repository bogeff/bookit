'use client';

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Header from '@/components/Header';
import Sidebar from '@/components/Sidebar';
import ActivityLogDrawer from '@/components/ActivityLogDrawer';
import OnboardingDrawer from '@/components/OnboardingDrawer';
import { GhostBanner, GHOST_BANNER_HEIGHT, useGhostMode } from '@/components/GhostBanner';

interface JwtUser {
  firstName: string;
  lastName: string;
  role: string;
  avatar?: string | null;
}

const ROLE_PORTAL: Record<string, 'internal' | 'client'> = {
  internalAdmin: 'internal',
  internalManager: 'internal',
  clientAdmin: 'client',
  clientManager: 'client',
  user: 'client',
};

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activityLogOpen, setActivityLogOpen] = useState(false);
  const [user, setUser] = useState<JwtUser | null>(null);
  const pathname = usePathname();
  const ghost = useGhostMode();
  const ghostBannerOffset = ghost ? GHOST_BANNER_HEIGHT : 0;

  useEffect(() => {
    const avatar = (() => { try { return localStorage.getItem('calendra_avatar'); } catch { return null; } })();
    fetch('/api/profile')
      .then((r) => r.json())
      .then((json) => {
        if (json.success) {
          setUser({ firstName: json.data.firstName, lastName: json.data.lastName, role: json.data.role, avatar });
        }
      })
      .catch(() => {});
  }, [pathname]);

  // In ghost mode the sidebar is always the client portal — the impersonated
  // user is a clientAdmin regardless of what /api/profile happens to return.
  const role = ghost ? 'clientAdmin' : (user?.role ?? 'clientAdmin');
  const portal = ghost ? 'client' : (ROLE_PORTAL[role] ?? 'client');

  return (
    <div className="min-h-screen">
      {ghost && <GhostBanner ghost={ghost} />}
      {/* `portal` must match the Sidebar's, or the header's left offset and the
          sidebar's width disagree — they now differ per portal. It also picks
          the right notifications endpoint for a client user on /profile. */}
      <Header
        user={user}
        collapsed={sidebarCollapsed}
        onMobileMenuClick={() => setMobileMenuOpen(true)}
        topOffset={ghostBannerOffset}
        portal={portal}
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
        portal={portal}
        topOffset={ghostBannerOffset}
        onActivityLogOpen={() => setActivityLogOpen(true)}
      />
      {/* Mobile sidebar backdrop. `/profile` never had one, so below the
          sidebar breakpoint its drawer sat over a live, clickable page and
          could only be dismissed from its own ×. → Backlog FIX-25 */}
      {mobileMenuOpen && (
        <div
          aria-hidden="true"
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-30 bg-black/40 min-[900px]:hidden"
        />
      )}
      <main
        className={`transition-all duration-200 ease-ns ${
          sidebarCollapsed ? 'min-[900px]:ml-[76px]' : 'min-[900px]:ml-64'
        } bg-gray-50 min-h-screen`}
        style={{ paddingTop: 64 + ghostBannerOffset }}
      >
        {children}
      </main>

      <OnboardingDrawer role={user?.role ?? ''} />
    </div>
  );
}
