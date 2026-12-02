"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { addDays, frDate, nomComplet, todayIso, useData, userNom, type Entretien } from "@/lib/client/store";
import { EntretienLine, Modal, STATUT_STYLE, abrev, dossierLabel, useIndex } from "@/components/common";
import PlanifierModal from "@/components/PlanifierModal";
import { typeLabel } from "@/lib/fiches";
import { ENTRETIEN_STATUTS } from "@/lib/types";

type Vue = "semaine" | "mois" | "periode";

function parse(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function mondayOf(iso: string): string {
  const dow = (parse(iso).getDay() + 6) % 7;
  return addDays(iso, -dow);
}
function firstOfMonth(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}
function addMonths(iso: string, n: number): string {
  const d = parse(firstOfMonth(iso));
  d.setMonth(d.getMonth() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}
const chrono = (a: Entretien, b: Entretien) => `${a.date}${a.heure ?? ""}`.localeCompare(`${b.date}${b.heure ?? ""}`);
const sansIntervenant = (e: Entretien) => !e.intervenant_id && e.statut !== "annule" && e.statut !== "fait";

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

/** Choix d'un ou plusieurs dossiers à afficher dans l'agenda. */
function FiltreDossiers({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const data = useData();
  const idx = useIndex();
  const [open, setOpen] = useState(false);
  const [s, setS] = useState("");
  const list = data.dossiers.filter((d) => {
    const q = s.trim().toLowerCase();
    if (!q) return true;
    return (
      dossierLabel(d).includes(q) ||
      data.participants.some((p) => p.dossier_id === d.id && `${p.d.nom} ${p.d.prenom} ${p.d.classe}`.toLowerCase().includes(q))
    );
  });
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <div className="relative">
      <button className={`btn-secondary ${value.length ? "!border-indigo-400 !bg-indigo-50 !text-indigo-900" : ""}`} onClick={() => setOpen(!open)}>
        {value.length === 0 ? "Tous les dossiers" : value.length === 1 ? `Dossier : ${nomComplet(idx.cibleOf.get(value[0]))}` : `${value.length} dossiers`} ▾
      </button>
      {open && (
        <div className="absolute left-0 z-30 mt-1 w-80 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
          <input className="input mb-2" placeholder="Rechercher un élève, une classe…" value={s} onChange={(e) => setS(e.target.value)} autoFocus />
          <div className="grid max-h-72 gap-0.5 overflow-y-auto">
            {list.map((d) => (
              <label key={d.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-slate-50">
                <input type="checkbox" checked={value.includes(d.id)} onChange={() => toggle(d.id)} />
                <span className="font-medium">{nomComplet(idx.cibleOf.get(d.id))}</span>
                <span className="text-xs text-slate-500">
                  {idx.cibleOf.get(d.id)?.d.classe} · n°{d.numero}
                  {d.statut !== "en_cours" ? " · clôturé" : ""}
                </span>
              </label>
            ))}
            {list.length === 0 && <p className="px-2 py-1 text-sm text-slate-500">Aucun dossier.</p>}
          </div>
          <div className="mt-2 flex gap-2 border-t border-slate-100 pt-2">
            <button className="btn-secondary !py-1 text-xs" onClick={() => onChange([])}>Tous les dossiers</button>
            <button className="btn-primary ml-auto !py-1 text-xs" onClick={() => setOpen(false)}>OK</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Carte d'un entretien dans la vue semaine. */
function Carte({ e }: { e: Entretien }) {
  const data = useData();
  const idx = useIndex();
  const p = idx.participants.get(e.participant_id);
  const sans = sansIntervenant(e);
  return (
    <Link
      href={`/entretiens/${e.id}`}
      className={`block rounded-lg px-2 py-1.5 text-xs ring-1 hover:brightness-95 ${STATUT_STYLE[e.statut]} ${sans ? "outline-2 outline-red-500 outline-dashed" : ""}`}
    >
      <div className="font-semibold tabular-nums">
        {e.heure || "—"} {e.salle ? `· ${e.salle}` : ""}
      </div>
      <div className="font-medium">
        {e.type === "parents" ? "Parents de " : ""}
        {nomComplet(p)} {p?.d.classe ? `(${p.d.classe})` : ""}
      </div>
      <div className="opacity-80">{typeLabel(e.type, e.rang)}</div>
      {sans ? <div className="font-bold text-red-700">⚠ Sans intervenant</div> : <div className="opacity-70">{userNom(data.users, e.intervenant_id)}</div>}
    </Link>
  );
}

/** Pastille compacte d'un entretien dans la vue mois. */
function Pastille({ e }: { e: Entretien }) {
  const data = useData();
  const idx = useIndex();
  const p = idx.participants.get(e.participant_id);
  const sans = sansIntervenant(e);
  return (
    <Link
      href={`/entretiens/${e.id}`}
      title={`${typeLabel(e.type, e.rang)} · ${nomComplet(p)} · ${sans ? "sans intervenant" : userNom(data.users, e.intervenant_id)}`}
      className={`block truncate rounded px-1 text-[11px] leading-5 ring-1 ${STATUT_STYLE[e.statut]} ${sans ? "outline-2 outline-red-500 outline-dashed" : ""}`}
    >
      <span className="tabular-nums">{e.heure ?? ""}</span> {sans ? "⚠ " : ""}
      {p?.d.nom?.toUpperCase()} {abrev(e)}
    </Link>
  );
}

export default function Agenda() {
  const data = useData();
  const today = todayIso();
  const [vue, setVue] = useState<Vue>("semaine");
  const [ref, setRef] = useState(today);
  const [du, setDu] = useState(today);
  const [au, setAu] = useState(addDays(today, 30));
  const [dossiers, setDossiers] = useState<string[]>([]);
  const [intervenant, setIntervenant] = useState<string>("tous");
  const [samedi, setSamedi] = useState(false);
  const [annules, setAnnules] = useState(false);
  const [choisir, setChoisir] = useState(false);
  const [dossierPlan, setDossierPlan] = useState<string | null>(null);

  const keep = useMemo(
    () => (e: Entretien) =>
      (dossiers.length === 0 || dossiers.includes(e.dossier_id)) &&
      (annules || e.statut !== "annule") &&
      (intervenant === "tous" ? true : intervenant === "sans" ? sansIntervenant(e) : e.intervenant_id === intervenant),
    [dossiers, intervenant, annules],
  );
  const ents = data.entretiens.filter((e) => e.date && keep(e));
  const aPlanifier = data.entretiens.filter((e) => !e.date && e.statut === "a_faire" && keep(e));
  const nbSans = data.entretiens.filter((e) => e.date && e.date >= today && sansIntervenant(e)).length;
  const nbJours = samedi ? 6 : 5;

  // Jours affichés selon la vue
  const monday = mondayOf(ref);
  const semaine = Array.from({ length: nbJours }, (_, i) => addDays(monday, i));
  const mois = firstOfMonth(ref);
  const semainesMois: string[][] = [];
  for (let m = mondayOf(mois); m < addMonths(mois, 1); m = addDays(m, 7)) {
    semainesMois.push(Array.from({ length: nbJours }, (_, i) => addDays(m, i)));
  }
  const periode = ents.filter((e) => e.date! >= du && e.date! <= au).sort(chrono);
  const joursPeriode = [...new Set(periode.map((e) => e.date!))];

  const titre =
    vue === "semaine"
      ? `Semaine du ${frDate(monday, { day: "numeric", month: "long", year: "numeric" })}`
      : vue === "mois"
        ? frDate(mois, { month: "long", year: "numeric" })
        : `Du ${frDate(du)} au ${frDate(au)} : ${periode.length} entretien(s)`;
  const nav = (n: number) => setRef(vue === "mois" ? addMonths(ref, n) : addDays(ref, 7 * n));

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h1 className="mr-2 text-2xl font-semibold">Agenda</h1>
        <div className="flex rounded-lg bg-white p-1 ring-1 ring-slate-200" role="tablist">
          {(
            [
              ["semaine", "Semaine"],
              ["mois", "Mois"],
              ["periode", "Période"],
            ] as const
          ).map(([v, l]) => (
            <button key={v} role="tab" aria-selected={vue === v} className={`rounded-md px-3 py-1 text-sm ${vue === v ? "bg-indigo-700 text-white" : ""}`} onClick={() => setVue(v)}>
              {l}
            </button>
          ))}
        </div>
        {vue !== "periode" ? (
          <>
            <button className="btn-secondary" onClick={() => nav(-1)} aria-label="Précédent">←</button>
            <button className="btn-secondary" onClick={() => setRef(today)}>{vue === "mois" ? "Ce mois" : "Cette semaine"}</button>
            <button className="btn-secondary" onClick={() => nav(1)} aria-label="Suivant">→</button>
          </>
        ) : (
          <>
            <label className="text-sm text-slate-600">du</label>
            <input className="input !w-auto" type="date" value={du} onChange={(e) => setDu(e.target.value)} aria-label="Début de période" />
            <label className="text-sm text-slate-600">au</label>
            <input className="input !w-auto" type="date" value={au} onChange={(e) => setAu(e.target.value)} aria-label="Fin de période" />
          </>
        )}
        <span className="text-sm font-medium capitalize text-slate-700">{titre}</span>
        <button className="btn-primary ml-auto" onClick={() => setChoisir(true)}>+ Planifier</button>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <FiltreDossiers value={dossiers} onChange={setDossiers} />
        <select className="input !w-auto" value={intervenant} onChange={(e) => setIntervenant(e.target.value)} aria-label="Intervenant">
          <option value="tous">Tous les intervenants</option>
          <option value="sans">⚠ Sans intervenant</option>
          {data.users.filter((u) => u.actif).map((u) => (
            <option key={u.id} value={u.id}>{u.nom}</option>
          ))}
        </select>
        <label className="flex items-center gap-1 text-sm text-slate-600">
          <input type="checkbox" checked={samedi} onChange={(e) => setSamedi(e.target.checked)} /> samedi
        </label>
        <label className="flex items-center gap-1 text-sm text-slate-600">
          <input type="checkbox" checked={annules} onChange={(e) => setAnnules(e.target.checked)} /> annulés
        </label>
        {(dossiers.length > 0 || intervenant !== "tous") && (
          <button className="text-sm text-indigo-700 underline" onClick={() => { setDossiers([]); setIntervenant("tous"); }}>
            Effacer les filtres
          </button>
        )}
        <div className="ml-auto flex flex-wrap gap-1.5 text-xs">
          {ENTRETIEN_STATUTS.map((s) => (
            <span key={s.value} className={`rounded-full px-2 py-0.5 ring-1 ${STATUT_STYLE[s.value]}`}>{s.label}</span>
          ))}
          <span className="rounded-full px-2 py-0.5 text-red-700 outline-2 outline-red-500 outline-dashed">Sans intervenant</span>
        </div>
      </div>

      {nbSans > 0 && intervenant !== "sans" && (
        <button
          className="mb-3 w-full rounded-lg border border-dashed border-red-400 bg-red-50 px-3 py-2 text-left text-sm text-red-800 hover:bg-red-100"
          onClick={() => setIntervenant("sans")}
        >
          ⚠ <b>{nbSans} entretien(s) à venir sans intervenant.</b> Cliquez pour les afficher et les attribuer.
        </button>
      )}

      {vue === "semaine" && (
        <div className={`grid gap-3 ${samedi ? "md:grid-cols-6" : "md:grid-cols-5"}`}>
          {semaine.map((day) => {
            const list = ents.filter((e) => e.date === day).sort(chrono);
            return (
              <div key={day} className={`min-h-40 rounded-xl border bg-white p-2 ${day === today ? "border-indigo-400 ring-2 ring-indigo-100" : "border-slate-200"}`}>
                <div className={`mb-2 px-1 text-sm font-semibold capitalize ${day === today ? "text-indigo-800" : "text-slate-700"}`}>
                  {frDate(day, { weekday: "long", day: "numeric", month: "short" })}
                </div>
                <div className="grid gap-1.5">
                  {list.map((e) => <Carte key={e.id} e={e} />)}
                  {list.length === 0 && <div className="px-1 text-xs text-slate-400">—</div>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {vue === "mois" && (
        <div className="overflow-x-auto">
          <div className={`grid min-w-[640px] gap-1 ${samedi ? "grid-cols-6" : "grid-cols-5"}`}>
            {semainesMois[0].map((d) => (
              <div key={d} className="px-1 text-xs font-semibold uppercase text-slate-500">
                {frDate(d, { weekday: "long" })}
              </div>
            ))}
            {semainesMois.flat().map((day) => {
              const list = ents.filter((e) => e.date === day).sort(chrono);
              const horsMois = day.slice(0, 7) !== mois.slice(0, 7);
              return (
                <div
                  key={day}
                  className={`min-h-24 rounded-lg border p-1 ${horsMois ? "bg-slate-50 opacity-60" : "bg-white"} ${
                    day === today ? "border-indigo-400 ring-2 ring-indigo-100" : "border-slate-200"
                  }`}
                >
                  <button
                    onClick={() => { setRef(day); setVue("semaine"); }}
                    title="Voir la semaine"
                    className={`mb-0.5 rounded px-1 text-xs font-semibold hover:bg-indigo-50 ${day === today ? "text-indigo-800" : "text-slate-600"}`}
                  >
                    {Number(day.slice(8))}
                  </button>
                  <div className="grid gap-0.5">
                    {list.map((e) => <Pastille key={e.id} e={e} />)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {vue === "periode" && (
        <div className="grid gap-4">
          {joursPeriode.map((day) => (
            <section key={day}>
              <h2 className={`mb-1.5 text-sm font-semibold capitalize ${day === today ? "text-indigo-800" : "text-slate-700"}`}>
                {frDate(day, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
              </h2>
              <div className="grid gap-1.5">
                {periode.filter((e) => e.date === day).map((e) => (
                  <EntretienLine key={e.id} e={e} showDate={false} />
                ))}
              </div>
            </section>
          ))}
          {periode.length === 0 && <p className="text-sm text-slate-500">Aucun entretien sur cette période.</p>}
        </div>
      )}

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
