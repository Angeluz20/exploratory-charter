function pad(n) { return String(n).padStart(2, '0'); }

const SEV_COLOR = { critico: '#dc2626', alto: '#f87171', medio: '#fb923c', baixo: '#4ade80', obs: '#818cf8', improvement: '#38bdf8' };

const FILM_ICON_SVG = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:4px"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 3v18"/><path d="M3 7.5h4"/><path d="M3 12h18"/><path d="M3 16.5h4"/><path d="M17 3v18"/><path d="M17 7.5h4"/><path d="M17 16.5h4"/></svg>';

export function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

const SAFE_DATA_URL = /^data:(image|video)\/[\w.+-]+(;[\w.+=-]+)*;base64,[A-Za-z0-9+/=]*$/;
export function safeDataUrl(url) {
    return typeof url === 'string' && SAFE_DATA_URL.test(url) ? url : '';
}

function evidenceHtmlBlock(evidence) {
    if (!evidence?.length) return '';
    const caption = ev => ev.label?.trim()
        ? `<div style="font-size:10px;color:#9a9aa5;margin-top:3px;max-width:220px">${escapeHtml(ev.label)}</div>`
        : '';
    const imgs = evidence
        .filter(ev => ev.type?.startsWith('image/') && safeDataUrl(ev.dataUrl))
        .map(ev => `<div><img src="${safeDataUrl(ev.dataUrl)}" style="max-width:220px;max-height:160px;border-radius:6px;border:1px solid #26262b;object-fit:cover" title="${escapeHtml(ev.name)}">${caption(ev)}</div>`)
        .join('');
    const vids = evidence
        .filter(ev => ev.type?.startsWith('video/'))
        .map(ev => `<div><span style="font-size:11px;color:#9a9aa5;padding:3px 8px;background:#1a1a1e;border-radius:4px;border:1px solid #26262b;display:inline-flex;align-items:center;gap:4px">${FILM_ICON_SVG}${escapeHtml(ev.name)}</span>${caption(ev)}</div>`)
        .join('');
    const texts = evidence
        .filter(ev => ev.type === 'text/plain')
        .map(ev => `<div style="font-size:12px;color:#c9c9d1;padding:10px 12px;background:#1a1a1e;border-radius:6px;border:1px solid #26262b;white-space:pre-wrap;max-width:320px">${escapeHtml(ev.content)}</div>${caption(ev)}`)
        .join('');
    return `<div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:12px;align-items:flex-start">${imgs}${vids}${texts}</div>`;
}

