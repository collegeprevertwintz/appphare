"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { rpc } from "@/lib/client/api";
import { nomComplet, useApp, useData } from "@/lib/client/store";
import { ENTRETIEN_TYPES, type EntretienType, type ParticipantRole } from "@/lib/types";
import { Modal, SalleInput, UserSelect } from "./common";

export function typesFor(role: ParticipantRole): EntretienType[] {
  return role === "cible" ? ["cible", "parents", "bilan"] : role === "temoin" ? [] : ["intimidateur"];
}

export default function PlanifierModal({
  dossierId,
  participantId,
  onClose,
  openAfter = false,
}: {
  dossierId: string;
  participantId?: string;
  onClose: () => void;
  openAfter?: boolean;
}) {
  const { reload } = useApp();
  const data = useData();
  const router = useRouter();
  const participants = data.participants.filter((p) => p.dossier_id === dossierId && typesFor(p.role).length > 0);
  const [pid, setPid] = useState(participantId ?? participants[0]?.id ?? "");
  const p = participants.find((x) => x.id === pid);
  const types = p ? typesFor(p.role) : [];
  const [type, setType] = useState<EntretienType>(types[0] ?? "cible");
  const [date, setDate] = useState("");
  const [heure, setHeure] = useState("");
  const [salle, setSalle] = useState("");
  const [intervenant, setIntervenant] = useState<string | null>(p?.referent_id ?? null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const conflits = data.entretiens.filter(
    (e) => date && heure && e.date === date && e.heure === heure && e.statut !== "annule" && ((salle && e.salle === salle) || e.intervenant_id === intervenant),
  );
  const effectiveType = types.includes(type) ? type : types[0];

  return (
    <Modal title="Planifier un entretien" onClose={onClose}>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          setErr(null);
          rpc<{ id: string }>("entretienCreate", { participant_id: pid, type: effectiveType, date, heure, salle, intervenant_id: intervenant })
            .then(async (r) => {
              await reload();
              onClose();
              if (openAfter) router.push(`/entretiens/${r.id}`);
            })
            .catch((x: Error) => setErr(x.message))
            .finally(() => setBusy(false));
        }}
      >
        <div>
          <label className="label">Élève</label>
          <select
            className="input"
            value={pid}
            onChange={(e) => {
              setPid(e.target.value);
              const np = participants.find((x) => x.id === e.target.value);
              if (np) {
                setType(typesFor(np.role)[0]);
                setIntervenant(np.referent_id);
              }
            }}
          >
            {participants.map((x) => (
              <option key={x.id} value={x.id}>
                {nomComplet(x)} — {x.role === "cible" ? "cible" : x.role === "soutien" ? "soutien" : "intimidateur présumé"}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Type d’entretien</label>
          <div className="flex flex-wrap gap-2">
            {types.map((t) => (
              <button
                type="button"
                key={t}
                onClick={() => setType(t)}
                className={`rounded-lg px-3 py-1.5 text-sm ring-1 ${effectiveType === t ? "bg-indigo-700 text-white ring-indigo-700" : "bg-white ring-slate-300"}`}
              >
                {ENTRETIEN_TYPES.find((x) => x.value === t)?.label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <label className="label">Date</label>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <label className="label">Heure</label>
            <input className="input" type="time" value={heure} onChange={(e) => setHeure(e.target.value)} step={300} />
          </div>
          <div>
            <label className="label">Salle</label>
            <SalleInput value={salle} onChange={setSalle} />
          </div>
        </div>
        <div>
          <label className="label">Mené par</label>
          <UserSelect value={intervenant} onChange={setIntervenant} emptyLabel="— à attribuer plus tard —" />
          {!intervenant && <p className="mt-1 text-xs text-red-700">L’entretien apparaîtra en rouge dans l’agenda tant que personne ne le prend en charge.</p>}
        </div>
        {conflits.length > 0 && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Attention : {conflits.length} autre(s) entretien(s) au même créneau avec la même salle ou le même intervenant.
          </p>
        )}
        <p className="text-xs text-slate-500">Sans date, l’entretien apparaît dans « À planifier ».</p>
        <div className="flex gap-2">
          <button className="btn-primary" disabled={busy || !pid}>
            {openAfter ? "Créer et ouvrir la fiche" : "Planifier"}
          </button>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Annuler
          </button>
        </div>
        {err && <p className="text-sm text-red-700">{err}</p>}
      </form>
    </Modal>
  );
}
