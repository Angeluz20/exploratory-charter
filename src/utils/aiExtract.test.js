import { describe, it, expect, vi, afterEach } from 'vitest';
import { extractFindingDetails, extractSessionDebrief, testAiModel, fetchAiModels, friendlyAiError } from './aiExtract';

describe('friendlyAiError', () => {
    const t = key => key;

    it('maps 401/403 to findings.aiErrAuth', () => {
        expect(friendlyAiError(new Error('401 Unauthorized'), t)).toBe('findings.aiErrAuth');
    });
    it('maps network TypeErrors to findings.aiErrNetwork', () => {
        expect(friendlyAiError(new TypeError('Failed to fetch'), t)).toBe('findings.aiErrNetwork');
    });
    it('maps a tagged parse error to findings.aiErrParse', () => {
        const err = new Error('bad json');
        err.aiParseError = true;
        expect(friendlyAiError(err, t)).toBe('findings.aiErrParse');
    });
    it('falls back to the raw message otherwise', () => {
        expect(friendlyAiError(new Error('weird provider error'), t)).toBe('weird provider error');
    });
});

describe('extractFindingDetails', () => {
    afterEach(() => { vi.unstubAllGlobals(); });

    function mockFetch(content) {
        const fetchMock = vi.fn(async () => ({
            ok: true,
            json: async () => ({ choices: [{ message: { content } }] }),
        }));
        vi.stubGlobal('fetch', fetchMock);
        return fetchMock;
    }

    const okJson = JSON.stringify({ title: 't', pre: '', steps: '', expected: '', additional: '' });

    it('always sends max_tokens — Anthropic-compatible endpoints reject requests without it', async () => {
        const fetchMock = mockFetch(okJson);
        await extractFindingDetails({
            config: { aiBaseUrl: 'https://api.anthropic.com/v1/messages', aiKey: 'k', aiProvider: 'anthropic', aiModel: 'claude' },
            description: 'bug description',
        });
        const body = JSON.parse(fetchMock.mock.calls[0][1].body);
        expect(body.max_tokens).toBe(1024);
        expect(body.response_format).toBeUndefined();
    });

    it('only sends response_format:json_object for openai/groq/openrouter providers', async () => {
        const fetchMock = mockFetch(okJson);
        await extractFindingDetails({
            config: { aiBaseUrl: 'https://api.openai.com/v1/chat/completions', aiKey: 'k', aiProvider: 'openai', aiModel: 'gpt' },
            description: 'bug description',
        });
        const body = JSON.parse(fetchMock.mock.calls[0][1].body);
        expect(body.response_format).toEqual({ type: 'json_object' });
    });

    it('routes through the same-origin proxy by default, forwarding the real target via X-AI-Target-Url', async () => {
        const fetchMock = mockFetch(okJson);
        await extractFindingDetails({
            config: { aiBaseUrl: 'https://my-llm.example.com/v1/chat', aiKey: 'k', aiProvider: 'custom', aiModel: 'm' },
            description: 'bug description',
        });
        const [url, options] = fetchMock.mock.calls[0];
        expect(url).toBe('/api/ai/chat');
        expect(options.headers['X-AI-Target-Url']).toBe('https://my-llm.example.com/v1/chat');
    });

    it('calls the provider directly when a custom provider opts into direct CORS', async () => {
        const fetchMock = mockFetch(okJson);
        await extractFindingDetails({
            config: { aiBaseUrl: 'https://my-llm.example.com/v1/chat', aiKey: 'k', aiProvider: 'custom', aiDirectCors: true, aiModel: 'm' },
            description: 'bug description',
        });
        const [url, options] = fetchMock.mock.calls[0];
        expect(url).toBe('https://my-llm.example.com/v1/chat');
        expect(options.headers['X-AI-Target-Url']).toBeUndefined();
    });

    it('recovers structured JSON even when the model wraps it in prose/markdown fences', async () => {
        mockFetch('Here you go:\n```json\n{"title":"T","pre":"","steps":"","expected":"","additional":""}\n```');
        const result = await extractFindingDetails({
            config: { aiBaseUrl: 'https://api.openai.com/v1/chat/completions', aiKey: 'k', aiProvider: 'openai', aiModel: 'gpt' },
            description: 'bug description',
        });
        expect(result.title).toBe('T');
    });

    it('throws a tagged parse error when the response has no recoverable JSON', async () => {
        mockFetch('Sorry, I cannot help with that.');
        await expect(extractFindingDetails({
            config: { aiBaseUrl: 'https://api.openai.com/v1/chat/completions', aiKey: 'k', aiProvider: 'openai', aiModel: 'gpt' },
            description: 'bug description',
        })).rejects.toMatchObject({ aiParseError: true });
    });

    it('rejects when the AI integration is not configured', async () => {
        await expect(extractFindingDetails({ config: {}, description: 'bug' })).rejects.toThrow();
    });
});