const REPORT_STRINGS = {
    'pt-BR': {
        locale: 'pt-BR',
        sev: { critico: 'Crítico', alto: 'Alta', medio: 'Média', baixo: 'Baixa', obs: 'Observação', improvement: 'Melhoria' },
        bugReport: 'RELATÓRIO DE BUG', sessionReport: 'RELATÓRIO DE SESSÃO — TESTE EXPLORATÓRIO',
        session: 'SESSÃO', finding: 'ACHADO', identification: 'IDENTIFICAÇÃO', missionH: 'MISSÃO',
        scopeConfig: 'ESCOPO & CONFIGURAÇÃO', findingsH: 'ACHADOS', metricsH: 'MÉTRICAS',
        conclusionH: 'CONCLUSÃO', nextH: 'PRÓXIMAS SESSÕES SUGERIDAS',
        explore: 'Explorar', tester: 'Testador', date: 'Data', environment: 'Ambiente', version: 'Versão',
        plannedDur: 'Duração plan', realTime: 'Tempo real', objective: 'Objetivo',
        scope: 'Escopo', risk: 'Risco', heuristics: 'Heurísticas', coverage: 'Cobertura',
        preconditions: 'Pré-condições', steps: 'Passos', stepsLong: 'Passos para Reproduzir',
        current: 'Resultado atual', currentLong: 'Resultado Atual', expected: 'Esperado', expectedLong: 'Resultado Esperado',
        notes: 'Notas', notesLong: 'Notas Adicionais', evidence: 'Evidências', attachments: 'Anexos',
        attachmentCount: n => `${n} anexo(s)`,
        noFindings: 'Nenhum achado registrado.', noFindingsShort: 'Nenhum achado.',
        total: 'Total', critico: 'Crítico', high: 'Alta severidade', med: 'Média severidade', low: 'Baixa', obs: 'Observação', improvement: 'Melhoria',
        generatedAt: 'Gerado em', loggedAt: 'Registrado em', sessionLbl: 'Sessão',
        htmlTitle: date => `Relatório — Sessão Exploratória ${date}`, htmlH1: 'Relatório de Sessão Exploratória',
        module: 'Módulo', totalFindings: 'Total de Achados', time: 'Tempo', planned: 'planejado',
        scopeCoverage: 'Cobertura de Escopo', areasExplored: 'áreas exploradas',
        logs: 'Logs e Achados', nextSessions: 'Próximas Sessões',
    },
    en: {
        locale: 'en-US',
        sev: { critico: 'Critical', alto: 'High', medio: 'Medium', baixo: 'Low', obs: 'Observation', improvement: 'Improvement' },
        bugReport: 'BUG REPORT', sessionReport: 'SESSION REPORT — EXPLORATORY TESTING',
        session: 'SESSION', finding: 'FINDING', identification: 'IDENTIFICATION', missionH: 'MISSION',
        scopeConfig: 'SCOPE & SETUP', findingsH: 'FINDINGS', metricsH: 'METRICS',
        conclusionH: 'CONCLUSION', nextH: 'SUGGESTED NEXT SESSIONS',
        explore: 'Explore', tester: 'Tester', date: 'Date', environment: 'Environment', version: 'Version',
        plannedDur: 'Planned', realTime: 'Actual time', objective: 'Objective',
        scope: 'Scope', risk: 'Risk', heuristics: 'Heuristics', coverage: 'Coverage',
        preconditions: 'Preconditions', steps: 'Steps', stepsLong: 'Steps to Reproduce',
        current: 'Actual result', currentLong: 'Actual Result', expected: 'Expected', expectedLong: 'Expected Result',
        notes: 'Notes', notesLong: 'Additional Notes', evidence: 'Evidence', attachments: 'Attachments',
        attachmentCount: n => `${n} attachment(s)`,
        noFindings: 'No findings logged.', noFindingsShort: 'No findings.',
        total: 'Total', critico: 'Critical', high: 'High severity', med: 'Medium severity', low: 'Low', obs: 'Observation', improvement: 'Improvement',
        generatedAt: 'Generated at', loggedAt: 'Logged at', sessionLbl: 'Session',
        htmlTitle: date => `Report — Exploratory Session ${date}`, htmlH1: 'Exploratory Session Report',
        module: 'Module', totalFindings: 'Total Findings', time: 'Time', planned: 'planned',
        scopeCoverage: 'Scope Coverage', areasExplored: 'areas explored',
        logs: 'Logs & Findings', nextSessions: 'Next Sessions',
    },
};

const SEV_ORDER = ['critico', 'alto', 'medio', 'baixo', 'obs', 'improvement'];

function strings(lang) {
    return REPORT_STRINGS[lang] || REPORT_STRINGS['pt-BR'];
}

const sevLabel = (L, sev) => L.sev[sev] || sev || '—';
const nowStr = L => new Date().toLocaleString(L.locale);
const row = (label, value, width = 13) => `${label.padEnd(width)}: ${value}`;

function boxTitle(text) {
    const inner = Math.max(54, text.length + 12);
    const left = 6;
    return [
        `╔${'═'.repeat(inner)}╗`,
        `║${' '.repeat(left)}${text.padEnd(inner - left)}║`,
        `╚${'═'.repeat(inner)}╝`,
    ];
}
const sectionRule = text => `── ${text} ${'─'.repeat(Math.max(4, 49 - text.length))}`;

const FIELD_INDENT = 7;
const LABEL_WIDTH = 15;

