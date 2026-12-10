import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../hooks/usePlatformApi', async () => {
    const actual = await vi.importActual('../hooks/usePlatformApi');
    return {
        ...actual,
        azCreateBug: vi.fn(async () => ({ id: 123 })),
        azUploadAttachment: vi.fn(async (pat, org, project, name) => ({ url: `https://fake.blob/${name}` })),
        azLinkAttachments: vi.fn(async () => ({ rev: 2 })),
        azGetWorkItem: vi.fn(),
        azUpdateWorkItem: vi.fn(async () => ({ rev: 5 })),
        azGetTeamBugCounts: vi.fn(),
        jiraCreateIssue: vi.fn(async () => ({ key: 'QA-1' })),
        jiraUploadAttachment: vi.fn(async () => [{}]),
        jiraGetTeamBugCounts: vi.fn(),
    };
});

import { azCreateBug, azUploadAttachment, azLinkAttachments, azGetTeamBugCounts, azGetWorkItem, azUpdateWorkItem, jiraCreateIssue, jiraUploadAttachment } from '../hooks/usePlatformApi';
import { buildBugTitle, truncateAtWord, itemInSprint, checkRemoteChanges, buildUpdatedTitle, updateSyncedFinding, friendlyError, azureWorkItemUrl, jiraIssueUrl, syncFindingToPlatform, getNextBugSeq, extractSprintTag } from './platformSync';

describe('buildBugTitle', () => {
    it('builds the full [BUG][sprint][T<item>][seq][area] - title structure', () => {
        const title = buildBugTitle({
            mission: { explorar: 'Checkout' },
            platformContext: { sprint: 'Sprint 42' },
            finding: { title: 'Botão não responde', linkedItems: [555] },
            bugSeq: 'B001',
        });
        expect(title).toBe('[BUG][Sprint 42][T555][B001][Checkout] - Botão não responde');
    });

    it('omits optional tags and falls back to the finding text (truncated to 70 chars) when there is no title', () => {
        const title = buildBugTitle({
            mission: {},
            platformContext: {},
            finding: { text: 'A'.repeat(100) },
            bugSeq: 'B002',
        });
        expect(title).toBe(`[BUG][B002] - ${'A'.repeat(70)}`);
    });
});

describe('truncateAtWord', () => {
    it('keeps the word that crosses the limit whole and marks the cut', () => {
        expect(truncateAtWord('Funcionalidades críticas do sistema após deploy', 30))
            .toBe('Funcionalidades críticas do sistema…');
    });

    it('leaves short text untouched', () => {
        expect(truncateAtWord('Checkout', 30)).toBe('Checkout');
    });

    it('keeps a final word that only slightly overflows, with no ellipsis', () => {
        expect(truncateAtWord('Funcionalidades críticas do sistema', 30)).toBe('Funcionalidades críticas do sistema');
    });

    it('hard-caps a single very long word', () => {
        expect(truncateAtWord('A'.repeat(100), 30)).toBe(`${'A'.repeat(45)}…`);
    });
});

describe('friendlyError', () => {
    const t = key => key;

    it('maps 401/403 responses to platform.err401', () => {
        expect(friendlyError(new Error('Azure Error 401: unauthorized'), t)).toBe('platform.err401');
    });
    it('maps 404 responses to platform.err404', () => {
        expect(friendlyError(new Error('Azure Error 404: not found'), t)).toBe('platform.err404');
    });
    it('maps network TypeErrors to platform.errNetwork', () => {
        expect(friendlyError(new TypeError('Failed to fetch'), t)).toBe('platform.errNetwork');
    });
    it('falls back to the raw message for anything else', () => {
        expect(friendlyError(new Error('Something else broke'), t)).toBe('Something else broke');
    });
});

describe('azureWorkItemUrl / jiraIssueUrl', () => {
    it('builds an Azure work item url, trimming a trailing slash from the org and encoding the project', () => {
        expect(azureWorkItemUrl('https://dev.azure.com/org/', 'My Project', 42))
            .toBe('https://dev.azure.com/org/My%20Project/_workitems/edit/42');
    });
    it('builds a Jira issue url', () => {
        expect(jiraIssueUrl('https://foo.atlassian.net/', 'QA-9')).toBe('https://foo.atlassian.net/browse/QA-9');
    });
});

