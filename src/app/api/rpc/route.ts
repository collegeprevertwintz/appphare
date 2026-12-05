import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { q, q1 } from "@/lib/server/db";
import {
  SESSION_COOKIE,
  cookieOptions,
  createSession,
  destroySession,
  getSession,
  hashPassword,
  authProblem,
  verifyPassword,
  type SessionUser,
} from "@/lib/server/auth";
import { newTotpSecret, otpauthUrl, verifyTotp } from "@/lib/server/totp";
import { purgeExpired } from "@/lib/server/purge";
import { HttpError, checkIntimidateur, cipher, cleanupEleves, createDossier, resolveEleve, uuid } from "@/lib/server/ops";
import {
  DOSSIER_STATUTS,
  ENTRETIEN_STATUTS,
  ENTRETIEN_TYPES,
  PARTICIPANT_ROLES,
  type Settings,
} from "@/lib/types";

export const dynamic = "force-dynamic";


type Body = Record<string, unknown> & { action?: string };
type Ctx = { req: NextRequest; body: Body; res: NextResponse | null; user: SessionUser | null; ip: string; mfaRequired: boolean };

const str = (v: unknown, max = 200): string => {
  if (typeof v !== "string") throw new HttpError(400, "Champ invalide.");
  return v.trim().slice(0, max);
};
const optStr = (v: unknown, max = 200): string | null =>
  v === null || v === undefined || v === "" ? null : str(v, max);
const optCipher = (v: unknown): string | null => (v === null || v === undefined ? null : cipher(v));
const salt = (v: unknown): string => {
  if (typeof v !== "string" || !/^[A-Za-z0-9+/=]{16,64}$/.test(v)) throw new HttpError(400, "Paramètre de chiffrement invalide.");
  return v;
};
function keyMaterial(b: Body) {
  const pb = authProblem(b.auth);
  if (pb) throw new HttpError(400, pb);
  return { auth: b.auth as string, kdf_salt: salt(b.kdf_salt), wrapped_key: cipher(b.wrapped_key) };
}
const oneOf = <T extends string>(v: unknown, list: { value: T }[]): T => {
  if (typeof v !== "string" || !list.some((x) => x.value === v)) throw new HttpError(400, "Valeur invalide.");
  return v as T;
};
const optUuid = (v: unknown): string | null => (v === null || v === undefined || v === "" ? null : uuid(v));
const date = (v: unknown): string | null => {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new HttpError(400, "Date invalide.");
  return v;
};

async function audit(ctx: Ctx, action: string, objet: string | null = null) {
  await q(`insert into audit (user_id, user_nom, action, objet, ip) values ($1, $2, $3, $4, $5)`, [
    ctx.user?.id ?? null,
    ctx.user?.nom ?? null,
    action,
    objet,
    ctx.ip,
  ]);
}

async function dref(id: string): Promise<string> {
  const r = await q1<{ annee: string; numero: number }>(`select annee, numero from dossiers where id = $1`, [id]);
  return r ? `${r.annee} n°${r.numero}` : id;
}

async function getSettings(): Promise<Settings> {
  const rows = await q<{ key: string; value: unknown }>(`select key, value from settings`);
  const m = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    etablissement: (m.etablissement as string) ?? "COLLEGE JACQUES PREVERT - WINTZENHEIM",
    classes: (m.classes as string[]) ?? [],
    salles: (m.salles as string[]) ?? [],
    retention_years: (m.retention_years as number) ?? 6,
    mfa_required: (m.mfa_required as boolean) ?? false,
  };
}

async function setSetting(key: string, value: unknown) {
  await q(`insert into settings (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value`, [
    key,
    JSON.stringify(value),
  ]);
}


function requireUser(ctx: Ctx): SessionUser {
  const u = ctx.user;
  if (!u) throw new HttpError(401, "Non connecté.");
  // Double authentification : exigée si le gestionnaire l'a rendue obligatoire, ou si le personnel l'a activée.
  const mfaPending = u.totp_enabled ? !u.mfa_ok : ctx.mfaRequired;
  if (u.must_change || mfaPending) throw new HttpError(403, "Authentification incomplète.");
  return u;
}
function requireGestionnaire(ctx: Ctx): SessionUser {
  const u = requireUser(ctx);
  if (u.role !== "gestionnaire") throw new HttpError(403, "Réservé au gestionnaire.");
  return u;
}

