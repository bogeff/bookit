'use client';

import { useEffect, useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';

export const GHOST_BANNER_HEIGHT = 40; // px
const GHOST_STORAGE_KEY = 'calendra_ghost_mode';

export interface GhostInfo {
  bizName: string;
  ownerName: string;
}

/**
 * Resolves the current ghost session (admin impersonating a client). Reads
 * from sessionStorage first, then falls back to the `_gb` / `_gn` URL params
 * that the "Login as" window.open uses on first navigation. Strips those
 * params from the URL once consumed.
 */
export function useGhostMode(): GhostInfo | null {
  const [ghost, setGhost] = useState<GhostInfo | null>(null);

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(GHOST_STORAGE_KEY);
      if (stored) {
        setGhost(JSON.parse(stored) as GhostInfo);
        return;
      }
    } catch { /* ignore */ }

    const params = new URLSearchParams(window.location.search);
    const ghostBiz = params.get('_gb');
    const ghostName = params.get('_gn');
    if (!ghostBiz && !ghostName) return;

    const info: GhostInfo = {
      bizName: ghostBiz ? decodeURIComponent(ghostBiz) : '',
      ownerName: ghostName ? decodeURIComponent(ghostName) : '',
    };
    try { sessionStorage.setItem(GHOST_STORAGE_KEY, JSON.stringify(info)); } catch { /* ignore */ }
    setGhost(info);

    const url = new URL(window.location.href);
    url.searchParams.delete('_gb');
    url.searchParams.delete('_gn');
    window.history.replaceState({}, '', url.toString());
  }, []);

  return ghost;
}

export function exitGhostMode() {
  try { sessionStorage.removeItem(GHOST_STORAGE_KEY); } catch { /* ignore */ }
  fetch('/api/auth/exit-ghost', { method: 'POST' }).catch(() => {});
  if (window.history.length <= 1) {
    window.close();
  } else {
    window.location.href = '/internal/businesses';
  }
}

export function GhostBanner({ ghost }: { ghost: GhostInfo }) {
  const { t } = useLanguage();

  return (
    <div
      className="fixed top-0 left-0 right-0 z-[70] flex items-center justify-between px-4 shadow-sm"
      style={{ height: GHOST_BANNER_HEIGHT, backgroundColor: '#111827' }}
    >
      <div className="flex items-center gap-2 text-white min-w-0">
        {/* Ghost icon (replaces the old eye icon) */}
        <svg
          className="w-4 h-4 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="M12 2a8 8 0 0 0-8 8v11l3-2 2.5 2 2.5-2 2.5 2L17 19l3 2V10a8 8 0 0 0-8-8z" />
          <circle cx="9" cy="10.5" r="1" fill="currentColor" stroke="none" />
          <circle cx="15" cy="10.5" r="1" fill="currentColor" stroke="none" />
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
  );
}