describe('getNextBugSeq', () => {
    const config = { platform: 'azure', pat: 'x', org: 'https://dev.azure.com/org', project: 'Projeto' };

    beforeEach(() => { vi.clearAllMocks(); });

    it('uses the team-wide count (not the local index) so two QAs in separate sessions do not collide', async () => {
        azGetTeamBugCounts.mockResolvedValue({ perQa: [], total: 6, items: [
            { title: '[BUG][Sprint 42][B001] - a' },
            { title: '[BUG][Sprint 42][B002] - b' },
            { title: '[BUG][T9][sprint 42][B003] - hand-written' },
            { title: '[BUG][B004] - moved', iteration: 'Sprint 42' },
            { title: '[BUG][Sprint 41][B001] - other sprint' },
            { title: '[BUG][Sprint 41][B002] - other sprint' },
        ] });
        const result = await getNextBugSeq({ config, sprint: 'Sprint 42', fallbackIndex: 0 });
        expect(result).toEqual({ seq: 'B005', usedFallback: false });
    });

    it('falls back to the local index when the team count cannot be fetched, without throwing', async () => {
        azGetTeamBugCounts.mockRejectedValue(new Error('network down'));
        const result = await getNextBugSeq({ config, sprint: '', fallbackIndex: 1 });
        expect(result).toEqual({ seq: 'B002', usedFallback: true });
    });
});

describe('syncFindingToPlatform (Azure)', () => {
    const baseArgs = {
        config: { platform: 'azure', pat: 'x', org: 'https://dev.azure.com/org', project: 'Projeto' },
        mission: { explorar: 'Checkout', dataSessao: '2026-01-01', testador: 'QA' },
        platformContext: {},
        bugSeq: 'B001',
    };

    beforeEach(() => { vi.clearAllMocks(); });

    it('escapes HTML-unsafe characters from the finding text before building the bug body', async () => {
        const finding = { sev: 'alto', text: '<script>alert(1)</script>', evidence: [] };
        await syncFindingToPlatform({ ...baseArgs, finding });
        const bodyHtml = azCreateBug.mock.calls[0][4];
        expect(bodyHtml).not.toContain('<script>alert(1)</script>');
        expect(bodyHtml).toContain('&lt;script&gt;');
    });

    it('inlines text-evidence content and its caption in the bug body, without uploading it as an attachment', async () => {
        const finding = {
            sev: 'alto', text: 'Bug', evidence: [
                { type: 'text/plain', name: 'Nota de texto', content: 'Log crítico do console', label: 'Log completo' },
            ],
        };
        await syncFindingToPlatform({ ...baseArgs, finding });
        expect(azUploadAttachment).not.toHaveBeenCalled();
        const bodyHtml = azCreateBug.mock.calls[0][4];
        expect(bodyHtml).toContain('Log crítico do console');
        expect(bodyHtml).toContain('Log completo');
    });

    it('uploads image/video evidence as attachments instead of inlining them as text', async () => {
        const finding = {
            sev: 'alto', text: 'Bug', evidence: [
                { type: 'image/png', name: 'shot.png', dataUrl: 'data:image/png;base64,QUJD', label: 'Tela' },
            ],
        };
        await syncFindingToPlatform({ ...baseArgs, finding });
        expect(azUploadAttachment).toHaveBeenCalledTimes(1);
    });

    it("passes the finding's issueType through to azCreateBug, so Task/Improvement selections actually create that type", async () => {
        const finding = { sev: 'alto', text: 'Melhoria proposta', evidence: [], issueType: 'Improvement' };
        await syncFindingToPlatform({ ...baseArgs, finding });
        expect(azCreateBug.mock.calls[0][8]).toBe('Improvement');
    });

    it('defaults to "Bug" when the finding has no issueType set', async () => {
        const finding = { sev: 'alto', text: 'Bug sem tipo definido', evidence: [] };
        await syncFindingToPlatform({ ...baseArgs, finding });
        expect(azCreateBug.mock.calls[0][8]).toBe('Bug');
    });

    it('still returns the created work item when linking attachments fails', async () => {
        azLinkAttachments.mockRejectedValueOnce(new Error('Link attachment error 500'));
        const onLog = vi.fn();
        const finding = {
            sev: 'alto', text: 'Bug', evidence: [
                { type: 'image/png', name: 'shot.png', dataUrl: 'data:image/png;base64,QUJD' },
            ],
        };
        const result = await syncFindingToPlatform({ ...baseArgs, finding, onLog });
        expect(result.ref).toBe(123);
        expect(onLog).toHaveBeenCalledWith(expect.stringContaining('anexos não foram vinculados'), 'error', expect.any(String));
    });
});

