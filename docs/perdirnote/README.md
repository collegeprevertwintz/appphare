# Connexion perdirNote ↔ Suivi pHARe — fiche technique

Document à donner au projet perdirNote pour coder la connexion avec l’application de suivi pHARe
(dépôt `collegeprevertwintz/appphare`). Le code d’exemple `client-exemple.mjs`, à côté de ce fichier, est testé
contre l’application et peut être repris tel quel.

## Ce que fait la connexion

- **Lecture** : perdirNote récupère tout : personnels, élèves, dossiers, participants, entretiens et contenu des fiches.
- **Écriture** : perdirNote peut seulement **créer un dossier** (lancer un protocole pour un élève).
  Le reste (référent, entretiens, dates, salles, saisie des fiches, clôture) se fait **dans le suivi pHARe**.
  Pour cela, perdirNote affiche un lien vers le dossier (`url` renvoyée à la création, ou `base_url + "/dossiers/" + id`).
- Le suivi pHARe reste **autonome** : il ne dépend jamais de perdirNote et ne reçoit aucune liste d’élèves de sa part.

## Paramétrage côté perdirNote (une fois par établissement)

Le gestionnaire du suivi pHARe ouvre **Gestion → Accès perdirNote → Créer l’accès perdirNote**. Il obtient :

| Valeur | Exemple | Où la ranger dans perdirNote |
|---|---|---|
| Adresse du suivi pHARe | `https://phare-college-x.vercel.app` | paramètres de l’établissement, modifiable |
| Clé de connexion | `jeton.cléSecrète` (2 × 43 caractères base64url, séparés par un point) | paramètres de l’établissement, **chiffrée au repos**, jamais renvoyée au navigateur |

L’adresse change à chaque établissement : la stocker avec la base de l’établissement dans perdirNote.
La clé ne s’affiche qu’une fois ; « Renouveler » invalide l’ancienne, « Couper l’accès » coupe tout.
Tous les appels doivent partir du **serveur** de perdirNote (jamais du navigateur).

## Authentification

En-tête `Authorization: Bearer <jeton>` (la partie avant le point). La clé secrète (après le point) n’est **jamais** envoyée :
elle sert seulement à déchiffrer. Réponses d’erreur : JSON `{ "error": "message en français" }`, codes 400, 401, 404, 409, 500.
Chaque appel est noté dans le journal d’audit du suivi pHARe (« perdirNote (accès distant) »).

## Chiffrement

Toutes les données nominatives et le contenu des fiches sont des chaînes `v1:<iv>:<données>` :
AES-256-GCM, `iv` de 12 octets en base64, `données` = texte chiffré suivi du tag de 16 octets, en base64.
Le texte clair est du JSON.

1. `wrapped_key` (dans l’export) se déchiffre avec la **clé secrète** (32 octets, base64url) ; on obtient une chaîne
   base64 : ce sont les 32 octets de la **clé d’équipe**.
2. La clé d’équipe déchiffre tous les autres champs chiffrés, et sert à chiffrer ce qu’on envoie.

Voir `dechiffrer()` et `chiffrer()` dans `client-exemple.mjs` (Node, module `crypto` standard).

## GET `/api/ext/v1/export`

Renvoie tout l’établissement (quelques centaines de lignes au plus : pas de pagination).

```jsonc
{
  "version": 1,
  "genere_le": "2026-12-05T11:00:00.000Z",
  "etablissement": "COLLEGE JACQUES PREVERT - WINTZENHEIM",
  "base_url": "https://…",
  "wrapped_key": "v1:…",
  "users":        [{ "id": "uuid", "nom": "Mme Martin (CPE)", "role": "personnel|gestionnaire", "actif": true }],
  "eleves":       [{ "id": "uuid", "data": "v1:…", "created_at": "…" }],
  "dossiers":     [{ "id", "numero", "annee": "2026-2027", "statut", "data": "v1:…", "opened_at": "AAAA-MM-JJ",
                     "closed_at", "destroy_at", "archived_at", "gel", "created_at", "updated_at" }],
  "participants": [{ "id", "dossier_id", "eleve_id", "role", "referent_id", "data": "v1:…", "created_at" }],
  "entretiens":   [{ "id", "dossier_id", "participant_id", "type", "rang", "date": "AAAA-MM-JJ|null", "heure": "HH:MM|null",
                     "salle", "intervenant_id", "statut", "fiche": "v1:…|null", "fiche_statut", "updated_at" }]
}
```

