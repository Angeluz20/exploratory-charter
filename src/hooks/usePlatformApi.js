function normAzUrl(url) {
    return url.replace(/\/$/, '');
}

const CHARTER_TAG = 'charter-exploratorio';

export const IMPROVEMENT_TAG = 'melhoria';

export const splitAzTags = str => String(str || '').split(';').map(s => s.trim()).filter(Boolean);
const hasImprovementTag = tags => tags.some(tag => tag.toLowerCase() === IMPROVEMENT_TAG);

export async function azCreateBug(pat, org, project, title, reproSteps, severity, assignedTo, parentIdsStr, issueType = 'Bug', extraTags = []) {
    const orgUrl = normAzUrl(org);
    const patch = [
        { op: 'add', path: '/fields/System.Title', value: title },
        { op: 'add', path: '/fields/System.Description', value: reproSteps },
        { op: 'add', path: '/fields/System.Tags', value: [CHARTER_TAG, ...extraTags].join('; ') },
    ];
    if (issueType === 'Bug') {
        patch.push({ op: 'add', path: '/fields/Microsoft.VSTS.TCM.ReproSteps', value: reproSteps });
    }
    if (issueType === 'Bug') {
        patch.push({ op: 'add', path: '/fields/Microsoft.VSTS.Common.Severity', value: severity });
    }

    if (assignedTo) {
        patch.push({ op: 'add', path: '/fields/System.AssignedTo', value: assignedTo });
    }

    if (parentIdsStr) {
        const ids = parentIdsStr.split(',').map(i => i.trim()).filter(Boolean);
        ids.forEach(id => {
            patch.push({
                op: 'add',
                path: '/relations/-',
                value: {
                    rel: 'System.LinkTypes.Related',
                    url: `${orgUrl}/_apis/wit/workItems/${id}`,
                    attributes: { comment: 'Reportado durante Sessão Exploratória' }
                }
            });
        });
    }

    const url = `${orgUrl}/${encodeURIComponent(project)}/_apis/wit/workitems/$${encodeURIComponent(issueType)}?api-version=7.1`;
    const res = await fetch(url, {
        method: 'POST',
        headers: {
            'Authorization': 'Basic ' + btoa(':' + pat),
            'Content-Type': 'application/json-patch+json',
        },
        body: JSON.stringify(patch)
    });

    if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Azure Error ${res.status}: ${txt}`);
    }
    return res.json();
}

export async function azGetTeamMembers(pat, org, project) {
    const orgUrl = normAzUrl(org);
    const slug = orgUrl.replace('https://dev.azure.com/', '').replace(/\/$/, '');
    const auth = { 'Authorization': 'Basic ' + btoa(':' + pat) };
    const devMap = new Map();

    const fetchJson = async (url, options = {}) => {
        try {
            const res = await fetch(url, { ...options, headers: { ...auth, 'Content-Type': 'application/json', ...options.headers } });
            console.log(`[azGetTeamMembers] ${options.method || 'GET'} ${url} → ${res.status}`);
            if (!res.ok) return null;
            const ct = res.headers.get('content-type') || '';
            if (!ct.includes('application/json')) return null;
            return await res.json();
        } catch (err) {
            console.warn(`[azGetTeamMembers] fetch error for ${url}:`, err.message);
            return null;
        }
    };

    const extractDev = (id) => {
        if (!id || id.isContainer) return null;
        const name = id.displayName || '';
        if (!name || name.startsWith('[')) return null;
        const value = id.mailAddress || id.mail || id.principalName || id.signInAddress || id.uniqueName || id.directoryAlias || '';
        if (!value || value.startsWith('[') || value.startsWith('aad.')) return null;
        return { email: value, name };
    };

    try {
        const graphMap = new Map();
        let token = null;
        do {
            const url = `https://vssps.dev.azure.com/${slug}/_apis/graph/users?subjectTypes=aad&api-version=7.1-preview.1`
                + (token ? `&continuationToken=${encodeURIComponent(token)}` : '');
            const res = await fetch(url, { headers: auth });
            console.log(`[azGetTeamMembers] Graph API → ${res.status}`);
            if (!res.ok) break;
            const data = await res.json();
            (data.value || []).forEach(u => {
                const email = u.mailAddress || u.principalName;
                if (email && u.displayName && !u.displayName.startsWith('[')) {
                    graphMap.set(email, { name: u.displayName, descriptor: u.subjectDescriptor });
                }
            });
            token = res.headers.get('X-MS-ContinuationToken');
        } while (token);

        if (graphMap.size > 0) {
            console.log(`[azGetTeamMembers] Graph API retornou ${graphMap.size} usuários`);
            const entries = Array.from(graphMap.entries());
            const avatars = await Promise.all(
                entries.map(([, { descriptor }]) => descriptor ? fetchAzureAvatarDataUrl(auth, slug, descriptor) : null)
            );
            return entries.map(([email, { name }], i) => ({
                identity: { displayName: name, uniqueName: email, id: email, avatarUrl: avatars[i] },
            })).sort((a, b) => a.identity.displayName.localeCompare(b.identity.displayName));
        }
    } catch (e) {
        console.warn('[azGetTeamMembers] Graph API erro:', e.message);
    }

    const teamsData = await fetchJson(`${orgUrl}/_apis/projects/${encodeURIComponent(project)}/teams?$top=100&api-version=7.1`);
    if (teamsData?.value?.length) {
        console.log(`[azGetTeamMembers] ${teamsData.value.length} time(s) encontrado(s)`);
        for (const team of teamsData.value) {
            const membersData = await fetchJson(
                `${orgUrl}/_apis/projects/${encodeURIComponent(project)}/teams/${team.id}/members?api-version=7.1`
            );
            if (membersData?.value) {
                membersData.value.forEach(m => {
                    const parsed = extractDev(m.identity || m.user || m);
                    if (parsed) devMap.set(parsed.email, parsed.name);
                });
            }
        }
        console.log(`[azGetTeamMembers] Teams API: ${devMap.size} membros após todos os times`);
    } else {
        console.warn('[azGetTeamMembers] Teams API não retornou times');
    }

    if (devMap.size > 0) {
        return Array.from(devMap.entries())
            .map(([email, name]) => ({ identity: { displayName: name, uniqueName: email, id: email } }))
            .sort((a, b) => a.identity.displayName.localeCompare(b.identity.displayName));
    }

    console.log('[azGetTeamMembers] Tentando IdentityPicker...');
    for (const q of ['a', 'e', 'i', 'o', 'u']) {
        const data = await fetchJson(`${orgUrl}/_apis/IdentityPicker/Identities?api-version=7.1-preview.1`, {
            method: 'POST',
            body: JSON.stringify({
                query: q, identityTypes: ['user'], operationScopes: ['ims'],
                options: { MaxResults: 100, MinResults: 0 },
            }),
        });
        if (data?.results?.[0]?.identities) {
            data.results[0].identities.forEach(i => {
                const parsed = extractDev(i);
                if (parsed) devMap.set(parsed.email, parsed.name);
            });
        }
    }

    console.log(`[azGetTeamMembers] IdentityPicker: ${devMap.size} membros`);

    if (devMap.size === 0) {
        const identData = await fetchJson(
            `https://vssps.dev.azure.com/${slug}/_apis/identities?searchFilter=General&filterValue=&queryMembership=None&api-version=7.1`
        );
        if (identData?.value) {
            identData.value.forEach(i => {
                const parsed = extractDev(i);
                if (parsed) devMap.set(parsed.email, parsed.name);
            });
            console.log(`[azGetTeamMembers] vssps identities: ${devMap.size} membros`);
        }
    }

    return Array.from(devMap.entries())
        .map(([email, name]) => ({ identity: { displayName: name, uniqueName: email, id: email } }))
        .sort((a, b) => a.identity.displayName.localeCompare(b.identity.displayName));
}