describe('syncFindingToPlatform (Jira)', () => {
    const baseArgs = {
        config: { platform: 'jira', jiraUrl: 'https://foo.atlassian.net', jiraUser: 'u', jiraToken: 't', project: 'QA' },
        mission: { explorar: 'Checkout', dataSessao: '2026-01-01', testador: 'QA' },
        platformContext: {},
        bugSeq: 'B001',
    };

    beforeEach(() => { vi.clearAllMocks(); });

    it('sends the description as ADF with bold section labels and hardBreaks, not wiki markup', async () => {
        const finding = { sev: 'alto', text: 'linha 1\nlinha 2', details: { steps: '1. abrir' }, evidence: [] };
        await syncFindingToPlatform({ ...baseArgs, finding });
        const doc = jiraCreateIssue.mock.calls[0][5];
        expect(doc.type).toBe('doc');
        const json = JSON.stringify(doc);
        expect(json).not.toContain('*Passos');
        expect(json).toContain('"text":"Passos para Reproduzir","marks":[{"type":"strong"}]');
        expect(json).toContain('{"type":"text","text":"linha 1"},{"type":"hardBreak"},{"type":"text","text":"linha 2"}');
        expect(json).not.toContain('"text":""');
    });

    it('uploads image/video evidence as attachments to the created issue', async () => {
        const finding = {
            sev: 'alto', text: 'Bug', evidence: [
                { type: 'image/png', name: 'shot.png', dataUrl: 'data:image/png;base64,QUJD' },
                { type: 'text/plain', name: 'nota', content: 'log' },
            ],
        };
        await syncFindingToPlatform({ ...baseArgs, finding });
        expect(jiraUploadAttachment).toHaveBeenCalledTimes(1);
        expect(jiraUploadAttachment.mock.calls[0][3]).toBe('QA-1');
        expect(jiraUploadAttachment.mock.calls[0][4]).toBe('shot.png');
    });

    it('still returns the created issue when an attachment upload fails', async () => {
        jiraUploadAttachment.mockRejectedValueOnce(new Error('Jira Error 413'));
        const finding = {
            sev: 'alto', text: 'Bug', evidence: [
                { type: 'image/png', name: 'shot.png', dataUrl: 'data:image/png;base64,QUJD' },
            ],
        };
        const result = await syncFindingToPlatform({ ...baseArgs, finding });
        expect(result.ref).toBe('QA-1');
    });
});

describe('extractSprintTag', () => {
    it('reads the sprint tag right after [BUG]', () => {
        expect(extractSprintTag('[BUG][Sprint 14][T555][B001][Checkout] - Botão')).toBe('Sprint 14');
    });

    it('returns empty when the slot holds the task or seq tag instead', () => {
        expect(extractSprintTag('[BUG][T555][B001] - Botão')).toBe('');
        expect(extractSprintTag('[BUG][B002][Login] - Erro')).toBe('');
    });

    it('returns empty for titles not built by this tool', () => {
        expect(extractSprintTag('Erro no login')).toBe('');
        expect(extractSprintTag(undefined)).toBe('');
    });
});

