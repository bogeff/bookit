"use client";

/**
 * Sign the current user out and return to the public site.
 *
 * Shared by the header's profile dropdown (client portal) and the sidebar's
 * user card (internal portal) so the cached profile keys can never be cleared
 * in one place and forgotten in the other.
 */
export async function performLogout() {
  try {
    await fetch("/api/auth/logout", { method: "POST" });
  } catch {
    /* the cookie is cleared server-side on the next request anyway */
  }
  try {
    localStorage.removeItem("calendra_avatar");
    localStorage.removeItem("calendra_user");
  } catch {
    /* storage unavailable */
  }
  window.location.href = "/";
}