describe('extractSessionDebrief', () => {
    afterEach(() => { vi.unstubAllGlobals(); });

    function mockFetch(content) {
        const fetchMock = vi.fn(async () => ({
            ok: true,
            json: async () => ({ choices: [{ message: { content } }] }),
        }));
        vi.stubGlobal('fetch', fetchMock);
        return fetchMock;
    }

    const config = { aiBaseUrl: 'https://api.openai.com/v1/chat/completions', aiKey: 'k', aiProvider: 'openai', aiModel: 'gpt' };

    it('rejects with NO_FINDINGS when there is nothing to summarize', async () => {
        await expect(extractSessionDebrief({ config, mission: {}, findings: [] })).rejects.toThrow('NO_FINDINGS');
    });

    it('summarizes findings by severity and title into the user message sent to the model', async () => {
        const fetchMock = mockFetch(JSON.stringify({ conclusao: 'ok', proximas: 'ok' }));
        await extractSessionDebrief({
            config,
            mission: { explorar: 'Checkout' },
            findings: [{ sev: 'alto', title: 'Botão não responde' }, { sev: 'critico', text: 'Erro 500 ao salvar\ndetalhe' }],
        });
        const body = JSON.parse(fetchMock.mock.calls[0][1].body);
        const userMsg = body.messages.find(m => m.role === 'user').content;
        expect(userMsg).toContain('Checkout');
        expect(userMsg).toContain('Botão não responde');
        expect(userMsg).toContain('Erro 500 ao salvar');
    });

    it('returns the trimmed conclusao/proximas fields from the model response', async () => {
        mockFetch(JSON.stringify({ conclusao: '  Sessão validou o fluxo de checkout.  ', proximas: '  Focar em pagamentos.  ' }));
        const result = await extractSessionDebrief({ config, mission: {}, findings: [{ sev: 'alto', title: 'X' }] });
        expect(result.conclusao).toBe('Sessão validou o fluxo de checkout.');
        expect(result.proximas).toBe('Focar em pagamentos.');
    });
});

describe('anthropic-version header', () => {
    afterEach(() => { vi.unstubAllGlobals(); });

    function mockFetch(content) {
        const fetchMock = vi.fn(async () => ({
            ok: true,
            json: async () => ({ choices: [{ message: { content } }] }),
        }));
        vi.stubGlobal('fetch', fetchMock);
        return fetchMock;
    }

    const okJson = JSON.stringify({ title: 't', pre: '', steps: '', expected: '', additional: '' });

    it('sends anthropic-version on every call to the Anthropic provider', async () => {
        const fetchMock = mockFetch(okJson);
        await extractFindingDetails({
            config: { aiBaseUrl: 'https://api.anthropic.com/v1/chat/completions', aiKey: 'k', aiProvider: 'anthropic', aiModel: 'claude' },
            description: 'bug description',
        });
        const [, options] = fetchMock.mock.calls[0];
        expect(options.headers['anthropic-version']).toBe('2023-06-01');
    });

    it('does not send anthropic-version for other providers', async () => {
        const fetchMock = mockFetch(okJson);
        await extractFindingDetails({
            config: { aiBaseUrl: 'https://api.openai.com/v1/chat/completions', aiKey: 'k', aiProvider: 'openai', aiModel: 'gpt' },
            description: 'bug description',
        });
        const [, options] = fetchMock.mock.calls[0];
        expect(options.headers['anthropic-version']).toBeUndefined();
    });
});

