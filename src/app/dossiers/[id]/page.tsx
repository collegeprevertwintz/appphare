"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { rpc } from "@/lib/client/api";
import { frDate, nomComplet, useApp, useData, type Participant } from "@/lib/client/store";
import { AutresDossiers, DossierBadge, EleveFields, EntretienLine, Frise, Modal, ROLE_STYLE, UserSelect, archiveAFaire, dossierLabel } from "@/components/common";
import { typesFor } from "@/components/PlanifierModal";
import PlanifierModal from "@/components/PlanifierModal";
import { DOSSIER_STATUTS, PARTICIPANT_ROLES, type DossierData, type DossierStatut, type EleveData, type ParticipantRole } from "@/lib/types";

function ParticipantModal({ dossierId, p, onClose }: { dossierId: string; p?: Participant; onClose: () => void }) {
  const { enc, reload } = useApp();
  const data = useData();
  const initial = p?.eleve_id ? data.eleves.find((e) => e.id === p.eleve_id)?.d : undefined;
  const [el, setEl] = useState<EleveData>({
    nom: p?.d.nom ?? "",
    prenom: p?.d.prenom ?? "",
    classe: p?.d.classe ?? "",
    ine: initial?.ine ?? "",
  });
  const [eleveId, setEleveId] = useState<string | null>(p?.eleve_id ?? null);
  const [role, setRole] = useState<ParticipantRole>(p?.role ?? "intimidateur");
  const [referent, setReferent] = useState<string | null>(p?.referent_id ?? null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Modal title={p ? "Modifier l’élève" : "Ajouter un élève au dossier"} onClose={onClose}>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          setErr(null);
          (async () => {
            const ident = { nom: el.nom.trim(), prenom: el.prenom.trim(), classe: el.classe.trim() };
            const dataC = await enc(ident);
            const eleve = await enc({ ...ident, ine: el.ine?.trim() || undefined });
            if (p) await rpc("participantUpdate", { id: p.id, data: dataC, eleve, referent_id: referent, ...(p.role !== "cible" ? { role } : {}) });
            else await rpc("participantCreate", { dossier_id: dossierId, role, referent_id: referent, data: dataC, eleve_id: eleveId, eleve });
            await reload();
            onClose();
          })()
            .catch((x: Error) => setErr(x.message))
            .finally(() => setBusy(false));
        }}
      >
        {p?.role !== "cible" && (
          <div className="flex flex-wrap gap-2">
            {PARTICIPANT_ROLES.filter((r) => r.value !== "cible").map((r) => (
              <button
                type="button"
                key={r.value}
                onClick={() => setRole(r.value)}
                className={`rounded-lg px-3 py-1.5 text-sm ring-1 ${role === r.value ? "bg-indigo-700 text-white ring-indigo-700" : "bg-white ring-slate-300"}`}
              >
                {r.label}
              </button>
            ))}
          </div>
        )}
        <EleveFields
          value={el}
          onChange={setEl}
          eleveId={eleveId}
          locked={!!p}
          role={role}
          onPick={(id, d) => {
            setEleveId(id);
            if (d) setEl({ ...d, ine: d.ine ?? "" });
          }}
        />
        <div>
          <label className="label">Référent</label>
          <UserSelect value={referent} onChange={setReferent} />
        </div>
        <div className="flex gap-2">
          <button className="btn-primary" disabled={busy}>Enregistrer</button>
          <button type="button" className="btn-secondary" onClick={onClose}>Annuler</button>
        </div>
        {err && <p className="text-sm text-red-700">{err}</p>}
      </form>
    </Modal>
  );
}

