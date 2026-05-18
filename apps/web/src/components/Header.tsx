'use client';

import { useState, useRef, useEffect } from 'react';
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
  onActivityLogOpen?: () => void;
  topOffset?: number;
}

export default function Header({ user, collapsed, onMobileMenuClick, onActivityLogOpen, topOffset = 0 }: HeaderProps) {
  const { t } = useLanguage();
  const [profileOpen, setProfileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const profileDropRef = useRef<HTMLDivElement>(null);
  const profileBtnRef = useRef<HTMLButtonElement>(null);

  const leftClass = collapsed ? 'left-0 lg:left-16' : 'left-0 lg:left-64';

  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (
        profileDropRef.current && !profileDropRef.current.contains(e.target as Node) &&
        profileBtnRef.current && !profileBtnRef.current.contains(e.target as Node)
      ) {
        setProfileOpen(false);
      }
    }
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, []);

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
    localStorage.removeItem('bookit_avatar');
    localStorage.removeItem('bookit_user');
    window.location.href = '/';
  }

  const initials = user ? `${user.firstName[0]}${user.lastName[0]}` : '?';

  return (
    <>
    {/* Logout overlay — rendered outside the header so it covers the full viewport */}
    {loggingOut && (
      <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-white/80 backdrop-blur-md">
        <div className="flex flex-col items-center gap-4">
          <svg className="animate-spin h-10 w-10 text-indigo-600" fill="none" viewBox="0 0 24 24">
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

      {/* Spacer pushes avatar to right */}
      <div className="flex-1" />

      {/* Activity log icon */}
      {onActivityLogOpen && (
        <button
          onClick={onActivityLogOpen}
          className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 transition-colors shrink-0"
          aria-label={t.activityLog ?? 'Activity log'}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </button>
      )}

      {/* Avatar + profile dropdown */}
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
              <div className="w-9 h-9 rounded-full bg-indigo-900 flex items-center justify-center text-white text-sm font-semibold shrink-0">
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