export async function azGetCurrentSprint(pat, org, project, teamHint) {
    const orgUrl = normAzUrl(org);
    const auth = { 'Authorization': 'Basic ' + btoa(':' + pat) };

    const tryTeam = async (team) => {
        if (!team) return null;
        try {
            const url = `${orgUrl}/${encodeURIComponent(project)}/${encodeURIComponent(team)}/_apis/work/teamsettings/iterations?$timeframe=current&api-version=7.1`;
            const res = await fetch(url, { headers: auth });
            if (!res.ok) return null;
            const data = await res.json();
            const name = data.value?.[0]?.name;
            return name ? { name, team } : null;
        } catch {
            return null;
        }
    };

    let result = await tryTeam(teamHint);
    if (result) return result;

    try {
        const res = await fetch(`${orgUrl}/_apis/projects/${encodeURIComponent(project)}?api-version=7.1`, { headers: auth });
        if (res.ok) {
            const proj = await res.json();
            result = await tryTeam(proj.defaultTeam?.name);
            if (result) return result;
        }
    } catch {  }

    try {
        const res = await fetch(`${orgUrl}/_apis/projects/${encodeURIComponent(project)}/teams?$top=100&api-version=7.1`, { headers: auth });
        if (res.ok) {
            const data = await res.json();
            for (const team of data.value || []) {
                result = await tryTeam(team.name);
                if (result) return result;
            }
        }
    } catch {  }

    throw new Error('NO_ACTIVE_ITERATION');
}

