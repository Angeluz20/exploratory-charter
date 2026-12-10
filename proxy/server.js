const http = require('http');
const https = require('https');
const { URL } = require('url');

const PORT = process.env.PORT || 4000;
const MAX_BODY_BYTES = 25 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 120 * 1000;

function isAllowedTarget(url) {
    return url.protocol === 'https:' && /(^|\.)atlassian\.net$/.test(url.hostname);
}

const ALLOWED_AI_HOSTS = new Set([
    'api.openai.com',
    'api.anthropic.com',
    'generativelanguage.googleapis.com',
    'api.groq.com',
    'openrouter.ai',
]);

function isAllowedAiTarget(url) {
    return url.protocol === 'https:' && ALLOWED_AI_HOSTS.has(url.hostname);
}

class BodyTooLargeError extends Error {}

function readBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        const onData = c => {
            size += c.length;
            if (size > MAX_BODY_BYTES) {
                req.off('data', onData);
                req.resume();
                reject(new BodyTooLargeError());
                return;
            }
            chunks.push(c);
        };
        req.on('data', onData);
        req.on('end', () => resolve(chunks.length ? Buffer.concat(chunks) : null));
        req.on('error', reject);
    });
}

function forward(req, res, targetUrl, corsHeaders, upstreamErrorMsg) {
    return readBody(req).then(body => {
        const proxyReq = https.request(targetUrl, {
            method: req.method,
            headers: {
                'Authorization': req.headers['authorization'] || '',
                'Content-Type': req.headers['content-type'] || 'application/json',
                'Accept': 'application/json',
                ...(req.headers['anthropic-version'] ? { 'anthropic-version': req.headers['anthropic-version'] } : {}),
                ...(req.headers['x-atlassian-token'] ? { 'X-Atlassian-Token': req.headers['x-atlassian-token'] } : {}),
            },
        }, proxyRes => {
            res.writeHead(proxyRes.statusCode, {
                'Content-Type': proxyRes.headers['content-type'] || 'application/json',
                ...corsHeaders,
            });
            proxyRes.on('error', () => res.destroy());
            proxyRes.pipe(res);
        });

        proxyReq.setTimeout(UPSTREAM_TIMEOUT_MS, () => {
            proxyReq.destroy(new Error('Upstream timed out'));
        });

        proxyReq.on('error', err => {
            if (res.headersSent) {
                res.destroy(err);
                return;
            }
            const status = err.message === 'Upstream timed out' ? 504 : 502;
            res.writeHead(status, { 'Content-Type': 'application/json', ...corsHeaders });
            res.end(JSON.stringify({ error: upstreamErrorMsg, detail: err.message }));
        });

        if (body) proxyReq.write(body);
        proxyReq.end();
    }).catch(err => {
        if (res.headersSent) return res.destroy();
        const tooLarge = err instanceof BodyTooLargeError;
        res.writeHead(tooLarge ? 413 : 400, { 'Content-Type': 'application/json', ...(tooLarge ? { Connection: 'close' } : {}), ...corsHeaders });
        res.end(JSON.stringify({ error: tooLarge ? 'Request body too large' : 'Failed to read request body' }));
    });
}

const server = http.createServer(async (req, res) => {
    const corsHeaders = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Jira-Target-Base, X-AI-Target-Url, X-Atlassian-Token, anthropic-version',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    };

    if (req.method === 'OPTIONS') {
        res.writeHead(204, corsHeaders);
        return res.end();
    }

    if (req.url === '/ai-chat') {
        const targetUrlStr = req.headers['x-ai-target-url'];
        if (!targetUrlStr) {
            res.writeHead(400, { 'Content-Type': 'application/json', ...corsHeaders });
            return res.end(JSON.stringify({ error: 'Missing X-AI-Target-Url header' }));
        }
        let aiTargetUrl;
        try {
            aiTargetUrl = new URL(targetUrlStr);
        } catch {
            res.writeHead(400, { 'Content-Type': 'application/json', ...corsHeaders });
            return res.end(JSON.stringify({ error: 'Invalid X-AI-Target-Url header' }));
        }
        if (!isAllowedAiTarget(aiTargetUrl)) {
            res.writeHead(403, { 'Content-Type': 'application/json', ...corsHeaders });
            return res.end(JSON.stringify({ error: 'Target host not allowed for AI forwarding' }));
        }
        return forward(req, res, aiTargetUrl, corsHeaders, 'Upstream request to AI provider failed');
    }

    const targetBase = req.headers['x-jira-target-base'];
    if (!targetBase) {
        res.writeHead(400, { 'Content-Type': 'application/json', ...corsHeaders });
        return res.end(JSON.stringify({ error: 'Missing X-Jira-Target-Base header' }));
    }

    let targetUrl;
    try {
        targetUrl = new URL(req.url, targetBase);
    } catch {
        res.writeHead(400, { 'Content-Type': 'application/json', ...corsHeaders });
        return res.end(JSON.stringify({ error: 'Invalid X-Jira-Target-Base header' }));
    }

    if (!isAllowedTarget(targetUrl)) {
        res.writeHead(403, { 'Content-Type': 'application/json', ...corsHeaders });
        return res.end(JSON.stringify({ error: 'Target host not allowed — must be an *.atlassian.net HTTPS URL' }));
    }

    return forward(req, res, targetUrl, corsHeaders, 'Upstream request to Jira failed');
});

server.listen(PORT, () => {
    console.log(`Jira proxy listening on port ${PORT}`);
});
