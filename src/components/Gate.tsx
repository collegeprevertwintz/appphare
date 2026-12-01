"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { rpc } from "@/lib/client/api";
import { deriveKey, makeCheck, newSalt, storeKey, verifyCheck } from "@/lib/client/crypto";
import { useApp } from "@/lib/client/store";
import type { Settings } from "@/lib/types";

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
  const [f, setF] = useState({ nom: "", email: "", password: "", password2: "", etablissement: "COLLEGE JACQUES PREVERT - WINTZENHEIM", phrase: "", phrase2: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Screen title="Première installation" wide>
      <p className="mb-4 text-sm text-slate-600">
        Créez le compte gestionnaire et la phrase secrète d’équipe. La phrase secrète chiffre toutes les données : elle ne
        quitte jamais votre navigateur et personne ne peut la récupérer si elle est perdue. Notez-la sur papier et rangez-la au coffre.
      </p>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (f.password !== f.password2) return setErr("Les deux mots de passe ne correspondent pas.");
          if (f.phrase.length < 12) return setErr("La phrase secrète doit faire au moins 12 caractères.");
          if (f.phrase !== f.phrase2) return setErr("Les deux phrases secrètes ne correspondent pas.");
          void run(async () => {
            const salt = newSalt();
            const key = await deriveKey(f.phrase, salt);
            const check = await makeCheck(key);
            await rpc("setup", { nom: f.nom, email: f.email, password: f.password, etablissement: f.etablissement, crypto: { salt, check } });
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
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Votre nom</label>
            <input className="input" value={f.nom} onChange={set("nom")} required placeholder="Mme Dupont" />
          </div>
          <div>
            <label className="label">E-mail</label>
            <input className="input" type="email" value={f.email} onChange={set("email")} required />
          </div>
          <div>
            <label className="label">Mot de passe (10 caractères min.)</label>
            <input className="input" type="password" value={f.password} onChange={set("password")} required autoComplete="new-password" />
          </div>
          <div>
            <label className="label">Confirmation</label>
            <input className="input" type="password" value={f.password2} onChange={set("password2")} required autoComplete="new-password" />
          </div>
          <div>
            <label className="label">Phrase secrète d’équipe (12 caractères min.)</label>
            <input className="input" type="password" value={f.phrase} onChange={set("phrase")} required autoComplete="off" />
          </div>
          <div>
            <label className="label">Confirmation de la phrase</label>
            <input className="input" type="password" value={f.phrase2} onChange={set("phrase2")} required autoComplete="off" />
          </div>
        </div>
        <button className="btn-primary mt-2" disabled={busy}>{busy ? "Création…" : "Créer et continuer"}</button>
        <ErrorText msg={err} />
      </form>
    </Screen>
  );
}

function LoginScreen() {
  const { refreshMe } = useApp();
  const { busy, err, run } = useSubmit();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  return (
    <Screen title="Connexion">
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await rpc("login", { email, password });
            await refreshMe();
          });
        }}
      >
        <div>
          <label className="label">E-mail</label>
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" autoFocus />
        </div>
        <div>
          <label className="label">Mot de passe</label>
          <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        </div>
        <button className="btn-primary mt-2" disabled={busy}>{busy ? "Connexion…" : "Se connecter"}</button>
        <ErrorText msg={err} />
        <p className="text-xs text-slate-500">Mot de passe oublié : demandez au gestionnaire pHARe de le réinitialiser.</p>
      </form>
    </Screen>
  );
}

function ChangePasswordScreen() {
  const { refreshMe, logout } = useApp();
  const { busy, err, run, setErr } = useSubmit();
  const [f, setF] = useState({ old: "", n1: "", n2: "" });
  return (
    <Screen title="Choisissez votre mot de passe">
      <p className="mb-4 text-sm text-slate-600">Remplacez le mot de passe provisoire reçu du gestionnaire.</p>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (f.n1 !== f.n2) return setErr("Les deux mots de passe ne correspondent pas.");
          void run(async () => {
            await rpc("changePassword", { oldPassword: f.old, newPassword: f.n1 });
            await refreshMe();
          });
        }}
      >
        <div>
          <label className="label">Mot de passe provisoire</label>
          <input className="input" type="password" value={f.old} onChange={(e) => setF({ ...f, old: e.target.value })} required autoComplete="current-password" />
        </div>
        <div>
          <label className="label">Nouveau mot de passe (10 caractères min.)</label>
          <input className="input" type="password" value={f.n1} onChange={(e) => setF({ ...f, n1: e.target.value })} required autoComplete="new-password" />
        </div>
        <div>
          <label className="label">Confirmation</label>
          <input className="input" type="password" value={f.n2} onChange={(e) => setF({ ...f, n2: e.target.value })} required autoComplete="new-password" />
        </div>
        <button className="btn-primary mt-2" disabled={busy}>Enregistrer</button>
        <button type="button" className="btn-secondary" onClick={() => void logout()}>Se déconnecter</button>
        <ErrorText msg={err} />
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
  const { setKey, logout } = useApp();
  const { busy, err, run } = useSubmit();
  const [phrase, setPhrase] = useState("");
  return (
    <Screen title="Déverrouiller les données">
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            const { settings } = await rpc<{ settings: Settings }>("bootstrap");
            if (!settings.crypto) throw new Error("Chiffrement non initialisé.");
            const key = await deriveKey(phrase, settings.crypto.salt);
            if (!(await verifyCheck(key, settings.crypto.check))) throw new Error("Phrase secrète incorrecte.");
            await storeKey(key);
            setKey(key);
            void rpc("auditLog", { event: "deverrouillage" }).catch(() => {});
          });
        }}
      >
        <p className="text-sm text-slate-600">Saisissez la phrase secrète de l’équipe pHARe. Elle déchiffre les données dans votre navigateur uniquement.</p>
        <div>
          <label className="label">Phrase secrète d’équipe</label>
          <input className="input" type="password" value={phrase} onChange={(e) => setPhrase(e.target.value)} required autoFocus autoComplete="off" />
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
  if (u.must_change) return <ChangePasswordScreen />;
  if (!u.totp_enabled && me.mfaRequired) return <MfaEnrollScreen />;
  if (u.totp_enabled && !u.mfa_ok) return <MfaVerifyScreen />;
  if (!key) return <UnlockScreen />;
  return <Shell>{children}</Shell>;
}
