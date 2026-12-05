"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { rpc } from "@/lib/client/api";
import { authHash, keyMaterialFor, newApiAccess, storeKey } from "@/lib/client/crypto";
import { frDate, nomComplet, useApp, useData } from "@/lib/client/store";
import { dossierLabel, useIndex } from "@/components/common";

function Personnels() {
  const { me, reload } = useApp();
  const data = useData();
  const [nom, setNom] = useState("");
  const [info, setInfo] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const call = async (action: string, payload: Record<string, unknown>, okMsg?: string) => {
    setErr(null);
    setInfo(null);
    try {
      await rpc(action, payload);
      await reload();
      if (okMsg) setInfo(okMsg);
      return true;
    } catch (x) {
      setErr((x as Error).message);
      return false;
    }
  };

  return (
    <div>
      <h2 className="mb-3 text-lg font-semibold">Personnels pHARe</h2>
      <form
        className="mb-4 flex max-w-xl gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const n = nom.trim();
          if (n && (await call("userCreate", { nom: n }, `${n} ajouté(e) à la liste de connexion.`))) setNom("");
        }}
      >
        <input className="input" value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Nom affiché, ex. Mme Martin (CPE)" aria-label="Nom du personnel" />
        <button className="btn-primary whitespace-nowrap">+ Ajouter</button>
      </form>
      {info && <p className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{info}</p>}
      {err && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{err}</p>}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">Nom</th>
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
              const self = u.id === me?.user?.id;
              return (
                <tr key={u.id} className={`border-t border-slate-100 ${u.actif ? "" : "opacity-50"}`}>
                  <td className="px-3 py-2 font-medium">
                    {self ? (
                      u.nom
                    ) : (
                      <input
                        className="w-full rounded-md border border-transparent px-1 py-0.5 hover:border-slate-200 focus:border-indigo-400"
                        defaultValue={u.nom}
                        aria-label={`Nom de ${u.nom}`}
                        onBlur={(e) => {
                          const v = e.target.value.trim();
                          if (v && v !== u.nom) void call("userUpdate", { id: u.id, nom: v });
                        }}
                      />
                    )}
                  </td>
                  <td className="px-3 py-2">{u.role === "gestionnaire" ? "Gestionnaire" : "Personnel pHARe"}</td>
                  <td className="px-3 py-2">{u.totp_enabled ? "Activée" : data.settings.mfa_required ? "À activer" : "—"}</td>
                  <td className="px-3 py-2 tabular-nums">{charge}</td>
                  <td className="px-3 py-2">
                    {!self && (
                      <div className="flex flex-wrap gap-1">
                        {u.totp_enabled && (
                          <button className="btn-secondary !px-2 !py-1 text-xs" onClick={() => void call("userUpdate", { id: u.id, resetMfa: true }, `Double authentification réinitialisée pour ${u.nom}.`)}>
                            Réinit. double auth.
                          </button>
                        )}
                        <button className="btn-secondary !px-2 !py-1 text-xs" onClick={() => void call("userUpdate", { id: u.id, actif: !u.actif })}>
                          {u.actif ? "Retirer de la liste" : "Remettre dans la liste"}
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
        Les personnels se connectent en choisissant leur nom dans la liste, avec le mot de passe commun (onglet « Mots de passe »).
        Le nom choisi sert au suivi : référent, intervenant, journal d’audit. Un personnel retiré n’apparaît plus à la connexion,
        mais son nom reste dans les dossiers.
      </p>
    </div>
  );
}

function MotsDePasse() {
  const { key, setKey } = useApp();
  const [p, setP] = useState({ n1: "", n2: "" });
  const [g, setG] = useState({ old: "", n1: "", n2: "" });
  const [msgP, setMsgP] = useState<string | null>(null);
  const [msgG, setMsgG] = useState<string | null>(null);
  return (
    <div className="grid max-w-2xl gap-6">
      <form
        className="card grid gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (p.n1.length < 8) return setMsgP("8 caractères minimum.");
          if (p.n1 !== p.n2) return setMsgP("La confirmation ne correspond pas.");
          try {
            await rpc("personnelsPassword", await keyMaterialFor("personnels", p.n1, key!));
            setP({ n1: "", n2: "" });
            setMsgP("Mot de passe commun modifié. Les personnels connectés devront se reconnecter avec le nouveau.");
          } catch (x) {
            setMsgP((x as Error).message);
          }
        }}
      >
        <h2 className="font-semibold">Mot de passe commun des personnels</h2>
        <p className="text-sm text-slate-600">
          À changer en cas de départ d’un personnel ou de doute. Les données restent lisibles : seule la clé d’accès est rechiffrée.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Nouveau mot de passe commun</label>
            <input className="input" type="password" value={p.n1} onChange={(e) => setP({ ...p, n1: e.target.value })} required autoComplete="new-password" />
          </div>
          <div>
            <label className="label">Confirmation</label>
            <input className="input" type="password" value={p.n2} onChange={(e) => setP({ ...p, n2: e.target.value })} required autoComplete="new-password" />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button className="btn-primary">Changer le mot de passe commun</button>
          {msgP && <span className="text-sm text-slate-600">{msgP}</span>}
        </div>
      </form>
      <form
        className="card grid gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (g.n1.length < 10) return setMsgG("10 caractères minimum.");
          if (g.n1 !== g.n2) return setMsgG("La confirmation ne correspond pas.");
          try {
            await rpc("changePassword", { oldAuth: await authHash("gestionnaire", g.old), ...(await keyMaterialFor("gestionnaire", g.n1, key!)) });
            await storeKey(key!);
            setKey(key);
            setG({ old: "", n1: "", n2: "" });
            setMsgG("Mot de passe gestionnaire modifié.");
          } catch (x) {
            setMsgG((x as Error).message);
          }
        }}
      >
        <h2 className="font-semibold">Mot de passe du compte « Gestionnaire pHARe »</h2>
        <div>
          <label className="label">Mot de passe actuel</label>
          <input className="input" type="password" value={g.old} onChange={(e) => setG({ ...g, old: e.target.value })} required autoComplete="current-password" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Nouveau mot de passe (10 caractères min.)</label>
            <input className="input" type="password" value={g.n1} onChange={(e) => setG({ ...g, n1: e.target.value })} required autoComplete="new-password" />
          </div>
          <div>
            <label className="label">Confirmation</label>
            <input className="input" type="password" value={g.n2} onChange={(e) => setG({ ...g, n2: e.target.value })} required autoComplete="new-password" />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button className="btn-primary">Changer le mot de passe gestionnaire</button>
          {msgG && <span className="text-sm text-slate-600">{msgG}</span>}
        </div>
      </form>
    </div>
  );
}

