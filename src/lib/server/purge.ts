import { q } from "./db";
import { cleanupEleves } from "./ops";

/** Supprime définitivement les dossiers dont la date de destruction est passée (sauf dossiers gelés). */
export async function purgeExpired(by: string | null): Promise<number> {
  const rows = await q<{ annee: string; numero: number }>(
    `delete from dossiers where destroy_at is not null and destroy_at <= current_date and not gel returning annee, numero`,
  );
  for (const r of rows) {
    await q(`insert into audit (user_nom, action, objet, ip) values ($1, 'purge_conservation', $2, 'cron')`, [
      by ?? "purge automatique",
      `${r.annee} n°${r.numero}`,
    ]);
  }
  await cleanupEleves();
  // Nettoyage technique : sessions expirées et journal de plus d'un an.
  await q(`delete from sessions where expires_at < now()`);
  await q(`delete from audit where at < now() - interval '1 year'`);
  return rows.length;
}
