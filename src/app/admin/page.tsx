"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { rpc } from "@/lib/client/api";
import { frDate, nomComplet, useApp, useData } from "@/lib/client/store";
import { Modal, dossierLabel, useIndex } from "@/components/common";

function tempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const a = crypto.getRandomValues(new Uint32Array(12));
  return Array.from(a, (x) => chars[x % chars.length]).join("");
}

function Personnels() {
  const { me, reload } = useApp();
  const data = useData();
  const [creer, setCreer] = useState(false);
  const [f, setF] = useState({ nom: "", email: "", role: "personnel", password: tempPassword() });
  const [info, setInfo] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const act = async (payload: Record<string, unknown>, okMsg?: string) => {
    setErr(null);
    try {
      await rpc("userUpdate", payload);
      await reload();
      if (okMsg) setInfo(okMsg);
    } catch (x) {
      setErr((x as Error).message);
    }
  };

  return (
    <div>
      <div className="mb-3 flex items-center gap-3">
        <h2 className="text-lg font-semibold">Personnels pHARe</h2>
        <button className="btn-primary ml-auto" onClick={() => { setF({ nom: "", email: "", role: "personnel", password: tempPassword() }); setCreer(true); }}>
          + Ajouter un personnel
        </button>
      </div>
      {info && <p className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{info}</p>}
      {err && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{err}</p>}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">Nom</th>
              <th className="px-3 py-2">E-mail</th>
              <th className="px-3 py-2">Rôle</th>
              <th className="px-3 py-2">Double auth.</th>
              <th className="px-3 py-2">Dossiers suivis</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {data.users.map((u) => {
              const charge = new Set(
                data.participants
                  .filter((p) => p.referent_id === u.id && data.dossiers.find((d) => d.id === p.dossier_id)?.statut === "en_cours")
                  .map((p) => p.dossier_id),
              ).size;
              return (
                <tr key={u.id} className={`border-t border-slate-100 ${u.actif ? "" : "opacity-50"}`}>
                  <td className="px-3 py-2 font-medium">{u.nom}</td>
                  <td className="px-3 py-2">{u.email}</td>
                  <td className="px-3 py-2">
                    <select
                      className="rounded-md border border-slate-200 px-2 py-1"
                      value={u.role}
                      disabled={u.id === me?.user?.id}
                      onChange={(e) => void act({ id: u.id, role: e.target.value })}
                    >
                      <option value="personnel">Personnel pHARe</option>
                      <option value="gestionnaire">Gestionnaire</option>
                    </select>
                  </td>
                  <td className="px-3 py-2">{u.totp_enabled ? "Activée" : data.settings.mfa_required ? "À activer" : "—"}</td>
                  <td className="px-3 py-2 tabular-nums">{charge}</td>
                  <td className="px-3 py-2">
                    {u.id !== me?.user?.id && (
                      <div className="flex flex-wrap gap-1">
                        <button
                          className="btn-secondary !px-2 !py-1 text-xs"
                          onClick={() => {
                            const pw = tempPassword();
                            void act({ id: u.id, password: pw }, `Nouveau mot de passe provisoire pour ${u.nom} : ${pw} (à transmettre de vive voix).`);
                          }}
                        >
                          Réinit. mot de passe
                        </button>
                        <button className="btn-secondary !px-2 !py-1 text-xs" onClick={() => void act({ id: u.id, resetMfa: true }, `Double authentification réinitialisée pour ${u.nom}.`)}>
                          Réinit. double auth.
                        </button>
                        <button className="btn-secondary !px-2 !py-1 text-xs" onClick={() => void act({ id: u.id, actif: !u.actif })}>
                          {u.actif ? "Désactiver" : "Réactiver"}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-slate-500">
        Chaque nouveau personnel se connecte avec le mot de passe provisoire, en choisit un nouveau, active la double authentification, puis saisit la
        phrase secrète d’équipe que vous lui communiquez de vive voix.
      </p>
      {creer && (
        <Modal title="Ajouter un personnel" onClose={() => setCreer(false)}>
          <form
            className="grid gap-3"
            onSubmit={async (e) => {
              e.preventDefault();
              setErr(null);
              try {
                await rpc("userCreate", f);
                await reload();
                setInfo(`Compte créé pour ${f.nom} (${f.email}). Mot de passe provisoire : ${f.password} (à transmettre de vive voix).`);
                setCreer(false);
              } catch (x) {
                setErr((x as Error).message);
                setCreer(false);
              }
            }}
          >
            <div>
              <label className="label">Nom affiché</label>
              <input className="input" value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} required placeholder="Mme Martin" autoFocus />
            </div>
            <div>
              <label className="label">E-mail</label>
              <input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required />
            </div>
            <div>
              <label className="label">Rôle</label>
              <select className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
                <option value="personnel">Personnel pHARe</option>
                <option value="gestionnaire">Gestionnaire</option>
              </select>
            </div>
            <div>
              <label className="label">Mot de passe provisoire</label>
              <input className="input font-mono" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required />
            </div>
            <button className="btn-primary">Créer le compte</button>
          </form>
        </Modal>
      )}
    </div>
  );
}

function Parametres() {
  const { reload } = useApp();
  const data = useData();
  const s = data.settings;
  const [etab, setEtab] = useState(s.etablissement);
  const [classes, setClasses] = useState(s.classes.join("\n"));
  const [salles, setSalles] = useState(s.salles.join("\n"));
  const [years, setYears] = useState(String(s.retention_years));
  const [mfa, setMfa] = useState(s.mfa_required);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <form
      className="grid max-w-2xl gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await rpc("settingsUpdate", {
            etablissement: etab,
            classes: classes.split(/[\n,;]/),
            salles: salles.split(/[\n,;]/),
            retention_years: Number(years),
            mfa_required: mfa,
          });
          await reload();
          setMsg("Paramètres enregistrés.");
        } catch (x) {
          setMsg((x as Error).message);
        }
      }}
    >
      <div>
        <label className="label">Établissement (pied de page des fiches imprimées)</label>
        <input className="input" value={etab} onChange={(e) => setEtab(e.target.value)} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label">Classes (une par ligne)</label>
          <textarea className="input min-h-48 font-mono" value={classes} onChange={(e) => setClasses(e.target.value)} placeholder={"6e1\n6e2\n5e1"} />
        </div>
        <div>
          <label className="label">Salles (une par ligne)</label>
          <textarea className="input min-h-48 font-mono" value={salles} onChange={(e) => setSalles(e.target.value)} placeholder={"101\n109\nMusique"} />
        </div>
      </div>
      <div>
        <label className="label">Durée de conservation après clôture (années)</label>
        <input className="input !w-24" type="number" min={1} max={20} value={years} onChange={(e) => setYears(e.target.value)} />
        <p className="mt-1 text-xs text-slate-500">S’applique aux dossiers clôturés à partir de maintenant.</p>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={mfa} onChange={(e) => setMfa(e.target.checked)} />
        <span>
          Exiger la double authentification (code à 6 chiffres sur téléphone) pour tous les personnels.
          <span className="block text-xs text-slate-500">Désactivée par défaut : les données restent chiffrées par la phrase secrète d’équipe.</span>
        </span>
      </label>
      <div className="flex items-center gap-3">
        <button className="btn-primary">Enregistrer</button>
        {msg && <span className="text-sm text-slate-600">{msg}</span>}
      </div>
    </form>
  );
}

