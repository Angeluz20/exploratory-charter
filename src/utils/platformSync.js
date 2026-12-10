import {
    azCreateBug, azUploadAttachment, azLinkAttachments, azGetTeamBugCounts, azGetWorkItemStatus,
    azGetWorkItem, azUpdateWorkItem,
    jiraCreateIssue, jiraUploadAttachment, jiraGetTeamBugCounts, jiraGetIssueStatus,
    jiraGetIssue, jiraUpdateIssue, escHtml, IMPROVEMENT_TAG,
} from '../hooks/usePlatformApi';

export const FILM_ICON_SVG = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:4px"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 3v18"/><path d="M3 7.5h4"/><path d="M3 12h18"/><path d="M3 16.5h4"/><path d="M17 3v18"/><path d="M17 7.5h4"/><path d="M17 16.5h4"/></svg>';

const SEV_MAP_AZ = {
    critico: '1 - Critical', alto: '2 - High', medio: '3 - Medium',
    baixo: '4 - Low', obs: '4 - Low', improvement: '4 - Low',
};
const SEV_MAP_JIRA = {
    critico: 'Highest', alto: 'High', medio: 'Medium',
    baixo: 'Low', obs: 'Lowest', improvement: 'Lowest',
};

const SEV_UNMAP_AZ = { '1 - Critical': 'critico', '2 - High': 'alto', '3 - Medium': 'medio', '4 - Low': 'baixo' };
const SEV_UNMAP_JIRA = { Highest: 'critico', High: 'alto', Medium: 'medio', Low: 'baixo', Lowest: 'baixo' };

export function normalizeTeamSeverity(rawSeverity, isAzure) {
    const map = isAzure ? SEV_UNMAP_AZ : SEV_UNMAP_JIRA;
    return map[rawSeverity] || null;
}

export function azureWorkItemUrl(org, project, id) {
    return `${org.replace(/\/$/, '')}/${encodeURIComponent(project)}/_workitems/edit/${id}`;
}

export function jiraIssueUrl(jiraUrl, key) {
    return `${jiraUrl.replace(/\/$/, '')}/browse/${key}`;
}

export function friendlyError(err, t) {
    const msg = err?.message || String(err);
    if (/\b(401|403)\b/.test(msg)) return t('platform.err401');
    if (/\b404\b/.test(msg)) return t('platform.err404');
    if (err?.name === 'TypeError' || /failed to fetch/i.test(msg)) return t('platform.errNetwork');
    return msg;
}

export function truncateAtWord(text, limit, hardMax = limit + 15) {
    const clean = String(text || '').trim().replace(/\s+/g, ' ');
    if (clean.length <= limit) return clean;
    const nextSpace = clean.indexOf(' ', limit);
    const end = nextSpace === -1 ? clean.length : nextSpace;
    if (end === clean.length && clean.length <= hardMax) return clean;
    const cut = end <= hardMax ? clean.slice(0, end) : clean.slice(0, hardMax);
    return `${cut.replace(/[\s,;:.\-–—]+$/, '')}…`;
}

export function buildBugTitle({ mission, platformContext, finding, bugSeq }) {
    const bugTitle = finding.title || finding.text.slice(0, 70);
    const sprintTag = platformContext.sprint ? `[${platformContext.sprint}]` : '';
    const taskTag = finding.linkedItems?.length ? `[T${finding.linkedItems[0]}]` : '';
    const areaTag = mission.explorar ? `[${truncateAtWord(mission.explorar, 30)}]` : '';
    return `[BUG]${sprintTag}${taskTag}[${bugSeq}]${areaTag} - ${bugTitle}`;
}

export function extractSprintTag(title) {
    const m = /^\s*\[BUG\]\s*\[([^\]]+)\]/i.exec(title || '');
    if (!m) return '';
    const tag = m[1].trim();
    return /^(T\d+|B\d+)$/i.test(tag) ? '' : tag;
}

export const normalizeSprint = s => String(s || '').toLowerCase().replace(/\s+/g, '');

export function itemInSprint(item, sprint) {
    const want = normalizeSprint(sprint);
    if (!want) return true;
    if (item.iteration && normalizeSprint(item.iteration) === want) return true;
    const tags = (item.title || '').match(/\[([^\]]+)\]/g) || [];
    return tags.some(tag => normalizeSprint(tag.slice(1, -1)) === want);
}

const isImprovement = finding => finding.sev === 'improvement';
const improvementTags = finding => (isImprovement(finding) ? [IMPROVEMENT_TAG] : []);