function fieldLines(label, value) {
    if (!value?.trim()) return [];
    const [first, ...rest] = value.split('\n');
    const contIndent = ' '.repeat(FIELD_INDENT + LABEL_WIDTH + 2);
    return [
        `${' '.repeat(FIELD_INDENT)}${label.padEnd(LABEL_WIDTH)}: ${first}`,
        ...rest.map(line => `${contIndent}${line}`),
    ];
}

function findingBlock(f, index, L) {
    const title = (f.title || f.text || '').split('\n')[0];
    const lines = [`  ${index + 1}. [${f.time}] ${title}`];
    if (f.details) {
        lines.push(...fieldLines(L.preconditions, f.details.pre));
        lines.push(...fieldLines(L.steps, f.details.steps));
        lines.push(...fieldLines(L.current, f.details.current));
        lines.push(...fieldLines(L.expected, f.details.expected));
        lines.push(...fieldLines(L.notes, f.details.additional));
    }
    if (f.evidence?.length) {
        lines.push(...fieldLines(L.evidence, L.attachmentCount(f.evidence.length)));
    }
    return lines;
}

export function buildBugReportText({ mission, finding, index, lang }) {
    const L = strings(lang);
    const lines = [
        ...boxTitle(L.bugReport),
        '',
        sectionRule(L.session),
        row(L.explore, mission.explorar || '—'),
        row(L.tester, mission.testador || '—'),
        row(L.date, mission.dataSessao || '—'),
        row(L.environment, mission.ambiente || '—'),
        row(L.version, mission.versao || '—'),
        '',
        sectionRule(`${L.finding} #${String(index + 1).padStart(2, '0')} — ${sevLabel(L, finding.sev).toUpperCase()}`),
        ...findingBlock(finding, index, L),
    ];

    if (finding.evidence?.length) {
        lines.push('', `${L.attachments}: ${finding.evidence.map(ev => ev.name).join(', ')}`);
        finding.evidence.filter(ev => ev.type === 'text/plain').forEach(ev => {
            lines.push('', `  [${ev.label?.trim() || ev.name}]`, ...String(ev.content || '').split('\n').map(l => `    ${l}`));
        });
    }

    lines.push(
        '',
        '─────────────────────────────────────────────────────',
        `${L.generatedAt}: ${nowStr(L)}`,
    );
    return lines.join('\n');
}

