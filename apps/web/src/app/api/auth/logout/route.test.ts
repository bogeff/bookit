/**
 * Regression tests for the logout route — specifically the ghost_token cookie
 * cleanup. If this drops, an admin who used "Login as" then logs out and back
 * in would see the impersonated client's data on their next session because
 * /api/profile and /api/auth/me prefer ghost_token over access_token.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// vi.hoisted ensures these objects exist before vi.mock factories run.
const hoisted = vi.hoisted(() => {
  const store = new Map<string, string>();
  const cookieStore = {
    store,
    get: vi.fn((name: string) => {
      const v = store.get(name);
      return v ? { value: v } : undefined;
    }),
    set: vi.fn((name: string, value: string) => { store.set(name, value); }),
    delete: vi.fn((name: string) => { store.delete(name); }),
  };
  const clearAuthCookies = vi.fn(async () => {
    store.delete("access_token");
    store.delete("refresh_token");
  });
  const getRefreshToken = vi.fn(async () => store.get("refresh_token") ?? null);
  return { store, cookieStore, clearAuthCookies, getRefreshToken };
});

vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve(hoisted.cookieStore),
}));

vi.mock("@/lib/auth", () => ({
  clearAuthCookies: hoisted.clearAuthCookies,
  getRefreshToken: hoisted.getRefreshToken,
  setAuthCookies: vi.fn(),
  getAccessToken: vi.fn(),
  getCurrentUser: vi.fn(),
}));

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

import { POST } from "./route";

beforeEach(() => {
  hoisted.store.clear();
  hoisted.cookieStore.get.mockClear();
  hoisted.cookieStore.set.mockClear();
  hoisted.cookieStore.delete.mockClear();
  hoisted.clearAuthCookies.mockClear();
  hoisted.getRefreshToken.mockClear();
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ ok: true, json: () => Promise.resolve({ success: true }) });
});

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("POST /api/auth/logout — ghost_token cleanup", () => {
  it("deletes ghost_token even when it is set", async () => {
    hoisted.store.set("ghost_token", "stale-impersonation-token");
    hoisted.store.set("refresh_token", "rt");

    const res = await POST({} as any);

    expect(hoisted.cookieStore.delete).toHaveBeenCalledWith("ghost_token");
    expect(hoisted.store.has("ghost_token")).toBe(false);
    expect(res.status).toBe(200);
  });

  it("still deletes ghost_token when no ghost session was ever started (idempotent)", async () => {
    await POST({} as any);

    expect(hoisted.cookieStore.delete).toHaveBeenCalledWith("ghost_token");
    expect(hoisted.store.has("ghost_token")).toBe(false);
  });

  it("clears the standard auth cookies before dropping ghost_token", async () => {
    hoisted.store.set("access_token", "at");
    hoisted.store.set("refresh_token", "rt");
    hoisted.store.set("ghost_token", "gt");

    await POST({} as any);

    expect(hoisted.clearAuthCookies).toHaveBeenCalledTimes(1);
    expect(hoisted.cookieStore.delete).toHaveBeenCalledWith("ghost_token");
    expect(hoisted.store.size).toBe(0);
  });

  it("revokes the refresh token on the API before clearing cookies", async () => {
    hoisted.store.set("refresh_token", "the-rt");
    hoisted.store.set("ghost_token", "gt");

    await POST({} as any);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("/api/v1/auth/logout");
    expect(init?.method).toBe("POST");
    expect(init?.body).toContain("the-rt");
    expect(hoisted.cookieStore.delete).toHaveBeenCalledWith("ghost_token");
  });

  it("still drops ghost_token if the API revoke call fails", async () => {
    hoisted.store.set("refresh_token", "rt");
    hoisted.store.set("ghost_token", "gt");
    fetchMock.mockRejectedValueOnce(new Error("api down"));

    const res = await POST({} as any);

    expect(res.status).toBe(200);
    expect(hoisted.cookieStore.delete).toHaveBeenCalledWith("ghost_token");
    expect(hoisted.store.has("ghost_token")).toBe(false);
  });

  it("does not call the API revoke when there is no refresh token", async () => {
    hoisted.store.set("ghost_token", "gt");

    await POST({} as any);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(hoisted.cookieStore.delete).toHaveBeenCalledWith("ghost_token");
  });
});
