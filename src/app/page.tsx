"use client";

import Link from "next/link";
import { useState } from "react";
import { addDays, nomComplet, todayIso, useApp, useData, type Entretien } from "@/lib/client/store";
import { EntretienLine, dossierLabel, useIndex } from "@/components/common";

function Section({ title, items, empty }: { title: string; items: Entretien[]; empty: string }) {
  return (
    <section className="mb-6">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
        {title} <span className="text-slate-400">({items.length})</span>
      </h2>
      <div className="grid gap-2">
        {items.length ? items.map((e) => <EntretienLine key={e.id} e={e} />) : <p className="text-sm text-slate-500">{empty}</p>}
      </div>
    </section>
  );
}

export default function Accueil() {
  const { me } = useApp();
  const data = useData();
  const idx = useIndex();
  const [mine, setMine] = useState(true);
  const today = todayIso();
  const in7 = addDays(today, 7);
  const uid = me?.user?.id;

  const visible = data.entretiens.filter((e) => e.statut !== "annule" && (!mine || e.intervenant_id === uid));
  const aVenir = visible.filter((e) => e.date && e.date >= today && e.date <= in7).sort((a, b) => `${a.date}${a.heure}`.localeCompare(`${b.date}${b.heure}`));
  const aSaisir = visible.filter((e) => e.date && e.date <= today && e.fiche_statut !== "validee" && e.statut !== "a_reporter");
  const aReporter = visible.filter((e) => e.statut === "a_reporter");
  const aPlanifier = visible.filter((e) => !e.date && e.statut === "a_faire");

  // Alertes : dossiers en cours sans entretien depuis 15 jours, inquiétude 4 ou 5.
  const enCours = data.dossiers.filter((d) => d.statut === "en_cours");
  const limite = addDays(today, -15);
  const sansSuivi = enCours.filter((d) => {
    const ents = data.entretiens.filter((e) => e.dossier_id === d.id && e.statut !== "annule");
    const futur = ents.some((e) => e.date && e.date >= today);
    const dernier = ents.map((e) => e.date).filter(Boolean).sort().pop();
    return !futur && (!dernier || dernier < limite) && d.opened_at < limite;
  });
  const inquietude = data.entretiens.filter((e) => {
    const v = Number(e.f?.inquietude);
    const d = idx.dossiers.get(e.dossier_id);
    return v >= 4 && d?.statut === "en_cours";
  });

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">Bonjour {me?.user?.nom}</h1>
        <div className="ml-auto flex rounded-lg bg-white p-1 ring-1 ring-slate-200">
          <button className={`rounded-md px-3 py-1 text-sm ${mine ? "bg-indigo-700 text-white" : ""}`} onClick={() => setMine(true)}>
            Mes entretiens
          </button>
          <button className={`rounded-md px-3 py-1 text-sm ${!mine ? "bg-indigo-700 text-white" : ""}`} onClick={() => setMine(false)}>
            Toute l’équipe
          </button>
        </div>
        <Link href="/dossiers?nouveau=1" className="btn-primary">
          + Nouveau dossier
        </Link>
      </div>

      {(sansSuivi.length > 0 || inquietude.length > 0) && (
        <section className="mb-6 rounded-xl border border-orange-200 bg-orange-50 p-4">
          <h2 className="mb-2 text-sm font-semibold text-orange-900">À surveiller</h2>
          <ul className="grid gap-1 text-sm text-orange-900">
            {inquietude.map((e) => (
              <li key={e.id}>
                <Link className="underline" href={`/dossiers/${e.dossier_id}`}>
                  {dossierLabel(idx.dossiers.get(e.dossier_id))} · {nomComplet(idx.participants.get(e.participant_id))}
                </Link>{" "}
                : inquiétude cotée {String(e.f.inquietude)} / 5
              </li>
            ))}
            {sansSuivi.map((d) => (
              <li key={d.id}>
                <Link className="underline" href={`/dossiers/${d.id}`}>
                  {dossierLabel(d)} · {nomComplet(idx.cibleOf.get(d.id))}
                </Link>{" "}
                : aucun entretien depuis plus de 15 jours et rien de prévu
              </li>
            ))}
          </ul>
        </section>
      )}

      <Section title="Les 7 prochains jours" items={aVenir} empty="Aucun entretien prévu." />
      <Section title="Fiches à saisir ou à valider" items={aSaisir} empty="Tout est à jour." />
      <Section title="À reporter" items={aReporter} empty="Aucun." />
      <Section title="À planifier (sans date)" items={aPlanifier} empty="Aucun." />
    </div>
  );
}