export function buildBugReportHtml({ mission, finding, index, lang }) {
    const L = strings(lang);
    const cor = SEV_COLOR[finding.sev] || '#9a9aa5';
    const title = (finding.title || finding.text || '').split('\n')[0];

    const detailSection = (label, content) => content?.trim()
        ? `<div class="section"><div class="sec-label" style="color:${cor};border-left-color:${cor}">${label}</div><p>${escapeHtml(content).replace(/\n/g, '<br>')}</p></div>`
        : '';

    return `<!DOCTYPE html>
<html lang="${L.locale}"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Bug #${String(index + 1).padStart(2, '0')} — ${escapeHtml(title)}</title>
<style>
  body{font-family:'Inter',system-ui,sans-serif;max-width:720px;margin:0 auto;padding:56px 24px;background:#0a0a0c;color:#e4e4e7;line-height:1.6}
  .header{border-bottom:1px solid #26262b;padding-bottom:20px;margin-bottom:32px}
  .badge{display:inline-block;font-size:11px;font-weight:800;letter-spacing:.05em;padding:4px 10px;border-radius:6px;text-transform:uppercase;margin-bottom:10px}
  h1{font-size:24px;font-weight:800;letter-spacing:-.02em;margin:0;color:#e4e4e7}
  .meta{font-size:13px;color:#9a9aa5;margin-top:10px}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:32px}
  .grid-item{background:#1a1a1e;padding:14px;border-radius:8px;border:1px solid #26262b}
  .grid-lbl{font-size:10px;color:#9a9aa5;font-weight:700;text-transform:uppercase;margin-bottom:4px;letter-spacing:.05em}
  .grid-val{font-size:13px;font-weight:500;color:#e4e4e7}
  .section{margin-bottom:24px}
  .sec-label{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;margin-bottom:10px;border-left:3px solid;padding-left:10px}
  p{font-size:14px;margin:0;white-space:pre-wrap;color:#c9c9d1}
  .footer{font-size:12px;color:#555;margin-top:48px;text-align:center;padding-top:20px;border-top:1px solid #26262b}
</style>
</head><body>
<div class="header">
  <span class="badge" style="background:${cor}22;color:${cor};border:1px solid ${cor}55">${sevLabel(L, finding.sev)}</span>
  <h1>Bug #${String(index + 1).padStart(2, '0')} — ${escapeHtml(title)}</h1>
  <div class="meta">${L.loggedAt} ${escapeHtml(finding.time || '—')} · ${L.sessionLbl}: ${escapeHtml(mission.explorar || '—')}</div>
</div>
<div class="grid">
  <div class="grid-item"><div class="grid-lbl">${L.tester}</div><div class="grid-val">${escapeHtml(mission.testador || '—')}</div></div>
  <div class="grid-item"><div class="grid-lbl">${L.date}</div><div class="grid-val">${escapeHtml(mission.dataSessao || '—')}</div></div>
  <div class="grid-item"><div class="grid-lbl">${L.environment}</div><div class="grid-val">${escapeHtml(mission.ambiente || '—')}</div></div>
  <div class="grid-item"><div class="grid-lbl">${L.version}</div><div class="grid-val">${escapeHtml(mission.versao || '—')}</div></div>
</div>
${detailSection(L.preconditions, finding.details?.pre)}
${detailSection(L.stepsLong, finding.details?.steps)}
${detailSection(L.currentLong, finding.details?.current || finding.text)}
${detailSection(L.expectedLong, finding.details?.expected)}
${detailSection(L.notesLong, finding.details?.additional)}
${finding.evidence?.length ? `<div class="section"><div class="sec-label" style="color:${cor};border-left-color:${cor}">${L.evidence}</div>${evidenceHtmlBlock(finding.evidence)}</div>` : ''}
<div class="footer">${L.generatedAt} ${nowStr(L)}</div>
</body></html>`;
}

const countSev = (findings, sev) => findings.filter(f => f.sev === sev).length;

export function buildReportText({ mission, findings, elapsed, conclusao, proximas, selScope, selRisk, selHeur, lang }) {
    const L = strings(lang);
    const elapsed_m = Math.floor(elapsed / 60);
    const elapsed_s = elapsed % 60;
    const durMin = parseInt(mission.duracao) || 0;

    const lines = [
        ...boxTitle(L.sessionReport),
        '',
        sectionRule(L.identification),
        row(L.tester, mission.testador || '—'),
        row(L.date, mission.dataSessao || '—'),
        row(L.plannedDur, durMin + ' min'),
        row(L.realTime, pad(elapsed_m) + ':' + pad(elapsed_s)),
        '',
        sectionRule(L.missionH),
        row(L.explore, mission.explorar || '—'),
        row(L.objective, mission.objetivo || '—'),
        row(L.environment, mission.ambiente || '—'),
        row(L.version, mission.versao || '—'),
        '',
        sectionRule(L.scopeConfig),
        row(L.scope, selScope?.join(', ') || '—'),
        row(L.risk, selRisk?.join(', ') || '—'),
        row(L.heuristics, selHeur?.join(', ') || '—'),
        '',
        sectionRule(`${L.findingsH} (${findings.length})`),
    ];

    if (!findings.length) {
        lines.push(`  ${L.noFindings}`);
    } else {
        SEV_ORDER.forEach(sev => {
            const grupo = findings.filter(f => f.sev === sev);
            if (!grupo.length) return;
            lines.push('');
            lines.push(`  ${sevLabel(L, sev).toUpperCase()} (${grupo.length})`);
            grupo.forEach((f, i) => {
                lines.push('');
                lines.push(...findingBlock(f, i, L));
            });
        });
    }

    lines.push(...[
        '',
        sectionRule(L.metricsH),
        row(L.total, findings.length, 17),
        row(L.critico, countSev(findings, 'critico'), 17),
        row(L.high, countSev(findings, 'alto'), 17),
        row(L.med, countSev(findings, 'medio'), 17),
        row(L.low, countSev(findings, 'baixo'), 17),
        row(L.obs, countSev(findings, 'obs'), 17),
        row(L.improvement, countSev(findings, 'improvement'), 17),
        '',
        sectionRule(L.conclusionH),
        conclusao || '—',
        '',
        sectionRule(L.nextH),
        proximas || '—',
        '',
        '─────────────────────────────────────────────────────',
        `${L.generatedAt}: ${nowStr(L)}`,
    ]);
    return lines.join('\n');
}

