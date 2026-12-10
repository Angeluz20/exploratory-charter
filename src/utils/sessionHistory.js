import { safeSetItem } from './storage';

const STORAGE_KEY = 'qa_session_history';

export function loadHistory() {
    try {
        const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
        return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
}

export function clearStoredHistory() {
    try { localStorage.removeItem(STORAGE_KEY); } catch {  }
}

export function scopeCoverage(selScope, exploredScope) {
    if (!selScope?.length) return null;
    const explored = (exploredScope || []).filter(s => selScope.includes(s)).length;
    return Math.round((explored / selScope.length) * 100);
}

function stripEvidenceMedia(finding) {
    if (!finding.evidence?.length) return finding;
    return {
        ...finding,
        evidence: finding.evidence.map(ev => {
            const rest = { ...ev };
            delete rest.dataUrl;
            return rest;
        }),
    };
}

const countSev = (findings, sev) => findings.filter(f => f.sev === sev).length;

export function buildHistoryEntry(session) {
    const { mission, findings, elapsed, selScope, exploredScope } = session;
    return {
        date: new Date().toISOString().slice(0, 10),
        elapsed,
        total: findings.length,
        critico: countSev(findings, 'critico'),
        high: countSev(findings, 'alto'),
        med: countSev(findings, 'medio'),
        low: countSev(findings, 'baixo'),
        obs: countSev(findings, 'obs'),
        improvement: countSev(findings, 'improvement'),
        explorar: mission?.explorar || '',
        coverage: scopeCoverage(selScope, exploredScope),
        ...session,
        findings: findings.map(stripEvidenceMedia),
    };
}

export function appendHistory(history, entry) {
    const next = [...history, entry];
    while (next.length && !safeSetItem(STORAGE_KEY, JSON.stringify(next))) {
        next.shift();
    }
    return next;
}
