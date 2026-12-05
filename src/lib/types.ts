export type Role = "gestionnaire" | "personnel";

export type UserPublic = {
  id: string;
  nom: string;
  role: Role;
  actif: boolean;
  totp_enabled: boolean;
};

export type DossierStatut = "en_cours" | "regle" | "non_regle" | "hors_phare";
export const DOSSIER_STATUTS: { value: DossierStatut; label: string }[] = [
  { value: "en_cours", label: "En cours" },
  { value: "regle", label: "Clôturé : situation réglée" },
  { value: "non_regle", label: "Clôturé : non réglée (relais direction)" },
  { value: "hors_phare", label: "Classé hors pHARe" },
];

export type ParticipantRole = "cible" | "intimidateur" | "temoin" | "soutien";
export const PARTICIPANT_ROLES: { value: ParticipantRole; label: string }[] = [
  { value: "cible", label: "Élève cible" },
  { value: "intimidateur", label: "Intimidateur présumé" },
  { value: "temoin", label: "Témoin" },
  { value: "soutien", label: "Élève soutien" },
];

export type EntretienType = "cible" | "intimidateur" | "parents" | "bilan";
export const ENTRETIEN_TYPES: { value: EntretienType; label: string }[] = [
  { value: "cible", label: "Entretien cible" },
  { value: "intimidateur", label: "Entretien intimidateur" },
  { value: "parents", label: "Entretien parents" },
  { value: "bilan", label: "Bilan cible" },
];

export type EntretienStatut = "a_faire" | "fait" | "a_reporter" | "annule";
export const ENTRETIEN_STATUTS: { value: EntretienStatut; label: string }[] = [
  { value: "a_faire", label: "À effectuer" },
  { value: "fait", label: "Effectué" },
  { value: "a_reporter", label: "À reporter" },
  { value: "annule", label: "Annulé" },
];

export type DossierRow = {
  id: string;
  numero: number;
  annee: string;
  statut: DossierStatut;
  data: string;
  opened_at: string;
  closed_at: string | null;
  destroy_at: string | null;
  gel: boolean;
  /** Date d'impression de l'archive papier (dossier clôturé). */
  archived_at: string | null;
  archived_by: string | null;
  created_at: string;
  updated_at: string;
};

export type ParticipantRow = {
  id: string;
  dossier_id: string;
  role: ParticipantRole;
  referent_id: string | null;
  data: string;
  eleve_id: string | null;
  created_at: string;
};

export type EleveRow = { id: string; data: string; created_at: string };

export type EntretienRow = {
  id: string;
  dossier_id: string;
  participant_id: string;
  type: EntretienType;
  rang: number;
  date: string | null;
  heure: string | null;
  salle: string | null;
  intervenant_id: string | null;
  statut: EntretienStatut;
  fiche: string | null;
  fiche_statut: "vide" | "brouillon" | "validee";
  updated_at: string;
};

export type Settings = {
  etablissement: string;
  classes: string[];
  salles: string[];
  retention_years: number;
  mfa_required: boolean;
};

export type Me = {
  needsSetup: boolean;
  mfaRequired: boolean;
  /** Comptes proposés à la connexion (uniquement quand personne n'est connecté). */
  comptes?: { id: string; nom: string; role: Role }[];
  user: null | {
    id: string;
    nom: string;
    role: Role;
    must_change: boolean;
    totp_enabled: boolean;
    mfa_ok: boolean;
  };
};

export type Bootstrap = {
  users: UserPublic[];
  settings: Settings;
  dossiers: DossierRow[];
  participants: ParticipantRow[];
  entretiens: EntretienRow[];
  eleves: EleveRow[];
};

// Données chiffrées (déchiffrées côté navigateur uniquement)
export type DossierData = { origine?: string; notes?: string; motif?: string };
export type ParticipantData = { nom: string; prenom: string; classe: string };
/** Identité d'un élève (registre) : INE facultatif, utile pour le lien avec perdirNote. */
export type EleveData = { nom: string; prenom: string; classe: string; ine?: string };
export type FicheData = Record<string, unknown>;
