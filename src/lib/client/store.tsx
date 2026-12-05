"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { rpc } from "./api";
import { decryptJson, encryptJson, forgetKey, loadKey } from "./crypto";
import type {
  Bootstrap,
  DossierData,
  DossierRow,
  EleveData,
  EleveRow,
  EntretienRow,
  FicheData,
  Me,
  ParticipantData,
  ParticipantRow,
  Settings,
  UserPublic,
} from "../types";

export type Dossier = DossierRow & { d: DossierData };
export type Participant = ParticipantRow & { d: ParticipantData };
export type Entretien = EntretienRow & { f: FicheData };
export type Eleve = EleveRow & { d: EleveData };

type Data = {
  users: UserPublic[];
  settings: Settings;
  dossiers: Dossier[];
  participants: Participant[];
  entretiens: Entretien[];
  eleves: Eleve[];
};

type Ctx = {
  me: Me | null;
  refreshMe: () => Promise<void>;
  key: CryptoKey | null;
  setKey: (k: CryptoKey | null) => void;
  data: Data | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  enc: (v: unknown) => Promise<string>;
  patchEntretien: (id: string, p: Partial<Entretien>) => void;
  lock: () => void;
  logout: () => Promise<void>;
};

const AppCtx = createContext<Ctx | null>(null);

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp hors AppProvider");
  return c;
}

export function useData(): Data {
  const { data } = useApp();
  if (!data) throw new Error("Données non chargées");
  return data;
}

const IDLE_LOCK_MS = 30 * 60 * 1000;

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [key, setKeyState] = useState<CryptoKey | null>(null);
  const [keyLoaded, setKeyLoaded] = useState(false);
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastActivity = useRef(0);

  const refreshMe = useCallback(async () => {
    try {
      setMe(await rpc<Me>("me"));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    lastActivity.current = Date.now();
    void refreshMe();
    void loadKey().then((k) => {
      setKeyState(k);
      setKeyLoaded(true);
    });
  }, [refreshMe]);

  const setKey = useCallback((k: CryptoKey | null) => {
    if (!k) forgetKey();
    setKeyState(k);
  }, []);

  const reload = useCallback(async () => {
    if (!key) return;
    setLoading(true);
    try {
      const b = await rpc<Bootstrap>("bootstrap");
      const [dossiers, participants, entretiens, eleves] = await Promise.all([
        Promise.all(b.dossiers.map(async (r) => ({ ...r, d: await decryptJson<DossierData>(key, r.data, {}) }))),
        Promise.all(
          b.participants.map(async (r) => ({
            ...r,
            d: await decryptJson<ParticipantData>(key, r.data, { nom: "(illisible)", prenom: "", classe: "" }),
          })),
        ),
        Promise.all(b.entretiens.map(async (r) => ({ ...r, f: await decryptJson<FicheData>(key, r.fiche, {}) }))),
        Promise.all(
          (b.eleves ?? []).map(async (r) => ({
            ...r,
            d: await decryptJson<EleveData>(key, r.data, { nom: "(illisible)", prenom: "", classe: "" }),
          })),
        ),
      ]);
      setData({ users: b.users, settings: b.settings, dossiers, participants, entretiens, eleves });
      setError(null);
    } catch (e) {
      const err = e as { status?: number; message: string };
      if (err.status === 401 || err.status === 403) await refreshMe();
      else setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [key, refreshMe]);

  const u = me?.user;
  const ready = !!u && !u.must_change && (u.totp_enabled ? u.mfa_ok : !me?.mfaRequired) && !!key;
  useEffect(() => {
    if (ready) void reload();
  }, [ready, reload]);

  const lock = useCallback(() => {
    setKey(null);
    setData(null);
  }, [setKey]);

  // Verrouillage automatique après 30 minutes d'inactivité.
  useEffect(() => {
    const bump = () => (lastActivity.current = Date.now());
    const evs = ["mousemove", "keydown", "click", "touchstart", "scroll"];
    evs.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const t = setInterval(() => {
      if (Date.now() - lastActivity.current > IDLE_LOCK_MS) lock();
    }, 30_000);
    return () => {
      evs.forEach((e) => window.removeEventListener(e, bump));
      clearInterval(t);
    };
  }, [lock]);

  const logout = useCallback(async () => {
    try {
      await rpc("logout");
    } catch {}
    lock();
    await refreshMe();
  }, [lock, refreshMe]);

  const enc = useCallback(
    async (v: unknown) => {
      if (!key) throw new Error("Application verrouillée");
      return encryptJson(key, v);
    },
    [key],
  );

  const patchEntretien = useCallback((id: string, p: Partial<Entretien>) => {
    setData((d) => (d ? { ...d, entretiens: d.entretiens.map((e) => (e.id === id ? { ...e, ...p } : e)) } : d));
  }, []);

  const value = useMemo<Ctx>(
    () => ({ me, refreshMe, key, setKey, data, loading, error, reload, enc, patchEntretien, lock, logout }),
    [me, refreshMe, key, setKey, data, loading, error, reload, enc, patchEntretien, lock, logout],
  );

  if (!keyLoaded) return null;
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

// ---------- Utilitaires d'affichage ----------

export function nomComplet(p?: Participant | null): string {
  if (!p) return "?";
  return `${(p.d.nom || "").toUpperCase()} ${p.d.prenom || ""}`.trim();
}

export function userNom(users: UserPublic[], id: string | null | undefined): string {
  if (!id) return "";
  return users.find((u) => u.id === id)?.nom ?? "";
}

export function frDate(iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = {}): string {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("fr-FR", opts);
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + n);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}
