'use strict';

const router = require('express').Router();
const { optionalAuth } = require('../middleware/authenticate');
const { aiLimiter } = require('../config/rateLimit');

router.use(aiLimiter);
router.use(optionalAuth);

const PROVIDER_DEFAULTS = {
  gemini: {
    model: () => process.env.GEMINI_DEFAULT_MODEL || 'gemini-3.8-flash',
    envKey: () => process.env.GEMINI_API_KEY || '',
  },
  openrouter: {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    model: () => 'deepseek/deepseek-chat-v3-0324:free',
    envKey: () => process.env.OPENROUTER_API_KEY || '',
  },
  groq: {
    url: 'https://api.groq.com/openai/v1/chat/completions',
    model: () => 'llama-3.3-70b-versatile',
    envKey: () => process.env.GROQ_API_KEY || '',
  },
  openai: {
    url: 'https://api.openai.com/v1/chat/completions',
    model: () => 'gpt-4o-mini',
    envKey: () => process.env.OPENAI_API_KEY || '',
  },
  claude: {
    url: 'https://api.anthropic.com/v1/messages',
    model: () => 'claude-haiku-4-5-20251001',
    envKey: () => process.env.ANTHROPIC_API_KEY || '',
  },
  lmstudio: {
    url: () => `${(process.env.LM_STUDIO_URL || 'http://127.0.0.1:1234').replace(/\/+$/, '')}/v1/chat/completions`,
    model: () => 'local-model',
    envKey: () => '',
  },
  custom: {
    model: () => 'gpt-4o-mini',
    envKey: () => '',
  },
};

function sanitizeMessages(rawMessages) {
  if (!Array.isArray(rawMessages)) return [];
  return rawMessages
    .filter((m) => m && typeof m.content === 'string' && m.content.trim())
    .map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content.slice(0, 12000),
    }))
    .slice(-30);
}

/**
 * Convert chat history to Gemini native format:
 * - Strictly alternating 'user' / 'model' turns
 * - First turn must be 'user' (if assistant greeting is first, prepend context cue)
 */
function toGeminiContents(messages) {
  const contents = [];
  for (const msg of messages) {
    const role = msg.role === 'assistant' ? 'model' : 'user';
    if (contents.length === 0 && role === 'model') {
      contents.push({ role: 'user', parts: [{ text: '[Conversation begins]' }] });
    }
    const prev = contents[contents.length - 1];
    if (prev && prev.role === role) {
      prev.parts[0].text += `\n\n${msg.content}`;
    } else {
      contents.push({ role, parts: [{ text: msg.content }] });
    }
  }
  if (contents.length === 0) {
    contents.push({ role: 'user', parts: [{ text: 'Hello' }] });
  }
  return contents;
}

/**
 * Native Gemini REST call using x-goog-api-key header ONLY.
 * Avoids Bearer/dual-auth errors on both AQ. and AIza API keys.
 */
