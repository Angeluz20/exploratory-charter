const DEMO_ORG = 'https://dev.azure.com/demo-org';
const ME = { displayName: 'Ana Souza', uniqueName: 'ana.souza@example.com', descriptor: 'aad.ana' };

const QAS = [
    ME,
    { displayName: 'Bruno Lima', uniqueName: 'bruno.lima@example.com', descriptor: 'aad.bruno' },
    { displayName: 'Carla Mendes', uniqueName: 'carla.mendes@example.com', descriptor: 'aad.carla' },
    { displayName: 'Diego Rocha', uniqueName: 'diego.rocha@example.com', descriptor: 'aad.diego' },
];

const SEED = [
    ['Sprint 12', 'Checkout', 'Cupom expirado ainda aplica desconto', '2 - High', 'Active', 0],
    ['Sprint 12', 'Checkout', 'Total não atualiza ao remover item', '3 - Medium', 'Resolved', 1],
    ['Sprint 12', 'Login', 'Sessão não expira após logout em outra aba', '1 - Critical', 'Active', 2],
    ['Sprint 12', 'Busca', 'Filtro por preço ignora centavos', '3 - Medium', 'Closed', 3],
    ['Sprint 12', 'Cadastro', 'CPF inválido aceito no formulário', '2 - High', 'Resolved', 1],
    ['Sprint 12', 'Perfil', 'Foto some após recarregar a página', '4 - Low', 'Active', 0],
    ['Sprint 11', 'Pagamento', 'Pix gera QR Code duplicado', '1 - Critical', 'Closed', 2],
    ['Sprint 11', 'Carrinho', 'Quantidade aceita valor negativo', '2 - High', 'Closed', 3],
    ['Sprint 11', 'Notificações', 'E-mail de confirmação chega em branco', '3 - Medium', 'Closed', 0],
    ['Sprint 11', 'Relatórios', 'Exportação CSV corta acentos', '4 - Low', 'Resolved', 1],
    ['Sprint 10', 'Checkout', 'Frete não recalcula ao trocar o CEP', '2 - High', 'Closed', 2],
    ['Sprint 10', 'Login', 'Mensagem de erro revela se o e-mail existe', '2 - High', 'Closed', 3],
].map(([sprint, area, title, severity, state, qa], i) => ({
    id: 1001 + i,
    rev: 1,
    fields: {
        'System.Id': 1001 + i,
        'System.Title': `[BUG][${sprint}][${String(i + 1).padStart(2, '0')}][${area}] - ${title}`,
        'System.WorkItemType': 'Bug',
        'System.State': state,
        'System.Tags': 'charter-exploratorio',
        'System.IterationPath': `Projeto Demo\\${sprint}`,
        'System.CreatedBy': QAS[qa],
        'Microsoft.VSTS.Common.Severity': severity,
    },
}));

const json = (body, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
});

export function installDemoFetch() {
    if (window.__demoFetchInstalled) return;
    window.__demoFetchInstalled = true;
    const realFetch = window.fetch.bind(window);
    const store = new Map(SEED.map(w => [w.id, structuredClone(w)]));
    let nextId = 2001;

    const workItem = (w, fields) => {
        if (!fields) return w;
        const wanted = new Set(fields.split(','));
        return { ...w, fields: Object.fromEntries(Object.entries(w.fields).filter(([k]) => wanted.has(k))) };
    };

    window.fetch = async (input, init = {}) => {
        const url = typeof input === 'string' ? input : input.url;
        if (!/dev\.azure\.com/.test(url)) return realFetch(input, init);

        await new Promise(r => setTimeout(r, 250));
        const method = (init.method || 'GET').toUpperCase();
        const u = new URL(url);
        const path = decodeURIComponent(u.pathname);

        if (/connectionData/.test(path)) {
            return json({ authenticatedUser: { id: 'demo-user', providerDisplayName: ME.displayName, subjectDescriptor: null } });
        }
        if (/\/_apis\/graph\/users/.test(path)) {
            return json({ value: QAS.map(q => ({ displayName: q.displayName, mailAddress: q.uniqueName, principalName: q.uniqueName, subjectKind: 'user' })) });
        }
        if (/\/_apis\/identities/.test(path)) {
            return json({ value: QAS.map(q => ({ providerDisplayName: q.displayName, displayName: q.displayName, mail: q.uniqueName })) });
        }
        if (/\/avatars/.test(path)) return new Response('', { status: 404 });
        if (/\/_apis\/projects$/.test(path)) {
            return json({ count: 1, value: [{ id: 'demo-project', name: 'Projeto Demo' }] });
        }
        if (/\/_apis\/projects\/[^/]+\/teams$/.test(path)) {
            return json({ value: [{ name: 'Time Demo' }] });
        }
        if (/\/_apis\/projects\/[^/]+$/.test(path)) {
            return json({ id: 'demo-project', name: 'Projeto Demo', defaultTeam: { name: 'Time Demo' } });
        }
        if (/teamsettings\/iterations/.test(path)) {
            return json({ value: [{ name: 'Sprint 12', path: 'Projeto Demo\\Sprint 12' }] });
        }
        if (/\/_apis\/wit\/wiql/.test(path)) {
            return json({ workItems: [...store.keys()].reverse().map(id => ({ id })) });
        }
        if (/\/_apis\/wit\/attachments/.test(path)) {
            const id = `demo-att-${nextId++}`;
            return json({ id, url: `${DEMO_ORG}/_apis/wit/attachments/${id}` }, 201);
        }

        const createMatch = path.match(/\/_apis\/wit\/workitems\/\$(.+)$/);
        if (createMatch && method === 'POST') {
            const patch = JSON.parse(init.body || '[]');
            const val = p => patch.find(op => op.path === p)?.value;
            const id = nextId++;
            const wi = {
                id,
                rev: 1,
                fields: {
                    'System.Id': id,
                    'System.Title': val('/fields/System.Title') || '',
                    'System.WorkItemType': createMatch[1],
                    'System.State': 'New',
                    'System.Tags': val('/fields/System.Tags') || '',
                    'System.IterationPath': 'Projeto Demo\\Sprint 12',
                    'System.CreatedBy': ME,
                    'Microsoft.VSTS.Common.Severity': val('/fields/Microsoft.VSTS.Common.Severity') || null,
                },
            };
            store.set(id, wi);
            return json({ ...wi, url: `${DEMO_ORG}/_apis/wit/workItems/${id}` }, 200);
        }

        const itemMatch = path.match(/\/_apis\/wit\/workitems\/(\d+)$/i);
        if (itemMatch) {
            const wi = store.get(Number(itemMatch[1]));
            if (!wi) return json({ message: 'Work item not found' }, 404);
            if (method === 'PATCH') {
                const patch = JSON.parse(init.body || '[]');
                patch.forEach(op => {
                    const key = op.path.replace('/fields/', '');
                    if (op.path.startsWith('/fields/') && op.value !== undefined) wi.fields[key] = op.value;
                });
                wi.rev += 1;
                return json({ ...wi });
            }
            return json(workItem(wi, u.searchParams.get('fields')));
        }

        if (/\/_apis\/wit\/workitems$/i.test(path)) {
            const ids = (u.searchParams.get('ids') || '').split(',').map(Number);
            return json({ value: ids.map(id => store.get(id)).filter(Boolean).map(w => workItem(w, u.searchParams.get('fields'))) });
        }

        return json({ value: [], count: 0 });
    };
}
