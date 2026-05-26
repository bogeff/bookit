import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import express, { type Express } from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";

// Spin up a real HTTP server per test so express-rate-limit sees real
// req.ip/X-Forwarded-For values and behaves exactly like in production.
async function buildServer(
  configure: (app: Express, limiters: typeof import("./rate-limit.middleware")) => void,
): Promise<{ server: http.Server; url: string }> {
  vi.resetModules();
  const limiters = await import("./rate-limit.middleware");
  const app = express();
  app.use(express.json());
  // Trust X-Forwarded-For so call() can fake different client IPs.
  app.set("trust proxy", true);
  configure(app, limiters);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  return { server, url: `http://127.0.0.1:${port}` };
}

async function post(
  url: string,
  body: Record<string, unknown>,
  ip = "1.2.3.4",
): Promise<{ status: number; body: unknown }> {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Forwarded-For": ip,
    },
    body: JSON.stringify(body),
  });
  let parsed: unknown = null;
  try {
    parsed = await res.json();
  } catch {
    // ignore non-JSON bodies
  }
  return { status: res.status, body: parsed };
}

describe("rate-limit middleware", () => {
  let server: http.Server | null = null;

  beforeEach(() => {
    delete process.env.RATE_LIMIT_DISABLED;
  });

  afterEach(async () => {
    delete process.env.RATE_LIMIT_DISABLED;
    if (server) {
      await new Promise<void>((resolve, reject) =>
        server!.close((err) => (err ? reject(err) : resolve())),
      );
      server = null;
    }
  });

  // ── login limiter ────────────────────────────────────────────────────────
  describe("loginLimiter", () => {
    it("allows the first 10 attempts for an IP+email pair", async () => {
      const ctx = await buildServer((app, l) => {
        app.post("/login", l.loginLimiter, (_req, res) => {
          res.json({ ok: true });
        });
      });
      server = ctx.server;

      for (let i = 0; i < 10; i++) {
        const r = await post(`${ctx.url}/login`, { email: "a@b.com" });
        expect(r.status).toBe(200);
      }
    });

    it("returns 429 with RATE_LIMITED on the 11th attempt", async () => {
      const ctx = await buildServer((app, l) => {
        app.post("/login", l.loginLimiter, (_req, res) => {
          res.json({ ok: true });
        });
      });
      server = ctx.server;

      for (let i = 0; i < 10; i++) {
        await post(`${ctx.url}/login`, { email: "a@b.com" });
      }
      const r = await post(`${ctx.url}/login`, { email: "a@b.com" });
      expect(r.status).toBe(429);
      expect((r.body as { error: { code: string } }).error.code).toBe("RATE_LIMITED");
    });

    it("isolates counters per email (different email is not blocked)", async () => {
      const ctx = await buildServer((app, l) => {
        app.post("/login", l.loginLimiter, (_req, res) => {
          res.json({ ok: true });
        });
      });
      server = ctx.server;

      for (let i = 0; i < 10; i++) {
        await post(`${ctx.url}/login`, { email: "a@b.com" });
      }
      const r = await post(`${ctx.url}/login`, { email: "other@b.com" });
      expect(r.status).toBe(200);
    });

    it("isolates counters per IP (different IP is not blocked)", async () => {
      const ctx = await buildServer((app, l) => {
        app.post("/login", l.loginLimiter, (_req, res) => {
          res.json({ ok: true });
        });
      });
      server = ctx.server;

      for (let i = 0; i < 10; i++) {
        await post(`${ctx.url}/login`, { email: "a@b.com" }, "1.1.1.1");
      }
      const r = await post(`${ctx.url}/login`, { email: "a@b.com" }, "2.2.2.2");
      expect(r.status).toBe(200);
    });

    it("treats email case-insensitively in the key", async () => {
      const ctx = await buildServer((app, l) => {
        app.post("/login", l.loginLimiter, (_req, res) => {
          res.json({ ok: true });
        });
      });
      server = ctx.server;

      for (let i = 0; i < 10; i++) {
        await post(`${ctx.url}/login`, { email: "User@Example.COM" });
      }
      const r = await post(`${ctx.url}/login`, { email: "user@example.com" });
      expect(r.status).toBe(429);
    });
  });

  // ── otp send limiter ─────────────────────────────────────────────────────
  describe("otpSendLimiter", () => {
    it("blocks after 5 requests from the same IP", async () => {
      const ctx = await buildServer((app, l) => {
        app.post("/otp", l.otpSendLimiter, (_req, res) => {
          res.json({ ok: true });
        });
      });
      server = ctx.server;

      for (let i = 0; i < 5; i++) {
        const r = await post(`${ctx.url}/otp`, { phone: `+38970000000${i}` });
        expect(r.status).toBe(200);
      }
      const r = await post(`${ctx.url}/otp`, { phone: "+38970000099" });
      expect(r.status).toBe(429);
    });

    it("does not block requests from a different IP", async () => {
      const ctx = await buildServer((app, l) => {
        app.post("/otp", l.otpSendLimiter, (_req, res) => {
          res.json({ ok: true });
        });
      });
      server = ctx.server;

      for (let i = 0; i < 5; i++) {
        await post(`${ctx.url}/otp`, { phone: "+38970111111" }, "1.1.1.1");
      }
      const r = await post(`${ctx.url}/otp`, { phone: "+38970111111" }, "2.2.2.2");
      expect(r.status).toBe(200);
    });
  });

  // ── otp verify limiter ───────────────────────────────────────────────────
  describe("otpVerifyLimiter", () => {
    it("allows up to 20 attempts for the same IP+phone pair", async () => {
      const ctx = await buildServer((app, l) => {
        app.post("/verify", l.otpVerifyLimiter, (_req, res) => {
          res.json({ ok: true });
        });
      });
      server = ctx.server;

      for (let i = 0; i < 20; i++) {
        const r = await post(`${ctx.url}/verify`, { phone: "+38970111222" });
        expect(r.status).toBe(200);
      }
      const r = await post(`${ctx.url}/verify`, { phone: "+38970111222" });
      expect(r.status).toBe(429);
    });

    it("isolates counters per phone number", async () => {
      const ctx = await buildServer((app, l) => {
        app.post("/verify", l.otpVerifyLimiter, (_req, res) => {
          res.json({ ok: true });
        });
      });
      server = ctx.server;

      for (let i = 0; i < 20; i++) {
        await post(`${ctx.url}/verify`, { phone: "+38970111222" });
      }
      const r = await post(`${ctx.url}/verify`, { phone: "+38970333444" });
      expect(r.status).toBe(200);
    });
  });

  // ── booking limiter ──────────────────────────────────────────────────────
  describe("bookingLimiter", () => {
    it("allows 10 bookings per IP per hour", async () => {
      const ctx = await buildServer((app, l) => {
        app.post("/book", l.bookingLimiter, (_req, res) => {
          res.json({ ok: true });
        });
      });
      server = ctx.server;

      for (let i = 0; i < 10; i++) {
        const r = await post(`${ctx.url}/book`, {});
        expect(r.status).toBe(200);
      }
      const r = await post(`${ctx.url}/book`, {});
      expect(r.status).toBe(429);
    });
  });

  // ── registration limiter ─────────────────────────────────────────────────
  describe("registrationLimiter", () => {
    it("allows 5 registrations per IP per day", async () => {
      const ctx = await buildServer((app, l) => {
        app.post("/reg", l.registrationLimiter, (_req, res) => {
          res.json({ ok: true });
        });
      });
      server = ctx.server;

      for (let i = 0; i < 5; i++) {
        const r = await post(`${ctx.url}/reg`, {});
        expect(r.status).toBe(200);
      }
      const r = await post(`${ctx.url}/reg`, {});
      expect(r.status).toBe(429);
    });
  });

  // ── env disable switch ───────────────────────────────────────────────────
  it("respects RATE_LIMIT_DISABLED=true and skips all limits", async () => {
    process.env.RATE_LIMIT_DISABLED = "true";
    const ctx = await buildServer((app, l) => {
      app.post("/login", l.loginLimiter, (_req, res) => {
        res.json({ ok: true });
      });
    });
    server = ctx.server;

    for (let i = 0; i < 25; i++) {
      const r = await post(`${ctx.url}/login`, { email: "a@b.com" });
      expect(r.status).toBe(200);
    }
  });
});
