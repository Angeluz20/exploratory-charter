import { describe, it, expect, vi, afterEach } from 'vitest';
import { jiraCreateIssue, jiraUpdateIssue, azCreateBug, azUpdateWorkItem, azGetTeamBugCounts } from './usePlatformApi';

const resp = (status, body) => ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    json: async () => body,
});

describe('jiraCreateIssue', () => {
    afterEach(() => { vi.unstubAllGlobals(); });

    it('retries without priority when the project rejects that field', async () => {
        const fetchMock = vi.fn()
            .mockResolvedValueOnce(resp(400, { errors: { priority: "Field 'priority' cannot be set." } }))
            .mockResolvedValueOnce(resp(201, { key: 'QA-7' }));
        vi.stubGlobal('fetch', fetchMock);

        const result = await jiraCreateIssue('https://foo.atlassian.net', 'u', 't', 'QA', 'Título', 'desc', 'Bug', 'High');

        expect(result.key).toBe('QA-7');
        expect(JSON.parse(fetchMock.mock.calls[0][1].body).fields.priority).toEqual({ name: 'High' });
        expect(JSON.parse(fetchMock.mock.calls[1][1].body).fields.priority).toBeUndefined();
    });

    it('does not retry on unrelated 400s', async () => {
        const fetchMock = vi.fn().mockResolvedValueOnce(resp(400, { errors: { summary: 'required' } }));
        vi.stubGlobal('fetch', fetchMock);

        await expect(jiraCreateIssue('https://foo.atlassian.net', 'u', 't', 'QA', '', 'desc', 'Bug', 'High')).rejects.toThrow('Jira Error 400');
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });
});

describe('azCreateBug', () => {
    afterEach(() => { vi.unstubAllGlobals(); });

    const fieldsOf = (fetchMock) => Object.fromEntries(
        JSON.parse(fetchMock.mock.calls[0][1].body)
            .filter(op => op.path.startsWith('/fields/'))
            .map(op => [op.path.replace('/fields/', ''), op.value]),
    );

    it('writes the body to both Description and Repro Steps for a Bug', async () => {
        const fetchMock = vi.fn().mockResolvedValue(resp(200, { id: 1 }));
        vi.stubGlobal('fetch', fetchMock);
        await azCreateBug('pat', 'https://dev.azure.com/org', 'P', 'T', '<p>corpo</p>', '2 - High', '', '', 'Bug');
        const fields = fieldsOf(fetchMock);
        expect(fields['System.Description']).toBe('<p>corpo</p>');
        expect(fields['Microsoft.VSTS.TCM.ReproSteps']).toBe('<p>corpo</p>');
    });

    it('uses Description only for non-Bug types, which have no Repro Steps on their form', async () => {
        const fetchMock = vi.fn().mockResolvedValue(resp(200, { id: 1 }));
        vi.stubGlobal('fetch', fetchMock);
        await azCreateBug('pat', 'https://dev.azure.com/org', 'P', 'T', '<p>corpo</p>', '2 - High', '', '', 'Task');
        const fields = fieldsOf(fetchMock);
        expect(fields['System.Description']).toBe('<p>corpo</p>');
        expect(fields['Microsoft.VSTS.TCM.ReproSteps']).toBeUndefined();
    });
});

describe('azUpdateWorkItem', () => {
    afterEach(() => { vi.unstubAllGlobals(); });

    it('guards the PATCH with a test op on /rev and writes body to both text fields of a Bug', async () => {
        const fetchMock = vi.fn().mockResolvedValue(resp(200, { id: 1, rev: 5 }));
        vi.stubGlobal('fetch', fetchMock);
        await azUpdateWorkItem('pat', 'https://dev.azure.com/org', 'P', 1, { title: 'T', body: '<p>b</p>', issueType: 'Bug' }, 4);
        const ops = JSON.parse(fetchMock.mock.calls[0][1].body);
        expect(ops[0]).toEqual({ op: 'test', path: '/rev', value: 4 });
        expect(ops.map(o => o.path)).toEqual(expect.arrayContaining([
            '/fields/System.Title', '/fields/System.Description', '/fields/Microsoft.VSTS.TCM.ReproSteps',
        ]));
        expect(fetchMock.mock.calls[0][1].method).toBe('PATCH');
    });

    it('turns a failed revision test into REMOTE_CHANGED', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resp(400, { message: 'TF401289: The work item revision does not match' })));
        await expect(azUpdateWorkItem('pat', 'https://dev.azure.com/org', 'P', 1, { title: 'T' }, 4)).rejects.toThrow('REMOTE_CHANGED');
    });
});

