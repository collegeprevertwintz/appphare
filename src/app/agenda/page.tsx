"use client";

import Link from "next/link";
import { useState } from "react";
import { addDays, frDate, nomComplet, todayIso, useApp, useData, userNom } from "@/lib/client/store";
import { EntretienLine, Modal, STATUT_STYLE, dossierLabel, useIndex } from "@/components/common";
import PlanifierModal from "@/components/PlanifierModal";
import { typeLabel } from "@/lib/fiches";
import { ENTRETIEN_STATUTS } from "@/lib/types";

function mondayOf(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dow = (new Date(y, m - 1, d).getDay() + 6) % 7;
  return addDays(iso, -dow);
}

function ChoisirDossier({ onPick, onClose }: { onPick: (id: string) => void; onClose: () => void }) {
  const data = useData();
  const idx = useIndex();
  const [s, setS] = useState("");
  const list = data.dossiers
    .filter((d) => d.statut === "en_cours")
    .filter((d) => {
      const q = s.trim().toLowerCase();
      if (!q) return true;
      return data.participants.some((p) => p.dossier_id === d.id && `${p.d.nom} ${p.d.prenom} ${p.d.classe}`.toLowerCase().includes(q));
    });
  return (
    <Modal title="Planifier : choisir le dossier" onClose={onClose}>
      <input className="input mb-3" placeholder="Rechercher un élève…" value={s} onChange={(e) => setS(e.target.value)} autoFocus />
      <div className="grid max-h-80 gap-1 overflow-y-auto">
        {list.map((d) => (
          <button key={d.id} className="rounded-lg px-3 py-2 text-left text-sm hover:bg-indigo-50" onClick={() => onPick(d.id)}>
            <span className="font-medium">{nomComplet(idx.cibleOf.get(d.id))}</span>{" "}
            <span className="text-slate-500">
              {idx.cibleOf.get(d.id)?.d.classe} · {dossierLabel(d)}
            </span>
          </button>
        ))}
        {list.length === 0 && <p className="text-sm text-slate-500">Aucun dossier en cours. Créez d’abord un dossier.</p>}
      </div>
    </Modal>
  );
}

export default function Agenda() {
  const { me } = useApp();
  const data = useData();
  const idx = useIndex();
  const today = todayIso();
  const [monday, setMonday] = useState(mondayOf(today));
  const [filtre, setFiltre] = useState<string>("tous");
  const [samedi, setSamedi] = useState(false);
  const [choisir, setChoisir] = useState(false);
  const [dossierPlan, setDossierPlan] = useState<string | null>(null);

  const days = Array.from({ length: samedi ? 6 : 5 }, (_, i) => addDays(monday, i));
  const keep = (intervenant: string | null) =>
    filtre === "tous" ? true : filtre === "moi" ? intervenant === me?.user?.id : intervenant === filtre;
  const ents = data.entretiens.filter((e) => e.date && keep(e.intervenant_id));
  const aPlanifier = data.entretiens.filter((e) => !e.date && e.statut === "a_faire" && keep(e.intervenant_id));

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h1 className="mr-2 text-2xl font-semibold">Agenda</h1>
        <button className="btn-secondary" onClick={() => setMonday(addDays(monday, -7))} aria-label="Semaine précédente">←</button>
        <button className="btn-secondary" onClick={() => setMonday(mondayOf(today))}>Cette semaine</button>
        <button className="btn-secondary" onClick={() => setMonday(addDays(monday, 7))} aria-label="Semaine suivante">→</button>
        <span className="text-sm font-medium text-slate-700">
          Semaine du {frDate(monday, { day: "numeric", month: "long", year: "numeric" })}
        </span>
        <select className="input !w-auto" value={filtre} onChange={(e) => setFiltre(e.target.value)}>
          <option value="tous">Toute l’équipe</option>
          <option value="moi">Mes entretiens</option>
          {data.users.filter((u) => u.actif).map((u) => (
            <option key={u.id} value={u.id}>{u.nom}</option>
          ))}
        </select>
        <label className="flex items-center gap-1 text-sm text-slate-600">
          <input type="checkbox" checked={samedi} onChange={(e) => setSamedi(e.target.checked)} /> samedi
        </label>
        <button className="btn-primary ml-auto" onClick={() => setChoisir(true)}>+ Planifier</button>
      </div>

      <div className="mb-3 flex flex-wrap gap-2 text-xs">
        {ENTRETIEN_STATUTS.map((s) => (
          <span key={s.value} className={`rounded-full px-2 py-0.5 ring-1 ${STATUT_STYLE[s.value]}`}>{s.label}</span>
        ))}
      </div>

      <div className={`grid gap-3 ${samedi ? "md:grid-cols-6" : "md:grid-cols-5"}`}>
        {days.map((day) => {
          const list = ents.filter((e) => e.date === day).sort((a, b) => (a.heure ?? "").localeCompare(b.heure ?? ""));
          return (
            <div key={day} className={`min-h-40 rounded-xl border bg-white p-2 ${day === today ? "border-indigo-400 ring-2 ring-indigo-100" : "border-slate-200"}`}>
              <div className={`mb-2 px-1 text-sm font-semibold capitalize ${day === today ? "text-indigo-800" : "text-slate-700"}`}>
                {frDate(day, { weekday: "long", day: "numeric", month: "short" })}
              </div>
              <div className="grid gap-1.5">
                {list.map((e) => {
                  const p = idx.participants.get(e.participant_id);
                  return (
                    <Link key={e.id} href={`/entretiens/${e.id}`} className={`block rounded-lg px-2 py-1.5 text-xs ring-1 hover:brightness-95 ${STATUT_STYLE[e.statut]}`}>
                      <div className="font-semibold tabular-nums">
                        {e.heure || "—"} {e.salle ? `· ${e.salle}` : ""}
                      </div>
                      <div className="font-medium">
                        {e.type === "parents" ? "Parents de " : ""}
                        {nomComplet(p)} {p?.d.classe ? `(${p.d.classe})` : ""}
                      </div>
                      <div className="opacity-80">{typeLabel(e.type, e.rang)}</div>
                      <div className="opacity-70">{userNom(data.users, e.intervenant_id)}</div>
                    </Link>
                  );
                })}
                {list.length === 0 && <div className="px-1 text-xs text-slate-400">—</div>}
              </div>
            </div>
          );
        })}
      </div>

      <section className="mt-8">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">À planifier ({aPlanifier.length})</h2>
        <div className="grid gap-2">
          {aPlanifier.length ? aPlanifier.map((e) => <EntretienLine key={e.id} e={e} />) : <p className="text-sm text-slate-500">Aucun entretien sans date.</p>}
        </div>
      </section>

      {choisir && (
        <ChoisirDossier
          onClose={() => setChoisir(false)}
          onPick={(id) => {
            setChoisir(false);
            setDossierPlan(id);
          }}
        />
      )}
      {dossierPlan && <PlanifierModal dossierId={dossierPlan} onClose={() => setDossierPlan(null)} />}
    </div>
  );
}