describe('editing an already-synced bug (Azure)', () => {
    const config = { platform: 'azure', pat: 'x', org: 'https://dev.azure.com/org', project: 'Projeto' };
    const mission = { explorar: 'Checkout', dataSessao: '2026-01-01', testador: 'QA' };

    beforeEach(() => { vi.clearAllMocks(); });

    it('stores the revision, sequence and sprint at creation, and marks uploaded evidence', async () => {
        const result = await syncFindingToPlatform({
            config, mission, platformContext: { sprint: 'Sprint 15' }, bugSeq: 'B008',
            finding: { sev: 'alto', text: 'Bug', evidence: [{ type: 'image/png', name: 'a.png', dataUrl: 'data:image/png;base64,QUJD' }] },
        });
        expect(result.baseline).toEqual({ rev: 2 });
        expect(result.seq).toBe('B008');
        expect(result.sprint).toBe('Sprint 15');
        expect(result.evidence[0].remoteUrl).toBe('https://fake.blob/a.png');
    });

    it('flags a conflict when the revision moved since the bug was sent', async () => {
        azGetWorkItem.mockResolvedValue({ rev: 4, title: 't', changedBy: 'Dev', changedDate: '2026-10-05T10:00:00Z' });
        const check = await checkRemoteChanges({ config, finding: { syncedRef: 15461, syncedBaseline: { rev: 2 } } });
        expect(check.changed).toBe(true);
        expect(check.changedBy).toBe('Dev');
    });

    it('reports no conflict when the revision is unchanged, and "unknown" without a stored baseline', async () => {
        azGetWorkItem.mockResolvedValue({ rev: 2, title: 't' });
        expect((await checkRemoteChanges({ config, finding: { syncedRef: 1, syncedBaseline: { rev: 2 } } })).changed).toBe(false);
        expect((await checkRemoteChanges({ config, finding: { syncedRef: 1 } })).changed).toBeNull();
    });

    it('keeps the original sequence and sprint in the updated title, even if the current sprint changed', () => {
        const title = buildUpdatedTitle({
            mission, remoteTitle: '',
            finding: { title: 'Novo título', syncedSeq: 'B008', syncedSprint: 'Sprint 15', linkedItems: [] },
        });
        expect(title).toBe('[BUG][Sprint 15][B008][Checkout] - Novo título');
    });

    it('reads sequence and sprint back from the live title for bugs synced by older versions', () => {
        const title = buildUpdatedTitle({
            mission, remoteTitle: '[BUG][Sprint 14][B003][Checkout] - Antigo',
            finding: { title: 'Novo', linkedItems: [] },
        });
        expect(title).toBe('[BUG][Sprint 14][B003][Checkout] - Novo');
    });

    it('leaves the title alone when the original sequence cannot be identified', () => {
        expect(buildUpdatedTitle({ mission, remoteTitle: 'Bug renomeado à mão', finding: { title: 'Novo', linkedItems: [] } })).toBeNull();
    });

    it('uploads only evidence not sent before and guards the PATCH with the checked revision', async () => {
        const finding = {
            syncedRef: 15461, syncedSeq: 'B008', syncedSprint: '', sev: 'medio', text: 'Texto novo', issueType: 'Bug', linkedItems: [],
            evidence: [
                { type: 'image/png', name: 'old.png', dataUrl: 'data:image/png;base64,QUJD', remoteUrl: 'https://fake.blob/old.png' },
                { type: 'image/png', name: 'new.png', dataUrl: 'data:image/png;base64,QUJD' },
            ],
        };
        const result = await updateSyncedFinding({ config, mission, finding, remoteTitle: '', expected: { rev: 4 } });

        expect(azUploadAttachment).toHaveBeenCalledTimes(1);
        expect(azUploadAttachment.mock.calls[0][3]).toBe('new.png');
        const [, , , id, fields, expectedRev] = azUpdateWorkItem.mock.calls[0];
        expect(id).toBe(15461);
        expect(expectedRev).toBe(4);
        expect(fields.attachments).toEqual([{ url: 'https://fake.blob/new.png', name: 'new.png' }]);
        expect(fields.body).toContain('Texto novo');
        expect(fields.body).toContain('https://fake.blob/old.png');
        expect(fields.body).toContain('https://fake.blob/new.png');
        expect(result.baseline).toEqual({ rev: 5 });
    });
});

