import { Pool, types } from "pg";

// Les colonnes DATE restent des chaînes "AAAA-MM-JJ" (pas de décalage de fuseau).
types.setTypeParser(1082, (v: string) => v);

const g = globalThis as unknown as { __phPool?: Pool; __phSchema?: Promise<void> };

function connectionString(): string {
  const url =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.POSTGRES_URL_NON_POOLING;
  if (!url) throw new Error("DATABASE_URL manquant : ajoutez une base Postgres (Neon) au projet Vercel.");
  return url;
}

export function pool(): Pool {
  if (!g.__phPool) {
    const url = connectionString();
    const local = /localhost|127\.0\.0\.1|\/var\/run|sslmode=disable/.test(url);
    g.__phPool = new Pool({
      connectionString: url,
      max: 5,
      ssl: local ? undefined : { rejectUnauthorized: false },
    });
  }
  return g.__phPool;
}

const SCHEMA = `
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  nom text not null,
  role text not null default 'personnel',
  pass_hash text,
  must_change boolean not null default true,
  totp_secret text,
  totp_pending text,
  totp_enabled boolean not null default false,
  actif boolean not null default true,
  failed_count int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists sessions (
  id text primary key,
  user_id uuid not null references users(id) on delete cascade,
  mfa_ok boolean not null default false,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  expires_at timestamptz not null
);
create table if not exists settings (
  key text primary key,
  value jsonb not null
);
create table if not exists dossiers (
  id uuid primary key default gen_random_uuid(),
  numero int not null,
  annee text not null,
  statut text not null default 'en_cours',
  data text not null,
  opened_at date not null default current_date,
  closed_at date,
  destroy_at date,
  gel boolean not null default false,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists participants (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references dossiers(id) on delete cascade,
  role text not null,
  referent_id uuid references users(id) on delete set null,
  data text not null,
  created_at timestamptz not null default now()
);
create table if not exists entretiens (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references dossiers(id) on delete cascade,
  participant_id uuid not null references participants(id) on delete cascade,
  type text not null,
  rang int not null default 1,
  date date,
  heure text,
  salle text,
  intervenant_id uuid references users(id) on delete set null,
  statut text not null default 'a_faire',
  fiche text,
  fiche_statut text not null default 'vide',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references users(id) on delete set null
);
create index if not exists entretiens_date_idx on entretiens(date);
alter table users add column if not exists kdf_salt text;
alter table users add column if not exists wrapped_key text;
alter table users alter column email drop not null;
alter table dossiers add column if not exists archived_at timestamptz;
alter table dossiers add column if not exists archived_by text;
alter table users alter column pass_hash drop not null;
-- Registre des élèves : un même élève peut apparaître dans plusieurs dossiers (identité chiffrée).
create table if not exists eleves (
  id uuid primary key default gen_random_uuid(),
  data text not null,
  created_at timestamptz not null default now()
);
alter table participants add column if not exists eleve_id uuid references eleves(id) on delete set null;
create index if not exists participants_eleve_idx on participants(eleve_id);
do $$
declare r record; nid uuid;
begin
  for r in select id, data from participants where eleve_id is null loop
    insert into eleves (data) values (r.data) returning id into nid;
    update participants set eleve_id = nid where id = r.id;
  end loop;
end $$;
create table if not exists audit (
  id bigserial primary key,
  at timestamptz not null default now(),
  user_id uuid,
  user_nom text,
  action text not null,
  objet text,
  ip text
);
`;

export function ensureSchema(): Promise<void> {
  if (!g.__phSchema) {
    g.__phSchema = pool()
      .query(SCHEMA)
      .then(() => undefined)
      .catch((e) => {
        g.__phSchema = undefined;
        throw e;
      });
  }
  return g.__phSchema;
}

export async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  await ensureSchema();
  try {
    const r = await pool().query(text, params);
    return r.rows as T[];
  } catch (e) {
    // Tables supprimées pendant que l'application tournait (remise à zéro de la base) : on les recrée et on réessaie.
    if ((e as { code?: string }).code !== "42P01") throw e;
    g.__phSchema = undefined;
    await ensureSchema();
    const r = await pool().query(text, params);
    return r.rows as T[];
  }
}

export async function q1<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T | undefined> {
  const rows = await q<T>(text, params);
  return rows[0];
}