const REPORT_FILM_ICON_SVG = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1px;margin-right:4px"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 3v18"/><path d="M3 7.5h4"/><path d="M3 12h18"/><path d="M3 16.5h4"/><path d="M17 3v18"/><path d="M17 7.5h4"/><path d="M17 16.5h4"/></svg>';

export function buildReportHtml({ mission, findings, elapsed, conclusao, proximas, selScope, coveragePct, exploredCount, lang }) {
    const L = strings(lang);
    const elapsed_m = Math.floor(elapsed / 60);
    const durMin = parseInt(mission.duracao) || 60;

    const buildEvidenceHtml = (f) => {
        if (!f.evidence?.length) return '';
        const imgs = f.evidence
            .filter(ev => ev.type?.startsWith('image/') && safeDataUrl(ev.dataUrl))
            .map(ev => `<img src="${safeDataUrl(ev.dataUrl)}" style="max-width:180px;max-height:130px;border-radius:6px;border:1px solid #26262b;object-fit:cover" title="${escapeHtml(ev.name)}">`)
            .join('');
        const vids = f.evidence
            .filter(ev => ev.type?.startsWith('video/'))
            .map(ev => `<span style="font-size:11px;color:#9a9aa5;padding:3px 8px;background:#1a1a1e;border-radius:4px;border:1px solid #26262b">${REPORT_FILM_ICON_SVG}${escapeHtml(ev.name)}</span>`)
            .join('');
        return `<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;align-items:center">${imgs}${vids}</div>`;
    };

    const groupedFindings = SEV_ORDER.map(sev => {
        const grupo = findings.filter(f => f.sev === sev);
        if (!grupo.length) return '';
        const cor = SEV_COLOR[sev];
        const detailLine = (label, content) => content
            ? `<div style="font-size:12px;color:#9a9aa5;margin-top:4px"><strong style="color:#aeaeb8">${label}:</strong> ${escapeHtml(content)}</div>`
            : '';
        const items = grupo.map(f => `
            <tr>
                <td style="color:#6b7280;font-size:12px;padding:10px 8px;width:56px;border-bottom:1px solid #26262b;vertical-align:top">${escapeHtml(f.time)}</td>
                <td style="padding:10px 8px;font-size:14px;border-bottom:1px solid #26262b;vertical-align:top">
                    <div style="font-weight:600;color:#e4e4e7">${escapeHtml(f.title || (f.text || '').split('\n')[0])}</div>
                    ${detailLine(L.preconditions, f.details?.pre)}
                    ${detailLine(L.steps, f.details?.steps)}
                    ${detailLine(L.expected, f.details?.expected)}
                    ${detailLine(L.notes, f.details?.additional)}
                    ${buildEvidenceHtml(f)}
                </td>
            </tr>`).join('');
        return `
            <div style="margin-bottom:24px">
                <div style="font-size:11px;font-weight:700;letter-spacing:.06em;color:${cor};margin-bottom:8px;text-transform:uppercase;border-bottom:2px solid ${cor};display:inline-block;padding-bottom:2px">
                    ${sevLabel(L, sev)} (${grupo.length})
                </div>
                <table style="width:100%;border-collapse:collapse;margin-top:4px">${items}</table>
            </div>`;
    }).join('');

    const stat = (n, label, color) => `<div class="stat"><div class="stat-n"${color ? ` style="color:${color}"` : ''}>${n}</div><div class="stat-l">${label}</div></div>`;

    return `<!DOCTYPE html>
<html lang="${L.locale}"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(L.htmlTitle(mission.dataSessao || ''))}</title>
<style>
  body{font-family:'Inter',system-ui,sans-serif;max-width:800px;margin:0 auto;padding:60px 24px;background:#0a0a0c;color:#e4e4e7;line-height:1.6}
  .header{border-bottom:1px solid #26262b;padding-bottom:20px;margin-bottom:40px}
  h1{font-size:28px;font-weight:800;letter-spacing:-.03em;margin:0;color:#14b8a6}
  .meta-top{font-size:14px;color:#9a9aa5;margin-top:8px}
  .stats{display:flex;gap:12px;margin-bottom:40px;flex-wrap:wrap}
  .stat{flex:1;min-width:140px;background:#1a1a1e;border:1px solid #26262b;border-radius:12px;padding:20px;text-align:center}
  .stat-n{font-size:32px;font-weight:800;line-height:1;color:#fff}
  .stat-l{font-size:11px;color:#9a9aa5;margin-top:8px;text-transform:uppercase;font-weight:700;letter-spacing:.05em}
  .section{margin-bottom:40px}
  .sec-label{font-size:12px;font-weight:800;letter-spacing:.1em;color:#14b8a6;text-transform:uppercase;margin-bottom:16px;border-left:4px solid #14b8a6;padding-left:12px}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-bottom:40px}
  .grid-item{background:#1a1a1e;padding:16px;border-radius:8px;border:1px solid #26262b}
  .grid-lbl{font-size:11px;color:#9a9aa5;font-weight:700;text-transform:uppercase;margin-bottom:4px}
  .grid-val{font-size:14px;font-weight:500;color:#e4e4e7}
  p{font-size:15px;margin:0;white-space:pre-wrap;color:#c9c9d1}
  .footer{font-size:12px;color:#555;margin-top:60px;text-align:center;padding-top:24px;border-top:1px solid #26262b}
</style>
</head><body>
<div class="header">
  <h1>${L.htmlH1}</h1>
  <div class="meta-top">${L.module}: <strong>${escapeHtml(mission.explorar)}</strong></div>
</div>
<div class="stats">
  ${stat(findings.length, L.totalFindings)}
  ${stat(countSev(findings, 'critico'), L.critico, SEV_COLOR.critico)}
  ${stat(countSev(findings, 'alto'), L.high, SEV_COLOR.alto)}
  ${stat(countSev(findings, 'medio'), L.med, SEV_COLOR.medio)}
  ${stat(countSev(findings, 'baixo'), L.low, SEV_COLOR.baixo)}
  ${stat(countSev(findings, 'obs'), L.obs, SEV_COLOR.obs)}
  ${stat(countSev(findings, 'improvement'), L.improvement, SEV_COLOR.improvement)}
</div>
<div class="grid">
  <div class="grid-item"><div class="grid-lbl">${L.tester}</div><div class="grid-val">${escapeHtml(mission.testador)}</div></div>
  <div class="grid-item"><div class="grid-lbl">${L.date}</div><div class="grid-val">${escapeHtml(mission.dataSessao)}</div></div>
  <div class="grid-item"><div class="grid-lbl">${L.time}</div><div class="grid-val">${elapsed_m}m / ${L.planned}: ${durMin}m</div></div>
  <div class="grid-item"><div class="grid-lbl">${L.scopeCoverage}</div><div class="grid-val">${coveragePct === null || coveragePct === undefined ? '—' : `${coveragePct}%`} (${exploredCount ?? 0}/${selScope?.length || 0} ${L.areasExplored})</div></div>
</div>
<div class="section"><div class="sec-label">${L.objective}</div><p>${escapeHtml(mission.objetivo)}</p></div>
<div class="section"><div class="sec-label">${L.logs}</div>${groupedFindings || `<p>${L.noFindingsShort}</p>`}</div>
<div class="section"><div class="sec-label">${L.conclusionH}</div><p>${escapeHtml(conclusao || '—')}</p></div>
${proximas ? `<div class="section"><div class="sec-label">${L.nextSessions}</div><p>${escapeHtml(proximas)}</p></div>` : ''}
<div class="footer">${L.generatedAt} ${nowStr(L)}</div>
</body></html>`;
}