function Conservation() {
  const { reload } = useApp();
  const data = useData();
  const idx = useIndex();
  const [msg, setMsg] = useState<string | null>(null);
  const clos = data.dossiers.filter((d) => d.statut !== "en_cours").sort((a, b) => (a.destroy_at ?? "").localeCompare(b.destroy_at ?? ""));
  return (
    <div>
      <p className="mb-3 max-w-3xl text-sm text-slate-600">
        Chaque dossier clôturé reçoit une date de destruction (clôture + {data.settings.retention_years} ans). Les dossiers arrivés à échéance sont
        supprimés automatiquement chaque nuit, sauf s’ils sont gelés.
      </p>
      <div className="mb-4 flex items-center gap-3">
        <button
          className="btn-secondary"
          onClick={async () => {
            const r = await rpc<{ purged: number }>("purgeNow");
            await reload();
            setMsg(`${r.purged} dossier(s) supprimé(s).`);
          }}
        >
          Lancer la purge maintenant
        </button>
        {msg && <span className="text-sm text-slate-600">{msg}</span>}
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">Dossier</th>
              <th className="px-3 py-2">Élève cible</th>
              <th className="px-3 py-2">Clôturé le</th>
              <th className="px-3 py-2">Destruction le</th>
              <th className="px-3 py-2">Gel</th>
            </tr>
          </thead>
          <tbody>
            {clos.map((d) => (
              <tr key={d.id} className="border-t border-slate-100">
                <td className="px-3 py-2"><Link className="hover:underline" href={`/dossiers/${d.id}`}>{dossierLabel(d)}</Link></td>
                <td className="px-3 py-2">{nomComplet(idx.cibleOf.get(d.id))}</td>
                <td className="px-3 py-2">{frDate(d.closed_at)}</td>
                <td className="px-3 py-2">{frDate(d.destroy_at)}</td>
                <td className="px-3 py-2">{d.gel ? "Oui" : ""}</td>
              </tr>
            ))}
            {clos.length === 0 && (
              <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-500">Aucun dossier clôturé.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

type AuditRow = { id: number; at: string; user_nom: string | null; action: string; objet: string | null; ip: string | null };

function Journal() {
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  useEffect(() => {
    void rpc<AuditRow[]>("auditList").then(setRows).catch(() => setRows([]));
  }, []);
  if (!rows) return <p className="text-sm text-slate-500">Chargement…</p>;
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-2">Date</th>
            <th className="px-3 py-2">Personnel</th>
            <th className="px-3 py-2">Action</th>
            <th className="px-3 py-2">Objet</th>
            <th className="px-3 py-2">Adresse IP</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-slate-100">
              <td className="whitespace-nowrap px-3 py-1.5 tabular-nums">{new Date(r.at).toLocaleString("fr-FR")}</td>
              <td className="px-3 py-1.5">{r.user_nom}</td>
              <td className="px-3 py-1.5">{r.action.replaceAll("_", " ")}</td>
              <td className="px-3 py-1.5 text-slate-600">{r.objet}</td>
              <td className="px-3 py-1.5 text-slate-500">{r.ip}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const TABS = [
  { id: "personnels", label: "Personnels" },
  { id: "parametres", label: "Paramètres" },
  { id: "conservation", label: "Conservation" },
  { id: "journal", label: "Journal d’audit" },
] as const;

export default function Admin() {
  const { me } = useApp();
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("personnels");
  if (me?.user?.role !== "gestionnaire") return <p className="text-slate-500">Réservé au gestionnaire.</p>;
  return (
    <div>
      <h1 className="mb-4 text-2xl font-semibold">Gestion</h1>
      <div className="mb-5 flex flex-wrap gap-1 border-b border-slate-200">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === t.id ? "border-indigo-700 text-indigo-800" : "border-transparent text-slate-500 hover:text-slate-800"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === "personnels" && <Personnels />}
      {tab === "parametres" && <Parametres />}
      {tab === "conservation" && <Conservation />}
      {tab === "journal" && <Journal />}
    </div>
  );
}
