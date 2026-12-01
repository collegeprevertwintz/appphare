import type { EntretienType } from "./types";

// Définition des fiches : mêmes questions, même ordre, mêmes libellés que les fiches .docx.

export type Option = { value: string; label: string; detail?: string };

export type Field =
  | { kind: "textarea"; id: string; label: string; lines?: number }
  | { kind: "text"; id: string; label: string }
  | { kind: "number"; id: string; label: string }
  | { kind: "date"; id: string; label: string }
  | { kind: "ouinon"; id: string; label: string; ifOui?: Field }
  | { kind: "echelle"; id: string; label: string; options: Option[] }
  | { kind: "cases"; id: string; label: string; options: Option[]; autre?: string };

const n = (from: number, to: number): Option[] =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ value: String(from + i), label: String(from + i) }));

export const INQUIETUDE: Option[] = [
  { value: "1", label: "1", detail: "Peu d’inquiétude, mais à suivre." },
  { value: "2", label: "2", detail: "Inquiétude réelle quoique modérée. Vigilance." },
  { value: "3", label: "3", detail: "Inquiétude importante : prévoir le 2ème entretien rapidement." },
  { value: "4", label: "4", detail: "Inquiétude forte, prévoir un suivi très fréquent." },
  { value: "5", label: "5", detail: "Inquiétude extrême, mesures de protection à déterminer." },
];

export const ALLIANCE: Option[] = [
  { value: "1", label: "1", detail: "Mauvaise alliance : l’élève ne parle presque pas, ou reste flou et fuyant." },
  { value: "2", label: "2", detail: "Alliance médiocre : l’élève évite parfois de répondre et souhaite écourter." },
  { value: "3", label: "3", detail: "Alliance assez bonne, mais on sent des résistances, une inquiétude de l’élève." },
  { value: "4", label: "4", detail: "Bonne alliance, quoique l’élève soit un peu réservé." },
  { value: "5", label: "5", detail: "Très bonne alliance, l’élève parle très librement et se sent manifestement en confiance." },
];

export const INQUIETUDE_BILAN: Option[] = [
  { value: "1", label: "1", detail: "Tout va bien. Il suffira de prendre des nouvelles de temps en temps." },
  { value: "2", label: "2", detail: "Une certaine inquiétude demeure concernant cet élève. Vigilance et suivi nécessaire." },
  { value: "3", label: "3", detail: "Inquiétude importante : le travail avec les intimidateurs est à reprendre." },
  { value: "4", label: "4", detail: "Inquiétude forte, d’autres solutions sont à envisager." },
  { value: "5", label: "5", detail: "Inquiétude extrême, mesures de protection à déterminer." },
];

export const STRESS5 = n(1, 5);
export const STRESS10 = n(1, 10);
export const EVOLUTION: Option[] = [
  { value: "-2", label: "-2" },
  { value: "-1", label: "-1" },
  { value: "0", label: "0" },
  { value: "1", label: "1" },
  { value: "2", label: "2" },
];
export const EVOLUTION_BILAN: Option[] = EVOLUTION.map((o) => ({ ...o, label: o.label.replace("-", "- ") }));

export const ALERTE: Option[] = [
  { value: "eleve", label: "L’élève cible" },
  { value: "parents", label: "Ses parents" },
  { value: "enseignant", label: "Un enseignant" },
  { value: "camarades", label: "Ses camarades" },
];

const duree: Field = { kind: "number", id: "duree", label: "Durée de l’entretien (en minutes)" };
const suggestions: Field = {
  kind: "ouinon",
  id: "suggestions",
  label: "L’élève a-t-il fait des suggestions pour améliorer la situation de la cible ?",
  ifOui: { kind: "textarea", id: "suggestions_texte", label: "Si oui, quelles sont ces suggestions ?", lines: 4 },
};
const EVOL_LABEL =
  "(-2 = évolution très négative, -1 = évolution négative, 0 = aucun changement, 1 = amélioration, 2 = nette amélioration)";

