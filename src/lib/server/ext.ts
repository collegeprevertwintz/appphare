import { createHash, timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { q, q1 } from "./db";
import { HttpError, audit } from "./ops";

// Accès distant (perdirNote). Authentification par jeton « Bearer » créé dans Gestion → Accès perdirNote.
// Les données restent chiffrées : perdirNote les déchiffre avec la clé secrète qu'il est seul à détenir.

export const EXT_USER = "perdirNote (accès distant)";

type Access = { token_hash: string; wrapped_key: string; created_at: string; last_used: string | null };

export type ExtCtx = { req: NextRequest; ip: string; access: Access };

async function authenticate(req: NextRequest): Promise<Access> {
  const m = /^Bearer\s+([A-Za-z0-9_-]{40,})$/.exec(req.headers.get("authorization") ?? "");
  if (!m) throw new HttpError(401, "Jeton manquant.");
  const row = await q1<{ value: Access }>(`select value from settings where key = 'api_access'`);
  if (!row) throw new HttpError(401, "Accès distant désactivé.");
  const got = Buffer.from(createHash("sha256").update(m[1]).digest("hex"));
  const want = Buffer.from(row.value.token_hash);
  if (got.length !== want.length || !timingSafeEqual(got, want)) throw new HttpError(401, "Jeton invalide.");
  await q(`update settings set value = jsonb_set(value, '{last_used}', to_jsonb(now()::text)) where key = 'api_access'`);
  return row.value;
}

export function extHandler(action: string, fn: (ctx: ExtCtx) => Promise<unknown>) {
  return async (req: NextRequest) => {
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
    try {
      const access = await authenticate(req);
      const result = await fn({ req, ip, access });
      await audit(null, EXT_USER, action, null, ip);
      return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
      if (e instanceof HttpError) {
        if (e.status === 401) await audit(null, EXT_USER, "acces_distant_refuse", null, ip).catch(() => {});
        return NextResponse.json({ error: e.message }, { status: e.status });
      }
      console.error(e);
      return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
    }
  };
}
