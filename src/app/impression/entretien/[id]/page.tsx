"use client";

import { useParams } from "next/navigation";
import { useData } from "@/lib/client/store";
import { dossierLabel, useIndex } from "@/components/common";
import { FicheBilan, FicheCible, FicheIntimidateur, FicheParents } from "@/components/print/Fiches";
import PrintBar from "@/components/print/PrintBar";
import { typeLabel } from "@/lib/fiches";

export default function PrintEntretien() {
  const { id } = useParams<{ id: string }>();
  const data = useData();
  const idx = useIndex();
  const e = data.entretiens.find((x) => x.id === id);
  if (!e) return <p className="p-8 text-center">Entretien introuvable.</p>;
  const p = idx.participants.get(e.participant_id);
  const cible = idx.cibleOf.get(e.dossier_id);
  const common = { users: data.users, footer: data.settings.etablissement };
  const sameSheet = data.entretiens
    .filter((x) => x.participant_id === e.participant_id && x.type === e.type && x.statut !== "annule")
    .sort((a, b) => a.rang - b.rang);
  return (
    <>
      <PrintBar title={`${typeLabel(e.type, e.rang)} · ${dossierLabel(idx.dossiers.get(e.dossier_id))}`} event="impression_fiche" objet={dossierLabel(idx.dossiers.get(e.dossier_id))} footer={data.settings.etablissement} />
      {e.type === "cible" && <FicheCible p={p} e={e} {...common} />}
      {e.type === "parents" && <FicheParents p={p} e={e} {...common} />}
      {e.type === "intimidateur" && <FicheIntimidateur p={p} cible={cible} entretiens={sameSheet} {...common} />}
      {e.type === "bilan" && <FicheBilan p={p} entretiens={sameSheet} {...common} />}
    </>
  );
}
