"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useData } from "@/lib/client/store";
import { ROLE_COURT, ROLE_STYLE, useHistorique, useIndex } from "@/components/common";
import { PARTICIPANT_ROLES, type ParticipantRole } from "@/lib/types";

export default function Eleves() {
  const data = useData();
  const hist = useHistorique();
  const idx = useIndex();
  const [s, setS] = useState("");
  const [min, setMin] = useState(1);

  const rows = useMemo(() => {
    const q = s.trim().toLowerCase();
    return data.eleves
      .map((e) => {
        const parts = hist.get(e.id) ?? [];
        const n = Object.fromEntries(PARTICIPANT_ROLES.map((r) => [r.value, parts.filter((p) => p.role === r.value).length])) as Record<
          ParticipantRole,
          number
        >;
        return { e, parts, n, total: parts.length };
      })
      .filter((r) => r.total >= min)
      .filter((r) => !q || `${r.e.d.nom} ${r.e.d.prenom} ${r.e.d.classe} ${r.e.d.ine ?? ""}`.toLowerCase().includes(q))
      .sort((a, b) => b.total - a.total || a.e.d.nom.localeCompare(b.e.d.nom));
  }, [data, hist, s, min]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">Élèves</h1>
        <input className="input !w-64" placeholder="Rechercher un élève, une classe, un INE…" value={s} onChange={(e) => setS(e.target.value)} />
        <select className="input !w-auto" value={min} onChange={(e) => setMin(Number(e.target.value))} aria-label="Nombre de dossiers">
          <option value={1}>Tous les élèves</option>
          <option value={2}>Présents dans 2 dossiers ou plus</option>
          <option value={3}>Présents dans 3 dossiers ou plus</option>
        </select>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">Élève</th>
              <th className="px-3 py-2">Classe</th>
              <th className="px-3 py-2">INE</th>
              {PARTICIPANT_ROLES.map((r) => (
                <th key={r.value} className="px-3 py-2 text-center">{ROLE_COURT[r.value]}</th>
              ))}
              <th className="px-3 py-2">Dossiers</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ e, parts, n, total }) => (
              <tr key={e.id} className={`border-t border-slate-100 ${total >= 2 ? "bg-orange-50/40" : ""}`}>
                <td className="px-3 py-2 font-medium">
                  {e.d.nom.toUpperCase()} {e.d.prenom}
                </td>
                <td className="px-3 py-2">{e.d.classe}</td>
                <td className="px-3 py-2 font-mono text-xs text-slate-500">{e.d.ine}</td>
                {PARTICIPANT_ROLES.map((r) => (
                  <td key={r.value} className="px-3 py-2 text-center tabular-nums">
                    {n[r.value] ? <span className={`rounded px-1.5 font-semibold ${ROLE_STYLE[r.value]}`}>{n[r.value]}</span> : <span className="text-slate-300">0</span>}
                  </td>
                ))}
                <td className="px-3 py-2">
                  <div className="flex flex-wrap gap-1">
                    {parts.map((p) => {
                      const d = idx.dossiers.get(p.dossier_id);
                      return (
                        <Link key={p.id} href={`/dossiers/${p.dossier_id}`} className={`rounded px-1.5 text-xs hover:underline ${ROLE_STYLE[p.role]}`}>
                          {d ? `${d.annee.slice(2, 4)}-${String(d.numero).padStart(3, "0")}` : ""} {ROLE_COURT[p.role]}
                        </Link>
                      );
                    })}
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-8 text-center text-slate-500">Aucun élève.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Un élève est reconnu d’un dossier à l’autre quand on le choisit dans les propositions « Élève déjà connu ». Les élèves présents dans
        plusieurs dossiers sont surlignés. Rappel : un élève qui a suivi le protocole comme intimidateur ne peut pas en suivre un second à ce titre.
      </p>
    </div>
  );
}
