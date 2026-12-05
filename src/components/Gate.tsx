"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { rpc } from "@/lib/client/api";
import { accesDuRole, authHash, keyMaterialFor, newTeamKey, openTeamKey, storeKey } from "@/lib/client/crypto";

const GESTIONNAIRE = "Gestionnaire pHARe";
import { useApp } from "@/lib/client/store";

function Screen({ title, children, wide }: { title: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className={`card w-full ${wide ? "max-w-xl" : "max-w-md"}`}>
        <div className="mb-5 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-academie.png" alt="" className="h-10 w-auto" />
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Protocole pHARe</div>
            <h1 className="text-lg font-semibold">{title}</h1>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

function ErrorText({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{msg}</p>;
}

function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, err, run, setErr };
}

function SetupScreen() {
  const { refreshMe, setKey } = useApp();
  const { busy, err, run, setErr } = useSubmit();
  const [f, setF] = useState({ g1: "", g2: "", p1: "", p2: "", etablissement: "COLLEGE JACQUES PREVERT - WINTZENHEIM" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Screen title="Première installation" wide>
      <p className="mb-4 text-sm text-slate-600">
        Choisissez deux mots de passe. Celui du compte <b>{GESTIONNAIRE}</b> donne accès à la gestion (personnels,
        paramètres, impressions). Le mot de passe commun sert à tous les personnels pHARe, qui choisissent ensuite leur nom
        dans une liste. Les données sont chiffrées dans le navigateur : sans l’un de ces mots de passe, personne, pas même
        l’hébergeur, ne peut les lire. Notez-les en lieu sûr.
      </p>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (f.g1.length < 10 || f.p1.length < 8)
            return setErr("Mot de passe gestionnaire : 10 caractères minimum. Mot de passe commun : 8 caractères minimum.");
          if (f.g1 !== f.g2 || f.p1 !== f.p2) return setErr("Les confirmations ne correspondent pas.");
          if (f.g1 === f.p1) return setErr("Les deux mots de passe doivent être différents.");
          void run(async () => {
            const key = await newTeamKey();
            await rpc("setup", {
              etablissement: f.etablissement,
              gestionnaire: await keyMaterialFor("gestionnaire", f.g1, key),
              personnels: await keyMaterialFor("personnels", f.p1, key),
            });
            await storeKey(key);
            setKey(key);
            await refreshMe();
          });
        }}
      >
        <div>
          <label className="label">Établissement (pied de page des fiches)</label>
          <input className="input" value={f.etablissement} onChange={set("etablissement")} required />
        </div>
        <fieldset className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-2">
          <legend className="px-1 text-sm font-semibold">Mot de passe du compte « {GESTIONNAIRE} »</legend>
          <div>
            <label className="label">Mot de passe (10 caractères min.)</label>
            <input className="input" type="password" value={f.g1} onChange={set("g1")} required autoComplete="new-password" />
          </div>
          <div>
            <label className="label">Confirmation</label>
            <input className="input" type="password" value={f.g2} onChange={set("g2")} required autoComplete="new-password" />
          </div>
        </fieldset>
        <fieldset className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-2">
          <legend className="px-1 text-sm font-semibold">Mot de passe commun des personnels</legend>
          <div>
            <label className="label">Mot de passe (8 caractères min.)</label>
            <input className="input" type="password" value={f.p1} onChange={set("p1")} required autoComplete="new-password" />
          </div>
          <div>
            <label className="label">Confirmation</label>
            <input className="input" type="password" value={f.p2} onChange={set("p2")} required autoComplete="new-password" />
          </div>
        </fieldset>
        <button className="btn-primary" disabled={busy}>{busy ? "Création…" : "Enregistrer et continuer"}</button>
        <ErrorText msg={err} />
      </form>
    </Screen>
  );
}

const LAST_ACCOUNT = "phare_dernier_compte";