### Contenu déchiffré

| Champ | JSON clair |
|---|---|
| `eleves[].data` | `{ "nom", "prenom", "classe", "ine"? }` — identité de l’élève dans le registre (INE facultatif, saisi à la main) |
| `participants[].data` | `{ "nom", "prenom", "classe" }` — l’élève tel qu’il était dans ce dossier (classe de l’époque) |
| `dossiers[].data` | `{ "origine"?, "notes"?, "motif"? }` |
| `entretiens[].fiche` | objet des réponses de la fiche (voir plus bas), `{}` si vide |

### Valeurs codées

- `dossiers[].statut` : `en_cours`, `regle` (clôturé, situation réglée), `non_regle` (clôturé, relais direction), `hors_phare` (classé hors pHARe).
  `closed_at` = **fin de traitement** ; `destroy_at` = fin de conservation (fin de traitement + 6 ans) ; `archived_at` = archive papier imprimée.
- `participants[].role` : `cible`, `intimidateur`, `temoin`, `soutien`.
- `entretiens[].type` : `cible`, `intimidateur`, `parents`, `bilan` ; `rang` = 1er, 2e, 3e entretien de ce type pour cet élève.
- `entretiens[].statut` : `a_faire`, `fait`, `a_reporter`, `annule` ; `fiche_statut` : `vide`, `brouillon`, `validee`.
- `referent_id`, `intervenant_id` : `users[].id` (ou `null` : entretien pas encore attribué).

### Élèves et dossiers

- Un **élève** (`eleves`) peut apparaître dans **plusieurs dossiers** (`participants.eleve_id`), avec des rôles différents
  (cible une fois, témoin une autre…). Règle pHARe appliquée par le suivi : un élève qui a été **intimidateur** dans un dossier
  ne peut plus l’être dans un autre.
- Fréquences : compter les `participants` par `eleve_id` et par `role`.

## POST `/api/ext/v1/dossiers`

Crée un dossier (année scolaire en cours, numéro suivant) avec son élève cible, sans référent ni entretien.

```jsonc
// Élève déjà connu du suivi pHARe (après correspondance) :
{ "eleve_id": "uuid", "dossier": "v1:…" }
// Nouvel élève :
{ "eleve": "v1:…", "cible": "v1:…", "dossier": "v1:…" }
```

- `eleve` : `{ nom, prenom, classe, ine }` chiffré ; avec `eleve_id`, il met aussi à jour l’identité de l’élève (facultatif).
- `cible` : `{ nom, prenom, classe }` chiffré (facultatif : sinon copie de l’identité de l’élève).
- `dossier` : `{ "origine": "perdirNote", "notes"?: "…" }` chiffré (**obligatoire**).
- Réponse : `{ id, numero, annee, participant_id, eleve_id, url }`.
- **409** si l’élève a déjà un dossier **en cours** comme cible (le message contient l’id du dossier).

## Interface à coder dans perdirNote

1. **Paramètres de l’établissement** : adresse du suivi pHARe + clé de connexion (stockée chiffrée), bouton « Tester »
   (appel à l’export, affiche le nombre de dossiers).
2. **Correspondance des personnes** (table propre à perdirNote, par établissement) :
   - `phare_user_id` ↔ prof/personnel perdirNote ;
   - `phare_eleve_id` ↔ élève perdirNote (INE SIECLE).
   Proposer automatiquement : élèves par INE quand `eleves[].data.ine` est renseigné, sinon par nom + prénom
   (sans accents, insensible à la casse) puis classe ; personnels par nom. L’utilisateur valide ou corrige.
   Un élève pHARe non relié reste affiché, avec un bouton « Relier ».
