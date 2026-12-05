import type { NextRequest } from "next/server";
import { q1 } from "@/lib/server/db";
import { EXT_USER, extHandler } from "@/lib/server/ext";
import { HttpError, audit, cipher, createDossier, resolveEleve, uuid } from "@/lib/server/ops";

export const dynamic = "force-dynamic";

/**
 * Création d'un dossier pHARe par perdirNote, avec son élève cible.
 * Le paramétrage (référent, entretiens, dates) se fait ensuite dans l'application de suivi.
 */
export const POST = extHandler("creation_dossier_perdirnote", async ({ req, ip }) => {
  let b: Record<string, unknown>;
  try {
    b = (await (req as NextRequest).json()) as Record<string, unknown>;
  } catch {
    throw new HttpError(400, "Requête invalide.");
  }
  if (!b.eleve_id && !b.eleve) throw new HttpError(400, "Indiquez eleve_id (élève connu) ou eleve (nouvel élève, chiffré).");
  if (b.eleve_id) {
    const ouvert = await q1<{ id: string; annee: string; numero: number }>(
      `select d.id, d.annee, d.numero from participants p join dossiers d on d.id = p.dossier_id
        where p.eleve_id = $1 and p.role = 'cible' and d.statut = 'en_cours' limit 1`,
      [uuid(b.eleve_id)],
    );
    if (ouvert)
      throw new HttpError(409, `Un dossier est déjà en cours pour cet élève comme cible (${ouvert.annee} n°${ouvert.numero}, id ${ouvert.id}).`);
  }
  const eleveId = await resolveEleve(b.eleve_id, b.eleve);
  const cible = b.cible !== undefined ? cipher(b.cible) : (await q1<{ data: string }>(`select data from eleves where id = $1`, [eleveId]))!.data;
  const d = await createDossier({ data: cipher(b.dossier), cible, eleveId, referentId: null, createdBy: null });
  await audit(null, EXT_USER, "creation_dossier", `${d.annee} n°${d.numero}`, ip);
  return { ...d, eleve_id: eleveId, url: `${req.nextUrl.origin}/dossiers/${d.id}` };
});