async function callGemini({ apiKey, model, systemPrompt, messages, maxTokens, temperature }) {
  const safeModel = encodeURIComponent((model || 'gemini-3.8-flash').replace(/^models\//, ''));
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${safeModel}:generateContent`;

  const body = {
    contents: toGeminiContents(messages),
    generationConfig: {
      temperature: Number.isFinite(temperature) ? Math.min(2, Math.max(0, temperature)) : 0.85,
      maxOutputTokens: Math.min(4096, Math.max(64, parseInt(maxTokens, 10) || 600)),
    },
  };

  if (systemPrompt && systemPrompt.trim()) {
    body.systemInstruction = { parts: [{ text: systemPrompt.trim() }] };
  }

  const upstream = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey.trim(),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });

  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    const errMsg = data?.error?.message || `Gemini API HTTP ${upstream.status}`;
    const err = new Error(errMsg);
    err.status = upstream.status;
    throw err;
  }

  const parts = data?.candidates?.[0]?.content?.parts || [];
  const text = parts.map((p) => p.text || '').join('').trim();
  if (!text) {
    const blockReason = data?.candidates?.[0]?.finishReason || data?.promptFeedback?.blockReason;
    throw new Error(blockReason ? `Response blocked (${blockReason})` : 'Empty response from Gemini');
  }
  return { text, model: model || 'gemini-3.8-flash', provider: 'gemini' };
}

async function callClaude({ apiKey, model, systemPrompt, messages, maxTokens, temperature }) {
  const body = {
    model: model || PROVIDER_DEFAULTS.claude.model(),
    max_tokens: Math.min(4096, Math.max(64, parseInt(maxTokens, 10) || 600)),
    temperature: Number.isFinite(temperature) ? Math.min(1, Math.max(0, temperature)) : 0.85,
    system: systemPrompt || '',
    messages: messages.map((m) => ({ role: m.role, content: m.content })),
  };

  const upstream = await fetch(PROVIDER_DEFAULTS.claude.url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey.trim(),
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });

  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    const err = new Error(data?.error?.message || `Claude API HTTP ${upstream.status}`);
    err.status = upstream.status;
    throw err;
  }
  return {
    text: data?.content?.[0]?.text || '…',
    model: body.model,
    provider: 'claude',
  };
}

async function callOpenAICompatible({ provider, url, apiKey, model, systemPrompt, messages, maxTokens, temperature }) {
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey && apiKey.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://github.com/vietanhnguyenkhac29-tech/Nova-AI-chat';
    headers['X-Title'] = 'NOVA AI Chat';
  }

  const fullMessages = systemPrompt && systemPrompt.trim()
    ? [{ role: 'system', content: systemPrompt.trim() }, ...messages]
    : messages;

  const body = {
    model,
    messages: fullMessages,
    max_tokens: Math.min(4096, Math.max(64, parseInt(maxTokens, 10) || 600)),
    temperature: Number.isFinite(temperature) ? Math.min(2, Math.max(0, temperature)) : 0.85,
    stream: false,
  };

  const upstream = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  });

  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    const err = new Error(data?.error?.message || data?.error || `HTTP ${upstream.status}`);
    err.status = upstream.status;
    throw err;
  }

  const text = data?.choices?.[0]?.message?.content || '';
  if (!text) throw new Error('Empty response from AI provider');
  return { text, model, provider };
}

function normalizeBaseUrl(rawUrl) {
  const clean = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(clean)) {
    const err = new Error('Endpoint URL must start with http:// or https://');
    err.status = 400;
    throw err;
  }
  if (clean.endsWith('/chat/completions')) return clean;
  if (clean.endsWith('/v1')) return `${clean}/chat/completions`;
  return `${clean}/v1/chat/completions`;
}

// GET /api/ai/status — reports which server env keys are configured (never returns secret values)
router.get('/status', (_req, res) => {
  res.json({
    providers: {
      gemini: { configured: Boolean(process.env.GEMINI_API_KEY), defaultModel: PROVIDER_DEFAULTS.gemini.model() },
      openrouter: { configured: Boolean(process.env.OPENROUTER_API_KEY), defaultModel: PROVIDER_DEFAULTS.openrouter.model() },
      groq: { configured: Boolean(process.env.GROQ_API_KEY), defaultModel: PROVIDER_DEFAULTS.groq.model() },
      openai: { configured: Boolean(process.env.OPENAI_API_KEY), defaultModel: PROVIDER_DEFAULTS.openai.model() },
      claude: { configured: Boolean(process.env.ANTHROPIC_API_KEY), defaultModel: PROVIDER_DEFAULTS.claude.model() },
      lmstudio: { configured: Boolean(process.env.LM_STUDIO_URL), defaultUrl: process.env.LM_STUDIO_URL || 'http://127.0.0.1:1234' },
    },
  });
});

// POST /api/ai/chat — unified chat completion proxy
router.post('/chat', async (req, res, next) => {
  try {
    const provider = String(req.body.provider || 'gemini').toLowerCase();
    const systemPrompt = String(req.body.systemPrompt || '');
    const messages = sanitizeMessages(req.body.messages);
    const maxTokens = parseInt(req.body.maxTokens, 10) || 600;
    const temperature = Number(req.body.temperature ?? 0.85);
    const cfg = PROVIDER_DEFAULTS[provider];

    if (!cfg) {
      return res.status(400).json({ error: `Unsupported AI provider: ${provider}` });
    }

    const apiKey = String(req.body.apiKey || '').trim() || cfg.envKey();
    const model = String(req.body.model || '').trim() || cfg.model();

    if (provider === 'gemini') {
      if (!apiKey) return res.status(400).json({ error: 'Gemini API key is missing. Add it in Settings → AI or server .env' });
      const result = await callGemini({ apiKey, model, systemPrompt, messages, maxTokens, temperature });
      return res.json(result);
    }

    if (provider === 'claude') {
      if (!apiKey) return res.status(400).json({ error: 'Anthropic API key is missing.' });
      const result = await callClaude({ apiKey, model, systemPrompt, messages, maxTokens, temperature });
      return res.json(result);
    }

    if (provider === 'lmstudio' || provider === 'custom') {
      const targetUrl = normalizeBaseUrl(req.body.baseUrl || (provider === 'lmstudio' ? process.env.LM_STUDIO_URL || 'http://127.0.0.1:1234' : ''));
      const result = await callOpenAICompatible({ provider, url: targetUrl, apiKey, model, systemPrompt, messages, maxTokens, temperature });
      return res.json(result);
    }

    // openrouter | groq | openai
    if (!apiKey) return res.status(400).json({ error: `${provider.toUpperCase()} API key is missing.` });
    const result = await callOpenAICompatible({
      provider,
      url: cfg.url,
      apiKey,
      model,
      systemPrompt,
      messages,
      maxTokens,
      temperature,
    });
    return res.json(result);
  } catch (err) {
    if (err.name === 'TimeoutError') {
      return res.status(504).json({ error: 'AI request timed out. Please try again.' });
    }
    if (err.cause?.code === 'ECONNREFUSED') {
      return res.status(503).json({ error: 'Cannot reach local AI server. Is it running?' });
    }
    next(err);
  }
});

// POST /api/ai/test — quick live connectivity probe for any provider
router.post('/test', async (req, res) => {
  const start = Date.now();
  try {
    const provider = String(req.body.provider || 'gemini').toLowerCase();
    const cfg = PROVIDER_DEFAULTS[provider];
    if (!cfg) return res.status(400).json({ ok: false, error: `Unknown provider: ${provider}` });

    const apiKey = String(req.body.apiKey || '').trim() || cfg.envKey();
    const model = String(req.body.model || '').trim() || cfg.model();

    if (provider === 'gemini') {
      if (!apiKey) return res.status(400).json({ ok: false, error: 'Missing Gemini API key' });
      const result = await callGemini({
        apiKey,
        model,
        systemPrompt: 'Reply with OK only.',
        messages: [{ role: 'user', content: 'ping' }],
        maxTokens: 16,
        temperature: 0,
      });
      return res.json({ ok: true, provider, model: result.model, latencyMs: Date.now() - start });
    }

    if (provider === 'lmstudio' || provider === 'custom') {
      const base = String(req.body.baseUrl || process.env.LM_STUDIO_URL || 'http://127.0.0.1:1234').replace(/\/+$/, '');
      if (!/^https?:\/\//i.test(base)) return res.status(400).json({ ok: false, error: 'Invalid URL' });
      const modelsUrl = base.endsWith('/v1') ? `${base}/models` : `${base}/v1/models`;
      const headers = {};
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
      const r = await fetch(modelsUrl, { headers, signal: AbortSignal.timeout(8_000) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return res.json({ ok: false, error: `HTTP ${r.status}` });
      return res.json({ ok: true, provider, modelsCount: d?.data?.length || 0, latencyMs: Date.now() - start });
    }

    if (!apiKey) return res.status(400).json({ ok: false, error: `Missing ${provider} API key` });

    if (provider === 'claude') {
      await callClaude({ apiKey, model, systemPrompt: 'Reply OK.', messages: [{ role: 'user', content: 'ping' }], maxTokens: 16, temperature: 0 });
    } else {
      await callOpenAICompatible({ provider, url: cfg.url, apiKey, model, systemPrompt: 'Reply OK.', messages: [{ role: 'user', content: 'ping' }], maxTokens: 16, temperature: 0 });
    }
    return res.json({ ok: true, provider, model, latencyMs: Date.now() - start });
  } catch (err) {
    return res.json({ ok: false, error: err.message || 'Connection failed', latencyMs: Date.now() - start });
  }
});

module.exports = router;