async function fetchAzureAvatarDataUrl(auth, slug, descriptor) {
    try {
        const url = `https://vssps.dev.azure.com/${slug}/_apis/graph/subjects/${descriptor}/avatars?size=small&api-version=7.1`;
        const res = await fetch(url, { headers: auth });
        if (!res.ok) return null;
        const data = await res.json();
        if (!data?.value) return null;
        return `data:image/png;base64,${data.value}`;
    } catch {
        return null;
    }
}

export async function azWhoAmI(pat, org) {
    try {
        const orgUrl = normAzUrl(org);
        const slug = orgUrl.replace('https://dev.azure.com/', '').replace(/\/$/, '');
        const auth = { 'Authorization': 'Basic ' + btoa(':' + pat) };

        let user = null;
        for (const url of [
            `${orgUrl}/_apis/connectionData`,
            `https://vssps.dev.azure.com/${slug}/_apis/connectionData`,
        ]) {
            try {
                const res = await fetch(url, { headers: auth });
                if (!res.ok) continue;
                const data = await res.json();
                user = data.authenticatedUser || data.authorizedUser;
                if (user) break;
            } catch {
            }
        }
        if (!user) return null;

        const displayName = user.providerDisplayName || user.customDisplayName || user.displayName || user.principalName || '';
        const id = user.id || '';
        const descriptor = user.subjectDescriptor || null;

        const avatarUrl = descriptor
            ? await fetchAzureAvatarDataUrl(auth, slug, descriptor)
            : null;

        return displayName ? { displayName, id, avatarUrl } : null;
    } catch {
        return null;
    }
}

