import { q, q1 } from "./db";

// Opérations partagées entre l'application (RPC) et l'accès distant perdirNote.

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const cipher = (v: unknown): string => {
  if (typeof v !== "string" || !v.startsWith("v1:") || v.length > 400_000) throw new HttpError(400, "Donnée chiffrée invalide.");
  return v;
};
export const uuid = (v: unknown): string => {
  if (typeof v !== "string" || !/^[0-9a-f-]{36}$/i.test(v)) throw new HttpError(400, "Identifiant invalide.");
  return v;
};

export function anneeScolaire(d = new Date()): string {
  const y = d.getFullYear();
  return d.getMonth() >= 7 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}

export async function audit(userId: string | null, userNom: string | null, action: string, objet: string | null, ip: string) {
  await q(`insert into audit (user_id, user_nom, action, objet, ip) values ($1, $2, $3, $4, $5)`, [userId, userNom, action, objet, ip]);
}

/**
 * Élève existant (eleve_id) ou nouvel élève (identité chiffrée).
 * Si `eleveData` est fourni avec un élève existant, son identité est mise à jour.
 */
export async function resolveEleve(eleveId: unknown, eleveData: unknown): Promise<string> {
  if (eleveId) {
    const id = uuid(eleveId);
    const r = await q1(`select 1 from eleves where id = $1`, [id]);
    if (!r) throw new HttpError(404, "Élève introuvable.");
    if (eleveData) await q(`update eleves set data = $2 where id = $1`, [id, cipher(eleveData)]);
    return id;
  }
  const r = await q1<{ id: string }>(`insert into eleves (data) values ($1) returning id`, [cipher(eleveData)]);
  return r!.id;
}

/** Règle pHARe : un élève qui a déjà suivi le protocole comme intimidateur ne peut pas en suivre un second à ce titre. */
export async function checkIntimidateur(eleveId: string | null, role: string, exceptParticipant: string | null = null) {
  if (role !== "intimidateur" || !eleveId) return;
  const r = await q1<{ annee: string; numero: number }>(
    `select d.annee, d.numero from participants p join dossiers d on d.id = p.dossier_id
      where p.eleve_id = $1 and p.role = 'intimidateur' and ($2::uuid is null or p.id <> $2::uuid) limit 1`,
    [eleveId, exceptParticipant],
  );
  if (r)
    throw new HttpError(
      409,
      `Cet élève a déjà suivi un protocole pHARe comme intimidateur (dossier ${r.annee} n°${r.numero}) : il ne peut pas en suivre un second à ce titre.`,
    );
}

/** Supprime les élèves qui ne figurent plus dans aucun dossier (minimisation des données). */
export async function cleanupEleves() {
  await q(`delete from eleves e where not exists (select 1 from participants p where p.eleve_id = e.id)`);
}

/** Crée un dossier et son élève cible. */
export async function createDossier(opts: {
  data: string;
  cible: string;
  eleveId: string;
  referentId: string | null;
  createdBy: string | null;
}): Promise<{ id: string; numero: number; annee: string; participant_id: string }> {
  const annee = anneeScolaire();
  const d = await q1<{ id: string; numero: number }>(
    `insert into dossiers (numero, annee, data, created_by)
     values ((select coalesce(max(numero), 0) + 1 from dossiers where annee = $1), $1, $2, $3)
     returning id, numero`,
    [annee, opts.data, opts.createdBy],
  );
  const p = await q1<{ id: string }>(
    `insert into participants (dossier_id, role, referent_id, data, eleve_id) values ($1, 'cible', $2, $3, $4) returning id`,
    [d!.id, opts.referentId, opts.cible, opts.eleveId],
  );
  return { id: d!.id, numero: d!.numero, annee, participant_id: p!.id };
}
