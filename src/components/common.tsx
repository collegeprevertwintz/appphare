"use client";

import Link from "next/link";
import { useMemo } from "react";
import { frDate, nomComplet, useData, userNom, type Dossier, type Entretien, type Participant } from "@/lib/client/store";
import { typeLabel } from "@/lib/fiches";
import { DOSSIER_STATUTS, ENTRETIEN_STATUTS, type DossierStatut, type EleveData, type EntretienStatut, type ParticipantRole } from "@/lib/types";

export const STATUT_STYLE: Record<EntretienStatut, string> = {
  a_faire: "bg-amber-50 text-amber-900 ring-amber-300",
  fait: "bg-emerald-50 text-emerald-900 ring-emerald-300",
  a_reporter: "bg-red-50 text-red-900 ring-red-300",
  annule: "bg-slate-100 text-slate-500 ring-slate-300 line-through",
};

export function StatutBadge({ statut }: { statut: EntretienStatut }) {
  const label = ENTRETIEN_STATUTS.find((s) => s.value === statut)?.label;
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${STATUT_STYLE[statut]}`}>{label}</span>;
}

const DOSSIER_STYLE: Record<DossierStatut, string> = {
  en_cours: "bg-indigo-50 text-indigo-900 ring-indigo-300",
  regle: "bg-emerald-50 text-emerald-900 ring-emerald-300",
  non_regle: "bg-orange-50 text-orange-900 ring-orange-300",
  hors_phare: "bg-slate-100 text-slate-600 ring-slate-300",
};

export function DossierBadge({ statut }: { statut: DossierStatut }) {
  const label = DOSSIER_STATUTS.find((s) => s.value === statut)?.label.split(" :")[0];
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${DOSSIER_STYLE[statut]}`}>{label}</span>;
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 sm:items-center" onMouseDown={onClose}>
      <div className="card w-full max-w-lg" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button className="rounded p-1 text-slate-500 hover:bg-slate-100" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function useIndex() {
  const data = useData();
  return useMemo(() => {
    const dossiers = new Map<string, Dossier>(data.dossiers.map((d) => [d.id, d]));
    const participants = new Map<string, Participant>(data.participants.map((p) => [p.id, p]));
    const cibleOf = new Map<string, Participant>();
    for (const p of data.participants) if (p.role === "cible") cibleOf.set(p.dossier_id, p);
    return { dossiers, participants, cibleOf };
  }, [data]);
}

export function dossierLabel(d: Dossier | undefined): string {
  return d ? `${d.annee} n°${d.numero}` : "";
}

