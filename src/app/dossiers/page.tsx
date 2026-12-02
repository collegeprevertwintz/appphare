"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { rpc } from "@/lib/client/api";
import { frDate, nomComplet, todayIso, useApp, useData, userNom } from "@/lib/client/store";
import { ClasseInput, DossierBadge, Frise, Modal, UserSelect, archiveAFaire, useIndex } from "@/components/common";
import { DOSSIER_STATUTS, type DossierStatut } from "@/lib/types";

function NouveauDossier({ onClose }: { onClose: () => void }) {
  const { enc, reload, me } = useApp();
  const router = useRouter();
  const [f, setF] = useState({ nom: "", prenom: "", classe: "", origine: "" });
  const [referent, setReferent] = useState<string | null>(me?.user?.id ?? null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Modal title="Nouveau dossier" onClose={onClose}>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          (async () => {
            const r = await rpc<{ id: string }>("dossierCreate", {
              data: await enc({ origine: f.origine }),
              cible: await enc({ nom: f.nom.trim(), prenom: f.prenom.trim(), classe: f.classe.trim() }),
              referent_id: referent,
            });
            await reload();
            router.push(`/dossiers/${r.id}`);
          })()
            .catch((x: Error) => setErr(x.message))
            .finally(() => setBusy(false));
        }}
      >
        <p className="text-sm text-slate-600">Élève cible</p>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Nom</label>
            <input className="input" value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} required autoFocus />
          </div>
          <div>
            <label className="label">Prénom</label>
            <input className="input" value={f.prenom} onChange={(e) => setF({ ...f, prenom: e.target.value })} required />
          </div>
          <div>
            <label className="label">Classe</label>
            <ClasseInput value={f.classe} onChange={(v) => setF({ ...f, classe: v })} />
          </div>
          <div>
            <label className="label">Référent cible</label>
            <UserSelect value={referent} onChange={setReferent} />
          </div>
        </div>
        <div>
          <label className="label">Origine du signalement (facultatif)</label>
          <input className="input" value={f.origine} onChange={(e) => setF({ ...f, origine: e.target.value })} placeholder="ex. parents, enseignant, élève…" />
        </div>
        <div className="flex gap-2">
          <button className="btn-primary" disabled={busy}>Créer le dossier</button>
          <button type="button" className="btn-secondary" onClick={onClose}>Annuler</button>
        </div>
        {err && <p className="text-sm text-red-700">{err}</p>}
      </form>
    </Modal>
  );
}

export default function Dossiers() {
  const data = useData();
  const idx = useIndex();
  const [search, setSearch] = useState("");
  const [statut, setStatut] = useState<DossierStatut | "tous" | "clos" | "a_archiver">("en_cours");
  const router = useRouter();
  const [nouveau, setNouveau] = useState(false);
  const today = todayIso();

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("nouveau")) setNouveau(true);
  }, []);

  const rows = useMemo(() => {
    const s = search.trim().toLowerCase();
    return data.dossiers
      .filter((d) =>
        statut === "tous" ? true : statut === "clos" ? d.statut !== "en_cours" : statut === "a_archiver" ? archiveAFaire(d) : d.statut === statut,
      )
      .map((d) => {
        const parts = data.participants.filter((p) => p.dossier_id === d.id);
        const ents = data.entretiens.filter((e) => e.dossier_id === d.id && e.statut !== "annule");
        const prochain = ents.filter((e) => e.date && e.date >= today).sort((a, b) => `${a.date}${a.heure}`.localeCompare(`${b.date}${b.heure}`))[0];
        return { d, parts, cible: idx.cibleOf.get(d.id), nb: ents.length, prochain };
      })
      .filter(
        (r) =>
          !s ||
          `${r.d.numero}` === s ||
          r.parts.some((p) => `${p.d.nom} ${p.d.prenom} ${p.d.classe}`.toLowerCase().includes(s)),
      );
  }, [data, idx, search, statut, today]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">Dossiers</h1>
        <input className="input !w-64" placeholder="Rechercher un élève, une classe, un n°…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="input !w-auto" value={statut} onChange={(e) => setStatut(e.target.value as typeof statut)}>
          <option value="en_cours">En cours</option>
          <option value="clos">Clôturés</option>
          <option value="a_archiver">Archive papier à imprimer</option>
          {DOSSIER_STATUTS.filter((s) => s.value !== "en_cours").map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
          <option value="tous">Tous</option>
        </select>
        <button className="btn-primary ml-auto" onClick={() => setNouveau(true)}>
          + Nouveau dossier
        </button>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">N°</th>
              <th className="px-3 py-2">Élève cible</th>
              <th className="px-3 py-2">Référent</th>
              <th className="px-3 py-2">Autres élèves</th>
              <th className="px-3 py-2">Frise des entretiens</th>
              <th className="px-3 py-2">Prochain RDV</th>
              <th className="px-3 py-2">Statut</th>
              <th className="px-3 py-2">Fin de traitement</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.d.id} className="cursor-pointer border-t border-slate-100 align-top hover:bg-indigo-50/40" onClick={() => router.push(`/dossiers/${r.d.id}`)}>
                <td className="px-3 py-2 tabular-nums text-slate-500">
                  <Link href={`/dossiers/${r.d.id}`}>{r.d.annee.slice(2, 4)}-{String(r.d.numero).padStart(3, "0")}</Link>
                </td>
                <td className="px-3 py-2 font-medium">
                  <Link href={`/dossiers/${r.d.id}`} className="hover:underline">
                    {nomComplet(r.cible)}
                  </Link>{" "}
                  <span className="text-slate-500">{r.cible?.d.classe}</span>
                </td>
                <td className="px-3 py-2">{userNom(data.users, r.cible?.referent_id)}</td>
                <td className="px-3 py-2 text-slate-600">{r.parts.filter((p) => p.role !== "cible").map((p) => nomComplet(p)).join(", ")}</td>
                <td className="px-3 py-2">
                  <Frise dossier={r.d} />
                </td>
                <td className="px-3 py-2">{r.prochain ? `${frDate(r.prochain.date, { day: "numeric", month: "short" })} ${r.prochain.heure ?? ""}` : "—"}</td>
                <td className="px-3 py-2">
                  <DossierBadge statut={r.d.statut} />
                </td>
                <td className="whitespace-nowrap px-3 py-2">
                  {r.d.closed_at ? (
                    <>
                      <div className="font-semibold">{frDate(r.d.closed_at)}</div>
                      {archiveAFaire(r.d) ? (
                        <span className="rounded bg-sky-100 px-1.5 text-xs font-semibold text-sky-900">Archive à imprimer</span>
                      ) : (
                        <span className="text-xs text-slate-500">archivé le {frDate(r.d.archived_at?.slice(0, 10))}</span>
                      )}
                    </>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-8 text-center text-slate-500">
                  Aucun dossier.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Frise : C = entretien cible, I = intimidateur, P = parents, B = bilan, ✓ = effectué. Pointillés rouges : sans intervenant.
        Cliquez sur une pastille pour ouvrir la fiche, ou sur la ligne pour ouvrir le dossier.
      </p>
      {nouveau && <NouveauDossier onClose={() => setNouveau(false)} />}
    </div>
  );
}
