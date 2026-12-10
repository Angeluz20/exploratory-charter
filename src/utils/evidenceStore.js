const DB_NAME = 'qa_evidence_db';
const STORE_NAME = 'media';

let dbPromise = null;

function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => { req.result.createObjectStore(STORE_NAME); };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
    dbPromise.catch(() => { dbPromise = null; });
    return dbPromise;
}

function request(mode, fn) {
    return openDb().then(db => new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, mode);
        const req = fn(tx.objectStore(STORE_NAME));
        tx.oncomplete = () => resolve(req?.result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
    }));
}

export function dataUrlToBlob(dataUrl) {
    const [meta, base64] = dataUrl.split(',');
    const type = /^data:([^;,]+)/.exec(meta)?.[1] || 'application/octet-stream';
    return new Blob([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], { type });
}

function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });
}

const isMedia = ev => ev?.type?.startsWith('image/') || ev?.type?.startsWith('video/');

export async function persistEvidenceMedia(findings, newKey) {
    let failed = 0;
    const out = [];
    for (const f of findings || []) {
        if (!f?.evidence?.length) { out.push(f); continue; }
        const evidence = [];
        for (const ev of f.evidence) {
            if (!isMedia(ev) || !ev.dataUrl) { evidence.push(ev); continue; }
            const key = ev.mediaKey || newKey();
            try {
                await request('readwrite', store => store.put(dataUrlToBlob(ev.dataUrl), key));
                evidence.push({ ...ev, mediaKey: key });
            } catch {
                failed++;
                evidence.push(ev);
            }
        }
        out.push({ ...f, evidence });
    }
    return { findings: out, failed };
}

export async function rehydrateEvidenceMedia(findings) {
    const out = [];
    for (const f of findings || []) {
        if (!f?.evidence?.length) { out.push(f); continue; }
        const evidence = [];
        for (const ev of f.evidence) {
            if (!isMedia(ev) || ev.dataUrl || !ev.mediaKey) { evidence.push(ev); continue; }
            try {
                const blob = await request('readonly', store => store.get(ev.mediaKey));
                evidence.push(blob ? { ...ev, dataUrl: await blobToDataUrl(blob) } : ev);
            } catch {
                evidence.push(ev);
            }
        }
        out.push({ ...f, evidence });
    }
    return out;
}

export async function pruneEvidenceMedia(keepKeys) {
    try {
        const keep = new Set(keepKeys);
        const all = await request('readonly', store => store.getAllKeys());
        const stale = (all || []).filter(k => !keep.has(k));
        if (stale.length) await request('readwrite', store => { stale.forEach(k => store.delete(k)); });
    } catch {  }
}

export function mediaKeysOf(entries) {
    return (entries || []).flatMap(e => (e.findings || []).flatMap(f => (f.evidence || []).map(ev => ev.mediaKey).filter(Boolean)));
}
