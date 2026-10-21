'use client';

import { useState, useEffect } from 'react';
import Header from '@/components/Header';
import Sidebar from '@/components/Sidebar';
import ActivityLogDrawer from '@/components/ActivityLogDrawer';
import CommandPalette from '@/components/CommandPalette';
import PageTitleManager from '@/components/PageTitleManager';
import { usePortalSidebar } from '@/lib/portal-sidebar';
import { scrim } from '@/lib/ns';

interface JwtUser {
  firstName: string;
  lastName: string;
  role: string;
  avatar?: string | null;
}

export default function InternalLayout({ children }: { children: React.ReactNode }) {
  const { collapsed, drawerOpen, toggleCollapsed, openDrawer, closeDrawer } = usePortalSidebar();
  const [activityLogOpen, setActivityLogOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [user, setUser] = useState<JwtUser | null>(null);

  useEffect(() => {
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
  }, []);

  const role = user?.role ?? 'internalAdmin';
  const openPalette = () => setPaletteOpen(true);

  return (
    <div className="min-h-screen">
      <PageTitleManager portal="internal" />
      <Header
        user={user}
        collapsed={collapsed}
        onMobileMenuClick={openDrawer}
        onSearchOpen={openPalette}
        portal="internal"
      />
      <ActivityLogDrawer
        open={activityLogOpen}
        onClose={() => setActivityLogOpen(false)}
        userRole={user?.role ?? 'internalAdmin'}
      />
      <Sidebar
        role={role}
        collapsed={collapsed}
        onToggle={toggleCollapsed}
        mobileOpen={drawerOpen}
        onMobileClose={closeDrawer}
        portal="internal"
        user={user}
        onSearchOpen={openPalette}
        onActivityLogOpen={() => setActivityLogOpen(true)}
      />
      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        onActivityLog={() => setActivityLogOpen(true)}
      />
      {/* The pages themselves are still on `gray-*` and move onto the tokens in
          FEAT-25, so `main` keeps its light background for now. */}
      <main
        className={`pt-16 transition-all duration-200 ease-ns ${
          collapsed ? 'min-[900px]:ml-[76px]' : 'min-[900px]:ml-64'
        } bg-gray-50 min-h-screen`}
      >
        {children}
      </main>

      {drawerOpen && (
        <button
          aria-label="Close menu"
          onClick={closeDrawer}
          className="fixed inset-0 z-30 min-[900px]:hidden"
          style={{ background: scrim(0.6) }}
        />
      )}
    </div>
  );
}
