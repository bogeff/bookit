/**
 * Regression tests for the login route — specifically the ghost_token cookie
 * cleanup on a successful login. Defense in depth: even if logout misses the
 * ghost_token (cookie issue, partial logout, browser-restored session), the
 * very act of logging in fresh must wipe any stale impersonation cookie.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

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
  const setAuthCookies = vi.fn(async (at: string, rt: string) => {
    store.set("access_token", at);
    store.set("refresh_token", rt);
  });
  return { store, cookieStore, setAuthCookies };
});

vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve(hoisted.cookieStore),
}));

vi.mock("@/lib/auth", () => ({
  setAuthCookies: hoisted.setAuthCookies,
  clearAuthCookies: vi.fn(),
  getAccessToken: vi.fn(),
  getRefreshToken: vi.fn(),
  getCurrentUser: vi.fn(),
}));

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

import { POST } from "./route";

function makeReq(body: unknown, opts: { trustedDevice?: string } = {}): any {
  return {
    json: async () => body,
    cookies: {
      get: (name: string) =>
        name === "trusted_device" && opts.trustedDevice
          ? { value: opts.trustedDevice }
          : undefined,
    },
  };
}

beforeEach(() => {
  hoisted.store.clear();
  hoisted.cookieStore.get.mockClear();
  hoisted.cookieStore.set.mockClear();
  hoisted.cookieStore.delete.mockClear();
  hoisted.setAuthCookies.mockClear();
  fetchMock.mockReset();
});

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("POST /api/auth/login — ghost_token cleanup on success", () => {
  it("deletes ghost_token after a successful login with full tokens", async () => {
    hoisted.store.set("ghost_token", "stale-gt");

    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          success: true,
          data: { accessToken: "new-at", refreshToken: "new-rt", user: { id: "u" } },
        }),
    });

    const res = await POST(makeReq({ email: "admin@bookit.mk", password: "x" }));

    expect(res.status).toBe(200);
    expect(hoisted.setAuthCookies).toHaveBeenCalledWith("new-at", "new-rt");
    expect(hoisted.cookieStore.delete).toHaveBeenCalledWith("ghost_token");
    expect(hoisted.store.has("ghost_token")).toBe(false);
    expect(hoisted.store.get("access_token")).toBe("new-at");
    expect(hoisted.store.get("refresh_token")).toBe("new-rt");
  });

  it("deletes ghost_token even if it was never set (idempotent, no crash)", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          success: true,
          data: { accessToken: "at", refreshToken: "rt", user: { id: "u" } },
        }),
    });

    const res = await POST(makeReq({ email: "x", password: "y" }));

    expect(res.status).toBe(200);
    expect(hoisted.cookieStore.delete).toHaveBeenCalledWith("ghost_token");
  });

  it("does NOT delete ghost_token when the login response requires 2FA (no tokens issued yet)", async () => {
    hoisted.store.set("ghost_token", "still-here");

    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          success: true,
          data: { requires2FA: true, tempToken: "tt" },
        }),
    });

    await POST(makeReq({ email: "x", password: "y" }));

    expect(hoisted.setAuthCookies).not.toHaveBeenCalled();
    expect(hoisted.cookieStore.delete).not.toHaveBeenCalledWith("ghost_token");
    expect(hoisted.store.get("ghost_token")).toBe("still-here");
  });

  it("does NOT delete ghost_token on failed login (wrong password)", async () => {
    hoisted.store.set("ghost_token", "should-stay");

    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      json: () =>
        Promise.resolve({
          success: false,
          error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password" },
        }),
    });

    const res = await POST(makeReq({ email: "x", password: "wrong" }));

    expect(res.status).toBe(401);
    expect(hoisted.setAuthCookies).not.toHaveBeenCalled();
    expect(hoisted.cookieStore.delete).not.toHaveBeenCalledWith("ghost_token");
    expect(hoisted.store.get("ghost_token")).toBe("should-stay");
  });

  it("does NOT delete ghost_token when the API is unreachable", async () => {
    hoisted.store.set("ghost_token", "should-stay");
    fetchMock.mockRejectedValue(new Error("ENETDOWN"));

    const res = await POST(makeReq({ email: "x", password: "y" }));

    expect(res.status).toBe(502);
    expect(hoisted.setAuthCookies).not.toHaveBeenCalled();
    expect(hoisted.cookieStore.delete).not.toHaveBeenCalledWith("ghost_token");
    expect(hoisted.store.get("ghost_token")).toBe("should-stay");
  });

  it("forwards the trusted_device cookie to the API", async () => {
    fetchMock.mockResolvedValue({
      ok: true, status: 200,
      json: () => Promise.resolve({
        success: true,
        data: { accessToken: "at", refreshToken: "rt", user: { id: "u" } },
      }),
    });

    await POST(makeReq({ email: "x", password: "y" }, { trustedDevice: "trusted-hash" }));

    const init = fetchMock.mock.calls[0][1];
    expect(init?.headers?.Cookie).toContain("trusted_device=trusted-hash");
  });
});