export async function azGetRecentWorkItems(pat, org, project, userEmail) {
    const orgUrl = normAzUrl(org);
    const wiqlUrl = `${orgUrl}/${encodeURIComponent(project)}/_apis/wit/wiql?api-version=7.1`;
    const safeEmail = userEmail.replace(/'/g, "''");
    const query = {
        query: `SELECT [System.Id], [System.Title], [System.WorkItemType], [System.State]
                FROM WorkItems
                WHERE [System.AssignedTo] = '${safeEmail}'
                AND [System.State] <> 'Closed'
                AND [System.State] <> 'Removed'
                ORDER BY [System.ChangedDate] DESC`
    };

    const res = await fetch(wiqlUrl, {
        method: 'POST',
        headers: {
            'Authorization': 'Basic ' + btoa(':' + pat),
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(query)
    });

    if (!res.ok) throw new Error(`Wiql Error ${res.status}`);
    const data = await res.json();
    const ids = (data.workItems || []).slice(0, 10).map(i => i.id);
    if (!ids.length) return [];

    const detailsUrl = `${orgUrl}/_apis/wit/workitems?ids=${ids.join(',')}&api-version=7.1`;
    const dRes = await fetch(detailsUrl, {
        headers: { 'Authorization': 'Basic ' + btoa(':' + pat) }
    });
    const dData = await dRes.json();
    return dData.value || [];
}

export async function azGetTeamBugCounts(pat, org, project, sprint, areaPath) {
    const orgUrl = normAzUrl(org);
    const wiqlUrl = `${orgUrl}/${encodeURIComponent(project)}/_apis/wit/wiql?api-version=7.1`;
    const esc = s => s.replace(/'/g, "''");
    const sprintClause = sprint ? ` AND [System.Title] CONTAINS '[${esc(sprint)}]'` : '';
    const areaClause = areaPath ? ` AND [System.AreaPath] UNDER '${esc(project)}\\${esc(areaPath)}'` : '';
    const query = {
        query: `SELECT [System.Id] FROM WorkItems
                WHERE [System.TeamProject] = '${esc(project)}'
                AND ([System.Title] CONTAINS '[BUG]' OR [System.Tags] CONTAINS '${CHARTER_TAG}')${sprintClause}${areaClause}`
    };

    const res = await fetch(wiqlUrl, {
        method: 'POST',
        headers: {
            'Authorization': 'Basic ' + btoa(':' + pat),
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(query)
    });
    if (!res.ok) throw new Error(`Wiql Error ${res.status}`);
    const data = await res.json();
    const ids = (data.workItems || []).map(i => i.id);
    if (!ids.length) return { perQa: [], total: 0 };

    const counts = new Map();
    const items = [];
    const descriptors = new Map();
    for (let i = 0; i < ids.length; i += 200) {
        const chunk = ids.slice(i, i + 200);
        const detailsUrl = `${orgUrl}/_apis/wit/workitems?ids=${chunk.join(',')}&fields=System.Id,System.Title,System.CreatedBy,System.WorkItemType,System.State,System.Tags,System.IterationPath,Microsoft.VSTS.Common.Severity&api-version=7.1`;
        const dRes = await fetch(detailsUrl, { headers: { 'Authorization': 'Basic ' + btoa(':' + pat) } });
        if (!dRes.ok) throw new Error(`Azure Error ${dRes.status}`);
        const dData = await dRes.json();
        (dData.value || []).forEach(wi => {
            const createdBy = wi.fields?.['System.CreatedBy'];
            const name = createdBy?.displayName || '—';
            counts.set(name, (counts.get(name) || 0) + 1);
            if (createdBy?.descriptor && !descriptors.has(name)) descriptors.set(name, createdBy.descriptor);
            items.push({
                ref: wi.id,
                name,
                title: wi.fields?.['System.Title'] || '',
                severity: wi.fields?.['Microsoft.VSTS.Common.Severity'] || null,
                issueType: hasImprovementTag(splitAzTags(wi.fields?.['System.Tags']))
                    ? 'Improvement'
                    : (wi.fields?.['System.WorkItemType'] || null),
                status: wi.fields?.['System.State'] || null,
                iteration: (wi.fields?.['System.IterationPath'] || '').includes('\\')
                    ? wi.fields['System.IterationPath'].split('\\').pop()
                    : null,
            });
        });
    }

    const perQa = Array.from(counts.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count);

    const auth = { 'Authorization': 'Basic ' + btoa(':' + pat) };
    const slug = orgUrl.replace('https://dev.azure.com/', '').replace(/\/$/, '');
    const avatarEntries = await Promise.all(
        [...descriptors].map(async ([name, descriptor]) => [name, await fetchAzureAvatarDataUrl(auth, slug, descriptor)]),
    );
    const avatars = Object.fromEntries(avatarEntries.filter(([, url]) => url));
    return { perQa, total: ids.length, items, avatars };
}

export async function azUploadAttachment(pat, org, project, fileName, content, contentType = 'application/octet-stream') {
    const orgUrl = normAzUrl(org);
    const url = `${orgUrl}/${encodeURIComponent(project)}/_apis/wit/attachments?fileName=${encodeURIComponent(fileName)}&api-version=7.1`;
    const res = await fetch(url, {
        method: 'POST',
        headers: {
            'Authorization': 'Basic ' + btoa(':' + pat),
            'Content-Type': contentType,
        },
        body: content,
    });
    if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Attachment upload error ${res.status}: ${txt}`);
    }
    return res.json();
}

export async function azGetWorkItem(pat, org, project, id) {
    const orgUrl = normAzUrl(org);
    const url = `${orgUrl}/${encodeURIComponent(project)}/_apis/wit/workitems/${id}?fields=System.Title,System.Tags,System.ChangedBy,System.ChangedDate&api-version=7.1`;
    const res = await fetch(url, { headers: { 'Authorization': 'Basic ' + btoa(':' + pat) } });
    if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Azure Error ${res.status}: ${txt}`);
    }
    const data = await res.json();
    return {
        rev: data.rev,
        title: data.fields?.['System.Title'] || '',
        tags: splitAzTags(data.fields?.['System.Tags']),
        changedBy: data.fields?.['System.ChangedBy']?.displayName || null,
        changedDate: data.fields?.['System.ChangedDate'] || null,
    };
}

export async function azUpdateWorkItem(pat, org, project, id, { title, body, issueType = 'Bug', severity, assignedTo, tags, attachments = [] }, expectedRev) {
    const orgUrl = normAzUrl(org);
    const patch = [];
    if (expectedRev != null) patch.push({ op: 'test', path: '/rev', value: expectedRev });
    if (title) patch.push({ op: 'add', path: '/fields/System.Title', value: title });
    if (body != null) {
        patch.push({ op: 'add', path: '/fields/System.Description', value: body });
        if (issueType === 'Bug') patch.push({ op: 'add', path: '/fields/Microsoft.VSTS.TCM.ReproSteps', value: body });
    }
    if (severity && issueType === 'Bug') patch.push({ op: 'add', path: '/fields/Microsoft.VSTS.Common.Severity', value: severity });
    if (assignedTo) patch.push({ op: 'add', path: '/fields/System.AssignedTo', value: assignedTo });
    if (tags) patch.push({ op: 'add', path: '/fields/System.Tags', value: tags.join('; ') });
    attachments.forEach(a => patch.push({
        op: 'add', path: '/relations/-',
        value: { rel: 'AttachedFile', url: a.url, attributes: { name: a.name } },
    }));

    const res = await fetch(`${orgUrl}/${encodeURIComponent(project)}/_apis/wit/workitems/${id}?api-version=7.1`, {
        method: 'PATCH',
        headers: {
            'Authorization': 'Basic ' + btoa(':' + pat),
            'Content-Type': 'application/json-patch+json',
        },
        body: JSON.stringify(patch),
    });
    if (!res.ok) {
        const txt = await res.text();
        if (expectedRev != null && (res.status === 412 || (res.status === 400 && /TF401289|\brev(ision)?\b/i.test(txt)))) {
            throw new Error('REMOTE_CHANGED');
        }
        throw new Error(`Azure Error ${res.status}: ${txt}`);
    }
    return res.json();
}

export async function azLinkAttachments(pat, org, project, workItemId, attachments) {
    const orgUrl = normAzUrl(org);
    const patch = attachments.map(a => ({
        op: 'add',
        path: '/relations/-',
        value: { rel: 'AttachedFile', url: a.url, attributes: { name: a.name } }
    }));
    const res = await fetch(`${orgUrl}/${encodeURIComponent(project)}/_apis/wit/workitems/${workItemId}?api-version=7.1`, {
        method: 'PATCH',
        headers: {
            'Authorization': 'Basic ' + btoa(':' + pat),
            'Content-Type': 'application/json-patch+json',
        },
        body: JSON.stringify(patch),
    });
    if (!res.ok) throw new Error(`Link attachment error ${res.status}`);
    return res.json();
}

export async function azGetWorkItemStatus(pat, org, project, id) {
    const orgUrl = normAzUrl(org);
    const url = `${orgUrl}/${encodeURIComponent(project)}/_apis/wit/workitems/${id}?fields=System.State&api-version=7.1`;
    const res = await fetch(url, { headers: { 'Authorization': 'Basic ' + btoa(':' + pat) } });
    if (!res.ok) throw new Error(`Azure Error ${res.status}`);
    const data = await res.json();
    return { state: data.fields?.['System.State'] || null };
}

export async function jiraCreateIssue(url, user, token, project, title, description, issueType = 'Bug', priority = null, extraLabels = []) {
    const apiurl = `/api/jira/rest/api/3/issue`;
    const doc = typeof description === 'string'
        ? { type: 'doc', version: 1, content: [{ type: 'paragraph', content: description ? [{ type: 'text', text: description }] : [] }] }
        : description;
    const buildBody = withPriority => ({
        fields: {
            project: { key: project },
            summary: title,
            description: doc,
            issuetype: { name: issueType },
            labels: [CHARTER_TAG, ...extraLabels],
            ...(withPriority && priority ? { priority: { name: priority } } : {}),
        }
    });
    const post = withPriority => fetch(apiurl, {
        method: 'POST',
        headers: {
            'Authorization': 'Basic ' + btoa(`${user}:${token}`),
            'Content-Type': 'application/json',
            'X-Jira-Target-Base': url.replace(/\/$/, ''),
        },
        body: JSON.stringify(buildBody(withPriority)),
    });

    let res = await post(true);
    if (!res.ok) {
        let txt = await res.text();
        if (res.status === 400 && priority && /priority/i.test(txt)) {
            res = await post(false);
            if (res.ok) return res.json();
            txt = await res.text();
        }
        throw new Error(`Jira Error ${res.status}: ${txt}`);
    }
    return res.json();
}

export async function jiraUploadAttachment(url, user, token, key, fileName, blob) {
    const form = new FormData();
    form.append('file', blob, fileName);
    const res = await fetch(`/api/jira/rest/api/3/issue/${encodeURIComponent(key)}/attachments`, {
        method: 'POST',
        headers: {
            'Authorization': 'Basic ' + btoa(`${user}:${token}`),
            'X-Atlassian-Token': 'no-check',
            'X-Jira-Target-Base': url.replace(/\/$/, ''),
        },
        body: form,
    });
    if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Jira Error ${res.status}: ${txt}`);
    }
    return res.json();
}

export async function jiraGetIssue(url, user, token, key) {
    const apiurl = `/api/jira/rest/api/3/issue/${encodeURIComponent(key)}?fields=summary,updated`;
    const res = await fetch(apiurl, {
        headers: {
            'Authorization': 'Basic ' + btoa(`${user}:${token}`),
            'Accept': 'application/json',
            'X-Jira-Target-Base': url.replace(/\/$/, ''),
        },
    });
    if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Jira Error ${res.status}: ${txt}`);
    }
    const data = await res.json();
    return { updated: data.fields?.updated || null, title: data.fields?.summary || '' };
}