describe('"melhoria" tag for improvement findings', () => {
    const azConfig = { platform: 'azure', pat: 'x', org: 'https://dev.azure.com/org', project: 'Projeto' };
    const jiraConfig = { platform: 'jira', jiraUrl: 'https://foo.atlassian.net', jiraUser: 'u', jiraToken: 't', project: 'QA' };
    const mission = { explorar: 'Checkout', dataSessao: '2026-01-01', testador: 'QA' };

    beforeEach(() => { vi.clearAllMocks(); });

    it('tags an improvement on creation (Azure tag / Jira label), and nothing else', async () => {
        await syncFindingToPlatform({ config: azConfig, mission, platformContext: {}, bugSeq: 'B001', finding: { sev: 'improvement', text: 'Melhorar', evidence: [] } });
        expect(azCreateBug.mock.calls[0][9]).toEqual(['melhoria']);
        await syncFindingToPlatform({ config: azConfig, mission, platformContext: {}, bugSeq: 'B002', finding: { sev: 'alto', text: 'Bug', evidence: [] } });
        expect(azCreateBug.mock.calls[1][9]).toEqual([]);
        await syncFindingToPlatform({ config: jiraConfig, mission, platformContext: {}, bugSeq: 'B003', finding: { sev: 'improvement', text: 'Melhorar', evidence: [] } });
        expect(jiraCreateIssue.mock.calls[0][8]).toEqual(['melhoria']);
    });

    it('adds the tag on update while keeping the tags the team added', async () => {
        const finding = { syncedRef: 1, syncedSeq: 'B001', syncedSprint: '', sev: 'improvement', text: 'x', linkedItems: [], evidence: [] };
        await updateSyncedFinding({ config: azConfig, mission, finding, remoteTitle: '', expected: { rev: 3, tags: ['charter-exploratorio', 'ui'] } });
        expect(azUpdateWorkItem.mock.calls[0][4].tags).toEqual(['charter-exploratorio', 'ui', 'melhoria']);
    });

    it('removes the tag on update when the finding is no longer an improvement', async () => {
        const finding = { syncedRef: 1, syncedSeq: 'B001', syncedSprint: '', sev: 'medio', text: 'x', linkedItems: [], evidence: [] };
        await updateSyncedFinding({ config: azConfig, mission, finding, remoteTitle: '', expected: { rev: 3, tags: ['charter-exploratorio', 'Melhoria', 'ui'] } });
        expect(azUpdateWorkItem.mock.calls[0][4].tags).toEqual(['charter-exploratorio', 'ui']);
    });

    it('leaves the tags field untouched when nothing changes', async () => {
        const finding = { syncedRef: 1, syncedSeq: 'B001', syncedSprint: '', sev: 'alto', text: 'x', linkedItems: [], evidence: [] };
        await updateSyncedFinding({ config: azConfig, mission, finding, remoteTitle: '', expected: { rev: 3, tags: ['charter-exploratorio'] } });
        expect(azUpdateWorkItem.mock.calls[0][4].tags).toBeUndefined();
    });
});

describe('itemInSprint', () => {
    it('matches the standard [BUG][Sprint 15] title', () => {
        expect(itemInSprint({ title: '[BUG][Sprint 15][B001][Checkout] - x' }, 'Sprint 15')).toBe(true);
    });

    it('matches titles written by hand: other position, case or spacing', () => {
        expect(itemInSprint({ title: '[BUG][T12972][Sprint 15] - x' }, 'Sprint 15')).toBe(true);
        expect(itemInSprint({ title: '[BUG][sprint 15] - x' }, 'Sprint 15')).toBe(true);
        expect(itemInSprint({ title: '[BUG] - [Sprint15] x' }, 'Sprint 15')).toBe(true);
    });

    it('matches an item placed in the sprint iteration even without the tag in the title', () => {
        expect(itemInSprint({ title: '[BUG][B009] - x', iteration: 'Sprint 15' }, 'Sprint 15')).toBe(true);
    });

    it('does not match other sprints or partial numbers', () => {
        expect(itemInSprint({ title: '[BUG][Sprint 14] - x' }, 'Sprint 15')).toBe(false);
        expect(itemInSprint({ title: '[BUG][Sprint 150] - x' }, 'Sprint 15')).toBe(false);
        expect(itemInSprint({ title: '[BUG][B001] - x', iteration: null }, 'Sprint 15')).toBe(false);
    });
});