3. **Lecture** : sur la fiche d’un élève perdirNote, liste de ses dossiers pHARe (rôle, statut, dates, frise des entretiens,
   contenu des fiches) et lien vers le dossier dans le suivi pHARe. Sur la fiche d’un prof : entretiens qu’il mène / élèves dont il est référent.
4. **Lancer un protocole** : bouton sur la fiche élève → `POST /api/ext/v1/dossiers` (avec `eleve_id` si l’élève est relié,
   sinon `eleve` avec l’INE, puis enregistrer la correspondance avec l’`eleve_id` renvoyé) → ouvrir `url`.
5. **Cache** : l’export peut être mis en cache quelques minutes côté serveur ; ne jamais stocker les données déchiffrées
   plus longtemps que nécessaire (données de mineurs, harcèlement). Les dossiers disparaissent de l’export quand le suivi pHARe
   les détruit (fin de conservation) : perdirNote doit alors les oublier aussi.

## Référence des fiches (`entretiens[].fiche`)

Clés des réponses par type de fiche. `echelle` et `ouinon` sont des chaînes ; `cases` est un tableau de chaînes ;
`date` est `AAAA-MM-JJ` ; `number` est une chaîne de chiffres. Une clé absente = question sans réponse.
Pour `intimidateur` et `bilan`, chaque entretien (rang 1, 2, 3) est une ligne d’`entretiens` avec sa propre fiche.

### type `cible`, rang 1

- `faits` (textarea) : Les faits relatés par l’élève, ses inquiétudes, ses demandes :
- `alerte` (cases) : Comment la situation a-t-elle été portée à la connaissance de l’établissement ? Qui a alerté l’équipe ? — valeurs : "eleve", "parents", "enseignant", "camarades" (tableau de valeurs), texte libre dans `alerte_autre`
- `intimidateurs` (textarea) : Combien d’intimidateurs présumés a-t-il mentionné et lesquels ?
- `famille_contactee` (ouinon) : La famille a-t-elle été contactée ? — "oui" ou "non"
- `entretien_famille` (ouinon) : Un entretien avec la famille a-t-il été mené ou prévu ? — "oui" ou "non"
  - `entretien_famille_date` (date) : Oui, date
- `duree` (number) : Durée de l’entretien (en minutes)
- `prochain` (date) : Date du prochain entretien
- `inquietude` (echelle) : Évaluation du degré d’inquiétude du référent concernant l’élève : — valeurs : "1", "2", "3", "4", "5"
- `alliance` (echelle) : Qualité de l’alliance à la fin de l’entretien : — valeurs : "1", "2", "3", "4", "5"
- `mesures` (textarea) : Mesures prises par la cellule « Bien-être au collège » :

### type `cible`, rang 2 et suivants

- `faits` (textarea) : Les faits relatés par l’élève, ses inquiétudes, ses demandes :
- `alerte` (cases) : Comment la situation a-t-elle été portée à la connaissance de l’établissement ? Qui a alerté l’équipe ? — valeurs : "eleve", "parents", "enseignant", "camarades" (tableau de valeurs), texte libre dans `alerte_autre`
- `intimidateurs` (textarea) : Combien d’intimidateurs présumés a-t-il mentionné et lesquels ?
- `famille_contactee` (ouinon) : La famille a-t-elle été contactée ? — "oui" ou "non"
- `entretien_famille` (ouinon) : Un entretien avec la famille a-t-il été mené ou prévu ? — "oui" ou "non"
  - `entretien_famille_date` (date) : Oui, date
- `duree` (number) : Durée de l’entretien (en minutes)
- `prochain` (date) : Date du prochain entretien
- `inquietude` (echelle) : Évaluation du degré d’inquiétude du référent concernant l’élève : — valeurs : "1", "2", "3", "4", "5"
- `alliance` (echelle) : Qualité de l’alliance à la fin de l’entretien : — valeurs : "1", "2", "3", "4", "5"
- `mesures` (textarea) : Mesures prises par la cellule « Bien-être au collège » :

### type `parents`, rang 1

