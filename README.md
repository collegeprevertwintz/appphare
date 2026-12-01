# Suivi pHARe

Application web de suivi des situations pHARe (méthode de la préoccupation partagée) : dossiers, agenda des entretiens,
saisie des fiches d’entretien (cible, intimidateur, parents, bilan), impression à l’identique des fiches papier,
conservation limitée à 6 ans après clôture.

## Sécurité

- **Chiffrement de bout en bout** : noms des élèves, classes, notes et contenu des fiches sont chiffrés dans le navigateur
  (AES-GCM 256, clé dérivée de la *phrase secrète d’équipe* par PBKDF2-SHA256, 600 000 itérations).
  Le serveur et la base ne stockent que des données chiffrées. Seuls restent en clair : dates, heures, salles, statuts,
  comptes des personnels et journal d’audit.
- **Phrase secrète d’équipe** : définie à l’installation, jamais envoyée au serveur. **Si elle est perdue, les données
  sont illisibles.** L’écrire sur papier et la ranger au coffre de l’établissement.
- **Comptes** : mot de passe (scrypt). Double authentification (application TOTP) facultative : désactivée par défaut,
  le gestionnaire peut l’exiger pour tous dans Gestion → Paramètres.
  Blocage 15 minutes après 5 échecs. Session de 12 h, expirée après 60 min d’inactivité ; données verrouillées
  dans le navigateur après 30 min d’inactivité.
- **Journal d’audit** : connexions, consultations, validations de fiches, impressions, changements de comptes, purges.
- **Conservation** : à la clôture, date de destruction = clôture + 6 ans (paramétrable). Purge automatique chaque nuit
  (Vercel Cron, `/api/cron/purge`). Un dossier peut être gelé par le gestionnaire.

## Rôles

- **Personnel pHARe** : agenda, dossiers, planification, saisie et impression des fiches.
- **Gestionnaire** : en plus, comptes des personnels, paramètres (classes, salles, établissement, durée de conservation,
  double authentification),
  journal d’audit, conservation et purge, suppression de dossiers.

## Mise en ligne sur Vercel

1. Sur [vercel.com](https://vercel.com) : **Add New → Project**, importer le dépôt GitHub `collegeprevertwintz/appphare`.
   Laisser les réglages par défaut (Next.js détecté) et déployer.
2. Dans le projet Vercel : **Storage → Create Database → Neon (Postgres)**, région **Frankfurt (eu-central-1)**,
   plan gratuit, puis **Connect** au projet. Vercel ajoute automatiquement la variable `DATABASE_URL`.
3. Facultatif mais recommandé : **Settings → Environment Variables**, ajouter `CRON_SECRET` (une longue valeur aléatoire)
   pour protéger l’adresse de purge.
4. **Deployments → Redeploy** pour prendre en compte la base.
5. Ouvrir l’adresse du site : l’écran « Première installation » crée le compte gestionnaire et la phrase secrète.
   Les tables sont créées automatiquement au premier accès.

## Développement local

```bash
npm install
echo "DATABASE_URL=postgres://user@localhost:5432/phare" > .env.local
npm run dev
```

## Limites de cette préversion

- Une seule phrase secrète pour toute l’équipe : retirer l’accès d’un personnel = désactiver son compte
  (et, par prudence, changer de phrase plus tard, fonction à venir).
- Impression en HTML/PDF reproduisant les fiches ; la génération directe à partir des .docx d’origine est prévue ensuite.
- Pas encore d’import du tableau Excel ni du calendrier collaboratif, ni d’export de sauvegarde chiffré.