export async function jiraUpdateIssue(url, user, token, key, { title, description, priority, improvement }) {
    const apiurl = `/api/jira/rest/api/3/issue/${encodeURIComponent(key)}`;
    const put = withPriority => fetch(apiurl, {
        method: 'PUT',
        headers: {
            'Authorization': 'Basic ' + btoa(`${user}:${token}`),
            'Content-Type': 'application/json',
            'X-Jira-Target-Base': url.replace(/\/$/, ''),
        },
        body: JSON.stringify({
            fields: {
                ...(title ? { summary: title } : {}),
                ...(description ? { description } : {}),
                ...(withPriority && priority ? { priority: { name: priority } } : {}),
            },
            ...(improvement === undefined ? {} : {
                update: { labels: [improvement ? { add: IMPROVEMENT_TAG } : { remove: IMPROVEMENT_TAG }] },
            }),
        }),
    });

    let res = await put(true);
    if (!res.ok) {
        let txt = await res.text();
        if (res.status === 400 && priority && /priority/i.test(txt)) {
            res = await put(false);
            if (res.ok) return;
            txt = await res.text();
        }
        throw new Error(`Jira Error ${res.status}: ${txt}`);
    }
}

export async function jiraGetIssueStatus(url, user, token, key) {
    const apiurl = `/api/jira/rest/api/3/issue/${encodeURIComponent(key)}?fields=status`;
    const res = await fetch(apiurl, {
        headers: {
            'Authorization': 'Basic ' + btoa(`${user}:${token}`),
            'X-Jira-Target-Base': url.replace(/\/$/, ''),
        },
    });
    if (!res.ok) throw new Error(`Jira Error ${res.status}`);
    const data = await res.json();
    return { state: data.fields?.status?.name || null };
}

