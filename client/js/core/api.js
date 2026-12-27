/* ═══════════════════════════════════════════════════
   NOVA AI v3.0 — Multi-Provider AI Engine
   Works BOTH with Node Backend Proxy AND statically on GitHub Pages!
   ═══════════════════════════════════════════════════ */

import { store } from './state.js';

let serverAiStatus = null;
let backendAvailable = null; // null = unknown, true/false = probed

export async function fetchServerAiStatus() {
  // Skip probing backend on GitHub Pages (*.github.io) to avoid 404 console noise
  if (location.hostname.endsWith('github.io')) {
    backendAvailable = false;
    serverAiStatus = null;
    return null;
  }

  try {
    const res = await fetch('./api/ai/status', { signal: AbortSignal.timeout(3500) });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      serverAiStatus = await res.json();
      backendAvailable = true;
      return serverAiStatus;
    }
  } catch {
    // Running statically without backend
  }
  backendAvailable = false;
  serverAiStatus = null;
  return null;
}

export function getActiveEngineLabel() {
  const { provider, model, apiKey } = store.ai;
  if (provider === 'auto') {
    const hasEnvGemini = serverAiStatus?.providers?.gemini?.configured;
    if (hasEnvGemini) return { text: 'Gemini Free (Server)', live: true };
    if (apiKey?.trim()) return { text: `Gemini · ${model || '3.8-flash'}`, live: true };
    return { text: 'Nova Free Mode', live: false };
  }
  if (provider === 'gemini') return { text: `Gemini · ${model || '3.8-flash'}`, live: Boolean(apiKey || serverAiStatus?.providers?.gemini?.configured) };
  if (provider === 'openrouter') return { text: 'OpenRouter Free', live: Boolean(apiKey || serverAiStatus?.providers?.openrouter?.configured) };
  if (provider === 'groq') return { text: 'Groq Free', live: Boolean(apiKey || serverAiStatus?.providers?.groq?.configured) };
  if (provider === 'lmstudio') return { text: 'LM Studio Local', live: true };
  if (provider === 'custom') return { text: 'Custom Proxy', live: true };
  if (provider === 'openai') return { text: `OpenAI · ${model || 'gpt-4o-mini'}`, live: Boolean(apiKey || serverAiStatus?.providers?.openai?.configured) };
  if (provider === 'claude') return { text: 'Claude API', live: Boolean(apiKey || serverAiStatus?.providers?.claude?.configured) };
  return { text: 'Nova Free Mode', live: false };
}

export function buildSystemPrompt(bot) {
  const userName = store.profile.name || 'User';
  const userBio = (store.profile.bio || '').trim();

  const sections = [
    `You are ${bot.name}. Stay completely in character at all times.`,
    `User's name: ${userName}.${userBio ? ` About ${userName}: ${userBio}` : ''}`,
    `Always respond in the same language the user writes in (Vietnamese if user writes Vietnamese, English if English).`,
  ];

  if (bot.persona) sections.push(`[PERSONALITY]\n${bot.persona}`);
  if (bot.background) sections.push(`[BACKGROUND & HISTORY]\n${bot.background}`);
  if (bot.world) sections.push(`[WORLD & RELATIONSHIPS]\n${bot.world}`);
  if (bot.appearance) sections.push(`[APPEARANCE & MANNERISMS]\n${bot.appearance}`);
  if (bot.likesText) sections.push(`[LIKES & DISLIKES]\n${bot.likesText}`);
  if (bot.rules) sections.push(`[RULES & BOUNDARIES]\n${bot.rules}`);

  if (bot.style === 'roleplay') {
    sections.push('[WRITING STYLE]\nWrite immersive roleplay responses. Put physical actions, expressions, and atmosphere inside *asterisks*. Put spoken dialogue in "quotes". Keep pacing natural and engaging.');
  } else if (bot.style === 'story') {
    sections.push('[WRITING STYLE]\nWrite in vivid third-person narrative prose with rich sensory detail and dialogue in "quotes".');
  } else {
    sections.push('[WRITING STYLE]\nWrite natural casual chat messages as the character without heavy narration.');
  }

  if (store.ai.customSystemPrompt?.trim()) {
    sections.push(`[CUSTOM USER INSTRUCTION]\n${store.ai.customSystemPrompt.trim()}`);
  }

  return sections.join('\n\n');
}