- `faits` (textarea) : Les faits relatés par les parents, leurs inquiétudes, leurs demandes :
- `duree` (number) : Durée de l’entretien (en minutes)
- `prochain` (date) : Date du prochain entretien
- `inquietude` (echelle) : Évaluation du degré d’inquiétude du référent concernant l’élève suite à l’entretien avec les parents : — valeurs : "1", "2", "3", "4", "5"
- `alliance` (echelle) : Qualité de l’alliance avec les parents à la fin de l'entretien : — valeurs : "1", "2", "3", "4", "5"
- `mesures` (textarea) : Mesures prises par la cellule « Bien-être au collège » :

### type `intimidateur`, rang 1

- `duree` (number) : Durée de l’entretien (en minutes)
- `stress_debut` (echelle) : Évaluation de l’état de stress de l’élève en début d’entretien (1 = faible, 5 = fort) : — valeurs : "1", "2", "3", "4", "5"
- `reconnait` (ouinon) : L’élève a-t-il reconnu que la cible n’allait pas bien ? — "oui" ou "non"
- `preoccupation` (echelle) : Évaluation du degré de préoccupation de l’élève pour la cible (1 = faible, 5 = forte) : — valeurs : "1", "2", "3", "4", "5"
- `suggestions` (ouinon) : L’élève a-t-il fait des suggestions pour améliorer la situation de la cible ? — "oui" ou "non"
  - `suggestions_texte` (textarea) : Si oui, quelles sont ces suggestions ?
- `autres` (textarea) : Autres informations :
- `stress_fin` (echelle) : Évaluation de l’état de stress de l’élève à la fin de l’entretien (1 = faible, 5 = fort) : — valeurs : "1", "2", "3", "4", "5"

### type `intimidateur`, rang 2 et suivants

- `duree` (number) : Durée de l’entretien (en minutes)
- `stress_debut` (echelle) : Évaluation de l’état de stress de l’élève en début d’entretien (1 = faible, 5 = fort) : — valeurs : "1", "2", "3", "4", "5"
- `attitude` (echelle) : Évaluation de l’attitude de l’élève vis-vis de l’élève cible (-2 = évolution très négative, -1 = évolution négative, 0 = aucun changement, 1 = amélioration, 2 = nette amélioration) : — valeurs : "-2", "-1", "0", "1", "2"
- `suggestions` (ouinon) : L’élève a-t-il fait des suggestions pour améliorer la situation de la cible ? — "oui" ou "non"
  - `suggestions_texte` (textarea) : Si oui, quelles sont ces suggestions ?
- `autres` (textarea) : Autres informations :
- `stress_fin` (echelle) : Évaluation de l’état de stress de l’élève à la fin de l’entretien (1 = faible, 5 = fort) : — valeurs : "1", "2", "3", "4", "5"

### type `bilan`, rang 1

- `duree` (number) : Durée de l’entretien (en minutes)
- `faits` (textarea) : Les faits relatés par l’élève, ses inquiétudes, ses demandes :
- `stress` (echelle) : Evaluation par l’élève de son degré de stress lorsqu’il entre au collège (lui faire entourer lui-même le numéro sur l’échelle présentée) : — valeurs : "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"
- `inquietude` (echelle) : Évaluation du degré d’inquiétude de l’intervenant concernant l’élève : — valeurs : "1", "2", "3", "4", "5"
- `alliance` (echelle) : Qualité de l’alliance à la fin de l’entretien : — valeurs : "1", "2", "3", "4", "5"
- `synthese` (textarea) : Propositions, synthèse de l’entretien :

### type `bilan`, rang 2 et suivants

- `duree` (number) : Durée de l’entretien (en minutes)
- `evolution` (echelle) : Évaluation de la situation selon l’élève : (-2 = évolution très négative, -1 = évolution négative, 0 = aucun changement, 1 = amélioration, 2 = nette amélioration) : — valeurs : "-2", "-1", "0", "1", "2"
- `inquietude` (echelle) : Évaluation du degré d’inquiétude de l’intervenant concernant l’élève : — valeurs : "1", "2", "3", "4", "5"
- `synthese` (textarea) : Propositions, synthèse de l’entretien :
