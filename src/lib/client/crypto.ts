"use client";

// Chiffrement côté navigateur : AES-GCM 256, clé dérivée de la phrase secrète d'équipe (PBKDF2-SHA256).
// Le serveur ne reçoit que des chaînes "v1:<iv>:<données chiffrées>".

const ITERATIONS = 600_000;
const CHECK_TEXT = "phare-ok";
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

export const makeCheck = (key: CryptoKey) => encryptString(key, CHECK_TEXT);
export async function verifyCheck(key: CryptoKey, check: string): Promise<boolean> {
  try {
    return (await decryptString(key, check)) === CHECK_TEXT;
  } catch {
    return false;
  }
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
