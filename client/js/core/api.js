/* ═══════════════════════════════════════════════════
   NOVA AI v3.2 — Multi-Provider AI Engine + Memory & Nova Free v2
   Works BOTH with Node Backend Proxy AND statically on GitHub Pages!
   ═══════════════════════════════════════════════════ */

import { store } from './state.js';
import {
  MOOD_META,
  getRelationshipStage,
  normalizeMemory,
  updateChatMemory,
  detectMemoryRecall,
  buildLocalSummary,
  formatMemoryForPrompt,
} from './memoryEngine.js';
import { generateNovaReply } from './novaFreeEngine.js';

// Keep contract imports cleanly referenced
void MOOD_META;
void getRelationshipStage;
void detectMemoryRecall;

let serverAiStatus = null;
let backendAvailable = null; // null = unknown, true/false = probed

const ROLEPLAY_PRESETS = {
  balanced: { temperature: 0.85, topP: 0.9 },
  creative: { temperature: 1.05, topP: 0.95 },
  precise: { temperature: 0.55, topP: 0.8 },
  dramatic: { temperature: 0.95, topP: 0.92 },
};

const RESPONSE_LENGTH_HINTS = {
  short: 'Keep your response concise (1–2 short paragraphs, roughly 60–120 words).',
  medium: 'Write a balanced response (2–3 paragraphs, roughly 140–240 words).',
  long: 'Write a rich, expressive response (3–4 paragraphs, roughly 260–400 words).',
  detailed: 'Write an immersive, cinematic, deeply detailed response (4+ paragraphs with vivid sensory cues, roughly 400–650 words).',
};

function getEffectiveProvider() {
  const { provider, apiKey } = store.ai;
  return provider === 'auto'
    ? (serverAiStatus?.providers?.gemini?.configured || apiKey?.trim() ? 'gemini' : 'offline')
    : provider;
}

function getEffectiveGenerationParams() {
  const preset = ROLEPLAY_PRESETS[store.ai.roleplayPreset] || ROLEPLAY_PRESETS.balanced;
  const rawTemp = Number(store.ai.temperature);
  const rawTopP = Number(store.ai.topP);
  const temperature = Number.isFinite(rawTemp) ? Math.min(1.5, Math.max(0, rawTemp)) : preset.temperature;
  const topP = Number.isFinite(rawTopP) ? Math.min(1, Math.max(0.1, rawTopP)) : preset.topP;
  const maxTokens = Math.min(4096, Math.max(128, parseInt(store.ai.maxTokens, 10) || 700));
  return { temperature, topP, maxTokens };
}

export async function fetchServerAiStatus() {
  // Skip probing backend on GitHub Pages (*.github.io) to avoid 404 console noise
  if (typeof location !== 'undefined' && location.hostname.endsWith('github.io')) {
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
    return { text: 'Nova Free Mode v2', live: false };
  }
  if (provider === 'gemini') return { text: `Gemini · ${model || '3.8-flash'}`, live: Boolean(apiKey || serverAiStatus?.providers?.gemini?.configured) };
  if (provider === 'openrouter') return { text: 'OpenRouter Free', live: Boolean(apiKey || serverAiStatus?.providers?.openrouter?.configured) };
  if (provider === 'groq') return { text: 'Groq Free', live: Boolean(apiKey || serverAiStatus?.providers?.groq?.configured) };
  if (provider === 'lmstudio') return { text: 'LM Studio Local', live: true };
  if (provider === 'custom') return { text: 'Custom Proxy', live: true };
  if (provider === 'openai') return { text: `OpenAI · ${model || 'gpt-4o-mini'}`, live: Boolean(apiKey || serverAiStatus?.providers?.openai?.configured) };
  if (provider === 'claude') return { text: 'Claude API', live: Boolean(apiKey || serverAiStatus?.providers?.claude?.configured) };
  return { text: 'Nova Free Mode v2', live: false };
}