describe('testAiModel', () => {
    afterEach(() => { vi.unstubAllGlobals(); });

    it('resolves on any response content — no JSON required, unlike extractFindingDetails', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => ({
            ok: true,
            json: async () => ({ choices: [{ message: { content: 'pong' } }] }),
        })));
        await expect(testAiModel({
            config: { aiBaseUrl: 'https://api.openai.com/v1/chat/completions', aiKey: 'k', aiProvider: 'openai', aiModel: 'gpt-4o-mini' },
        })).resolves.toBeUndefined();
    });

    it('rejects when no model is configured, without making a network call', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
        await expect(testAiModel({
            config: { aiBaseUrl: 'https://api.openai.com/v1/chat/completions', aiKey: 'k', aiProvider: 'openai', aiModel: '' },
        })).rejects.toThrow();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('rejects with the provider status when the model name is wrong', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404, text: async () => 'model not found' })));
        await expect(testAiModel({
            config: { aiBaseUrl: 'https://api.openai.com/v1/chat/completions', aiKey: 'k', aiProvider: 'openai', aiModel: 'bogus-model' },
        })).rejects.toThrow(/404/);
    });
});

describe('fetchAiModels', () => {
    afterEach(() => { vi.unstubAllGlobals(); });

    it('derives GET .../models from the chat-completions baseUrl and routes it through the proxy', async () => {
        const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ data: [{ id: 'gpt-4o-mini' }, { id: 'gpt-4o' }] }) }));
        vi.stubGlobal('fetch', fetchMock);
        const models = await fetchAiModels({ config: { aiBaseUrl: 'https://api.openai.com/v1/chat/completions', aiKey: 'k', aiProvider: 'openai' } });
        const [url, options] = fetchMock.mock.calls[0];
        expect(url).toBe('/api/ai/chat');
        expect(options.method).toBe('GET');
        expect(options.headers['X-AI-Target-Url']).toBe('https://api.openai.com/v1/models');
        expect(models).toEqual(['gpt-4o', 'gpt-4o-mini']);
    });

    it('also accepts the {models: [...]} shape some OpenAI-compatible providers use', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ models: [{ name: 'models/gemini-1.5-flash' }] }) })));
        const models = await fetchAiModels({ config: { aiBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', aiKey: 'k', aiProvider: 'gemini' } });
        expect(models).toEqual(['gemini-1.5-flash']);
    });

    it('rejects with aiUnsupported, without a network call, for an endpoint with no recognizable /chat/completions path', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
        await expect(fetchAiModels({ config: { aiBaseUrl: 'https://my-llm.example.com/generate', aiKey: 'k', aiProvider: 'custom' } }))
            .rejects.toMatchObject({ aiUnsupported: true });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('sends anthropic-version when listing models for the Anthropic provider too', async () => {
        const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ data: [] }) }));
        vi.stubGlobal('fetch', fetchMock);
        await fetchAiModels({ config: { aiBaseUrl: 'https://api.anthropic.com/v1/chat/completions', aiKey: 'k', aiProvider: 'anthropic' } });
        const [, options] = fetchMock.mock.calls[0];
        expect(options.headers['anthropic-version']).toBe('2023-06-01');
    });
});

describe('friendlyAiError — model-related mappings', () => {
    const t = key => key;

    it('maps an aiUnsupported-tagged error to setup.aiModelsUnsupported', () => {
        const err = new Error('no models endpoint');
        err.aiUnsupported = true;
        expect(friendlyAiError(err, t)).toBe('setup.aiModelsUnsupported');
    });

    it('maps a 400/404 mentioning "model" to setup.aiErrModel', () => {
        expect(friendlyAiError(new Error('AI provider error 404: model not found'), t)).toBe('setup.aiErrModel');
    });
});
