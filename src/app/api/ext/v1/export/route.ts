import { q, q1 } from "@/lib/server/db";
import { extHandler } from "@/lib/server/ext";

export const dynamic = "force-dynamic";

/** Export complet, chiffré : perdirNote déchiffre avec sa clé secrète. */
export const GET = extHandler("export_perdirnote", async ({ req, access }) => {
  const [etab, users, eleves, dossiers, participants, entretiens] = await Promise.all([
    q1<{ value: string }>(`select value from settings where key = 'etablissement'`),
    q(`select id, nom, role, actif from users order by nom`),
    q(`select id, data, created_at from eleves order by created_at`),
    q(`select id, numero, annee, statut, data, opened_at, closed_at, destroy_at, archived_at, gel, created_at, updated_at from dossiers order by annee, numero`),
    q(`select id, dossier_id, eleve_id, role, referent_id, data, created_at from participants order by created_at`),
    q(`select id, dossier_id, participant_id, type, rang, date, heure, salle, intervenant_id, statut, fiche, fiche_statut, updated_at from entretiens order by date nulls last, heure`),
  ]);
  return {
    version: 1,
    genere_le: new Date().toISOString(),
    etablissement: etab?.value ?? null,
    base_url: req.nextUrl.origin,
    wrapped_key: access.wrapped_key,
    users,
    eleves,
    dossiers,
    participants,
    entretiens,
  };
});