const isMedia = ev => ev.type?.startsWith('image/') || ev.type?.startsWith('video/');

async function uploadAzureEvidence({ config, evidence, onLog }) {
    const newAttachments = [];
    const updated = [];
    for (const ev of (evidence || [])) {
        if (!isMedia(ev) || ev.remoteUrl) { updated.push(ev); continue; }
        if (!ev.dataUrl) {
            onLog(`Evidência "${ev.name}" sem arquivo (sessão recarregada do histórico) — não enviada`, 'error');
            updated.push(ev);
            continue;
        }
        try {
            const base64 = ev.dataUrl.split(',')[1];
            const binary = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
            const att = await azUploadAttachment(config.pat, config.org, config.project, ev.name, binary, 'application/octet-stream');
            newAttachments.push({ url: att.url, name: ev.name });
            updated.push({ ...ev, remoteUrl: att.url });
            onLog(`Evidência "${ev.name}" enviada`, 'success');
        } catch (e) {
            onLog(`Evidência "${ev.name}" falhou: ${e.message}`, 'error');
            updated.push(ev);
        }
    }
    return { evidence: updated, newAttachments };
}

async function uploadJiraEvidence({ config, key, evidence, onLog }) {
    let uploaded = 0;
    const updated = [];
    for (const ev of (evidence || [])) {
        if (!isMedia(ev) || ev.remoteUploaded) { updated.push(ev); continue; }
        if (!ev.dataUrl) {
            onLog(`Evidência "${ev.name}" sem arquivo (sessão recarregada do histórico) — não enviada`, 'error');
            updated.push(ev);
            continue;
        }
        try {
            await jiraUploadAttachment(config.jiraUrl, config.jiraUser, config.jiraToken, key, ev.name || 'evidencia', dataUrlToBlob(ev.dataUrl));
            uploaded++;
            updated.push({ ...ev, remoteUploaded: true });
            onLog(`Evidência "${ev.name}" enviada`, 'success');
        } catch (e) {
            onLog(`Evidência "${ev.name}" falhou: ${e.message}`, 'error');
            updated.push(ev);
        }
    }
    return { evidence: updated, uploaded };
}

export function buildAzureBody({ mission, finding, evidence }) {
    const nl = s => s ? escHtml(s).replace(/\n/g, '<br>') : '<em style="opacity:.4">—</em>';
    const section = (label, content) => content
        ? `<p><strong>${label}</strong></p><p>${nl(content)}</p>`
        : '';

    const media = (evidence || []).filter(ev => isMedia(ev) && ev.remoteUrl);
    const textNotes = (evidence || []).filter(ev => ev.type === 'text/plain');
    const textNotesHtml = textNotes.map(ev =>
        `<div style="margin:8px 0;padding:8px 10px;background:#f4f4f5;border-radius:6px">${ev.label ? `<div style="font-size:11px;font-weight:600;opacity:.7;margin-bottom:4px">${escHtml(ev.label)}</div>` : ''}<div style="white-space:pre-wrap">${nl(ev.content)}</div></div>`
    ).join('');

    const evidenceHtml = (media.length || textNotes.length)
        ? `<p><strong>Evidências</strong></p>` + media.map(ev => {
            const label = escHtml(ev.label || ev.name);
            return ev.type.startsWith('image/')
                ? `<figure style="margin:8px 0"><img src="${ev.remoteUrl}" style="max-width:600px;border-radius:6px"/><figcaption style="font-size:11px;opacity:.6">${label}</figcaption></figure>`
                : `<p>${FILM_ICON_SVG}<a href="${ev.remoteUrl}">${label}</a></p>`;
        }).join('') + textNotesHtml
        : '';

    return [
        section('Pré-condições', finding.details?.pre),
        section('Passos para Reproduzir', finding.details?.steps),
        section('Resultado Atual', finding.details?.current || finding.text),
        section('Resultado Esperado', finding.details?.expected),
        section('Notas Adicionais', finding.details?.additional),
        evidenceHtml,
        `<hr/><p style="font-size:11px;opacity:.5">Sessão: ${escHtml(mission.explorar)} · ${mission.dataSessao} · ${escHtml(mission.testador)}</p>`,
    ].filter(Boolean).join('');
}