function LoginScreen() {
  const { me, refreshMe, setKey } = useApp();
  const router = useRouter();
  const { busy, err, run } = useSubmit();
  const comptes = me?.comptes ?? [];
  const [userId, setUserId] = useState(() => {
    let last = "";
    try {
      last = localStorage.getItem(LAST_ACCOUNT) ?? "";
    } catch {}
    return comptes.some((c) => c.id === last) ? last : "";
  });
  const [password, setPassword] = useState("");
  const compte = comptes.find((c) => c.id === userId);
  const gest = comptes.filter((c) => c.role === "gestionnaire");
  const pers = comptes.filter((c) => c.role !== "gestionnaire");
  return (
    <Screen title="Connexion">
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!compte) return;
          void run(async () => {
            const acces = accesDuRole(compte.role);
            const r = await rpc<{ kdf_salt?: string; wrapped_key?: string }>("login", {
              user_id: compte.id,
              auth: await authHash(acces, password),
            });
            if (r.kdf_salt && r.wrapped_key) {
              const key = await openTeamKey(password, r.kdf_salt, r.wrapped_key);
              await storeKey(key);
              setKey(key);
            }
            try {
              localStorage.setItem(LAST_ACCOUNT, compte.id);
            } catch {}
            // Chaque connexion démarre sur l'accueil (la page précédente pouvait être réservée au gestionnaire).
            router.replace("/");
            await refreshMe();
          });
        }}
      >
        <div>
          <label className="label" htmlFor="compte">Qui êtes-vous ?</label>
          <select id="compte" className="input" value={userId} onChange={(e) => setUserId(e.target.value)} required autoFocus={!userId}>
            <option value="">Choisir dans la liste…</option>
            {pers.length > 0 && (
              <optgroup label="Personnels pHARe">
                {pers.map((c) => (
                  <option key={c.id} value={c.id}>{c.nom}</option>
                ))}
              </optgroup>
            )}
            <optgroup label="Gestion">
              {gest.map((c) => (
                <option key={c.id} value={c.id}>{c.nom}</option>
              ))}
            </optgroup>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="mdp">
            {compte?.role === "gestionnaire" ? "Mot de passe gestionnaire" : "Mot de passe commun des personnels"}
          </label>
          <input id="mdp" className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" autoFocus={!!userId} />
        </div>
        <button className="btn-primary mt-2" disabled={busy || !compte}>{busy ? "Connexion…" : "Se connecter"}</button>
        <ErrorText msg={err} />
        {pers.length === 0 && (
          <p className="text-xs text-slate-500">Aucun personnel pour l’instant : connectez-vous en gestionnaire pour les ajouter.</p>
        )}
      </form>
    </Screen>
  );
}

function MfaEnrollScreen() {
  const { refreshMe, logout } = useApp();
  const { busy, err, run } = useSubmit();
  const [qr, setQr] = useState<{ secret: string; qr: string } | null>(null);
  const [code, setCode] = useState("");
  return (
    <Screen title="Activer la double authentification">
      {!qr ? (
        <div className="grid gap-3">
          <p className="text-sm text-slate-600">
            Installez une application d’authentification sur votre téléphone (Google Authenticator, Microsoft Authenticator,
            FreeOTP…), puis cliquez ci-dessous pour afficher le QR code à scanner.
          </p>
          <button className="btn-primary" disabled={busy} onClick={() => void run(async () => setQr(await rpc("mfaStart")))}>
            Afficher le QR code
          </button>
          <button type="button" className="btn-secondary" onClick={() => void logout()}>Se déconnecter</button>
          <ErrorText msg={err} />
        </div>
      ) : (
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await rpc("mfaConfirm", { code });
              await refreshMe();
            });
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr.qr} alt="QR code de double authentification" className="mx-auto h-52 w-52" />
          <p className="text-center text-xs text-slate-500">
            Code manuel : <span className="font-mono">{qr.secret}</span>
          </p>
          <div>
            <label className="label">Code à 6 chiffres affiché par l’application</label>
            <input className="input text-center font-mono text-lg tracking-widest" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} required autoFocus />
          </div>
          <button className="btn-primary" disabled={busy}>Valider</button>
          <ErrorText msg={err} />
        </form>
      )}
    </Screen>
  );
}

