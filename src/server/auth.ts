import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import type { AuthUser } from "@/lib/types";
import { getRepository } from "./index";

const COOKIE_NAME = "standrer_session";
const DEV_SECRET = "standrer-local-development-secret-32";

function getSecret(): Uint8Array {
  const value = process.env.SESSION_SECRET ?? DEV_SECRET;
  if (process.env.NODE_ENV === "production" && value === DEV_SECRET) {
    throw new Error("SESSION_SECRET must be set in production.");
  }
  return new TextEncoder().encode(value);
}

export async function createSessionToken(user: AuthUser): Promise<string> {
  return new SignJWT({
    username: user.username,
    recoveryEmail: user.recoveryEmail,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecret());
}

export function sessionCookie(token: string) {
  return {
    name: COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  };
}

export function clearSessionCookie() {
  return {
    name: COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  };
}

export async function getSessionUser(): Promise<AuthUser | null> {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (!payload.sub || typeof payload.username !== "string") return null;
    return {
      id: payload.sub,
      username: payload.username,
      recoveryEmail:
        typeof payload.recoveryEmail === "string"
          ? payload.recoveryEmail
          : undefined,
    };
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<AuthUser> {
  const user = await getSessionUser();
  if (!user) throw new Error("UNAUTHORIZED");
  return user;
}

const attempts = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string, max = 10): boolean {
  const now = Date.now();
  const existing = attempts.get(key);
  if (!existing || existing.resetAt < now) {
    attempts.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  existing.count += 1;
  return existing.count <= max;
}

export async function usernameExists(username: string): Promise<boolean> {
  return Boolean(await getRepository().findUserByUsername(username));
}