export async function syncFindingToPlatform({ config, mission, platformContext, finding, bugSeq, extraAttachments = [], onLog = () => {} }) {
    const isAzure = config?.platform === 'azure';
    const title = buildBugTitle({ mission, platformContext, finding, bugSeq });
    const sprint = platformContext.sprint || '';

    if (isAzure) {
        const { evidence, newAttachments } = await uploadAzureEvidence({ config, evidence: finding.evidence, onLog });
        const body = buildAzureBody({ mission, finding, evidence });

        const links = (finding.linkedItems || []).join(',');
        const res = await azCreateBug(config.pat, config.org, config.project, title, body, SEV_MAP_AZ[finding.sev], finding.assignee || '', links, finding.issueType || 'Bug', improvementTags(finding));
        let rev = res.rev ?? null;

        const allAtts = [...newAttachments, ...extraAttachments];
        const url = azureWorkItemUrl(config.org, config.project, res.id);

        if (allAtts.length) {
            try {
                const linked = await azLinkAttachments(config.pat, config.org, config.project, res.id, allAtts);
                rev = linked?.rev ?? rev;
            } catch (e) {
                onLog(`Bug #${res.id} criado, mas os anexos não foram vinculados: ${e.message}`, 'error', url);
            }
        }

        const n = newAttachments.length;
        onLog(`Azure Bug #${res.id}${n ? ` (${n} imagem${n > 1 ? 'ns' : ''} anexada${n > 1 ? 's' : ''})` : ''}`, 'success', url);
        return { ref: res.id, url, evidence, baseline: { rev }, seq: bugSeq, sprint };
    }

    const description = buildJiraDescription({ mission, finding });
    const res = await jiraCreateIssue(config.jiraUrl, config.jiraUser, config.jiraToken, config.project, title, description, finding.issueType || 'Bug', SEV_MAP_JIRA[finding.sev], improvementTags(finding));
    const url = jiraIssueUrl(config.jiraUrl, res.key);

    const { evidence, uploaded } = await uploadJiraEvidence({ config, key: res.key, evidence: finding.evidence, onLog });
    const baseline = { updated: await jiraBaseline(config, res.key) };

    onLog(`Jira Issue ${res.key}${uploaded ? ` (${uploaded} anexo${uploaded > 1 ? 's' : ''})` : ''}`, 'success', url);
    return { ref: res.key, url, evidence, baseline, seq: bugSeq, sprint };
}

async function jiraBaseline(config, key) {
    try {
        return (await jiraGetIssue(config.jiraUrl, config.jiraUser, config.jiraToken, key)).updated;
    } catch {
        return null;
    }
}

export function syncedFieldsFrom({ ref, url, evidence, baseline, seq, sprint }) {
    return {
        synced: true, syncedRef: ref, syncedUrl: url, syncedAt: Date.now(),
        syncedSeq: seq, syncedSprint: sprint, syncedBaseline: baseline,
        evidence,
    };
}

const seqFromTitle = title => /\[(B\d{2,})\]/.exec(title || '')?.[1] || null;

export async function checkRemoteChanges({ config, finding }) {
    if (config?.platform === 'azure') {
        const remote = await azGetWorkItem(config.pat, config.org, config.project, finding.syncedRef);
        const base = finding.syncedBaseline?.rev;
        return {
            changed: base == null ? null : remote.rev !== base,
            changedBy: remote.changedBy, changedDate: remote.changedDate,
            remoteTitle: remote.title, remote: { rev: remote.rev, tags: remote.tags },
        };
    }
    const remote = await jiraGetIssue(config.jiraUrl, config.jiraUser, config.jiraToken, finding.syncedRef);
    const base = finding.syncedBaseline?.updated;
    return {
        changed: base == null ? null : remote.updated !== base,
        changedBy: null, changedDate: remote.updated,
        remoteTitle: remote.title, remote: { updated: remote.updated },
    };
}

export function buildUpdatedTitle({ mission, finding, remoteTitle }) {
    const seq = finding.syncedSeq || seqFromTitle(remoteTitle);
    if (!seq) return null;
    const sprint = finding.syncedSprint ?? extractSprintTag(remoteTitle);
    return buildBugTitle({ mission, platformContext: { sprint }, finding, bugSeq: seq });
}

function retagged(currentTags, improvement) {
    if (!currentTags) return undefined;
    const others = currentTags.filter(tag => tag.toLowerCase() !== IMPROVEMENT_TAG);
    const next = improvement ? [...others, IMPROVEMENT_TAG] : others;
    const same = next.length === currentTags.length && next.every(tag => currentTags.includes(tag));
    return same ? undefined : next;
}