export async function azListProjects(pat, org) {
    const orgUrl = normAzUrl(org);
    const res = await fetch(`${orgUrl}/_apis/projects?$top=200&api-version=7.1`, {
        headers: { 'Authorization': 'Basic ' + btoa(':' + pat) }
    });
    if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Azure Error ${res.status}: ${txt}`);
    }
    const data = await res.json();
    return (data.value || [])
        .map(p => ({ id: p.id, name: p.name }))
        .sort((a, b) => a.name.localeCompare(b.name));
}

export async function jiraListProjects(url, user, token) {
    const apiurl = `/api/jira/rest/api/3/project/search?maxResults=200`;
    const res = await fetch(apiurl, {
        headers: {
            'Authorization': 'Basic ' + btoa(`${user}:${token}`),
            'Accept': 'application/json',
            'X-Jira-Target-Base': url.replace(/\/$/, ''),
        }
    });
    if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Jira Error ${res.status}: ${txt}`);
    }
    const data = await res.json();
    return (data.values || [])
        .map(p => ({ id: p.id, key: p.key, name: p.name }))
        .sort((a, b) => a.name.localeCompare(b.name));
}

export async function jiraGetTeamBugCounts(url, user, token, project, sprint) {
    const sprintClause = sprint ? ` AND summary ~ "${sprint.replace(/"/g, '')}"` : '';
    const jql = `project = "${String(project).replace(/["\\]/g, '\\$&')}" AND (summary ~ "BUG" OR labels = ${CHARTER_TAG})${sprintClause}`;
    const auth = { 'Authorization': 'Basic ' + btoa(`${user}:${token}`), 'Accept': 'application/json', 'X-Jira-Target-Base': url.replace(/\/$/, '') };

    const counts = new Map();
    const items = [];
    const avatars = {};
    let nextPageToken = null;
    do {
        const params = new URLSearchParams({
            jql,
            fields: 'summary,reporter,priority,issuetype,status,labels',
            maxResults: '100',
        });
        if (nextPageToken) params.set('nextPageToken', nextPageToken);
        const res = await fetch(`/api/jira/rest/api/3/search/jql?${params}`, { headers: auth });
        if (!res.ok) {
            const txt = await res.text();
            throw new Error(`Jira Error ${res.status}: ${txt}`);
        }
        const data = await res.json();
        const issues = data.issues || [];
        issues.forEach(issue => {
            const reporter = issue.fields?.reporter;
            const name = reporter?.displayName || '—';
            counts.set(name, (counts.get(name) || 0) + 1);
            const avatar = reporter?.avatarUrls?.['48x48'];
            if (avatar && !avatars[name]) avatars[name] = avatar;
            items.push({
                ref: issue.key,
                name,
                title: issue.fields?.summary || '',
                severity: issue.fields?.priority?.name || null,
                issueType: hasImprovementTag(issue.fields?.labels || [])
                    ? 'Improvement'
                    : (issue.fields?.issuetype?.name || null),
                status: issue.fields?.status?.name || null,
            });
        });
        nextPageToken = !data.isLast && issues.length ? data.nextPageToken : null;
    } while (nextPageToken);
    const total = items.length;

    const perQa = Array.from(counts.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count);
    return { perQa, total, items, avatars };
}

export function escHtml(s) {
    if (!s) return '';
    return s.replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}