describe('azGetTeamBugCounts avatars', () => {
    afterEach(() => { vi.unstubAllGlobals(); });

    it('fetches one avatar per QA (not per bug) and returns them by name', async () => {
        const wi = (id, name, descriptor) => ({ id, fields: { 'System.Title': `[BUG] ${id}`, 'System.CreatedBy': { displayName: name, descriptor } } });
        const fetchMock = vi.fn(async (url) => {
            if (url.includes('/wiql')) return resp(200, { workItems: [{ id: 1 }, { id: 2 }, { id: 3 }] });
            if (url.includes('/_apis/wit/workitems?ids=')) return resp(200, { value: [wi(1, 'Ana', 'aad.ana'), wi(2, 'Ana', 'aad.ana'), wi(3, 'Bruno', 'aad.bruno')] });
            if (url.includes('/avatars')) return url.includes('aad.ana') ? resp(200, { value: 'QUFB' }) : resp(404, {});
            return resp(404, {});
        });
        vi.stubGlobal('fetch', fetchMock);

        const result = await azGetTeamBugCounts('pat', 'https://dev.azure.com/org', 'P', '', '');

        expect(result.avatars).toEqual({ Ana: 'data:image/png;base64,QUFB' });
        const avatarCalls = fetchMock.mock.calls.filter(([u]) => u.includes('/avatars'));
        expect(avatarCalls).toHaveLength(2);
        expect(avatarCalls[0][0]).toContain('https://vssps.dev.azure.com/org/_apis/graph/subjects/aad.ana/avatars');
    });
});

describe('improvement tag in the API layer', () => {
    afterEach(() => { vi.unstubAllGlobals(); });

    it('writes charter-exploratorio plus extra tags as one Azure tags string', async () => {
        const fetchMock = vi.fn().mockResolvedValue(resp(200, { id: 1 }));
        vi.stubGlobal('fetch', fetchMock);
        await azCreateBug('pat', 'https://dev.azure.com/org', 'P', 'T', '<p>b</p>', '4 - Low', '', '', 'Bug', ['melhoria']);
        const tags = JSON.parse(fetchMock.mock.calls[0][1].body).find(o => o.path === '/fields/System.Tags').value;
        expect(tags).toBe('charter-exploratorio; melhoria');
    });

    it('reports melhoria-tagged work items as Improvement in the team counts', async () => {
        const wi = (id, tags) => ({ id, fields: { 'System.Title': `[BUG] ${id}`, 'System.CreatedBy': { displayName: 'Ana' }, 'System.WorkItemType': 'Bug', 'System.Tags': tags } });
        vi.stubGlobal('fetch', vi.fn(async (url) => {
            if (url.includes('/wiql')) return resp(200, { workItems: [{ id: 1 }, { id: 2 }] });
            if (url.includes('workitems?ids=')) return resp(200, { value: [wi(1, 'charter-exploratorio'), wi(2, 'charter-exploratorio; Melhoria')] });
            return resp(404, {});
        }));
        const { items } = await azGetTeamBugCounts('pat', 'https://dev.azure.com/org', 'P', '', '');
        expect(items.map(i => i.issueType)).toEqual(['Bug', 'Improvement']);
    });

    it('adds/removes only the melhoria label on a Jira update', async () => {
        const fetchMock = vi.fn().mockResolvedValue(resp(204, ''));
        vi.stubGlobal('fetch', fetchMock);
        await jiraUpdateIssue('https://foo.atlassian.net', 'u', 't', 'QA-1', { title: 'T', improvement: false });
        expect(JSON.parse(fetchMock.mock.calls[0][1].body).update).toEqual({ labels: [{ remove: 'melhoria' }] });
    });
});