function generateOfflineRoleplayReply(bot, messages, altSeed = 0) {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.text || '';
  const isVi = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i.test(lastUser)
    || store.settings.language === 'vi';
  const snippet = lastUser.length > 68 ? `${lastUser.slice(0, 65)}…` : lastUser;
  const name = bot.name.split(' ')[0];
  const userName = store.profile.name || 'bạn';

  const viTemplates = [
    `*${name} khẽ nghiêng đầu, ánh mắt dừng lại trên ${userName} một nhịp lâu hơn thường lệ.* "Vậy ra điều ${userName} vừa nhắc tới — '${snippet}' — không phải chuyện tình cờ." *Một thoáng trầm tư hiện lên trước khi ${name} mỉm cười nhẹ.* "Kể thêm cho tôi nghe đi, tôi đang rất nghiêm túc lắng nghe đấy."`,
    `*Không gian xung quanh dường như lắng xuống đôi chút. ${name} tiến lại gần hơn một bước, giọng nói trầm ấm và đầy cảm xúc.* "Tôi hiểu ý của ${userName}. Nhưng đôi khi, thứ ẩn sau câu '${snippet}' còn thú vị hơn chính lời nói ấy nhiều." *${name} khẽ nhướn mày.* "Tiếp theo ${userName} định làm gì?"`,
    `*${name} bật cười khẽ, dáng vẻ vừa chân thành vừa giữ đúng nét riêng của mình.* "${userName} lúc nào cũng biết cách khiến câu chuyện trở nên bất ngờ thật đấy." *Ánh mắt ${name} dịu lại.* "Thôi được, chúng ta cùng đi theo hướng đó xem sao!"`,
  ];

  const enTemplates = [
    `*${name} tilts their head slightly, gaze lingering on ${userName} for a quiet beat.* "So what you just said — '${snippet}' — wasn't a coincidence." *A thoughtful pause settles between you.* "Tell me more. I'm listening closely."`,
    `*The atmosphere softens around you both. ${name} leans in just a little closer, expression warm and intrigued.* "I hear you, ${userName}. Though somehow I get the feeling there's more beneath '${snippet}' than you're letting on." *A faint smile.* "What's your next move?"`,
    `*${name} lets out a soft laugh, staying true to their nature.* "You always know how to make a conversation interesting, ${userName}." *Their eyes glint with curiosity.* "Alright, let's see where this leads."`,
  ];

  const pool = isVi ? viTemplates : enTemplates;
  return pool[(messages.length + altSeed) % pool.length];
}

function normalizeEndpoint(rawUrl) {
  const clean = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(clean)) throw new Error('Endpoint URL phải bắt đầu bằng http:// hoặc https://');
  if (clean.endsWith('/chat/completions')) return clean;
  if (clean.endsWith('/v1')) return `${clean}/chat/completions`;
  return `${clean}/v1/chat/completions`;
}

/**
 * Direct browser call for Gemini native REST API (supports BOTH AQ. and AIza keys).
 */
