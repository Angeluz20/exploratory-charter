import { genId } from './id';
import { SEV_LABEL } from '../contexts/AppContext';

const FORMAT_VERSION = 1;

export function buildSessionExport({ sessionId, mission, findings, conclusao, proximas, selScope, selRisk, selHeur, exploredScope, elapsed, started, ended }) {
    return {
        formatVersion: FORMAT_VERSION,
        exportedAt: new Date().toISOString(),
        sessionId, mission, findings, conclusao, proximas, selScope, selRisk, selHeur, exploredScope, elapsed, started, ended,
    };
}

export function parseSessionImport(raw) {
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || !data.mission || !Array.isArray(data.findings)) {
        throw new Error('Arquivo de sessão inválido');
    }
    return { ...data, findings: data.findings.filter(f => f && typeof f === 'object').map(normalizeFinding) };
}

const str = v => (typeof v === 'string' ? v : '');

function normalizeFinding(f) {
    const evidence = Array.isArray(f.evidence)
        ? f.evidence
            .filter(ev => ev && typeof ev === 'object' && typeof ev.type === 'string')
            .map(ev => ({ ...ev, name: str(ev.name), label: str(ev.label) }))
        : [];
    return {
        ...f,
        id: str(f.id) || genId(),
        sev: Object.hasOwn(SEV_LABEL, f.sev) ? f.sev : 'obs',
        text: str(f.text),
        title: str(f.title),
        time: str(f.time),
        evidence,
    };
}