async function userCount(): Promise<number> {
  const r = await q1<{ n: string }>(`select count(*)::text as n from users`);
  return Number(r?.n ?? 0);
}

const GESTIONNAIRE_NOM = "Gestionnaire pHARe";
type Acces = { pass_hash: string; kdf_salt: string; wrapped_key: string };

/** Accès commun des personnels : empreinte du mot de passe commun et clé d'équipe chiffrée par ce mot de passe. */
async function accesPersonnels(): Promise<Acces | null> {
  const r = await q1<{ value: Acces }>(`select value from settings where key = 'acces_personnels'`);
  return r?.value ?? null;
}
/** Accès propre à un compte (le gestionnaire), ou accès commun pour un personnel. */
async function accesDe(userId: string): Promise<Acces | null> {
  const u = await q1<Acces & { role: string }>(`select role, pass_hash, kdf_salt, wrapped_key from users where id = $1`, [userId]);
  if (!u) return null;
  return u.role === "gestionnaire" ? u : accesPersonnels();
}

async function login(ctx: Ctx, userId: string) {
  const token = await createSession(userId);
  const k = await accesDe(userId);
  ctx.res = NextResponse.json({ ok: true, kdf_salt: k?.kdf_salt, wrapped_key: k?.wrapped_key });
  ctx.res.cookies.set(SESSION_COOKIE, token, cookieOptions());
}

