"use client";

import Link from "next/link";
import { useMemo } from "react";
import { frDate, nomComplet, useData, userNom, type Dossier, type Entretien, type Participant } from "@/lib/client/store";
import { typeLabel } from "@/lib/fiches";
import { DOSSIER_STATUTS, ENTRETIEN_STATUTS, type DossierStatut, type EntretienStatut } from "@/lib/types";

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

export function EntretienLine({ e, showDate = true }: { e: Entretien; showDate?: boolean }) {
  const data = useData();
  const idx = useIndex();
  const p = idx.participants.get(e.participant_id);
  const d = idx.dossiers.get(e.dossier_id);
  const cible = idx.cibleOf.get(e.dossier_id);
  return (
    <Link
      href={`/entretiens/${e.id}`}
      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm hover:border-indigo-300 hover:bg-indigo-50/40"
    >
      <span className="w-32 shrink-0 font-medium tabular-nums">
        {showDate && e.date ? frDate(e.date, { weekday: "short", day: "numeric", month: "short" }) + " " : ""}
        {e.heure || (e.date ? "" : "À planifier")}
      </span>
      <span className="font-semibold">
        {nomComplet(p)} {p?.d.classe ? <span className="font-normal text-slate-500">({p.d.classe})</span> : null}
      </span>
      <span className="text-slate-600">{typeLabel(e.type, e.rang)}</span>
      {e.type !== "cible" && e.type !== "bilan" && cible && e.type !== "parents" && (
        <span className="text-slate-500">cible : {nomComplet(cible)}</span>
      )}
      <span className="text-slate-500">{e.salle ? `Salle ${e.salle}` : ""}</span>
      <span className="text-slate-500">{userNom(data.users, e.intervenant_id)}</span>
      <span className="ml-auto flex items-center gap-2">
        <span className="text-xs text-slate-400">{dossierLabel(d)}</span>
        {e.fiche_statut === "validee" ? (
          <span className="text-xs text-emerald-700">fiche validée</span>
        ) : e.fiche_statut === "brouillon" ? (
          <span className="text-xs text-amber-700">fiche en brouillon</span>
        ) : null}
        <StatutBadge statut={e.statut} />
      </span>
    </Link>
  );
}

export function UserSelect({
  value,
  onChange,
  allowEmpty = true,
  className = "input",
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  allowEmpty?: boolean;
  className?: string;
}) {
  const data = useData();
  return (
    <select className={className} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
      {allowEmpty && <option value="">—</option>}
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
