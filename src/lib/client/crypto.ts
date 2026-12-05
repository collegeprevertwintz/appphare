"use client";

// Chiffrement côté navigateur.
// - Une clé d'équipe (AES-GCM 256, aléatoire) chiffre toutes les données sensibles.
// - Pour chaque personnel, cette clé est elle-même chiffrée par une clé dérivée de SON mot de passe
//   (PBKDF2-SHA256, 600 000 itérations, sel propre à chacun). Le serveur ne stocke que la version chiffrée.
// - Le mot de passe n'est jamais envoyé : le serveur reçoit seulement une empreinte d'authentification.
// Le serveur ne reçoit que des chaînes "v1:<iv>:<données chiffrées>".

const ITERATIONS = 600_000;
const STORAGE_KEY = "phare_key";

const enc = new TextEncoder();
const dec = new TextDecoder();

function b64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}
function unb64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function newSalt(): string {
  return b64(crypto.getRandomValues(new Uint8Array(16)));
}

export async function deriveKey(passphrase: string, salt: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", enc.encode(passphrase.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: unb64(salt), iterations: ITERATIONS, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"],
  );
}

export async function encryptString(key: CryptoKey, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(text));
  return `v1:${b64(iv)}:${b64(ct)}`;
}

export async function decryptString(key: CryptoKey, payload: string): Promise<string> {
  const [v, iv, ct] = payload.split(":");
  if (v !== "v1" || !iv || !ct) throw new Error("Format chiffré inconnu");
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, key, unb64(ct));
  return dec.decode(pt);
}

export const encryptJson = (key: CryptoKey, v: unknown) => encryptString(key, JSON.stringify(v));
export async function decryptJson<T>(key: CryptoKey, payload: string | null | undefined, fallback: T): Promise<T> {
  if (!payload) return fallback;
  try {
    return JSON.parse(await decryptString(key, payload)) as T;
  } catch {
    return fallback;
  }
}

// ---------- Clé d'équipe protégée par le mot de passe de chaque personnel ----------

/** Empreinte envoyée au serveur pour l'authentification (le mot de passe reste dans le navigateur). */
// Deux accès : le compte « Gestionnaire pHARe » (mot de passe propre) et les personnels (mot de passe commun).
export type Acces = "gestionnaire" | "personnels";
export const accesDuRole = (role: string | undefined): Acces => (role === "gestionnaire" ? "gestionnaire" : "personnels");

export async function authHash(acces: Acces, password: string): Promise<string> {
  const data = enc.encode(`phare-auth|${acces}|${password.normalize("NFC")}`);
  const h = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function newTeamKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
}

async function wrapTeamKey(teamKey: CryptoKey, kek: CryptoKey): Promise<string> {
  const raw = await crypto.subtle.exportKey("raw", teamKey);
  return encryptString(kek, b64(raw));
}

export async function unwrapTeamKey(wrapped: string, kek: CryptoKey): Promise<CryptoKey> {
  const raw = unb64(await decryptString(kek, wrapped));
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, true, ["encrypt", "decrypt"]);
}

/** Prépare ce qu'il faut envoyer au serveur pour un mot de passe donné : empreinte, sel et clé d'équipe chiffrée. */
export async function keyMaterialFor(acces: Acces, password: string, teamKey: CryptoKey) {
  const kdf_salt = newSalt();
  const kek = await deriveKey(password, kdf_salt);
  return { auth: await authHash(acces, password), kdf_salt, wrapped_key: await wrapTeamKey(teamKey, kek) };
}

/** Ouvre la clé d'équipe avec le mot de passe ; lève une erreur si le mot de passe est faux. */
export async function openTeamKey(password: string, kdf_salt: string, wrapped_key: string): Promise<CryptoKey> {
  const kek = await deriveKey(password, kdf_salt);
  try {
    return await unwrapTeamKey(wrapped_key, kek);
  } catch {
    throw new Error("Mot de passe incorrect.");
  }
}

// ---------- Accès distant perdirNote ----------

const b64url = (bytes: Uint8Array) => b64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/**
 * Crée un accès distant : un jeton (authentification) et une clé secrète (32 octets, clé AES-GCM brute)
 * qui chiffre la clé d'équipe. Le serveur ne reçoit que le jeton et la clé d'équipe chiffrée.
 * La « clé de connexion » donnée à perdirNote est `jeton.cléSecrète`.
 */
export async function newApiAccess(teamKey: CryptoKey) {
  const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const secretBytes = crypto.getRandomValues(new Uint8Array(32));
  const secret = b64url(secretBytes);
  const kek = await crypto.subtle.importKey("raw", secretBytes, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
  return { token, secret, connexion: `${token}.${secret}`, wrapped_key: await wrapTeamKey(teamKey, kek) };
}

// La clé est gardée le temps de l'onglet (sessionStorage), effacée à la fermeture ou au verrouillage.
export async function storeKey(key: CryptoKey) {
  const raw = await crypto.subtle.exportKey("raw", key);
  try {
    sessionStorage.setItem(STORAGE_KEY, b64(raw));
  } catch {}
}
export async function loadKey(): Promise<CryptoKey | null> {
  let s: string | null = null;
  try {
    s = sessionStorage.getItem(STORAGE_KEY);
  } catch {}
  if (!s) return null;
  return crypto.subtle.importKey("raw", unb64(s), { name: "AES-GCM" }, true, ["encrypt", "decrypt"]);
}
export function forgetKey() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {}
}