export function ficheFields(type: EntretienType, rang: number): Field[] {
  switch (type) {
    case "cible":
      return [
        { kind: "textarea", id: "faits", label: "Les faits relatés par l’élève, ses inquiétudes, ses demandes :", lines: 9 },
        {
          kind: "cases",
          id: "alerte",
          label: "Comment la situation a-t-elle été portée à la connaissance de l’établissement ? Qui a alerté l’équipe ?",
          options: ALERTE,
          autre: "alerte_autre",
        },
        { kind: "textarea", id: "intimidateurs", label: "Combien d’intimidateurs présumés a-t-il mentionné et lesquels ?", lines: 2 },
        { kind: "ouinon", id: "famille_contactee", label: "La famille a-t-elle été contactée ?" },
        {
          kind: "ouinon",
          id: "entretien_famille",
          label: "Un entretien avec la famille a-t-il été mené ou prévu ?",
          ifOui: { kind: "date", id: "entretien_famille_date", label: "Oui, date" },
        },
        duree,
        { kind: "date", id: "prochain", label: "Date du prochain entretien" },
        { kind: "echelle", id: "inquietude", label: "Évaluation du degré d’inquiétude du référent concernant l’élève :", options: INQUIETUDE },
        { kind: "echelle", id: "alliance", label: "Qualité de l’alliance à la fin de l’entretien :", options: ALLIANCE },
        { kind: "textarea", id: "mesures", label: "Mesures prises par la cellule « Bien-être au collège » :", lines: 3 },
      ];
    case "parents":
      return [
        { kind: "textarea", id: "faits", label: "Les faits relatés par les parents, leurs inquiétudes, leurs demandes :", lines: 4 },
        duree,
        { kind: "date", id: "prochain", label: "Date du prochain entretien" },
        {
          kind: "echelle",
          id: "inquietude",
          label: "Évaluation du degré d’inquiétude du référent concernant l’élève suite à l’entretien avec les parents :",
          options: INQUIETUDE,
        },
        { kind: "echelle", id: "alliance", label: "Qualité de l’alliance avec les parents à la fin de l'entretien :", options: ALLIANCE },
        { kind: "textarea", id: "mesures", label: "Mesures prises par la cellule « Bien-être au collège » :", lines: 4 },
      ];
    case "intimidateur":
      return rang <= 1
        ? [
            duree,
            { kind: "echelle", id: "stress_debut", label: "Évaluation de l’état de stress de l’élève en début d’entretien (1 = faible, 5 = fort) :", options: STRESS5 },
            { kind: "ouinon", id: "reconnait", label: "L’élève a-t-il reconnu que la cible n’allait pas bien ?" },
            { kind: "echelle", id: "preoccupation", label: "Évaluation du degré de préoccupation de l’élève pour la cible (1 = faible, 5 = forte) :", options: STRESS5 },
            suggestions,
            { kind: "textarea", id: "autres", label: "Autres informations :", lines: 6 },
            { kind: "echelle", id: "stress_fin", label: "Évaluation de l’état de stress de l’élève à la fin de l’entretien (1 = faible, 5 = fort) :", options: STRESS5 },
          ]
        : [
            duree,
            { kind: "echelle", id: "stress_debut", label: "Évaluation de l’état de stress de l’élève en début d’entretien (1 = faible, 5 = fort) :", options: STRESS5 },
            { kind: "echelle", id: "attitude", label: `Évaluation de l’attitude de l’élève vis-vis de l’élève cible ${EVOL_LABEL} :`, options: EVOLUTION },
            suggestions,
            { kind: "textarea", id: "autres", label: "Autres informations :", lines: 2 },
            { kind: "echelle", id: "stress_fin", label: "Évaluation de l’état de stress de l’élève à la fin de l’entretien (1 = faible, 5 = fort) :", options: STRESS5 },
          ];
    case "bilan":
      return rang <= 1
        ? [
            duree,
            { kind: "textarea", id: "faits", label: "Les faits relatés par l’élève, ses inquiétudes, ses demandes :", lines: 9 },
            {
              kind: "echelle",
              id: "stress",
              label: "Evaluation par l’élève de son degré de stress lorsqu’il entre au collège (lui faire entourer lui-même le numéro sur l’échelle présentée) :",
              options: STRESS10,
            },
            { kind: "echelle", id: "inquietude", label: "Évaluation du degré d’inquiétude de l’intervenant concernant l’élève :", options: INQUIETUDE_BILAN },
            { kind: "echelle", id: "alliance", label: "Qualité de l’alliance à la fin de l’entretien :", options: ALLIANCE },
            { kind: "textarea", id: "synthese", label: "Propositions, synthèse de l’entretien :", lines: 4 },
          ]
        : [
            duree,
            { kind: "echelle", id: "evolution", label: `Évaluation de la situation selon l’élève : ${EVOL_LABEL} :`, options: EVOLUTION_BILAN },
            { kind: "echelle", id: "inquietude", label: "Évaluation du degré d’inquiétude de l’intervenant concernant l’élève :", options: INQUIETUDE_BILAN },
            { kind: "textarea", id: "synthese", label: "Propositions, synthèse de l’entretien :", lines: 3 },
          ];
  }
}

export const FICHE_TITRES: Record<EntretienType, string[]> = {
  cible: ["Fiche d’entretien avec un élève cible"],
  intimidateur: ["Fiche d’entretien avec un intimidateur présumé"],
  parents: ["Fiche d’entretien avec les parents d’un élève cible"],
  bilan: ["Fiche d’entretien avec un élève cible", "Entretien de bilan suite aux interventions avec les intimidateurs présumés"],
};

export function typeLabel(type: EntretienType, rang: number): string {
  const r = rang === 1 ? "1er" : `${rang}e`;
  switch (type) {
    case "cible":
      return `Entretien cible (${r})`;
    case "intimidateur":
      return `Entretien intimidateur (${r})`;
    case "parents":
      return `Entretien parents (${r})`;
    case "bilan":
      return `Bilan (${r})`;
  }
}
