"use client";

import { useParams, useSearchParams } from "next/navigation";
import { rpc } from "@/lib/client/api";
import { frDate, nomComplet, useApp, useData } from "@/lib/client/store";
import { dossierLabel } from "@/components/common";
import { FicheBilan, FicheCible, FicheIntimidateur, FicheParents, Footer, dateLongue } from "@/components/print/Fiches";
import PrintBar from "@/components/print/PrintBar";
import { typeLabel } from "@/lib/fiches";
import { DOSSIER_STATUTS, ENTRETIEN_STATUTS, PARTICIPANT_ROLES } from "@/lib/types";

export default function PrintDossier() {
  const { id } = useParams<{ id: string }>();
  const { me, reload } = useApp();
  const data = useData();
  const archive = useSearchParams().get("archive") === "1";
  const d = data.dossiers.find((x) => x.id === id);
  if (!d) return <p className="p-8 text-center">Dossier introuvable.</p>;
  const parts = data.participants.filter((p) => p.dossier_id === id);
  const cible = parts.find((p) => p.role === "cible");
  const ents = data.entretiens.filter((e) => e.dossier_id === id && e.statut !== "annule");
  const chrono = [...ents].sort((a, b) => `${a.date ?? "9999"}${a.heure ?? ""}`.localeCompare(`${b.date ?? "9999"}${b.heure ?? ""}`));
  const common = { users: data.users, footer: data.settings.etablissement };
  const nomU = (uid: string | null) => data.users.find((u) => u.id === uid)?.nom ?? "";
  const pById = (pid: string) => parts.find((p) => p.id === pid);
  const byRang = <T extends { rang: number }>(a: T, b: T) => a.rang - b.rang;

  return (
    <>
      <PrintBar
        title={`${archive ? "Archive" : "Dossier"} pHARe ${dossierLabel(d)}`}
        event="impression_dossier"
        objet={dossierLabel(d)}
        footer={data.settings.etablissement}
      >
        {archive &&
          (d.archived_at ? (
            <span className="text-sm text-emerald-800">✓ Archivé le {frDate(d.archived_at.slice(0, 10))}</span>
          ) : (
            <button
              className="btn-secondary"
              onClick={async () => {
                await rpc("dossierUpdate", { id: d.id, archived: true });
                await reload();
              }}
            >
              Confirmer : archive imprimée
            </button>
          ))}
      </PrintBar>

      <section className="sheet ph-garde">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-academie.png" alt="" style={{ height: "18mm" }} />
        <p style={{ marginTop: "4mm" }}>
          <b>PROTOCOLE « BIEN-ETRE AU COLLEGE »</b> — <span className="ph-conf"><b>CONFIDENTIEL</b></span>
        </p>
        <h1>{archive ? "Archive du dossier" : "Dossier"} pHARe {dossierLabel(d)}</h1>
        {d.closed_at && (
          <div className="ph-archive">
            <div>
              <span>Fin de traitement</span>
              <b>{frDate(d.closed_at, { day: "numeric", month: "long", year: "numeric" })}</b>
            </div>
            <div>
              <span>À conserver jusqu’au</span>
              <b>{frDate(d.destroy_at, { day: "numeric", month: "long", year: "numeric" })}</b>
            </div>
          </div>
        )}
        <p>
          <b>Élève cible :</b> {nomComplet(cible)} {cible?.d.classe ? `(${cible.d.classe})` : ""} — référent : {nomU(cible?.referent_id ?? null)}
        </p>
        <p>
          <b>Ouvert le :</b> {frDate(d.opened_at)} &nbsp; <b>Statut :</b> {DOSSIER_STATUTS.find((s) => s.value === d.statut)?.label}

        </p>
        {d.d.origine && <p><b>Origine du signalement :</b> {d.d.origine}</p>}
        {d.d.motif && <p><b>Motif du classement :</b> {d.d.motif}</p>}
        <p style={{ marginTop: "5mm" }}><b>Élèves concernés</b></p>
        <table>
          <thead>
            <tr><th>Rôle</th><th>Élève</th><th>Classe</th><th>Référent</th></tr>
          </thead>
          <tbody>
            {parts.map((p) => (
              <tr key={p.id}>
                <td>{PARTICIPANT_ROLES.find((r) => r.value === p.role)?.label}</td>
                <td>{nomComplet(p)}</td>
                <td>{p.d.classe}</td>
                <td>{nomU(p.referent_id)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p style={{ marginTop: "5mm" }}><b>Chronologie des entretiens</b></p>
        <table>
          <thead>
            <tr><th>Date</th><th>Entretien</th><th>Élève</th><th>Mené par</th><th>Statut</th></tr>
          </thead>
          <tbody>
            {chrono.map((e) => (
              <tr key={e.id}>
                <td>{e.date ? dateLongue(e.date, e.heure) : "non planifié"}</td>
                <td>{typeLabel(e.type, e.rang)}</td>
                <td>{nomComplet(pById(e.participant_id))}</td>
                <td>{nomU(e.intervenant_id)}</td>
                <td>{ENTRETIEN_STATUTS.find((s) => s.value === e.statut)?.label}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {d.d.notes && (
          <>
            <p style={{ marginTop: "5mm" }}><b>Notes de suivi</b></p>
            <p style={{ whiteSpace: "pre-wrap" }}>{d.d.notes}</p>
          </>
        )}
        <p style={{ marginTop: "8mm", fontSize: "9pt" }}>
          Édité par {me?.user?.nom} le {new Date().toLocaleDateString("fr-FR")} à {new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}.
          Document confidentiel, à conserver dans un lieu fermé.
        </p>
        <Footer text={data.settings.etablissement} />
      </section>

      {ents.filter((e) => e.type === "cible").sort(byRang).map((e) => (
        <FicheCible key={e.id} p={pById(e.participant_id)} e={e} {...common} />
      ))}
      {ents.filter((e) => e.type === "parents").sort(byRang).map((e) => (
        <FicheParents key={e.id} p={pById(e.participant_id)} e={e} {...common} />
      ))}
      {parts
        .filter((p) => p.role !== "cible")
        .map((p) => {
          const list = ents.filter((e) => e.participant_id === p.id && e.type === "intimidateur").sort(byRang);
          return list.length ? <FicheIntimidateur key={p.id} p={p} cible={cible} entretiens={list} {...common} /> : null;
        })}
      {(() => {
        const list = ents.filter((e) => e.type === "bilan").sort(byRang);
        return list.length ? <FicheBilan p={cible} entretiens={list} {...common} /> : null;
      })()}

    </>
  );
}
