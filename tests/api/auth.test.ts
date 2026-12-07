import { describe, expect, it } from "vitest";
import type { AuthResponse } from "@/lib/contracts";
import { Client, ORIGIN, newUser } from "../helpers/client";

describe("auth", () => {
  it("signs up, reads /me, logs out and logs back in", async () => {
    const c = new Client();
    const signup = await c.post<AuthResponse>("/api/auth/signup", {
      username: "  Riya.S ",
      password: "password123",
      displayName: "Riya",
    });
    expect(signup.status).toBe(201);
    expect(signup.data.user.username).toBe("riya.s");
    expect(signup.data.user.displayName).toBe("Riya");
    expect(signup.data.user.isDemo).toBe(false);
    expect(signup.text).not.toContain("passwordHash");
    expect(signup.text).not.toContain("$2");
    expect(signup.headers.get("cache-control")).toContain("no-store");

    const cookie = signup.headers.getSetCookie().join("\n");
    expect(cookie).toMatch(/ts_session=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=lax/i);
    expect(cookie).toMatch(/Max-Age=2592000/);

    const me = await c.get<AuthResponse>("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.data.user.id).toBe(signup.data.user.id);

    const out = await c.post("/api/auth/logout");
    expect(out.status).toBe(200);
    expect((await c.get("/api/auth/me")).status).toBe(401);

    const login = await c.post<AuthResponse>("/api/auth/login", { username: "RIYA.S", password: "password123" });
    expect(login.status).toBe(200);
    expect(login.data.user.id).toBe(signup.data.user.id);
    expect((await c.get("/api/auth/me")).status).toBe(200);
  });

  it("rejects a duplicate username case-insensitively", async () => {
    const a = new Client();
    expect((await a.post("/api/auth/signup", { username: "aman", password: "password123", displayName: "A" })).status).toBe(201);
    const b = new Client();
    const dup = await b.post("/api/auth/signup", { username: "AMAN", password: "password456", displayName: "B" });
    expect(dup.status).toBe(409);
    expect(dup.error?.code).toBe("CONFLICT");
    expect(b.jar.size).toBe(0);
  });

  it("gives the same error for a wrong password and an unknown user", async () => {
    await newUser("Karan");
    const c = new Client();
    await c.post("/api/auth/signup", { username: "karan_x", password: "password123", displayName: "Karan" });
    const anon = new Client();
    const wrong = await anon.post("/api/auth/login", { username: "karan_x", password: "nope-nope" });
    const unknown = await anon.post("/api/auth/login", { username: "nobody_here", password: "nope-nope" });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.error?.message).toBe(unknown.error?.message);
    expect(anon.jar.size).toBe(0);
  });

  it("validates input with field errors", async () => {
    const c = new Client();
    const res = await c.post("/api/auth/signup", { username: "a", password: "short", displayName: "" });
    expect(res.status).toBe(422);
    expect(res.error?.code).toBe("VALIDATION");
    const details = res.error?.details as { fieldErrors: Record<string, string[]> };
    expect(Object.keys(details.fieldErrors)).toEqual(expect.arrayContaining(["username", "password", "displayName"]));
  });

  it("rate-limits repeated login attempts for one username", async () => {
    const c = new Client();
    await c.post("/api/auth/signup", { username: "neha_rl", password: "password123", displayName: "Neha" });
    const anon = new Client();
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      statuses.push((await anon.post("/api/auth/login", { username: "neha_rl", password: "wrong-password" })).status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
    const last = await anon.post("/api/auth/login", { username: "neha_rl", password: "password123" });
    expect(last.status).toBe(429);
    expect(last.error?.code).toBe("RATE_LIMITED");
    expect(Number(last.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("updates the profile and rejects a bad UPI id", async () => {
    const c = await newUser("Aman");
    const ok = await c.patch<AuthResponse>("/api/auth/me", { displayName: "Aman K", upiId: "aman@okaxis" });
    expect(ok.status).toBe(200);
    expect(ok.data.user.displayName).toBe("Aman K");
    expect(ok.data.user.upiId).toBe("aman@okaxis");
    expect((await c.patch("/api/auth/me", { upiId: "not a upi" })).status).toBe(422);
    const cleared = await c.patch<AuthResponse>("/api/auth/me", { upiId: null });
    expect(cleared.data.user.upiId).toBeNull();
  });

  it("ignores a forged or garbage session cookie", async () => {
    const c = new Client();
    c.jar.set("ts_session", "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.bad");
    expect((await c.get("/api/auth/me")).status).toBe(401);
  });

  describe("CSRF", () => {
    it("rejects a mutation from another origin", async () => {
      const c = await newUser("Csrf");
      const res = await c.post("/api/trips", {}, { headers: { origin: "https://evil.example" } });
      expect(res.status).toBe(403);
      expect(res.error?.code).toBe("FORBIDDEN");
    });

    it("rejects a non-JSON content type (HTML form post)", async () => {
      const c = await newUser("Csrf");
      const res = await c.request("POST", "/api/auth/logout", undefined, {
        bare: true,
        rawBody: "a=1",
        headers: { "content-type": "application/x-www-form-urlencoded", origin: ORIGIN },
      });
      expect(res.status).toBe(415);
      expect(c.jar.has("ts_session")).toBe(true);
    });

    it("rejects Sec-Fetch-Site: cross-site", async () => {
      const c = await newUser("Csrf");
      const res = await c.post("/api/auth/logout", {}, { headers: { "sec-fetch-site": "cross-site" } });
      expect(res.status).toBe(403);
    });

    it("rejects malformed JSON with 422", async () => {
      const c = new Client();
      const res = await c.request("POST", "/api/auth/login", undefined, { rawBody: "{not json" });
      expect(res.status).toBe(422);
    });
  });
});