async function callGeminiDirect({ apiKey, model, systemPrompt, messages, maxTokens, temperature, signal }) {
  const safeModel = encodeURIComponent((model || 'gemini-3.8-flash').replace(/^models\//, ''));
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${safeModel}:generateContent`;

  const contents = [];
  for (const m of messages) {
    const role = m.role === 'assistant' ? 'model' : 'user';
    if (!contents.length && role === 'model') contents.push({ role: 'user', parts: [{ text: '[Start]' }] });
    const prev = contents[contents.length - 1];
    if (prev && prev.role === role) prev.parts[0].text += `\n\n${m.content}`;
    else contents.push({ role, parts: [{ text: m.content }] });
  }

  const res = await fetch(url, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey.trim(),
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: { temperature, maxOutputTokens: maxTokens },
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `Gemini HTTP ${res.status}`);
  const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
  if (!text) throw new Error('Empty response from Gemini');
  return text;
}

/**
 * Direct browser call for CORS-enabled OpenAI-compatible APIs (OpenRouter, Groq, OpenAI, Custom Proxy, LM Studio).
 */
async function callOpenAIDirect({ provider, baseUrl, apiKey, model, systemPrompt, messages, maxTokens, temperature, signal }) {
  const urls = {
    openrouter: 'https://openrouter.ai/api/v1/chat/completions',
    groq: 'https://api.groq.com/openai/v1/chat/completions',
    openai: 'https://api.openai.com/v1/chat/completions',
  };
  const endpoint = urls[provider] || normalizeEndpoint(baseUrl || 'http://127.0.0.1:1234');
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey?.trim()) headers.Authorization = `Bearer ${apiKey.trim()}`;
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] = location.origin;
    headers['X-Title'] = 'NOVA AI Chat';
  }

  const fullMessages = systemPrompt?.trim()
    ? [{ role: 'system', content: systemPrompt.trim() }, ...messages]
    : messages;

  const res = await fetch(endpoint, {
    method: 'POST',
    signal,
    headers,
    body: JSON.stringify({
      model: model || 'gpt-4o-mini',
      messages: fullMessages,
      max_tokens: maxTokens,
      temperature,
      stream: false,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `HTTP ${res.status}`);
  const text = data?.choices?.[0]?.message?.content || '';
  if (!text) throw new Error('Empty response from AI provider');
  return text;
}

async function callDirectByProvider(params) {
  const { provider, apiKey } = params;
  if (provider === 'gemini') {
    if (!apiKey?.trim()) throw new Error('Vui lòng nhập Gemini API Key trong Cài đặt → Kết nối AI');
    return callGeminiDirect(params);
  }
  if (provider === 'claude') {
    throw new Error('Claude API cần chạy qua backend proxy (npm start) vì trình duyệt chặn CORS.');
  }
  if (['openrouter', 'groq', 'openai'].includes(provider) && !apiKey?.trim()) {
    throw new Error(`Vui lòng nhập ${provider.toUpperCase()} API Key trong Cài đặt → Kết nối AI`);
  }
  return callOpenAIDirect(params);
}

export async function generateAIReply(bot, rawMessages, { signal, altSeed = 0 } = {}) {
  const systemPrompt = buildSystemPrompt(bot);
  const depth = Math.max(4, Math.min(40, parseInt(store.ai.contextDepth, 10) || 20));
  const messages = rawMessages.slice(-depth).map((m) => ({
    role: m.role === 'user' ? 'user' : 'assistant',
    content: String(m.text || ''),
  }));

  const { provider, model, apiKey, baseUrl, temperature, maxTokens } = store.ai;
  const effectiveProvider = provider === 'auto'
    ? (serverAiStatus?.providers?.gemini?.configured || apiKey?.trim() ? 'gemini' : 'offline')
    : provider;

  if (effectiveProvider === 'offline') {
    await new Promise((r) => setTimeout(r, 520 + Math.random() * 480));
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    return {
      text: generateOfflineRoleplayReply(bot, rawMessages, altSeed),
      mode: 'offline',
      providerLabel: 'Nova Free Mode',
    };
  }

  const reqParams = {
    provider: effectiveProvider,
    model,
    apiKey,
    baseUrl,
    systemPrompt,
    messages,
    maxTokens: parseInt(maxTokens, 10) || 700,
    temperature: Number(temperature ?? 0.85),
    signal,
  };

  // Use Node backend proxy when available
  if (backendAvailable !== false) {
    try {
      const res = await fetch('./api/ai/chat', {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reqParams),
      });
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        return { text: data.text, mode: 'live', providerLabel: `${effectiveProvider} · ${data.model || model}` };
      }
      backendAvailable = false;
    } catch (err) {
      if (err.name === 'AbortError') throw err;
      if (backendAvailable === true) throw err;
      backendAvailable = false;
    }
  }

  // Static hosting (GitHub Pages) direct call
  const text = await callDirectByProvider(reqParams);
  return { text, mode: 'live', providerLabel: `${effectiveProvider} · ${model}` };
}

export async function testAIConnection() {
  const { provider, model, apiKey, baseUrl } = store.ai;
  if (provider === 'auto' && !apiKey?.trim() && !serverAiStatus?.providers?.gemini?.configured) {
    return {
      ok: true,
      message: 'Nova Free Mode sẵn sàng (Offline Roleplay Engine). Nhập khóa Gemini / OpenRouter / Groq để chat AI đám mây thật!',
    };
  }

  const targetProvider = provider === 'auto' ? 'gemini' : provider;
  const start = Date.now();

  if (backendAvailable !== false) {
    try {
      const res = await fetch('./api/ai/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: targetProvider, model, apiKey, baseUrl }),
      });
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        const data = await res.json();
        if (data.ok) {
          return {
            ok: true,
            message: `Kết nối thành công (${targetProvider}${data.model ? ` · ${data.model}` : ''}) — ${data.latencyMs}ms`,
          };
        }
        return { ok: false, message: data.error || 'Không thể kết nối AI provider' };
      }
      backendAvailable = false;
    } catch {
      backendAvailable = false;
    }
  }

  // Direct browser test for GitHub Pages
  try {
    await callDirectByProvider({
      provider: targetProvider,
      model,
      apiKey,
      baseUrl,
      systemPrompt: 'Reply OK only.',
      messages: [{ role: 'user', content: 'ping' }],
      maxTokens: 16,
      temperature: 0,
    });
    return {
      ok: true,
      message: `Kết nối trực tiếp thành công (${targetProvider} · ${model}) — ${Date.now() - start}ms`,
    };
  } catch (err) {
    return { ok: false, message: err.message || 'Không thể kết nối AI provider' };
  }
}