function MfaVerifyScreen() {
  const { refreshMe, logout } = useApp();
  const { busy, err, run } = useSubmit();
  const [code, setCode] = useState("");
  return (
    <Screen title="Code de vérification">
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await rpc("mfaVerify", { code });
            await refreshMe();
          });
        }}
      >
        <div>
          <label className="label">Code à 6 chiffres de votre application d’authentification</label>
          <input className="input text-center font-mono text-lg tracking-widest" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} required autoFocus />
        </div>
        <button className="btn-primary" disabled={busy}>Valider</button>
        <button type="button" className="btn-secondary" onClick={() => void logout()}>Se déconnecter</button>
        <ErrorText msg={err} />
        <p className="text-xs text-slate-500">Téléphone perdu : le gestionnaire peut réinitialiser votre double authentification.</p>
      </form>
    </Screen>
  );
}

function UnlockScreen() {
  const { setKey, logout, me } = useApp();
  const { busy, err, run } = useSubmit();
  const [password, setPassword] = useState("");
  return (
    <Screen title="Session verrouillée">
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            const k = await rpc<{ kdf_salt: string | null; wrapped_key: string | null }>("myKey");
            if (!k.kdf_salt || !k.wrapped_key) throw new Error("Accès non configuré : contactez le gestionnaire pHARe.");
            const key = await openTeamKey(password, k.kdf_salt, k.wrapped_key);
            await storeKey(key);
            setKey(key);
            void rpc("auditLog", { event: "deverrouillage" }).catch(() => {});
          });
        }}
      >
        <p className="text-sm text-slate-600">
          {me?.user?.nom}, saisissez {me?.user?.role === "gestionnaire" ? "le mot de passe gestionnaire" : "le mot de passe commun des personnels"} pour déchiffrer les données dans ce navigateur.
        </p>
        <div>
          <label className="label">Mot de passe</label>
          <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoFocus autoComplete="current-password" />
        </div>
        <button className="btn-primary" disabled={busy}>{busy ? "Déchiffrement…" : "Déverrouiller"}</button>
        <button type="button" className="btn-secondary" onClick={() => void logout()}>Se déconnecter</button>
        <ErrorText msg={err} />
      </form>
    </Screen>
  );
}

const NAV = [
  { href: "/", label: "Accueil" },
  { href: "/agenda", label: "Agenda" },
  { href: "/dossiers", label: "Dossiers" },
  { href: "/eleves", label: "Élèves" },
];

function Shell({ children }: { children: React.ReactNode }) {
  const { me, lock, logout, data, loading, error } = useApp();
  const path = usePathname();
  if (path.startsWith("/impression")) return <>{data ? children : <Loading />}</>;
  const nav = me?.user?.role === "gestionnaire" ? [...NAV, { href: "/admin", label: "Gestion" }] : NAV;
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <div className="min-h-screen">
      <header className="no-print sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-academie.png" alt="" className="h-7 w-auto" />
            Suivi pHARe
          </Link>
          <nav className="flex gap-1">
            {nav.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${active(n.href) ? "bg-indigo-50 text-indigo-800" : "text-slate-600 hover:bg-slate-100"}`}
              >
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 text-sm text-slate-600">
            <span className="hidden sm:inline">{me?.user?.nom}</span>
            <button className="btn-secondary !py-1" onClick={lock} title="Efface la clé de déchiffrement de ce navigateur">
              Verrouiller
            </button>
            <button className="btn-secondary !py-1" onClick={() => void logout()}>
              Déconnexion
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        {error && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
        {data ? children : loading || !error ? <Loading /> : null}
      </main>
    </div>
  );
}

function Loading() {
  return <div className="p-10 text-center text-sm text-slate-500">Chargement et déchiffrement…</div>;
}

export default function Gate({ children }: { children: React.ReactNode }) {
  const { me, key, error } = useApp();
  if (!me) return error ? <Screen title="Erreur"><ErrorText msg={error} /></Screen> : <Loading />;
  if (me.needsSetup) return <SetupScreen />;
  const u = me.user;
  if (!u) return <LoginScreen />;
  if (!u.totp_enabled && me.mfaRequired) return <MfaEnrollScreen />;
  if (u.totp_enabled && !u.mfa_ok) return <MfaVerifyScreen />;
  if (!key) return <UnlockScreen />;
  return <Shell>{children}</Shell>;
}
