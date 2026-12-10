const STORAGE_KEY = 'az_cfg_enc';
const SESSION_KEY = 'az_cfg_skey';
const PERSIST_KEY = 'az_cfg_pkey';
const PERSIST_EXPIRY_KEY = 'az_cfg_pexp';

const PERSIST_TTL_MS = 8 * 60 * 60 * 1000;

function b64(buf) {
    return btoa(String.fromCharCode(...new Uint8Array(buf)));
}

function unb64(str) {
    return Uint8Array.from(atob(str), c => c.charCodeAt(0));
}

async function importKey(rawB64) {
    return crypto.subtle.importKey(
        'raw', unb64(rawB64), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']
    );
}

export async function encryptAndSave(data, persist = false) {
    const key = await crypto.subtle.generateKey(
        { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']
    );
    const rawKey = b64(await crypto.subtle.exportKey('raw', key));

    sessionStorage.setItem(SESSION_KEY, rawKey);
    if (persist) {
        localStorage.setItem(PERSIST_KEY, rawKey);
        localStorage.setItem(PERSIST_EXPIRY_KEY, String(Date.now() + PERSIST_TTL_MS));
    } else {
        localStorage.removeItem(PERSIST_KEY);
        localStorage.removeItem(PERSIST_EXPIRY_KEY);
    }

    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(JSON.stringify(data));
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

    localStorage.setItem(STORAGE_KEY, JSON.stringify({
        iv: b64(iv),
        ct: b64(ciphertext),
        persist,
    }));
}

export async function loadAndDecrypt() {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return null;

    let blob;
    try { blob = JSON.parse(stored); } catch { return null; }

    const expiry = parseInt(localStorage.getItem(PERSIST_EXPIRY_KEY), 10);
    const persistExpired = blob.persist && (!expiry || Date.now() > expiry);
    if (persistExpired) {
        localStorage.removeItem(PERSIST_KEY);
        localStorage.removeItem(PERSIST_EXPIRY_KEY);
    }

    const rawKey = sessionStorage.getItem(SESSION_KEY)
        || (blob.persist && !persistExpired ? localStorage.getItem(PERSIST_KEY) : null);

    if (!rawKey) return null;

    try {
        const key = await importKey(rawKey);
        const iv = unb64(blob.iv);
        const ct = unb64(blob.ct);
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
        return JSON.parse(new TextDecoder().decode(plain));
    } catch {
        return null;
    }
}

export function hasStoredConfig() {
    return !!localStorage.getItem(STORAGE_KEY);
}

export function isPersistentSession() {
    try {
        const blob = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
        return blob?.persist === true;
    } catch { return false; }
}

export function clearStoredConfig() {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(PERSIST_KEY);
    localStorage.removeItem(PERSIST_EXPIRY_KEY);
    sessionStorage.removeItem(SESSION_KEY);
}
