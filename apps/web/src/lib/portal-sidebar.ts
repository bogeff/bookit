"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * The internal portal sidebar's three widths, per the design handoff §5:
 *
 *   ≥ 1100px   the user chooses 256px or the 76px rail, and the choice persists
 *   900–1099px the rail is the default; the toggle still expands it for the
 *              session, but the choice is not remembered — the next visit at
 *              this width starts as a rail again
 *   < 900px    an off-canvas 284px drawer over a scrim; neither "collapsed"
 *              nor the stored choice applies
 *
 * The design's breakpoints are 700/900/1100, none of which match Tailwind's
 * defaults, so they are written as arbitrary variants in the components and as
 * media queries here.
 */

export const SIDEBAR_STORAGE_KEY = "calendra-portal-sidebar";

const MQ_DRAWER = "(max-width: 899px)";
const MQ_WIDE = "(min-width: 1100px)";

/** null until the first measurement, so the server render is never guessed at. */
type Band = "drawer" | "mid" | "wide" | null;

export interface PortalSidebarState {
  /** True when the sidebar is the 76px icon rail. */
  collapsed: boolean;
  /** True below 900px, where the sidebar is an off-canvas drawer. */
  isDrawer: boolean;
  drawerOpen: boolean;
  toggleCollapsed: () => void;
  openDrawer: () => void;
  closeDrawer: () => void;
}

function readStored(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === "rail";
  } catch {
    return false;
  }
}

export function usePortalSidebar(): PortalSidebarState {
  const [band, setBand] = useState<Band>(null);
  // The persisted ≥1100px choice. Starts expanded so the first client render
  // matches the server; the stored value is read after mount.
  const [storedRail, setStoredRail] = useState(false);
  // A transient expand inside the 900–1099px band, reset on leaving it.
  const [midExpanded, setMidExpanded] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setStoredRail(readStored());
  }, []);

  useEffect(() => {
    const drawer = window.matchMedia(MQ_DRAWER);
    const wide = window.matchMedia(MQ_WIDE);
    const read = () => setBand(drawer.matches ? "drawer" : wide.matches ? "wide" : "mid");
    read();
    drawer.addEventListener("change", read);
    wide.addEventListener("change", read);
    return () => {
      drawer.removeEventListener("change", read);
      wide.removeEventListener("change", read);
    };
  }, []);

  // Leaving a band drops what only made sense inside it: a mid-band expand, and
  // a drawer left open by a viewport that has since grown past 900px.
  useEffect(() => {
    if (band !== "mid") setMidExpanded(false);
    if (band && band !== "drawer") setDrawerOpen(false);
  }, [band]);

  const toggleCollapsed = useCallback(() => {
    if (band === "drawer") return;
    if (band === "mid") {
      setMidExpanded((v) => !v);
      return;
    }
    setStoredRail((v) => {
      const next = !v;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "rail" : "full");
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  }, [band]);

  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  // Before the first measurement, render the full sidebar: it is what the
  // server emitted, so hydration matches and a wide screen never flashes a rail.
  const collapsed =
    band === null || band === "drawer" ? false : band === "wide" ? storedRail : !midExpanded;

  return {
    collapsed,
    isDrawer: band === "drawer",
    drawerOpen,
    toggleCollapsed,
    openDrawer,
    closeDrawer,
  };
}
