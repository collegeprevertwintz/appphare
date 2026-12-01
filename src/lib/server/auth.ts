import { createHash, randomBytes, scrypt as _scrypt, timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";
import { q, q1 } from "./db";

const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function scrypt(pw: string, salt: Buffer, len: number): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    _scrypt(pw, salt, len, SCRYPT, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

export const SESSION_COOKIE = "phare_session";
export const SESSION_HOURS = 12;
export const IDLE_MINUTES = 60;

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const h = await scrypt(pw, salt, 32);
  return `scrypt$${salt.toString("base64")}$${h.toString("base64")}`;
}

export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const [alg, s, h] = stored.split("$");
  if (alg !== "scrypt" || !s || !h) return false;
  const expected = Buffer.from(h, "base64");
  const got = await scrypt(pw, Buffer.from(s, "base64"), expected.length);
  return got.length === expected.length && timingSafeEqual(got, expected);
}

// Le navigateur n'envoie jamais le mot de passe : il envoie une empreinte (SHA-256) servant à l'authentification.
// Le mot de passe lui-même sert, dans le navigateur uniquement, à ouvrir la clé de chiffrement.
export function authProblem(auth: unknown): string | null {
  if (typeof auth !== "string" || !/^[0-9a-f]{64}$/.test(auth)) return "Identifiants invalides.";
  return null;
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await q(
    `insert into sessions (id, user_id, expires_at) values ($1, $2, now() + interval '${SESSION_HOURS} hours')`,
    [sha(token), userId],
  );
  return token;
}

export async function destroySession(token: string | undefined) {
  if (token) await q(`delete from sessions where id = $1`, [sha(token)]);
}

export type SessionUser = {
  id: string;
  nom: string;
  role: "gestionnaire" | "personnel";
  must_change: boolean;
  totp_enabled: boolean;
  mfa_ok: boolean;
  session_id: string;
};

export async function getSession(req: NextRequest): Promise<SessionUser | null> {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const row = await q1<SessionUser>(
    `select u.id, u.nom, u.role, u.must_change, u.totp_enabled, s.mfa_ok, s.id as session_id
       from sessions s join users u on u.id = s.user_id
      where s.id = $1 and s.expires_at > now() and u.actif
        and s.last_seen > now() - interval '${IDLE_MINUTES} minutes'`,
    [sha(token)],
  );
  if (!row) return null;
  await q(`update sessions set last_seen = now() where id = $1`, [row.session_id]);
  return row;
}

export function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
    maxAge: SESSION_HOURS * 3600,
  };
}
