import { createHmac, timingSafeEqual } from "node:crypto";
import type { FastifyRequest } from "fastify";
import type { AppConfig } from "./config.js";

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function sign(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function issueBookingsAdminToken(secret: string) {
  const exp = Date.now() + TOKEN_TTL_MS;
  const payload = Buffer.from(
    JSON.stringify({ exp, role: "bookings_admin" }),
    "utf8",
  ).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

export function verifyBookingsAdminToken(
  token: string | null | undefined,
  secret: string,
): boolean {
  if (!token || !secret) return false;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return false;
  const expected = sign(payload, secret);
  try {
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return false;
    if (!timingSafeEqual(a, b)) return false;
  } catch {
    return false;
  }
  try {
    const body = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as { exp?: number; role?: string };
    if (body.role !== "bookings_admin") return false;
    if (!body.exp || body.exp < Date.now()) return false;
    return true;
  } catch {
    return false;
  }
}

export function readBearerToken(request: FastifyRequest) {
  const header = request.headers.authorization;
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice("Bearer ".length).trim() || null;
}

export function requireBookingsAdmin(request: FastifyRequest, config: AppConfig) {
  const secret = config.BOOKINGS_ADMIN_PASSWORD?.trim();
  if (!secret) {
    throw Object.assign(new Error("BOOKINGS_ADMIN_NOT_CONFIGURED"), {
      statusCode: 503,
    });
  }
  const token = readBearerToken(request);
  if (!verifyBookingsAdminToken(token, secret)) {
    throw Object.assign(new Error("UNAUTHORIZED"), { statusCode: 401 });
  }
}