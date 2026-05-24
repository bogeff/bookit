'use client';

import { useState, useEffect } from 'react';
import Header from '@/components/Header';
import Sidebar from '@/components/Sidebar';
import ActivityLogDrawer from '@/components/ActivityLogDrawer';
import PageTitleManager from '@/components/PageTitleManager';

interface JwtUser {
  firstName: string;
  lastName: string;
  role: string;
  avatar?: string | null;
}

export default function InternalLayout({ children }: { children: React.ReactNode }) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activityLogOpen, setActivityLogOpen] = useState(false);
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

  return (
    <div className="min-h-screen">
      <PageTitleManager portal="internal" />
      <Header
        user={user}
        collapsed={sidebarCollapsed}
        onMobileMenuClick={() => setMobileMenuOpen(true)}
        portal="internal"
      />
      <ActivityLogDrawer
        open={activityLogOpen}
        onClose={() => setActivityLogOpen(false)}
        userRole={user?.role ?? 'internalAdmin'}
      />
      <Sidebar
        role={role}
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed((s) => !s)}
        mobileOpen={mobileMenuOpen}
        onMobileClose={() => setMobileMenuOpen(false)}
        portal="internal"
        onActivityLogOpen={() => setActivityLogOpen(true)}
      />
      <main
        className={`pt-16 transition-all duration-200 ${
          sidebarCollapsed ? 'lg:ml-16' : 'lg:ml-64'
        } bg-gray-50 min-h-screen`}
      >
        {children}
      </main>

      {mobileMenuOpen && (
        <button
          aria-label="Close menu"
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-black/40 z-30 lg:hidden"
        />
      )}
    </div>
  );
}
