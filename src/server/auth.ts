import "server-only";
import { webcrypto } from "node:crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { ObjectId } from "mongodb";
import type { NextRequest, NextResponse } from "next/server";
import { collections } from "@/server/db";
import { ApiError } from "@/server/errors";
import type { UserDoc } from "@/server/types";

// jose uses the global WebCrypto API, which Node 18 only exposes behind a flag
// outside Next's own polyfill (tests, scripts).
if (typeof globalThis.crypto === "undefined") {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto as unknown as Crypto, configurable: true });
}

export const SESSION_COOKIE = "ts_session";
const SESSION_TTL_SEC = 30 * 24 * 60 * 60;
const BCRYPT_COST = 11;
const DEV_SECRET = "tripsplit-dev-only-secret-do-not-use-in-production-0123456789";

let warnedDevSecret = false;

function secretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (secret && secret.length >= 32) return new TextEncoder().encode(secret);
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET must be set to a random string of at least 32 characters in production.");
  }
  if (!warnedDevSecret) {
    warnedDevSecret = true;
    console.warn("[auth] AUTH_SECRET missing or shorter than 32 chars; using an insecure development secret.");
  }
  return new TextEncoder().encode(DEV_SECRET);
}

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST);
}

// Compared against when the username doesn't exist, so response time doesn't reveal it.
let dummyHash: Promise<string> | undefined;

export async function verifyPassword(password: string, hash: string | null): Promise<boolean> {
  dummyHash ??= bcrypt.hash("tripsplit-timing-equaliser", BCRYPT_COST);
  const ok = await bcrypt.compare(password, hash ?? (await dummyHash));
  return hash !== null && ok;
}

export async function signSession(userId: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SEC}s`)
    .sign(secretKey());
}

export async function readSessionUserId(req: NextRequest): Promise<string | null> {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    return typeof payload.sub === "string" && ObjectId.isValid(payload.sub) ? payload.sub : null;
  } catch {
    return null;
  }
}

export async function setSessionCookie(res: NextResponse, userId: string): Promise<void> {
  const token = await signSession(userId);
  res.cookies.set({
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SEC,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set({
    name: SESSION_COOKIE,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

/** The signed-in user, or null. Never throws for a bad/expired cookie. */
export async function getOptionalUser(req: NextRequest): Promise<UserDoc | null> {
  const id = await readSessionUserId(req);
  if (!id) return null;
  const { users } = await collections();
  return users.findOne({ _id: new ObjectId(id) });
}

export async function requireUser(req: NextRequest): Promise<UserDoc> {
  const user = await getOptionalUser(req);
  if (!user) throw new ApiError("UNAUTHENTICATED", "Please log in to continue.");
  return user;
}
