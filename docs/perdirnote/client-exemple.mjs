// Exemple de client perdirNote pour le suivi pHARe (Node 18+, aucune dépendance).
// Tester : node client-exemple.mjs https://adresse-du-suivi-phare "<clé de connexion>"
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/** La clé de connexion affichée dans Gestion → Accès perdirNote vaut « jeton.cléSecrète ». */
export function lireCleConnexion(cle) {
  const [jeton, secret] = cle.trim().split(".");
  if (!jeton || !secret) throw new Error("Clé de connexion invalide");
  return { jeton, secret: Buffer.from(secret, "base64url") };
}

/** Déchiffre une chaîne « v1:<iv base64>:<chiffré+tag base64> » (AES-256-GCM, tag de 16 octets à la fin). */
export function dechiffrer(cle, payload) {
  const [v, iv, ct] = payload.split(":");
  if (v !== "v1") throw new Error("Format chiffré inconnu");
  const buf = Buffer.from(ct, "base64");
  const d = createDecipheriv("aes-256-gcm", cle, Buffer.from(iv, "base64"));
  d.setAuthTag(buf.subarray(buf.length - 16));
  return Buffer.concat([d.update(buf.subarray(0, buf.length - 16)), d.final()]).toString("utf8");
}

/** Chiffre une valeur JSON au même format, pour l'envoyer au suivi pHARe. */
export function chiffrer(cle, valeur) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", cle, iv);
  const ct = Buffer.concat([c.update(JSON.stringify(valeur), "utf8"), c.final(), c.getAuthTag()]);
  return `v1:${iv.toString("base64")}:${ct.toString("base64")}`;
}

const json = (cle, p) => (p ? JSON.parse(dechiffrer(cle, p)) : null);

export class SuiviPhare {
  constructor(baseUrl, cleConnexion) {
    this.base = baseUrl.replace(/\/+$/, "");
    const { jeton, secret } = lireCleConnexion(cleConnexion);
    this.jeton = jeton;
    this.secret = secret;
    this.cleEquipe = null;
  }

  async appel(chemin, init = {}) {
    const r = await fetch(this.base + chemin, {
      ...init,
      headers: { Authorization: `Bearer ${this.jeton}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(body.error ?? `HTTP ${r.status}`), { status: r.status });
    return body;
  }

  /** Export complet, déchiffré. */
  async exporter() {
    const x = await this.appel("/api/ext/v1/export");
    // La clé d'équipe est chiffrée par la clé secrète ; une fois ouverte, elle déchiffre toutes les données.
    this.cleEquipe = Buffer.from(dechiffrer(this.secret, x.wrapped_key), "base64");
    const k = this.cleEquipe;
    return {
      etablissement: x.etablissement,
      base_url: x.base_url,
      users: x.users,
      eleves: x.eleves.map((e) => ({ ...e, data: json(k, e.data) })),
      dossiers: x.dossiers.map((d) => ({ ...d, data: json(k, d.data) ?? {} })),
      participants: x.participants.map((p) => ({ ...p, data: json(k, p.data) })),
      entretiens: x.entretiens.map((e) => ({ ...e, fiche: json(k, e.fiche) ?? {} })),
    };
  }

  /** Crée un dossier pHARe. `eleve` : { nom, prenom, classe, ine }. `eleveId` : élève déjà connu du suivi pHARe. */
  async creerDossier({ eleve, eleveId, origine }) {
    if (!this.cleEquipe) await this.exporter();
    const k = this.cleEquipe;
    return this.appel("/api/ext/v1/dossiers", {
      method: "POST",
      body: JSON.stringify({
        eleve_id: eleveId ?? undefined,
        eleve: eleve ? chiffrer(k, eleve) : undefined,
        cible: eleve ? chiffrer(k, { nom: eleve.nom, prenom: eleve.prenom, classe: eleve.classe }) : undefined,
        dossier: chiffrer(k, { origine: origine ?? "perdirNote" }),
      }),
    });
  }
}

// Utilisation en ligne de commande : affiche un résumé.
if (import.meta.url === `file://${process.argv[1]}`) {
  const [url, cle] = process.argv.slice(2);
  const s = new SuiviPhare(url, cle);
  const x = await s.exporter();
  console.log(`${x.etablissement} : ${x.dossiers.length} dossier(s), ${x.eleves.length} élève(s), ${x.entretiens.length} entretien(s)`);
}
