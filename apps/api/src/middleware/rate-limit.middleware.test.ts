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

// The self-cancel route is a DELETE with the credential in the path, so it
// needs its own helper. → IMP-40
async function del(
  url: string,
  ip = "1.2.3.4",
): Promise<{ status: number; body: unknown }> {
  const res = await fetch(url, {
    method: "DELETE",
    headers: { "X-Forwarded-For": ip },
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

  // ── cancel-booking limiter ───────────────────────────────────────────────
  //
  // `DELETE /public/bookings/:token` was the only state-changing public route
  // with no limiter. Not a brute-force hole — the token is 48 bits — so these
  // tests pin the two things the limiter is actually for: bounding attempts
  // against a token obtained elsewhere, and keeping an unthrottled indexed
  // lookup from holding a scale-to-zero database awake. → IMP-40
  describe("cancelBookingLimiter", () => {
    // Mounted on the real path shape, token and all, so the key generator is
    // exercised the way production does it.
    const mount = (app: Express, l: typeof import("./rate-limit.middleware"), status = 200) => {
      app.delete("/bookings/:token", l.cancelBookingLimiter, (_req, res) => {
        res.status(status).json({ ok: status === 200 });
      });
    };

    it("allows the first 20 attempts from one IP", async () => {
      const ctx = await buildServer((app, l) => mount(app, l));
      server = ctx.server;

      for (let i = 0; i < 20; i++) {
        const r = await del(`${ctx.url}/bookings/token${i}`);
        expect(r.status).toBe(200);
      }
    });

    it("returns 429 with RATE_LIMITED on the 21st", async () => {
      const ctx = await buildServer((app, l) => mount(app, l));
      server = ctx.server;

      for (let i = 0; i < 20; i++) {
        await del(`${ctx.url}/bookings/token${i}`);
      }
      const r = await del(`${ctx.url}/bookings/token-over`);
      expect(r.status).toBe(429);
      expect((r.body as { error: { code: string } }).error.code).toBe("RATE_LIMITED");
    });

    it("isolates counters per IP", async () => {
      const ctx = await buildServer((app, l) => mount(app, l));
      server = ctx.server;

      for (let i = 0; i < 20; i++) {
        await del(`${ctx.url}/bookings/token${i}`, "9.9.9.9");
      }
      const r = await del(`${ctx.url}/bookings/token-other`, "8.8.8.8");
      expect(r.status).toBe(200);
    });

    // An enumeration sweep produces 400s, not 200s. If failures did not count,
    // the limiter would throttle nothing that matters.
    it("counts failed attempts, so an enumeration sweep is throttled", async () => {
      const ctx = await buildServer((app, l) => mount(app, l, 400));
      server = ctx.server;

      for (let i = 0; i < 20; i++) {
        const r = await del(`${ctx.url}/bookings/guess${i}`);
        expect(r.status).toBe(400);
      }
      const r = await del(`${ctx.url}/bookings/guess-over`);
      expect(r.status).toBe(429);
    });

    // Successes are counted too. That is deliberate and worth pinning: it is
    // slightly unkind to a shared NAT, but exempting them would exempt exactly
    // the requests that keep the database compute awake.
    it("counts successful cancels too", async () => {
      const ctx = await buildServer((app, l) => mount(app, l, 200));
      server = ctx.server;

      for (let i = 0; i < 20; i++) {
        const r = await del(`${ctx.url}/bookings/real${i}`);
        expect(r.status).toBe(200);
      }
      const r = await del(`${ctx.url}/bookings/real-over`);
      expect(r.status).toBe(429);
    });

    // The keys are namespaced (`cancel-booking:` vs `booking:`), so a customer
    // who has just booked is not refused a cancel, and vice versa.
    it("does not share a counter with the booking limiter", async () => {
      const ctx = await buildServer((app, l) => {
        mount(app, l);
        app.post("/bookings", l.bookingLimiter, (_req, res) => {
          res.json({ ok: true });
        });
      });
      server = ctx.server;

      for (let i = 0; i < 20; i++) {
        await del(`${ctx.url}/bookings/token${i}`);
      }
      // The cancel bucket is spent; the booking bucket must be untouched.
      const r = await post(`${ctx.url}/bookings`, {});
      expect(r.status).toBe(200);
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