type ApiAccess = { created_at: string; created_by: string; last_used: string | null } | null;

function AccesPerdirNote() {
  const { key } = useApp();
  const [acces, setAcces] = useState<ApiAccess | undefined>(undefined);
  const [nouveau, setNouveau] = useState<{ url: string; cle: string } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const charger = () => void rpc<{ acces: ApiAccess }>("apiAccessGet").then((r) => setAcces(r.acces)).catch((x: Error) => setMsg(x.message));
  useEffect(charger, []);
  const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("fr-FR") : "jamais");
  const copier = (t: string) => void navigator.clipboard?.writeText(t).then(() => setMsg("Copié dans le presse-papiers."));
  return (
    <div className="grid max-w-3xl gap-4">
      <p className="text-sm text-slate-600">
        Permet à perdirNote de lire tous les dossiers, élèves, entretiens et fiches, et de créer un dossier pour lancer un protocole.
        Le paramétrage des entretiens reste ici. Les données circulent chiffrées : perdirNote les déchiffre avec la clé de connexion,
        qu’il est seul à détenir. Chaque accès est noté dans le journal d’audit.
      </p>
      {acces === undefined ? (
        <p className="text-sm text-slate-500">Chargement…</p>
      ) : acces ? (
        <div className="card grid gap-1 !p-4 text-sm">
          <p className="font-semibold text-emerald-800">Accès actif</p>
          <p>Créé le {fmt(acces.created_at)} par {acces.created_by}</p>
          <p>Dernière utilisation : {fmt(acces.last_used)}</p>
        </div>
      ) : (
        <p className="card !p-4 text-sm text-slate-600">Aucun accès distant : perdirNote ne peut rien lire.</p>
      )}
      {nouveau && (
        <div className="rounded-xl border-2 border-amber-400 bg-amber-50 p-4 text-sm">
          <p className="mb-2 font-semibold text-amber-900">
            À saisir maintenant dans perdirNote (paramètres de l’établissement). La clé ne sera plus jamais affichée.
          </p>
          <label className="label">Adresse du suivi pHARe</label>
          <div className="mb-2 flex gap-2">
            <input className="input font-mono" readOnly value={nouveau.url} aria-label="Adresse du suivi pHARe" />
            <button className="btn-secondary" onClick={() => copier(nouveau.url)}>Copier</button>
          </div>
          <label className="label">Clé de connexion</label>
          <div className="flex gap-2">
            <input className="input font-mono text-xs" readOnly value={nouveau.cle} aria-label="Clé de connexion" />
            <button className="btn-secondary" onClick={() => copier(nouveau.cle)}>Copier</button>
          </div>
          <p className="mt-2 text-xs text-amber-900">Ne l’envoyez pas par e-mail : elle donne accès à toutes les données.</p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button
          className="btn-primary"
          onClick={async () => {
            if (acces && !confirm("Remplacer l’accès actuel ? L’ancienne clé de connexion cessera de fonctionner.")) return;
            const a = await newApiAccess(key!);
            await rpc("apiAccessSet", { token: a.token, wrapped_key: a.wrapped_key });
            setNouveau({ url: window.location.origin, cle: a.connexion });
            setMsg(null);
            charger();
          }}
        >
          {acces ? "Renouveler la clé de connexion" : "Créer l’accès perdirNote"}
        </button>
        {acces && (
          <button
            className="btn-danger"
            onClick={async () => {
              if (!confirm("Couper l’accès de perdirNote ?")) return;
              await rpc("apiAccessRevoke");
              setNouveau(null);
              charger();
            }}
          >
            Couper l’accès
          </button>
        )}
        {msg && <span className="text-sm text-slate-600">{msg}</span>}
      </div>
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
          <span className="block text-xs text-slate-500">Désactivée par défaut : les données restent chiffrées, et seuls les mots de passe permettent de les lire.</span>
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
  { id: "motsdepasse", label: "Mots de passe" },
  { id: "parametres", label: "Paramètres" },
  { id: "conservation", label: "Conservation" },
  { id: "perdirnote", label: "Accès perdirNote" },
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
      {tab === "motsdepasse" && <MotsDePasse />}
      {tab === "parametres" && <Parametres />}
      {tab === "conservation" && <Conservation />}
      {tab === "perdirnote" && <AccesPerdirNote />}
      {tab === "journal" && <Journal />}
    </div>
  );
}