const handlers: Record<string, (ctx: Ctx) => Promise<unknown>> = {
  // ---------- Authentification ----------
  async me(ctx) {
    const needsSetup = (await userCount()) === 0;
    const u = ctx.user;
    const comptes =
      !u && !needsSetup
        ? await q(`select id, nom, role from users where actif order by (role = 'gestionnaire') desc, nom`)
        : undefined;
    return {
      needsSetup,
      mfaRequired: ctx.mfaRequired,
      comptes,
      user: u
        ? { id: u.id, nom: u.nom, role: u.role, must_change: u.must_change, totp_enabled: u.totp_enabled, mfa_ok: u.mfa_ok }
        : null,
    };
  },

  async setup(ctx) {
    if ((await userCount()) > 0) throw new HttpError(409, "L'application est déjà initialisée.");
    const b = ctx.body;
    const g = keyMaterial((b.gestionnaire ?? {}) as Body);
    const p = keyMaterial((b.personnels ?? {}) as Body);
    const user = await q1<{ id: string }>(
      `insert into users (nom, role, pass_hash, must_change, kdf_salt, wrapped_key)
       values ($1, 'gestionnaire', $2, false, $3, $4) returning id`,
      [GESTIONNAIRE_NOM, await hashPassword(g.auth), g.kdf_salt, g.wrapped_key],
    );
    await setSetting("acces_personnels", { pass_hash: await hashPassword(p.auth), kdf_salt: p.kdf_salt, wrapped_key: p.wrapped_key });
    await setSetting("etablissement", optStr(b.etablissement) ?? "COLLEGE JACQUES PREVERT - WINTZENHEIM");
    await setSetting("retention_years", 6);
    await setSetting("mfa_required", false);
    await setSetting("classes", []);
    await setSetting("salles", []);
    ctx.user = { id: user!.id, nom: GESTIONNAIRE_NOM } as SessionUser;
    await audit(ctx, "initialisation");
    await login(ctx, user!.id);
    return { ok: true };
  },

  async login(ctx) {
    const id = uuid(ctx.body.user_id);
    const pw = typeof ctx.body.auth === "string" ? ctx.body.auth : "";
    // Limite globale : le mot de passe des personnels est commun, on freine les essais répétés sur l'ensemble des comptes.
    const recent = await q1<{ n: string }>(
      `select count(*)::text as n from audit where action = 'connexion_echouee' and at > now() - interval '15 minutes'`,
    );
    if (Number(recent?.n ?? 0) >= 20) throw new HttpError(429, "Trop d'échecs de connexion récents. Réessayez dans 15 minutes.");
    const u = await q1<{ id: string; nom: string; actif: boolean; locked: boolean }>(
      `select id, nom, actif, (locked_until is not null and locked_until > now()) as locked from users where id = $1`,
      [id],
    );
    if (u?.locked) throw new HttpError(429, "Compte bloqué 15 minutes après plusieurs échecs. Réessayez plus tard.");
    const acces = u?.actif ? await accesDe(u.id) : null;
    if (!u || !acces || !(await verifyPassword(pw, acces.pass_hash))) {
      if (u)
        await q(
          `update users set failed_count = failed_count + 1,
             locked_until = case when failed_count + 1 >= 5 then now() + interval '15 minutes' else null end
           where id = $1`,
          [u.id],
        );
      ctx.user = null;
      await audit(ctx, "connexion_echouee", u?.nom ?? null);
      throw new HttpError(401, "Mot de passe incorrect.");
    }
    await q(`update users set failed_count = 0, locked_until = null where id = $1`, [u.id]);
    ctx.user = { id: u.id, nom: u.nom } as SessionUser;
    await audit(ctx, "connexion_mot_de_passe");
    await login(ctx, u.id);
    return { ok: true };
  },

  async logout(ctx) {
    await destroySession(ctx.req.cookies.get(SESSION_COOKIE)?.value);
    ctx.res = NextResponse.json({ ok: true });
    ctx.res.cookies.set(SESSION_COOKIE, "", { ...cookieOptions(), maxAge: 0 });
    return { ok: true };
  },

  async myKey(ctx) {
    const u = ctx.user;
    if (!u) throw new HttpError(401, "Non connecté.");
    const k = await accesDe(u.id);
    return { kdf_salt: k?.kdf_salt ?? null, wrapped_key: k?.wrapped_key ?? null };
  },

  async changePassword(ctx) {
    const u = requireGestionnaire(ctx);
    const k = keyMaterial(ctx.body);
    const row = await q1<{ pass_hash: string }>(`select pass_hash from users where id = $1`, [u.id]);
    if (!row || !(await verifyPassword(String(ctx.body.oldAuth ?? ""), row.pass_hash)))
      throw new HttpError(400, "Mot de passe actuel incorrect.");
    await q(`update users set pass_hash = $2, must_change = false, kdf_salt = $3, wrapped_key = $4 where id = $1`, [
      u.id,
      await hashPassword(k.auth),
      k.kdf_salt,
      k.wrapped_key,
    ]);
    await audit(ctx, "changement_mot_de_passe_gestionnaire");
    return { ok: true };
  },

  async personnelsPassword(ctx) {
    requireGestionnaire(ctx);
    const k = keyMaterial(ctx.body);
    await setSetting("acces_personnels", { pass_hash: await hashPassword(k.auth), kdf_salt: k.kdf_salt, wrapped_key: k.wrapped_key });
    await q(`delete from sessions where user_id in (select id from users where role <> 'gestionnaire')`);
    await audit(ctx, "changement_mot_de_passe_personnels");
    return { ok: true };
  },

  async mfaStart(ctx) {
    const u = ctx.user;
    if (!u) throw new HttpError(401, "Non connecté.");
    if (u.totp_enabled) throw new HttpError(409, "Double authentification déjà activée.");
    const secret = newTotpSecret();
    await q(`update users set totp_pending = $2 where id = $1`, [u.id, secret]);
    const url = otpauthUrl(secret, u.nom);
    return { secret, qr: await QRCode.toDataURL(url, { margin: 1, width: 220 }) };
  },

  async mfaConfirm(ctx) {
    const u = ctx.user;
    if (!u) throw new HttpError(401, "Non connecté.");
    const row = await q1<{ totp_pending: string | null }>(`select totp_pending from users where id = $1`, [u.id]);
    if (!row?.totp_pending || !verifyTotp(row.totp_pending, String(ctx.body.code ?? "")))
      throw new HttpError(400, "Code incorrect. Vérifiez l'heure du téléphone et réessayez.");
    await q(`update users set totp_secret = totp_pending, totp_pending = null, totp_enabled = true where id = $1`, [u.id]);
    await q(`update sessions set mfa_ok = true where id = $1`, [u.session_id]);
    await audit(ctx, "activation_double_authentification");
    return { ok: true };
  },

  async mfaVerify(ctx) {
    const u = ctx.user;
    if (!u) throw new HttpError(401, "Non connecté.");
    const row = await q1<{ totp_secret: string | null }>(`select totp_secret from users where id = $1`, [u.id]);
    if (!row?.totp_secret || !verifyTotp(row.totp_secret, String(ctx.body.code ?? ""))) {
      await audit(ctx, "code_double_authentification_refuse");
      throw new HttpError(400, "Code incorrect.");
    }
    await q(`update sessions set mfa_ok = true where id = $1`, [u.session_id]);
    await audit(ctx, "connexion_complete");
    return { ok: true };
  },

  // ---------- Données ----------
  async bootstrap(ctx) {
    requireUser(ctx);
    const [users, settings, dossiers, participants, entretiens, eleves] = await Promise.all([
      q(`select id, nom, role, actif, totp_enabled from users order by (role = 'gestionnaire'), nom`),
      getSettings(),
      q(`select id, numero, annee, statut, data, opened_at, closed_at, destroy_at, gel, archived_at, archived_by, created_at, updated_at from dossiers order by annee desc, numero desc`),
      q(`select id, dossier_id, role, referent_id, data, eleve_id, created_at from participants order by created_at`),
      q(`select id, dossier_id, participant_id, type, rang, date, heure, salle, intervenant_id, statut, fiche, fiche_statut, updated_at from entretiens order by date nulls last, heure`),
      q(`select id, data, created_at from eleves order by created_at`),
    ]);
    return { users, settings, dossiers, participants, entretiens, eleves };
  },

  async dossierCreate(ctx) {
    const u = requireUser(ctx);
    const b = ctx.body;
    const eleveId = await resolveEleve(b.eleve_id, b.eleve ?? (b.eleve_id ? undefined : b.cible));
    const d = await createDossier({ data: cipher(b.data), cible: cipher(b.cible), eleveId, referentId: optUuid(b.referent_id), createdBy: u.id });
    await audit(ctx, "creation_dossier", `${d.annee} n°${d.numero}`);
    return { id: d.id };
  },

  async dossierUpdate(ctx) {
    requireUser(ctx);
    const b = ctx.body;
    const id = uuid(b.id);
    const cur = await q1<{ statut: string; numero: number; annee: string }>(`select statut, numero, annee from dossiers where id = $1`, [id]);
    if (!cur) throw new HttpError(404, "Dossier introuvable.");
    if (b.data !== undefined) await q(`update dossiers set data = $2, updated_at = now() where id = $1`, [id, cipher(b.data)]);
    if (b.statut !== undefined) {
      const statut = oneOf(b.statut, DOSSIER_STATUTS);
      const years = (await getSettings()).retention_years;
      if (statut === "en_cours") {
        await q(
          `update dossiers set statut = $2, closed_at = null, destroy_at = null, archived_at = null, archived_by = null, updated_at = now() where id = $1`,
          [id, statut],
        );
      } else if (cur.statut === "en_cours") {
        await q(
          `update dossiers set statut = $2, closed_at = current_date,
             destroy_at = (current_date + make_interval(years => $3::int))::date, updated_at = now() where id = $1`,
          [id, statut, years],
        );
      } else {
        await q(`update dossiers set statut = $2, updated_at = now() where id = $1`, [id, statut]);
      }
      await audit(ctx, `statut_dossier:${statut}`, `${cur.annee} n°${cur.numero}`);
    }
    if (b.closed_at !== undefined) {
      const fin = date(b.closed_at);
      if (!fin) throw new HttpError(400, "Date de fin de traitement obligatoire.");
      const years = (await getSettings()).retention_years;
      await q(
        `update dossiers set closed_at = $2::date, destroy_at = ($2::date + make_interval(years => $3::int))::date, updated_at = now()
          where id = $1 and statut <> 'en_cours'`,
        [id, fin, years],
      );
      await audit(ctx, "date_fin_traitement", `${cur.annee} n°${cur.numero}`);
    }
    if (b.archived !== undefined) {
      if (b.archived) {
        await q(`update dossiers set archived_at = now(), archived_by = $2 where id = $1`, [id, ctx.user?.nom ?? null]);
        await audit(ctx, "archive_imprimee", `${cur.annee} n°${cur.numero}`);
      } else {
        await q(`update dossiers set archived_at = null, archived_by = null where id = $1`, [id]);
        await audit(ctx, "archive_annulee", `${cur.annee} n°${cur.numero}`);
      }
    }
    if (b.gel !== undefined) {
      requireGestionnaire(ctx);
      await q(`update dossiers set gel = $2 where id = $1`, [id, !!b.gel]);
      await audit(ctx, b.gel ? "gel_dossier" : "degel_dossier", `${cur.annee} n°${cur.numero}`);
    }
    return { ok: true };
  },

  async dossierDelete(ctx) {
    requireGestionnaire(ctx);
    const id = uuid(ctx.body.id);
    const cur = await q1<{ numero: number; annee: string }>(`delete from dossiers where id = $1 returning numero, annee`, [id]);
    await cleanupEleves();
    if (cur) await audit(ctx, "suppression_dossier", `${cur.annee} n°${cur.numero}`);
    return { ok: true };
  },

  async participantCreate(ctx) {
    requireUser(ctx);
    const b = ctx.body;
    const role = oneOf(b.role, PARTICIPANT_ROLES);
    if (role === "cible") throw new HttpError(400, "Le dossier a déjà son élève cible.");
    if (b.eleve_id) await checkIntimidateur(uuid(b.eleve_id), role);
    const dossierId = uuid(b.dossier_id);
    if (b.eleve_id && (await q1(`select 1 from participants where dossier_id = $1 and eleve_id = $2`, [dossierId, uuid(b.eleve_id)])))
      throw new HttpError(409, "Cet élève figure déjà dans ce dossier.");
    const eleveId = await resolveEleve(b.eleve_id, b.eleve ?? (b.eleve_id ? undefined : b.data));
    const p = await q1<{ id: string }>(
      `insert into participants (dossier_id, role, referent_id, data, eleve_id) values ($1, $2, $3, $4, $5) returning id`,
      [dossierId, role, optUuid(b.referent_id), cipher(b.data), eleveId],
    );
    await audit(ctx, "ajout_participant", await dref(b.dossier_id as string));
    return { id: p!.id };
  },

  async participantUpdate(ctx) {
    requireUser(ctx);
    const b = ctx.body;
    const id = uuid(b.id);
    const cur = await q1<{ eleve_id: string | null; role: string }>(`select eleve_id, role from participants where id = $1`, [id]);
    if (!cur) throw new HttpError(404, "Élève introuvable dans ce dossier.");
    if (b.role !== undefined) {
      const role = oneOf(b.role, PARTICIPANT_ROLES);
      if (cur.role !== "cible" && role !== "cible") {
        await checkIntimidateur(cur.eleve_id, role, id);
        await q(`update participants set role = $2 where id = $1`, [id, role]);
      }
    }
    if (b.data !== undefined) await q(`update participants set data = $2 where id = $1`, [id, cipher(b.data)]);
    if (b.eleve !== undefined && cur.eleve_id) await q(`update eleves set data = $2 where id = $1`, [cur.eleve_id, cipher(b.eleve)]);
    if (b.referent_id !== undefined) await q(`update participants set referent_id = $2 where id = $1`, [id, optUuid(b.referent_id)]);
    return { ok: true };
  },

  async participantDelete(ctx) {
    requireUser(ctx);
    const id = uuid(ctx.body.id);
    const r = await q1<{ dossier_id: string }>(`delete from participants where id = $1 and role <> 'cible' returning dossier_id`, [id]);
    await cleanupEleves();
    if (r) await audit(ctx, "retrait_participant", await dref(r.dossier_id));
    return { ok: true };
  },

  async entretienCreate(ctx) {
    const u = requireUser(ctx);
    const b = ctx.body;
    const participant = uuid(b.participant_id);
    const type = oneOf(b.type, ENTRETIEN_TYPES);
    const p = await q1<{ dossier_id: string }>(`select dossier_id from participants where id = $1`, [participant]);
    if (!p) throw new HttpError(404, "Participant introuvable.");
    const e = await q1<{ id: string }>(
      `insert into entretiens (dossier_id, participant_id, type, rang, date, heure, salle, intervenant_id, updated_by)
       values ($1, $2, $3, (select count(*) + 1 from entretiens where participant_id = $2 and type = $3), $4, $5, $6, $7, $8)
       returning id`,
      [p.dossier_id, participant, type, date(b.date), optStr(b.heure, 10), optStr(b.salle, 60), "intervenant_id" in b ? optUuid(b.intervenant_id) : u.id, u.id],
    );
    await audit(ctx, `planification_entretien:${type}`, await dref(p.dossier_id));
    return { id: e!.id };
  },

  async entretienUpdate(ctx) {
    const u = requireUser(ctx);
    const b = ctx.body;
    const id = uuid(b.id);
    const sets: string[] = [];
    const vals: unknown[] = [id];
    const add = (col: string, v: unknown) => {
      vals.push(v);
      sets.push(`${col} = $${vals.length}`);
    };
    if ("date" in b) add("date", date(b.date));
    if ("heure" in b) add("heure", optStr(b.heure, 10));
    if ("salle" in b) add("salle", optStr(b.salle, 60));
    if ("intervenant_id" in b) add("intervenant_id", optUuid(b.intervenant_id));
    if ("statut" in b) add("statut", oneOf(b.statut, ENTRETIEN_STATUTS));
    if ("fiche" in b) add("fiche", optCipher(b.fiche));
    if ("fiche_statut" in b) add("fiche_statut", oneOf(b.fiche_statut, [{ value: "vide" }, { value: "brouillon" }, { value: "validee" }]));
    if (!sets.length) return { ok: true };
    add("updated_by", u.id);
    const r = await q1<{ dossier_id: string; type: string }>(
      `update entretiens set ${sets.join(", ")}, updated_at = now() where id = $1 returning dossier_id, type`,
      vals,
    );
    if (!r) throw new HttpError(404, "Entretien introuvable.");
    if ("fiche_statut" in b && b.fiche_statut === "validee") await audit(ctx, `validation_fiche:${r.type}`, await dref(r.dossier_id));
    else if ("statut" in b) await audit(ctx, `statut_entretien:${b.statut}`, await dref(r.dossier_id));
    return { ok: true, updated_at: new Date().toISOString() };
  },

  async entretienDelete(ctx) {
    requireUser(ctx);
    const r = await q1<{ dossier_id: string }>(`delete from entretiens where id = $1 returning dossier_id`, [uuid(ctx.body.id)]);
    if (r) await audit(ctx, "suppression_entretien", await dref(r.dossier_id));
    return { ok: true };
  },

  async auditLog(ctx) {
    requireUser(ctx);
    const action = str(ctx.body.event, 60);
    if (!/^(consultation_dossier|impression_fiche|impression_dossier|deverrouillage)$/.test(action)) throw new HttpError(400, "Événement inconnu.");
    await audit(ctx, action, optStr(ctx.body.objet, 100));
    return { ok: true };
  },

  // ---------- Gestionnaire ----------
  async auditList(ctx) {
    requireGestionnaire(ctx);
    return q(`select id, at, user_nom, action, objet, ip from audit order by at desc limit 500`);
  },

  async userCreate(ctx) {
    requireGestionnaire(ctx);
    const nom = str(ctx.body.nom, 80);
    if (!nom) throw new HttpError(400, "Nom obligatoire.");
    if (await q1(`select 1 from users where lower(nom) = lower($1)`, [nom])) throw new HttpError(409, "Ce nom existe déjà dans la liste.");
    await q(`insert into users (nom, role, must_change) values ($1, 'personnel', false)`, [nom]);
    await audit(ctx, "creation_compte", nom);
    return { ok: true };
  },

  async userUpdate(ctx) {
    const me = requireGestionnaire(ctx);
    const b = ctx.body;
    const id = uuid(b.id);
    if (b.nom !== undefined && id !== me.id) await q(`update users set nom = $2 where id = $1`, [id, str(b.nom, 80)]);
    if (b.actif !== undefined) {
      if (id === me.id) throw new HttpError(400, "Vous ne pouvez pas désactiver votre propre compte.");
      await q(`update users set actif = $2 where id = $1`, [id, !!b.actif]);
      if (!b.actif) await q(`delete from sessions where user_id = $1`, [id]);
    }
    if (b.resetMfa) {
      await q(`update users set totp_secret = null, totp_pending = null, totp_enabled = false where id = $1`, [id]);
      await q(`delete from sessions where user_id = $1`, [id]);
    }
    await audit(ctx, "modification_compte", id);
    return { ok: true };
  },

  async settingsUpdate(ctx) {
    requireGestionnaire(ctx);
    const b = ctx.body;
    const list = (v: unknown) =>
      Array.isArray(v) ? [...new Set(v.map((x) => String(x).trim()).filter(Boolean))].slice(0, 200) : undefined;
    if (b.etablissement !== undefined) await setSetting("etablissement", str(b.etablissement));
    const classes = list(b.classes);
    if (classes) await setSetting("classes", classes);
    const salles = list(b.salles);
    if (salles) await setSetting("salles", salles);
    if (b.mfa_required !== undefined) await setSetting("mfa_required", !!b.mfa_required);
    if (b.retention_years !== undefined) {
      const n = Number(b.retention_years);
      if (!Number.isInteger(n) || n < 1 || n > 20) throw new HttpError(400, "Durée de conservation invalide.");
      await setSetting("retention_years", n);
    }
    await audit(ctx, "modification_parametres");
    return { ok: true };
  },

  // ---------- Accès distant perdirNote ----------
  async apiAccessGet(ctx) {
    requireGestionnaire(ctx);
    const r = await q1<{ value: { created_at: string; created_by: string; last_used: string | null } }>(
      `select value - 'token_hash' - 'wrapped_key' as value from settings where key = 'api_access'`,
    );
    return { acces: r?.value ?? null };
  },

  async apiAccessSet(ctx) {
    const u = requireGestionnaire(ctx);
    const token = str(ctx.body.token, 100);
    if (!/^[A-Za-z0-9_-]{40,}$/.test(token)) throw new HttpError(400, "Jeton invalide.");
    await setSetting("api_access", {
      token_hash: createHash("sha256").update(token).digest("hex"),
      wrapped_key: cipher(ctx.body.wrapped_key),
      created_at: new Date().toISOString(),
      created_by: u.nom,
      last_used: null,
    });
    await audit(ctx, "creation_acces_perdirnote");
    return { ok: true };
  },

  async apiAccessRevoke(ctx) {
    requireGestionnaire(ctx);
    await q(`delete from settings where key = 'api_access'`);
    await audit(ctx, "suppression_acces_perdirnote");
    return { ok: true };
  },

  async purgeNow(ctx) {
    requireGestionnaire(ctx);
    const n = await purgeExpired(ctx.user?.nom ?? null);
    return { purged: n };
  },
};

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin) return NextResponse.json({ error: "Origine refusée." }, { status: 403 });
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }
  const action = body.action ?? "";
  const handler = Object.prototype.hasOwnProperty.call(handlers, action) ? handlers[action] : undefined;
  if (!handler) return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  try {
    const mfa = await q1<{ value: boolean }>(`select value from settings where key = 'mfa_required'`);
    const ctx: Ctx = { req, body, res: null, user: await getSession(req), ip, mfaRequired: mfa?.value === true };
    const result = await handler(ctx);
    if (ctx.res) return ctx.res;
    return NextResponse.json(result ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
