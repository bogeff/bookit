'use client';

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Header from '@/components/Header';
import Sidebar from '@/components/Sidebar';
import ActivityLogDrawer from '@/components/ActivityLogDrawer';
import OnboardingDrawer from '@/components/OnboardingDrawer';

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

  const role = user?.role ?? 'clientAdmin';
  const portal = ROLE_PORTAL[role] ?? 'client';

  return (
    <div className="min-h-screen">
      <Header
        user={user}
        collapsed={sidebarCollapsed}
        onMobileMenuClick={() => setMobileMenuOpen(true)}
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
        onActivityLogOpen={() => setActivityLogOpen(true)}
      />
      <main
        className={`pt-16 transition-all duration-200 ${
          sidebarCollapsed ? 'lg:ml-16' : 'lg:ml-64'
        } bg-gray-50 min-h-screen`}
      >
        {children}
      </main>

      {/* Onboarding drawer follows the user across pages until completed —
          task 10. The component itself decides whether to render based on role
          (clientAdmin only) and the dismissed flag. */}
      <OnboardingDrawer role={user?.role ?? ''} />
    </div>
  );
}