export async function updateSyncedFinding({ config, mission, finding, remoteTitle, expected, onLog = () => {} }) {
    const title = buildUpdatedTitle({ mission, finding, remoteTitle });

    if (config?.platform === 'azure') {
        const { evidence, newAttachments } = await uploadAzureEvidence({ config, evidence: finding.evidence, onLog });
        const body = buildAzureBody({ mission, finding, evidence });
        const res = await azUpdateWorkItem(config.pat, config.org, config.project, finding.syncedRef, {
            title, body,
            issueType: finding.issueType || 'Bug',
            severity: SEV_MAP_AZ[finding.sev],
            assignedTo: finding.assignee || '',
            tags: retagged(expected?.tags, isImprovement(finding)),
            attachments: newAttachments,
        }, expected?.rev);
        onLog(`Azure Bug #${finding.syncedRef} atualizado`, 'success', finding.syncedUrl);
        return { evidence, baseline: { rev: res.rev ?? null } };
    }

    await jiraUpdateIssue(config.jiraUrl, config.jiraUser, config.jiraToken, finding.syncedRef, {
        title,
        description: buildJiraDescription({ mission, finding }),
        priority: SEV_MAP_JIRA[finding.sev],
        improvement: isImprovement(finding),
    });
    const { evidence } = await uploadJiraEvidence({ config, key: finding.syncedRef, evidence: finding.evidence, onLog });
    const baseline = { updated: await jiraBaseline(config, finding.syncedRef) };
    onLog(`Jira Issue ${finding.syncedRef} atualizada`, 'success', finding.syncedUrl);
    return { evidence, baseline };
}

function dataUrlToBlob(dataUrl) {
    const [meta, base64] = dataUrl.split(',');
    const type = /^data:([^;,]+)/.exec(meta)?.[1] || 'application/octet-stream';
    return new Blob([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], { type });
}

const adfInline = text => String(text).split('\n').flatMap((line, i) => [
    ...(i ? [{ type: 'hardBreak' }] : []),
    ...(line ? [{ type: 'text', text: line }] : []),
]);
const adfParagraph = content => ({ type: 'paragraph', content });

export function buildJiraDescription({ mission, finding }) {
    const content = [];
    const section = (label, text) => {
        if (!text?.trim()) return;
        content.push(adfParagraph([{ type: 'text', text: label, marks: [{ type: 'strong' }] }]));
        content.push(adfParagraph(adfInline(text)));
    };
    section('Pré-condições', finding.details?.pre);
    section('Passos para Reproduzir', finding.details?.steps);
    section('Resultado Atual', finding.details?.current || finding.text);
    section('Resultado Esperado', finding.details?.expected);
    section('Notas Adicionais', finding.details?.additional);

    const textNotes = (finding.evidence || []).filter(ev => ev.type === 'text/plain' && ev.content?.trim());
    if (textNotes.length) {
        content.push(adfParagraph([{ type: 'text', text: 'Evidências (texto)', marks: [{ type: 'strong' }] }]));
        textNotes.forEach(ev => {
            if (ev.label?.trim()) content.push(adfParagraph([{ type: 'text', text: ev.label, marks: [{ type: 'em' }] }]));
            content.push(adfParagraph(adfInline(ev.content)));
        });
    }

    content.push({ type: 'rule' });
    content.push(adfParagraph(adfInline(`Sessão: ${mission.explorar || '—'} · ${mission.dataSessao || '—'}${mission.testador ? ` · ${mission.testador}` : ''}`)));
    return { type: 'doc', version: 1, content };
}

export async function getTeamBugCounts({ config, sprint }) {
    const isAzure = config?.platform === 'azure';
    return isAzure
        ? azGetTeamBugCounts(config.pat, config.org, config.project, sprint, config.azureAreaPath)
        : jiraGetTeamBugCounts(config.jiraUrl, config.jiraUser, config.jiraToken, config.project, sprint);
}

export const padSeq = (n) => `B${String(n).padStart(3, '0')}`;

export async function getNextBugSeq({ config, sprint, fallbackIndex }) {
    try {
        const { items, total } = await getTeamBugCounts({ config, sprint: '' });
        const count = sprint ? items.filter(it => itemInSprint(it, sprint)).length : total;
        return { seq: padSeq(count + 1), usedFallback: false };
    } catch {
        return { seq: padSeq(fallbackIndex + 1), usedFallback: true };
    }
}

export async function getSyncedStatus({ config, finding }) {
    const isAzure = config?.platform === 'azure';
    return isAzure
        ? azGetWorkItemStatus(config.pat, config.org, config.project, finding.syncedRef)
        : jiraGetIssueStatus(config.jiraUrl, config.jiraUser, config.jiraToken, finding.syncedRef);
}
