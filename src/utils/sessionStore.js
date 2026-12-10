const DB_NAME = 'qa_session_db';
const STORE_NAME = 'snapshots';
const SNAPSHOT_KEY = 'current';
const DEBOUNCE_MS = 800;

let dbPromise = null;
let debounceTimer = null;

function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
            req.result.createObjectStore(STORE_NAME);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
    return dbPromise;
}

async function withStore(mode, fn) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, mode);
        const store = tx.objectStore(STORE_NAME);
        const result = fn(store);
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error);
    });
}

export function saveSnapshot(data, onSaved) {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
        withStore('readwrite', store => store.put({ ...data, savedAt: Date.now() }, SNAPSHOT_KEY))
            .then(() => onSaved?.())
            .catch(err => console.warn('[sessionStore] autosave falhou:', err));
    }, DEBOUNCE_MS);
}

export async function loadSnapshot() {
    try {
        return await withStore('readonly', store => {
            return new Promise((resolve, reject) => {
                const req = store.get(SNAPSHOT_KEY);
                req.onsuccess = () => resolve(req.result || null);
                req.onerror = () => reject(req.error);
            });
        });
    } catch {
        return null;
    }
}

export async function clearSnapshot() {
    clearTimeout(debounceTimer);
    try {
        await withStore('readwrite', store => store.delete(SNAPSHOT_KEY));
    } catch (err) {
        console.warn('[sessionStore] clearSnapshot falhou:', err);
    }
}
