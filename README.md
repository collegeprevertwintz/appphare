# Suivi pHARe

Application web de suivi des situations pHARe (méthode de la préoccupation partagée) : dossiers, agenda des entretiens,
saisie des fiches d’entretien (cible, intimidateur, parents, bilan), impression à l’identique des fiches papier,
conservation limitée à 6 ans après clôture.

## Sécurité

- **Chiffrement de bout en bout** : noms des élèves, classes, notes et contenu des fiches sont chiffrés dans le navigateur
  (AES-GCM 256, clé d’équipe aléatoire). Le serveur et la base ne stockent que des données chiffrées. Seuls restent
  en clair : dates, heures, salles, statuts, noms des personnels et journal d’audit.
- **Deux mots de passe**, choisis à l’installation :
  - celui du compte **Gestionnaire pHARe** ;
  - un **mot de passe commun** à tous les personnels, qui choisissent leur nom dans une liste à la connexion.

  La clé d’équipe est conservée deux fois sur le serveur, chiffrée par chacun de ces mots de passe
  (PBKDF2-SHA256, 600 000 itérations). Les mots de passe ne quittent jamais le navigateur : le serveur ne reçoit qu’une
  empreinte, elle-même hachée (scrypt). Le gestionnaire peut changer les deux mots de passe (Gestion → Mots de passe)
  sans perte de données. **Si les deux mots de passe sont perdus, les données sont illisibles** : les noter sur papier
  et les ranger au coffre de l’établissement.
- **Connexion** : double authentification (application TOTP) facultative, désactivée par défaut ; le gestionnaire peut
  l’exiger pour tous dans Gestion → Paramètres. Blocage d’un compte 15 minutes après 5 échecs, et de toute connexion
  après 20 échecs en 15 minutes. Session de 12 h, expirée après 60 min d’inactivité ; données verrouillées
  dans le navigateur après 30 min d’inactivité.
- **Journal d’audit** : connexions, consultations, validations de fiches, impressions, changements de comptes, purges.
- **Conservation** : à la clôture, date de destruction = clôture + 6 ans (paramétrable). Purge automatique chaque nuit
  (Vercel Cron, `/api/cron/purge`). Un dossier peut être gelé par le gestionnaire.

## Rôles

- **Personnel pHARe** : agenda, dossiers, planification, saisie et impression des fiches.
- **Gestionnaire pHARe** (compte unique) : en plus, liste des personnels, mots de passe, paramètres (classes, salles, établissement, durée de conservation,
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
5. Ouvrir l’adresse du site : l’écran « Première installation » demande le mot de passe gestionnaire et le
   mot de passe commun des personnels.
   Les tables sont créées automatiquement au premier accès.

## Connexion avec perdirNote

Gestion → **Accès perdirNote** crée une clé de connexion (jeton + clé de déchiffrement) qui permet à perdirNote de lire
toutes les données et de créer un dossier. Accès révocable, journalisé. Fiche technique : [`docs/perdirnote/`](docs/perdirnote/README.md).

## Élèves

Un élève peut figurer dans plusieurs dossiers (cible, intimidateur, témoin, soutien) : à la saisie, les élèves déjà connus
sont proposés. La page **Élèves** montre les fréquences. Un élève qui a été intimidateur ne peut pas l’être dans un second protocole.

## Remettre la base à zéro

Vercel → **Storage** → la base Neon → **Open in Neon** → **SQL Editor**, puis exécuter :

```sql
drop table if exists audit, entretiens, participants, dossiers, sessions, settings, users cascade;
```

Les tables sont recréées automatiquement et l’écran « Première installation » réapparaît. **Toutes les données sont
définitivement effacées.**

## Développement local

```bash
npm install
echo "DATABASE_URL=postgres://user@localhost:5432/phare" > .env.local
npm run dev
```

## Limites de cette préversion

- Mot de passe commun : au départ d’un personnel, le retirer de la liste **et** changer le mot de passe commun.
- La liste des noms des personnels est visible sur l’écran de connexion.
- Impression en HTML/PDF reproduisant les fiches ; la génération directe à partir des .docx d’origine est prévue ensuite.
- Pas encore d’import du tableau Excel ni du calendrier collaboratif, ni d’export de sauvegarde chiffré.
