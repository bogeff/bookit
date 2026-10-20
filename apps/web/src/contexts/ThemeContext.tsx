"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  THEME_DEFAULTS,
  THEME_STORAGE_KEYS,
  applyTheme,
  readStoredTheme,
  resolveThemeScope,
  type ThemeMode,
  type ThemeScope,
} from "@/lib/theme";

interface ThemeContextType {
  /** Null on routes that have no theme (always light, no toggle). */
  scope: ThemeScope | null;
  mode: ThemeMode;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

// useLayoutEffect warns during server rendering; fall back to useEffect there.
const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const scope = resolveThemeScope(usePathname());
  // Start from the scope default so the first client render matches the server;
  // the stored choice is read after mount. The inline script in the root layout
  // has already put the right class on <html>, so nothing flashes meanwhile.
  const [mode, setMode] = useState<ThemeMode>(scope ? THEME_DEFAULTS[scope] : "light");

  // Layout effect: when client-side navigation crosses into a different scope
  // the new palette must be on <html> before the new page paints.
  useIsomorphicLayoutEffect(() => {
    const next = scope ? readStoredTheme(scope) : "light";
    applyTheme(scope, next);
    setMode(next);
  }, [scope]);

  // Keep other tabs on the same surface in sync
  useEffect(() => {
    if (!scope) return;
    function onStorage(e: StorageEvent) {
      if (e.key !== THEME_STORAGE_KEYS[scope!]) return;
      const next = readStoredTheme(scope!);
      applyTheme(scope, next);
      setMode(next);
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [scope]);

  const toggle = useCallback(() => {
    if (!scope) return;
    const next: ThemeMode = mode === "dark" ? "light" : "dark";
    try { localStorage.setItem(THEME_STORAGE_KEYS[scope], next); } catch { /* ignore */ }

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const run = () => applyTheme(scope, next);
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (doc.startViewTransition && !reduceMotion) doc.startViewTransition(run);
    else run();
    setMode(next);
  }, [scope, mode]);

  return (
    <ThemeContext.Provider value={{ scope, mode, toggle }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