export function buildSystemPrompt(bot, chat = null) {
  const userName = store.profile?.name || 'User';
  const userBio = (store.profile?.bio || '').trim();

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

  const lenKey = store.ai.responseLength || 'medium';
  const lenHint = RESPONSE_LENGTH_HINTS[lenKey] || RESPONSE_LENGTH_HINTS.medium;
  sections.push(`[RESPONSE LENGTH]\n${lenHint}`);

  if (chat) {
    const memoryBlock = formatMemoryForPrompt(bot, chat);
    if (memoryBlock && String(memoryBlock).trim()) {
      sections.push(String(memoryBlock).trim());
    }
  }

  if (store.ai.customSystemPrompt?.trim()) {
    sections.push(`[CUSTOM USER INSTRUCTION]\n${store.ai.customSystemPrompt.trim()}`);
  }

  return sections.join('\n\n');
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
async function callGeminiDirect({ apiKey, model, systemPrompt, messages, maxTokens, temperature, topP, signal }) {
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

  const generationConfig = { temperature, maxOutputTokens: maxTokens };
  if (Number.isFinite(topP)) generationConfig.topP = topP;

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
      generationConfig,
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
async function callOpenAIDirect({ provider, baseUrl, apiKey, model, systemPrompt, messages, maxTokens, temperature, topP, signal }) {
  const urls = {
    openrouter: 'https://openrouter.ai/api/v1/chat/completions',
    groq: 'https://api.groq.com/openai/v1/chat/completions',
    openai: 'https://api.openai.com/v1/chat/completions',
  };
  const endpoint = urls[provider] || normalizeEndpoint(baseUrl || 'http://127.0.0.1:1234');
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey?.trim()) headers.Authorization = `Bearer ${apiKey.trim()}`;
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] = typeof location !== 'undefined' ? location.origin : '';
    headers['X-Title'] = 'NOVA AI Chat';
  }

  const fullMessages = systemPrompt?.trim()
    ? [{ role: 'system', content: systemPrompt.trim() }, ...messages]
    : messages;

  const payload = {
    model: model || 'gpt-4o-mini',
    messages: fullMessages,
    max_tokens: maxTokens,
    temperature,
    stream: false,
  };
  if (Number.isFinite(topP)) payload.top_p = topP;

  const res = await fetch(endpoint, {
    method: 'POST',
    signal,
    headers,
    body: JSON.stringify(payload),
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

async function runCloudCompletion(reqParams) {
  // Use Node backend proxy when available
  if (backendAvailable !== false) {
    try {
      const res = await fetch('./api/ai/chat', {
        method: 'POST',
        signal: reqParams.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reqParams),
      });
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        return { text: data.text, model: data.model || reqParams.model };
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
  return { text, model: reqParams.model };
}

export async function generateAIReply(bot, rawMessages, { signal, altSeed = 0, chat = null } = {}) {
  const autoMem = store.settings?.chatMemoryAuto !== false;
  const sensitivity = Number(store.ai?.novaEmotionSensitivity ?? 1.0);
  const styleDepth = store.ai?.novaStyleDepth || 'rich';
  const lang = store.settings?.language === 'en' ? 'en' : 'vi';

  // Ensure chat memory exists & update from latest user message (skip re-scoring on swipe regenerations)
  let memUpdate = { addedFacts: [], moodChanged: false, affinityDelta: 0, sceneChanged: false };
  const activeMemory = chat
    ? (chat.memory = normalizeMemory(chat.memory, bot))
    : normalizeMemory(null, bot);

  if (autoMem && chat && altSeed === 0) {
    const lastUser = [...(rawMessages || [])].reverse().find((m) => m && m.role === 'user');
    if (lastUser) {
      const res = updateChatMemory(chat, bot, lastUser.text || lastUser.content || '', {
        role: 'user',
        sensitivity,
        userName: store.profile?.name || '',
      });
      if (res) {
        memUpdate = {
          addedFacts: res.addedFacts || [],
          moodChanged: Boolean(res.moodChanged),
          affinityDelta: Number(res.affinityDelta || 0),
          sceneChanged: Boolean(res.sceneChanged),
        };
      }
    }
  }

  const systemPrompt = buildSystemPrompt(bot, chat);
  const depth = Math.max(8, Math.min(60, parseInt(store.ai.contextDepth, 10) || 30));
  const messages = (rawMessages || []).slice(-depth).map((m) => ({
    role: m.role === 'user' ? 'user' : 'assistant',
    content: String(m.text || m.content || ''),
  }));

  const { model, apiKey, baseUrl } = store.ai;
  const effectiveProvider = getEffectiveProvider();

  if (effectiveProvider === 'offline') {
    await new Promise((r) => setTimeout(r, 420 + Math.random() * 420));
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

    const result = generateNovaReply({
      bot,
      messages: rawMessages,
      memory: activeMemory,
      profile: store.profile,
      styleDepth,
      emotionSensitivity: sensitivity,
      language: lang,
      altSeed,
    });

    if (chat) {
      chat.memory = normalizeMemory(chat.memory, bot);
      if (result.usedKey) {
        if (!Array.isArray(chat.memory.usedReplyKeys)) chat.memory.usedReplyKeys = [];
        chat.memory.usedReplyKeys.push(result.usedKey);
        if (chat.memory.usedReplyKeys.length > 40) {
          chat.memory.usedReplyKeys = chat.memory.usedReplyKeys.slice(-40);
        }
      }
      if (result.mood && MOOD_META[result.mood] && chat.memory.mood !== result.mood) {
        chat.memory.mood = result.mood;
        memUpdate.moodChanged = true;
      }
    }

    return {
      text: result.text,
      mode: 'offline',
      providerLabel: 'Nova Free Mode v2',
      memoryMeta: {
        ...memUpdate,
        mood: result.mood,
        intent: result.intent,
      },
    };
  }

  const { temperature, topP, maxTokens } = getEffectiveGenerationParams();
  const reqParams = {
    provider: effectiveProvider,
    model,
    apiKey,
    baseUrl,
    systemPrompt,
    messages,
    maxTokens,
    temperature,
    topP,
    signal,
  };

  const completion = await runCloudCompletion(reqParams);

  // Lightly update memory from assistant reply as well when live
  if (autoMem && chat && completion.text) {
    const aRes = updateChatMemory(chat, bot, completion.text, {
      role: 'assistant',
      sensitivity: sensitivity * 0.5,
      userName: store.profile?.name || '',
    });
    if (aRes) {
      if (Array.isArray(aRes.addedFacts) && aRes.addedFacts.length) {
        memUpdate.addedFacts = [...memUpdate.addedFacts, ...aRes.addedFacts];
      }
      if (aRes.sceneChanged) memUpdate.sceneChanged = true;
      if (aRes.moodChanged) memUpdate.moodChanged = true;
    }
  }

  return {
    text: completion.text,
    mode: 'live',
    providerLabel: `${effectiveProvider} · ${completion.model || model}`,
    memoryMeta: {
      ...memUpdate,
      mood: chat?.memory?.mood || activeMemory.mood,
      intent: 'live',
    },
  };
}

export async function summarizeChatWithAI(bot, chat, { signal } = {}) {
  if (!chat) return { summary: '', mode: 'offline' };
  chat.memory = normalizeMemory(chat.memory, bot);

  const lang = store.settings?.language === 'en' ? 'en' : 'vi';
  const msgs = Array.isArray(chat.messages) ? chat.messages : [];
  const effectiveProvider = getEffectiveProvider();

  if (effectiveProvider === 'offline' || msgs.length < 2) {
    const summary = buildLocalSummary(chat, bot, lang);
    chat.memory.summary = summary;
    chat.memory.lastSummarizedCount = msgs.length;
    return { summary, mode: 'offline' };
  }

  const transcript = msgs.slice(-36).map((m) => {
    const speaker = m.role === 'user' ? (store.profile?.name || 'User') : (bot?.name || 'Assistant');
    return `${speaker}: ${String(m.text || m.content || '').trim()}`;
  }).join('\n');

  const promptLang = lang === 'vi'
    ? 'Hãy tóm tắt ngắn gọn diễn biến cốt truyện chính trong 3–5 câu tiếng Việt mạch lạc, nêu rõ bối cảnh hiện tại, cảm xúc giữa hai nhân vật, sự kiện/món quà/lời hứa quan trọng. Chỉ trả về đoạn tóm tắt, không thêm tiêu đề.'
    : 'Summarize the key plot developments in 3–5 tight English sentences, covering current setting, emotional dynamic, and key events/gifts/promises. Return only the summary text.';

  const reqParams = {
    provider: effectiveProvider,
    model: store.ai.model,
    apiKey: store.ai.apiKey,
    baseUrl: store.ai.baseUrl,
    systemPrompt: `You are a concise story memory chronicler. ${promptLang}`,
    messages: [{ role: 'user', content: transcript }],
    maxTokens: 320,
    temperature: 0.35,
    topP: 0.85,
    signal,
  };

  try {
    const completion = await runCloudCompletion(reqParams);
    const summary = String(completion.text || '').trim();
    if (!summary) throw new Error('Empty summary');
    chat.memory.summary = summary;
    chat.memory.lastSummarizedCount = msgs.length;
    return { summary, mode: 'live' };
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    // Graceful fallback to local summary so user never sees a dead button
    const summary = buildLocalSummary(chat, bot, lang);
    chat.memory.summary = summary;
    chat.memory.lastSummarizedCount = msgs.length;
    return { summary, mode: 'offline' };
  }
}

export async function testAIConnection() {
  const { provider, model, apiKey, baseUrl } = store.ai;
  if (provider === 'auto' && !apiKey?.trim() && !serverAiStatus?.providers?.gemini?.configured) {
    return {
      ok: true,
      message: 'Nova Free Mode v2 sẵn sàng (Memory + Emotion Offline Engine). Nhập khóa Gemini / OpenRouter / Groq để chat AI đám mây thật!',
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
      topP: 0.9,
    });
    return {
      ok: true,
      message: `Kết nối trực tiếp thành công (${targetProvider} · ${model}) — ${Date.now() - start}ms`,
    };
  } catch (err) {
    return { ok: false, message: err.message || 'Không thể kết nối AI provider' };
  }
}
