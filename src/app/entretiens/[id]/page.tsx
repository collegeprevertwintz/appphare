"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { rpc } from "@/lib/client/api";
import { frDate, nomComplet, useApp, useData } from "@/lib/client/store";
import { DossierBadge, Frise, SalleInput, STATUT_STYLE, UserSelect, dossierLabel, useIndex } from "@/components/common";
import FicheForm from "@/components/FicheForm";
import { ficheFields, typeLabel } from "@/lib/fiches";
import { ENTRETIEN_STATUTS, type FicheData } from "@/lib/types";

type SaveState = "saved" | "dirty" | "saving" | "error";

export default function EntretienPage() {
  const { id } = useParams<{ id: string }>();
  const { enc, reload, patchEntretien } = useApp();
  const data = useData();
  const idx = useIndex();
  const router = useRouter();
  const e = data.entretiens.find((x) => x.id === id);
  const [fiche, setFiche] = useState<FicheData>(e?.f ?? {});
  const [save, setSave] = useState<SaveState>("saved");
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<FicheData>(e?.f ?? {});

  const persist = useCallback(
    async (extra: Record<string, unknown> = {}) => {
      if (!e) return;
      setSave("saving");
      try {
        const cipher = await enc(latest.current);
        const ficheStatut = (extra.fiche_statut as string) ?? (e.fiche_statut === "validee" ? "validee" : "brouillon");
        await rpc("entretienUpdate", { id: e.id, fiche: cipher, fiche_statut: ficheStatut, ...extra });
        patchEntretien(e.id, { f: latest.current, fiche: cipher, fiche_statut: ficheStatut as "brouillon", ...(extra as object) });
        setSave("saved");
      } catch (x) {
        setSave("error");
        setMsg((x as Error).message);
      }
    },
    [e, enc, patchEntretien],
  );

  useEffect(() => {
    const warn = (ev: BeforeUnloadEvent) => {
      if (save === "dirty" || save === "saving") ev.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [save]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  if (!e) return <p className="text-slate-500">Entretien introuvable. <Link className="underline" href="/agenda">Retour à l’agenda</Link></p>;

  const p = idx.participants.get(e.participant_id);
  const d = idx.dossiers.get(e.dossier_id);
  const cible = idx.cibleOf.get(e.dossier_id);
  const fields = ficheFields(e.type, e.rang);

  const onChange = (f: FicheData) => {
    latest.current = f;
    setFiche(f);
    setSave("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void persist(), 1200);
  };

  const updatePlanning = async (patch: Record<string, unknown>) => {
    patchEntretien(e.id, patch);
    try {
      await rpc("entretienUpdate", { id: e.id, ...patch });
    } catch (x) {
      setMsg((x as Error).message);
      await reload();
    }
  };

  const prochain = typeof fiche.prochain === "string" && fiche.prochain ? fiche.prochain : null;
  const dejaPrevu = prochain && data.entretiens.some((x) => x.participant_id === e.participant_id && x.date === prochain && x.id !== e.id);

  return (
    <div className="mx-auto max-w-4xl">
      {d && (
        <section className="mb-5 rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-3">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Link href={`/dossiers/${d.id}`} className="font-semibold text-indigo-900 hover:underline">
              Dossier {dossierLabel(d)} · {nomComplet(cible)} {cible?.d.classe ? `(${cible.d.classe})` : ""}
            </Link>
            <DossierBadge statut={d.statut} />
            <div className="ml-auto flex flex-wrap gap-2">
              <Link href={`/dossiers/${d.id}`} className="btn-secondary !py-1">
                Ouvrir le dossier
              </Link>
              <Link href={`/impression/dossier/${d.id}`} target="_blank" className="btn-secondary !py-1">
                Imprimer le dossier complet
              </Link>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Fiches du dossier :</span>
            <Frise dossier={d} currentId={e.id} />
          </div>
        </section>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">
          {typeLabel(e.type, e.rang)} : {e.type === "parents" ? `parents de ${nomComplet(p)}` : nomComplet(p)}{" "}
          <span className="text-base font-normal text-slate-500">{p?.d.classe}</span>
        </h1>
        <span className="ml-auto text-sm text-slate-500">
          {save === "saving" ? "Enregistrement chiffré…" : save === "dirty" ? "Modifications en cours…" : save === "error" ? "Erreur d’enregistrement" : "Enregistré"}
        </span>
      </div>
      {e.type === "intimidateur" && cible && <p className="mb-4 text-sm text-slate-600">Élève cible : {nomComplet(cible)}</p>}

      <section className="card mb-5 !p-4">
        <div className="grid gap-3 sm:grid-cols-4">
          <div>
            <label className="label">Date</label>
            <input className="input" type="date" value={e.date ?? ""} onChange={(ev) => void updatePlanning({ date: ev.target.value || null })} />
          </div>
          <div>
            <label className="label">Heure</label>
            <input className="input" type="time" value={e.heure ?? ""} onChange={(ev) => void updatePlanning({ heure: ev.target.value || null })} />
          </div>
          <div>
            <label className="label">Salle</label>
            <SalleInput value={e.salle ?? ""} onChange={(v) => void updatePlanning({ salle: v || null })} />
          </div>
          <div>
            <label className="label">{e.type === "cible" ? "Référent cible" : e.type === "intimidateur" ? "Entretien mené par" : "Intervenant"}</label>
            <UserSelect
              value={e.intervenant_id}
              emptyLabel="— à attribuer —"
              className={`input ${!e.intervenant_id ? "!border-red-400 !bg-red-50" : ""}`}
              onChange={(v) => void updatePlanning({ intervenant_id: v })}
            />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {ENTRETIEN_STATUTS.map((s) => (
            <button
              key={s.value}
              onClick={() => void updatePlanning({ statut: s.value })}
              className={`rounded-full px-3 py-1 text-sm ring-1 ${e.statut === s.value ? STATUT_STYLE[s.value] + " font-semibold ring-2" : "bg-white text-slate-600 ring-slate-200"}`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </section>

      <section className="card !p-5">
        <FicheForm fields={fields} data={fiche} onChange={onChange} />
        {prochain && !dejaPrevu && (
          <div className="mt-4 rounded-lg bg-indigo-50 p-3 text-sm text-indigo-900">
            Prochain entretien le {frDate(prochain)}.{" "}
            <button
              className="font-semibold underline"
              onClick={async () => {
                await rpc("entretienCreate", {
                  participant_id: e.participant_id,
                  type: e.type === "parents" ? "cible" : e.type,
                  date: prochain,
                  salle: e.salle,
                  intervenant_id: e.intervenant_id,
                });
                await reload();
                setMsg("Prochain entretien ajouté à l’agenda (heure à préciser).");
              }}
            >
              L’ajouter à l’agenda
            </button>
          </div>
        )}
        {msg && <p className="mt-3 text-sm text-slate-700">{msg}</p>}
        <div className="mt-6 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          <button
            className="btn-primary"
            onClick={async () => {
              if (timer.current) clearTimeout(timer.current);
              await persist({ fiche_statut: "validee", statut: "fait" });
              setMsg("Fiche validée.");
            }}
          >
            {e.fiche_statut === "validee" ? "Enregistrer (fiche validée)" : "Valider la fiche"}
          </button>
          <Link href={`/impression/entretien/${e.id}`} target="_blank" className="btn-secondary">
            Imprimer la fiche
          </Link>
          <button className="btn-secondary" onClick={() => router.push(`/dossiers/${e.dossier_id}`)}>
            Retour au dossier
          </button>
          <button
            className="btn-danger ml-auto"
            onClick={async () => {
              if (!confirm("Supprimer cet entretien et sa fiche ?")) return;
              await rpc("entretienDelete", { id: e.id });
              await reload();
              router.push(`/dossiers/${e.dossier_id}`);
            }}
          >
            Supprimer l’entretien
          </button>
        </div>
        <p className="mt-3 text-xs text-slate-400">
          Dernière modification {e.updated_at ? new Date(e.updated_at).toLocaleString("fr-FR") : ""}
        </p>
      </section>
    </div>
  );
}