export function EntretienLine({ e, showDate = true, showDossier = true }: { e: Entretien; showDate?: boolean; showDossier?: boolean }) {
  const data = useData();
  const idx = useIndex();
  const p = idx.participants.get(e.participant_id);
  const d = idx.dossiers.get(e.dossier_id);
  const cible = idx.cibleOf.get(e.dossier_id);
  const sansIntervenant = !e.intervenant_id && e.statut !== "annule" && e.statut !== "fait";
  return (
    <div
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border bg-white px-3 py-2 text-sm hover:border-indigo-300 hover:bg-indigo-50/40 ${sansIntervenant ? "border-dashed border-red-400" : "border-slate-200"}`}
    >
      <Link href={`/entretiens/${e.id}`} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1" title="Ouvrir la fiche d’entretien">
        <span className="w-32 shrink-0 font-medium tabular-nums">
          {showDate && e.date ? frDate(e.date, { weekday: "short", day: "numeric", month: "short" }) + " " : ""}
          {e.heure || (e.date ? "" : "À planifier")}
        </span>
        <span className="font-semibold">
          {e.type === "parents" ? "Parents de " : ""}
          {nomComplet(p)} {p?.d.classe ? <span className="font-normal text-slate-500">({p.d.classe})</span> : null}
        </span>
        <span className="text-slate-600">{typeLabel(e.type, e.rang)}</span>
        {e.type === "intimidateur" && cible && <span className="text-slate-500">cible : {nomComplet(cible)}</span>}
        <span className="text-slate-500">{e.salle ? `Salle ${e.salle}` : ""}</span>
        {sansIntervenant ? (
          <span className="rounded bg-red-50 px-1.5 text-xs font-semibold text-red-700">Sans intervenant</span>
        ) : (
          <span className="text-slate-500">{userNom(data.users, e.intervenant_id)}</span>
        )}
      </Link>
      <span className="ml-auto flex items-center gap-2">
        {e.fiche_statut === "validee" ? (
          <span className="text-xs text-emerald-700">fiche validée</span>
        ) : e.fiche_statut === "brouillon" ? (
          <span className="text-xs text-amber-700">fiche en brouillon</span>
        ) : null}
        <StatutBadge statut={e.statut} />
        {showDossier && d && (
          <Link href={`/dossiers/${d.id}`} className="rounded-md px-1.5 py-0.5 text-xs text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50" title="Ouvrir le dossier">
            Dossier {dossierLabel(d)} ›
          </Link>
        )}
      </span>
    </div>
  );
}

/** Abréviation d'un entretien pour la frise : C1, I1, P, B1. */
export function abrev(e: Entretien): string {
  return e.type === "cible" ? `C${e.rang}` : e.type === "intimidateur" ? `I${e.rang}` : e.type === "parents" ? "P" : `B${e.rang}`;
}

export const archiveAFaire = (d: Dossier) => d.statut !== "en_cours" && !d.archived_at;

const triChrono = (a: Entretien, b: Entretien) =>
  `${a.date ?? "9999"}${a.heure ?? ""}`.localeCompare(`${b.date ?? "9999"}${b.heure ?? ""}`);

/** Frise synthétique d'un dossier : ouverture, entretiens dans l'ordre, fin de traitement. */
export function Frise({ dossier, currentId, onNavigate }: { dossier: Dossier; currentId?: string; onNavigate?: () => void }) {
  const data = useData();
  const idx = useIndex();
  const ents = data.entretiens.filter((e) => e.dossier_id === dossier.id && e.statut !== "annule").sort(triChrono);
  const court = (iso: string) => frDate(iso, { day: "numeric", month: "numeric" });
  return (
    <div className="flex flex-wrap items-center gap-y-1 text-[11px] leading-5">
      <span className="rounded-full bg-slate-100 px-1.5 text-slate-600" title={`Ouvert le ${frDate(dossier.opened_at)}`}>
        ouvert {court(dossier.opened_at)}
      </span>
      {ents.map((e) => {
        const p = idx.participants.get(e.participant_id);
        const sans = !e.intervenant_id && e.statut !== "fait";
        const titre = `${typeLabel(e.type, e.rang)} · ${nomComplet(p)} · ${e.date ? frDate(e.date) + (e.heure ? " " + e.heure : "") : "à planifier"} · ${
          sans ? "sans intervenant" : userNom(data.users, e.intervenant_id)
        } · ${ENTRETIEN_STATUTS.find((s) => s.value === e.statut)?.label}`;
        return (
          <span key={e.id} className="flex items-center">
            <span className="h-px w-2 bg-slate-300" />
            <Link
              href={`/entretiens/${e.id}`}
              onClick={(ev) => {
                ev.stopPropagation();
                onNavigate?.();
              }}
              title={titre}
              className={`whitespace-nowrap rounded-full px-1.5 tabular-nums ring-1 hover:brightness-95 ${STATUT_STYLE[e.statut]} ${
                e.id === currentId ? "ring-2 !ring-indigo-600 font-bold" : ""
              } ${sans ? "outline-1 outline-red-500 outline-dashed" : ""}`}
            >
              {e.date ? court(e.date) : "?"} {abrev(e)}
              {e.statut === "fait" ? " ✓" : ""}
            </Link>
          </span>
        );
      })}
      {dossier.closed_at && (
        <span className="flex items-center">
          <span className="h-px w-2 bg-slate-300" />
          <span className="rounded-full bg-slate-800 px-1.5 font-semibold text-white" title={`Fin de traitement le ${frDate(dossier.closed_at)}`}>
            fin {court(dossier.closed_at)}
          </span>
        </span>
      )}
    </div>
  );
}

export function UserSelect({
  value,
  onChange,
  allowEmpty = true,
  className = "input",
  emptyLabel = "—",
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  allowEmpty?: boolean;
  className?: string;
  emptyLabel?: string;
}) {
  const data = useData();
  return (
    <select className={className} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
      {allowEmpty && <option value="">{emptyLabel}</option>}
      {data.users
        .filter((u) => u.actif || u.id === value)
        .map((u) => (
          <option key={u.id} value={u.id}>
            {u.nom}
          </option>
        ))}
    </select>
  );
}

export function ClasseInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const data = useData();
  return (
    <>
      <input className="input" list="classes-list" value={value} onChange={(e) => onChange(e.target.value)} placeholder="ex. 5e2" />
      <datalist id="classes-list">
        {data.settings.classes.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
    </>
  );
}

export function SalleInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const data = useData();
  return (
    <>
      <input className="input" list="salles-list" value={value} onChange={(e) => onChange(e.target.value)} placeholder="ex. 109" />
      <datalist id="salles-list">
        {data.settings.salles.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
    </>
  );
}

// ---------- Registre des élèves ----------

export const ROLE_COURT: Record<ParticipantRole, string> = {
  cible: "cible",
  intimidateur: "intimidateur",
  temoin: "témoin",
  soutien: "soutien",
};
export const ROLE_STYLE: Record<ParticipantRole, string> = {
  cible: "bg-indigo-100 text-indigo-900",
  intimidateur: "bg-rose-100 text-rose-900",
  temoin: "bg-amber-100 text-amber-900",
  soutien: "bg-emerald-100 text-emerald-900",
};

/** Participations d'un élève dans tous les dossiers. */
export function useHistorique() {
  const data = useData();
  return useMemo(() => {
    const parEleve = new Map<string, Participant[]>();
    for (const p of data.participants) {
      if (!p.eleve_id) continue;
      const l = parEleve.get(p.eleve_id) ?? [];
      l.push(p);
      parEleve.set(p.eleve_id, l);
    }
    return parEleve;
  }, [data]);
}

export function compteRoles(parts: Participant[]): string {
  const n: Partial<Record<ParticipantRole, number>> = {};
  for (const p of parts) n[p.role] = (n[p.role] ?? 0) + 1;
  return (Object.keys(n) as ParticipantRole[]).map((r) => `${ROLE_COURT[r]} ×${n[r]}`).join(", ");
}

/** Autres dossiers où figure l'élève de ce participant. */
export function AutresDossiers({ p }: { p: Participant }) {
  const hist = useHistorique();
  const idx = useIndex();
  const autres = (p.eleve_id ? hist.get(p.eleve_id) ?? [] : []).filter((x) => x.id !== p.id);
  if (!autres.length) return null;
  return (
    <span className="flex flex-wrap items-center gap-1 text-xs text-slate-600">
      <span className="font-semibold text-orange-800">Déjà dans {autres.length} autre(s) dossier(s) :</span>
      {autres.map((x) => (
        <Link key={x.id} href={`/dossiers/${x.dossier_id}`} className={`rounded px-1.5 ${ROLE_STYLE[x.role]} hover:underline`}>
          {ROLE_COURT[x.role]} · n°{idx.dossiers.get(x.dossier_id)?.numero} {idx.dossiers.get(x.dossier_id)?.annee.slice(2, 4)}
        </Link>
      ))}
    </span>
  );
}

/**
 * Saisie de l'identité d'un élève avec reconnaissance des élèves déjà connus :
 * en tapant le nom, les élèves du registre correspondants sont proposés.
 */
export function EleveFields({
  value,
  onChange,
  eleveId,
  onPick,
  role,
  locked = false,
}: {
  locked?: boolean;
  value: EleveData;
  onChange: (v: EleveData) => void;
  eleveId: string | null;
  onPick: (id: string | null, d?: EleveData) => void;
  role?: ParticipantRole;
}) {
  const data = useData();
  const hist = useHistorique();
  const q = `${value.nom} ${value.prenom}`.trim().toLowerCase();
  const ine = (value.ine ?? "").trim().toUpperCase();
  const suggestions = eleveId
    ? []
    : data.eleves
        .filter((e) => {
          if (ine && e.d.ine && e.d.ine.toUpperCase() === ine) return true;
          if (value.nom.trim().length < 2) return false;
          const n = `${e.d.nom} ${e.d.prenom}`.toLowerCase();
          return n.startsWith(value.nom.trim().toLowerCase()) && (!value.prenom.trim() || n.includes(value.prenom.trim().toLowerCase()) || q.length < 3);
        })
        .slice(0, 6);
  const choisi = eleveId ? hist.get(eleveId) ?? [] : [];
  const dejaIntimidateur = !locked && role === "intimidateur" && choisi.some((p) => p.role === "intimidateur");
  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">Nom</label>
          <input className="input" value={value.nom} onChange={(e) => onChange({ ...value, nom: e.target.value })} required autoFocus />
        </div>
        <div>
          <label className="label">Prénom</label>
          <input className="input" value={value.prenom} onChange={(e) => onChange({ ...value, prenom: e.target.value })} required />
        </div>
        <div>
          <label className="label">Classe</label>
          <ClasseInput value={value.classe} onChange={(v) => onChange({ ...value, classe: v })} />
        </div>
        <div>
          <label className="label">INE (facultatif)</label>
          <input className="input font-mono" value={value.ine ?? ""} onChange={(e) => onChange({ ...value, ine: e.target.value })} placeholder="identifiant SIECLE" />
        </div>
      </div>
      {suggestions.length > 0 && (
        <div className="rounded-lg border border-orange-200 bg-orange-50 p-2 text-sm">
          <p className="mb-1 font-semibold text-orange-900">Élève déjà connu ? Choisissez-le pour relier les dossiers :</p>
          {suggestions.map((e) => (
            <button
              type="button"
              key={e.id}
              className="block w-full rounded px-2 py-1 text-left hover:bg-orange-100"
              onClick={() => onPick(e.id, e.d)}
            >
              <b>
                {e.d.nom.toUpperCase()} {e.d.prenom}
              </b>{" "}
              {e.d.classe} {e.d.ine ? <span className="font-mono text-xs text-slate-500">INE {e.d.ine}</span> : null}{" "}
              <span className="text-xs text-slate-600">({compteRoles(hist.get(e.id) ?? []) || "aucun dossier"})</span>
            </button>
          ))}
        </div>
      )}
      {eleveId && (
        <p className="rounded-lg bg-indigo-50 px-3 py-2 text-sm text-indigo-900">
          Élève relié au registre : {compteRoles(choisi) || "aucun autre dossier"}.{" "}
          {!locked && (
            <button type="button" className="underline" onClick={() => onPick(null)}>
              Ce n’est pas le même élève
            </button>
          )}
        </p>
      )}
      {dejaIntimidateur && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">
          Cet élève a déjà suivi un protocole pHARe comme intimidateur : il ne peut pas en suivre un second à ce titre.
        </p>
      )}
    </div>
  );
}