export default function DossierPage() {
  const { id } = useParams<{ id: string }>();
  const { enc, reload, me } = useApp();
  const data = useData();
  const router = useRouter();
  const d = data.dossiers.find((x) => x.id === id);
  const parts = data.participants.filter((p) => p.dossier_id === id);
  const [planifier, setPlanifier] = useState<string | null>(null);
  const [editP, setEditP] = useState<Participant | "new" | null>(null);
  const [notes, setNotes] = useState<DossierData>(d?.d ?? {});
  const [notesSaved, setNotesSaved] = useState(true);
  const gestionnaire = me?.user?.role === "gestionnaire";

  useEffect(() => {
    if (d) void rpc("auditLog", { event: "consultation_dossier", objet: dossierLabel(d) }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!d) return <p className="text-slate-500">Dossier introuvable (peut-être supprimé). <Link className="underline" href="/dossiers">Retour</Link></p>;
  const cible = parts.find((p) => p.role === "cible");

  const setStatut = async (statut: DossierStatut) => {
    await rpc("dossierUpdate", { id, statut });
    await reload();
  };
  const saveNotes = async () => {
    await rpc("dossierUpdate", { id, data: await enc(notes) });
    setNotesSaved(true);
    await reload();
  };

  const roleLabel = (r: ParticipantRole) => PARTICIPANT_ROLES.find((x) => x.value === r)?.label;

  return (
    <div>
      <div className="mb-1 text-sm text-slate-500">
        <Link href="/dossiers" className="hover:underline">Dossiers</Link> / {dossierLabel(d)}
      </div>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">
          {nomComplet(cible)} <span className="text-base font-normal text-slate-500">{cible?.d.classe}</span>
        </h1>
        <DossierBadge statut={d.statut} />
        {d.gel && <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs text-sky-900">Gelé (pas de purge)</span>}
        <div className="ml-auto flex flex-wrap gap-2">
          <Link href={`/impression/dossier/${d.id}`} target="_blank" className="btn-secondary">
            Imprimer le dossier complet
          </Link>
          {d.statut !== "en_cours" && (
            <Link href={`/impression/dossier/${d.id}?archive=1`} target="_blank" className={archiveAFaire(d) ? "btn-primary" : "btn-secondary"}>
              Imprimer l’archive
            </Link>
          )}
          {gestionnaire && (
            <button
              className="btn-danger"
              onClick={async () => {
                if (!confirm("Supprimer définitivement ce dossier et toutes ses fiches ?")) return;
                await rpc("dossierDelete", { id });
                await reload();
                router.push("/dossiers");
              }}
            >
              Supprimer
            </button>
          )}
        </div>
      </div>

      {d.closed_at && (
        <section className={`mb-5 flex flex-wrap items-center gap-x-8 gap-y-3 rounded-xl border-2 px-5 py-4 ${archiveAFaire(d) ? "border-sky-400 bg-sky-50" : "border-slate-300 bg-white"}`}>
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Fin de traitement</div>
            <div className="text-2xl font-bold">{frDate(d.closed_at, { day: "numeric", month: "long", year: "numeric" })}</div>
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Archives à conserver jusqu’au</div>
            <div className="text-lg font-semibold">{frDate(d.destroy_at, { day: "numeric", month: "long", year: "numeric" })}</div>
          </div>
          <div className="ml-auto text-sm">
            {d.archived_at ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-emerald-800">
                  ✓ Archive imprimée le {frDate(d.archived_at.slice(0, 10))}
                  {d.archived_by ? ` par ${d.archived_by}` : ""}
                </span>
                <button
                  className="text-xs text-slate-500 underline"
                  onClick={async () => {
                    await rpc("dossierUpdate", { id, archived: false });
                    await reload();
                  }}
                >
                  annuler
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-sky-900">Archive papier pas encore imprimée</span>
                <button
                  className="btn-secondary !py-1 text-xs"
                  onClick={async () => {
                    await rpc("dossierUpdate", { id, archived: true });
                    await reload();
                  }}
                >
                  Marquer comme imprimée
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      <section className="card mb-5 !p-3">
        <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Frise du dossier</div>
        <Frise dossier={d} />
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="grid content-start gap-4">
          {parts.map((p) => {
            const ents = data.entretiens
              .filter((e) => e.participant_id === p.id)
              .sort((a, b) => `${a.date ?? "9999"}${a.heure ?? ""}`.localeCompare(`${b.date ?? "9999"}${b.heure ?? ""}`));
            return (
              <section key={p.id} className="card !p-4">
                <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${ROLE_STYLE[p.role]}`}>
                    {roleLabel(p.role)}
                  </span>
                  <span className="font-semibold">{nomComplet(p)}</span>
                  <span className="text-sm text-slate-500">{p.d.classe}</span>
                  <span className="flex items-center gap-1 text-sm text-slate-600">
                    Référent :
                    <UserSelect
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-sm"
                      value={p.referent_id}
                      onChange={async (v) => {
                        await rpc("participantUpdate", { id: p.id, referent_id: v });
                        await reload();
                      }}
                    />
                  </span>
                  <div className="ml-auto flex gap-2">
                    <button className="btn-secondary !px-2.5 !py-1" onClick={() => setEditP(p)}>Modifier</button>
                    {p.role !== "cible" && (
                      <button
                        className="btn-danger !px-2.5 !py-1"
                        onClick={async () => {
                          if (!confirm("Retirer cet élève du dossier (et ses fiches) ?")) return;
                          await rpc("participantDelete", { id: p.id });
                          await reload();
                        }}
                      >
                        Retirer
                      </button>
                    )}
                    {typesFor(p.role).length > 0 && (
                      <button className="btn-primary !px-2.5 !py-1" onClick={() => setPlanifier(p.id)}>+ Entretien</button>
                    )}
                  </div>
                  <div className="basis-full">
                    <AutresDossiers p={p} />
                  </div>
                </div>
                <div className="grid gap-2">
                  {ents.length ? ents.map((e) => <EntretienLine key={e.id} e={e} showDossier={false} />) : <p className="text-sm text-slate-500">Aucun entretien.</p>}
                </div>
              </section>
            );
          })}
          <button className="btn-secondary justify-self-start" onClick={() => setEditP("new")}>
            + Ajouter un intimidateur présumé, un témoin ou un élève soutien
          </button>
        </div>

        <aside className="grid content-start gap-4">
          <section className="card !p-4">
            <label className="label">Statut du dossier</label>
            <select className="input" value={d.statut} onChange={(e) => void setStatut(e.target.value as DossierStatut)}>
              {DOSSIER_STATUTS.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-slate-500">Ouvert le</dt>
              <dd>{frDate(d.opened_at)}</dd>
              {d.closed_at && (
                <>
                  <dt className="self-center text-slate-500">Fin de traitement</dt>
                  <dd>
                    <input
                      type="date"
                      className="rounded-md border border-slate-200 px-2 py-0.5"
                      value={d.closed_at}
                      aria-label="Date de fin de traitement"
                      onChange={async (e) => {
                        if (!e.target.value) return;
                        await rpc("dossierUpdate", { id, closed_at: e.target.value });
                        await reload();
                      }}
                    />
                  </dd>
                  <dt className="text-slate-500">Destruction</dt>
                  <dd>{frDate(d.destroy_at)}</dd>
                </>
              )}
            </dl>
            {d.statut === "en_cours" && (
              <p className="mt-2 text-xs text-slate-500">
                Choisir un statut « Clôturé » ou « Classé » fixe la fin de traitement à aujourd’hui (modifiable ensuite).
              </p>
            )}
            {gestionnaire && d.statut !== "en_cours" && (
              <label className="mt-3 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={d.gel}
                  onChange={async (e) => {
                    await rpc("dossierUpdate", { id, gel: e.target.checked });
                    await reload();
                  }}
                />
                Geler (empêche la destruction automatique)
              </label>
            )}
          </section>
          <section className="card !p-4">
            <label className="label">Origine du signalement</label>
            <input className="input mb-3" value={notes.origine ?? ""} onChange={(e) => { setNotes({ ...notes, origine: e.target.value }); setNotesSaved(false); }} />
            {d.statut === "hors_phare" && (
              <>
                <label className="label">Motif du classement</label>
                <input className="input mb-3" value={notes.motif ?? ""} onChange={(e) => { setNotes({ ...notes, motif: e.target.value }); setNotesSaved(false); }} placeholder="ex. conflit entre pairs, repris par la direction" />
              </>
            )}
            <label className="label">Notes de suivi</label>
            <textarea className="input min-h-28" value={notes.notes ?? ""} onChange={(e) => { setNotes({ ...notes, notes: e.target.value }); setNotesSaved(false); }} />
            <button className="btn-primary mt-2" disabled={notesSaved} onClick={() => void saveNotes()}>
              {notesSaved ? "Enregistré" : "Enregistrer"}
            </button>
          </section>
        </aside>
      </div>

      {planifier && <PlanifierModal dossierId={id} participantId={planifier} onClose={() => setPlanifier(null)} />}
      {editP && <ParticipantModal dossierId={id} p={editP === "new" ? undefined : editP} onClose={() => setEditP(null)} />}
    </div>
  );
}
