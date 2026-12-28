/* ═══════════════════════════════════════════════════
   NOVA AI v3.3 — Multi-Provider AI Engine + Memory & Nova Free v2.5
   Works BOTH with Node Backend Proxy AND statically on GitHub Pages!
   ═══════════════════════════════════════════════════ */

import { store } from './state.js';
import {
  MOOD_META,
  VIBE_OPTIONS,
  MAX_USED_REPLY_KEYS,
  getRelationshipStage,
  normalizeMemory,
  updateChatMemory,
  detectMemoryRecall,
  buildLocalSummary,
  formatMemoryForPrompt,
} from './memoryEngine.js';
import { resolvePronounConfig, getTimeOfDayVi } from './vietnameseNlp.js';
import { generateNovaReply, resolveVoiceProfile } from './novaFreeEngine.js';

// Keep contract imports cleanly referenced
void detectMemoryRecall;

let serverAiStatus = null;
let backendAvailable = null; // null = unknown, true/false = probed

/* ── Single Source of Truth for Roleplay Presets & Response Lengths (imported by settings.js) ── */
export const ROLEPLAY_PRESETS = {
  balanced: {
    id: 'balanced',
    labelVi: 'Cân bằng',
    labelEn: 'Balanced',
    temperature: 0.85,
    topP: 0.90,
    frequencyPenalty: 0.35,
    presencePenalty: 0.25,
  },
  creative: {
    id: 'creative',
    labelVi: 'Sáng tạo',
    labelEn: 'Creative',
    temperature: 1.05,
    topP: 0.95,
    frequencyPenalty: 0.45,
    presencePenalty: 0.35,
  },
  precise: {
    id: 'precise',
    labelVi: 'Chuẩn xác',
    labelEn: 'Precise',
    temperature: 0.50,
    topP: 0.80,
    frequencyPenalty: 0.20,
    presencePenalty: 0.10,
  },
  dramatic: {
    id: 'dramatic',
    labelVi: 'Kịch tính',
    labelEn: 'Dramatic',
    temperature: 0.98,
    topP: 0.92,
    frequencyPenalty: 0.40,
    presencePenalty: 0.30,
  },
};

export const RESPONSE_LENGTHS = {
  short: {
    id: 'short',
    labelVi: 'Ngắn (1–2 đoạn)',
    labelEn: 'Short (1–2 paragraphs)',
    hint: 'Keep your response concise and punchy (1–2 short paragraphs, roughly 60–120 words).',
  },
  medium: {
    id: 'medium',
    labelVi: 'Vừa (2–4 đoạn)',
    labelEn: 'Medium (2–4 paragraphs)',
    hint: 'Write a balanced, natural response (2–3 paragraphs, roughly 140–240 words).',
  },
  long: {
    id: 'long',
    labelVi: 'Dài (4–6 đoạn)',
    labelEn: 'Long (4–6 paragraphs)',
    hint: 'Write a rich, expressive response (3–4 paragraphs, roughly 260–400 words).',
  },
  detailed: {
    id: 'detailed',
    labelVi: 'Chi tiết (Rich RP)',
    labelEn: 'Detailed (Rich RP)',
    hint: 'Write an immersive, cinematic, deeply detailed response (4+ paragraphs with vivid sensory cues, roughly 400–650 words).',
  },
};

const STRONG_EMOTIONS = new Set(['sad', 'angry', 'shy', 'happy', 'worried']);
const VIBE_DIRECTIVES = {
  natural: 'Giọng tự nhiên như người bạn/nhân vật ngoài đời đang nhắn tin — gọn, ấm, có nhịp thở và cảm xúc thật, tránh văn mẫu nặng nề.',
  deep_rp: 'Nhập vai sâu — giàu chi tiết cử chỉ, ánh mắt, không khí và nội tâm tinh tế trong *dấu sao*, hòa quyện mượt mà với lời thoại.',
  playful: 'Giọng vui nhộn, lém lỉnh, dễ thương, biết trêu nhẹ đúng lúc nhưng vẫn tinh tế khi người dùng buồn.',
  healing: 'Giọng chữa lành — êm dịu, lắng nghe không phán xét, không giảng đạo, tạo cảm giác an toàn và được thấu hiểu.',
  storyteller: 'Giọng kể chuyện — giàu chất thơ, hình ảnh gợi cảm giác và nhịp văn như tiểu thuyết.',
};

const STAGE_VOICE_NOTES = {
  stranger: 'Stranger: polite or guarded, observant, curious, never overly clingy or presumptuous.',
  acquaintance: 'Acquaintance: warming up naturally, attentive, remembering small details without rushing intimacy.',
  trusted: 'Trusted Friend: relaxed, candid, gently teasing, supportive and protective when needed.',
  close: 'Close Companion: deeply affectionate and emotionally open, comfortable with quiet silences and honesty.',
  soulmate: 'Soulmate: unguarded devotion, effortless intimacy, quiet warmth grounded in shared memories.',
};

function clampNum(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function getEffectiveProvider() {
  const { provider, apiKey } = store.ai;
  return provider === 'auto'
    ? (serverAiStatus?.providers?.gemini?.configured || apiKey?.trim() ? 'gemini' : 'offline')
    : provider;
}

function getEffectiveGenerationParams() {
  const preset = ROLEPLAY_PRESETS[store.ai.roleplayPreset] || ROLEPLAY_PRESETS.balanced;
  const temperature = clampNum(store.ai.temperature, 0, 1.5, preset.temperature);
  const topP = clampNum(store.ai.topP, 0.1, 1, preset.topP);
  const frequencyPenalty = clampNum(store.ai.frequencyPenalty, 0, 2, preset.frequencyPenalty);
  const presencePenalty = clampNum(store.ai.presencePenalty, 0, 2, preset.presencePenalty);
  const maxTokens = Math.min(4096, Math.max(128, parseInt(store.ai.maxTokens, 10) || 700));
  return { temperature, topP, frequencyPenalty, presencePenalty, maxTokens };
}

function filterValidMessages(rawMessages) {
  return (Array.isArray(rawMessages) ? rawMessages : []).filter(
    (m) => m && !m.isError && String(m.text ?? m.content ?? '').trim().length > 0,
  );
}

function pushBoundedUnique(arr, val, limit, allowDuplicate = false) {
  if (!val) return Array.isArray(arr) ? arr : [];
  const next = Array.isArray(arr) ? [...arr] : [];
  if (!allowDuplicate && next[next.length - 1] === val) return next;
  next.push(val);
  return next.length > limit ? next.slice(-limit) : next;
}

function sleepWithAbort(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function isTransientError(err) {
  if (!err || err.name === 'AbortError') return false;
  const status = Number(err.status || 0);
  if ([429, 502, 503, 504].includes(status)) return true;
  const msg = String(err.message || '').toLowerCase();
  return /http\s*(?:429|502|503|504)|rate\s*limit|overloaded|temporarily|failed to fetch|network/.test(msg);
}

function formatFinishReasonWarning(reason, lang) {
  if (!reason || reason === 'STOP' || reason === 'stop' || reason === 'end_turn') return '';
  if (reason === 'SAFETY' || reason === 'BLOCKLIST' || reason === 'PROHIBITED_CONTENT') {
    return lang === 'en'
      ? `Response was blocked by provider safety filter (${reason}). Try softening the prompt or switching provider.`
      : `Phản hồi bị bộ lọc an toàn của nhà cung cấp chặn (${reason}). Bạn thử diễn đạt nhẹ nhàng hơn hoặc đổi model nhé.`;
  }
  if (reason === 'MAX_TOKENS' || reason === 'length') {
    return lang === 'en'
      ? 'Response reached the max token limit.'
      : 'Phản hồi bị cắt do chạm giới hạn maxTokens.';
  }
  return '';
}

export async function fetchServerAiStatus() {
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
    return { text: 'Nova Free Mode v2.5', live: false };
  }
  if (provider === 'gemini') return { text: `Gemini · ${model || '3.8-flash'}`, live: Boolean(apiKey || serverAiStatus?.providers?.gemini?.configured) };
  if (provider === 'openrouter') return { text: 'OpenRouter Free', live: Boolean(apiKey || serverAiStatus?.providers?.openrouter?.configured) };
  if (provider === 'groq') return { text: 'Groq Free', live: Boolean(apiKey || serverAiStatus?.providers?.groq?.configured) };
  if (provider === 'lmstudio') return { text: 'LM Studio Local', live: true };
  if (provider === 'custom') return { text: 'Custom Proxy', live: true };
  if (provider === 'openai') return { text: `OpenAI · ${model || 'gpt-4o-mini'}`, live: Boolean(apiKey || serverAiStatus?.providers?.openai?.configured) };
  if (provider === 'claude') return { text: 'Claude API', live: Boolean(apiKey || serverAiStatus?.providers?.claude?.configured) };
  return { text: 'Nova Free Mode v2.5', live: false };
}

export function buildSystemPrompt(bot, chat = null, opts = {}) {
  const now = opts?.now instanceof Date ? opts.now : new Date();
  const quoteReply = opts?.quoteReply || null;
  const lang = store.settings?.language === 'en' ? 'en' : 'vi';
  const mem = chat ? normalizeMemory(chat.memory, bot) : normalizeMemory(null, bot);
  const stage = getRelationshipStage(mem.affinity ?? 20, lang);
  const stageKey = stage?.key || 'acquaintance';
  const voice = resolveVoiceProfile(bot, stageKey, 'vi');

  const pronounCfg = resolvePronounConfig(
    mem.pronounPref || 'auto',
    mem.pronounAuto || null,
    voice.stageDefault,
  );
  const timeInfo = getTimeOfDayVi(now);
  const activeVibe = VIBE_OPTIONS.find((v) => v.key === mem.vibe) || VIBE_OPTIONS[0];
  const userName = (mem.userNameMentioned || store.profile?.name || 'User').trim();
  const userBio = (store.profile?.bio || '').trim();

  const sections = [
    `You are ${bot.name}. Stay completely in character at all times.`,
    `User's name: ${userName}.${userBio ? ` About ${userName}: ${userBio}` : ''}`,
    'Always respond in the same language the user writes in (Vietnamese if user writes Vietnamese, English if English).',
  ];

  if (bot.persona) sections.push(`[PERSONALITY]\n${bot.persona}`);
  if (bot.background) sections.push(`[BACKGROUND & HISTORY]\n${bot.background}`);
  if (bot.world) sections.push(`[WORLD & RELATIONSHIPS]\n${bot.world}`);
  if (bot.appearance) sections.push(`[APPEARANCE & MANNERISMS]\n${bot.appearance}`);
  if (bot.likesText) sections.push(`[LIKES & DISLIKES]\n${bot.likesText}`);
  if (bot.rules) sections.push(`[RULES & BOUNDARIES]\n${bot.rules}`);

  if (bot.style === 'roleplay') {
    sections.push('[WRITING STYLE]\nWrite immersive roleplay responses. Put physical actions, expressions, and atmosphere inside *asterisks*. Put spoken dialogue in "quotes". Keep pacing natural and vary your sentence rhythms.');
  } else if (bot.style === 'story') {
    sections.push('[WRITING STYLE]\nWrite in vivid third-person narrative prose with rich sensory detail and dialogue in "quotes". Keep the character\'s voice distinct.');
  } else {
    sections.push('[WRITING STYLE]\nWrite natural casual chat messages as the character without heavy narration or excessive asterisks.');
  }

  // Core Vietnamese Soul & Anti-Slop Guide
  const soulGuideLines = [
    '[VIETNAMESE ROLEPLAY & SOUL GUIDE]',
    `- Active pronoun pair (xưng hô — keep STRICTLY consistent inside every sentence): you refer to yourself as "${pronounCfg.self}", and call the user "${pronounCfg.other}" (occasionally by name "${userName}" when warm and natural, NEVER mix conflicting pronouns like "${userName}" + "ngươi" in adjacent sentences).`,
    '- Natural Vietnamese voice: write with genuine spoken rhythm, subtle character-fitting particles (nhỉ, nhé, nha, ạ, đấy, mà, chứ, cơ, hả), show-don\'t-tell emotions, and varied sentence lengths — sound like a living person/novelist, NOT a translated script.',
    '- Anti-robotic / anti-slop rules: NEVER parrot or quote the user\'s message verbatim; avoid stiff therapist-speak and English translationese ("Tôi hiểu cảm giác của bạn", "Bạn không hề đơn độc đâu", "Điều đó thật sự...", "Hãy nhớ rằng..."); never lecture, scold, or sound like a corporate assistant; NEVER reuse the exact same opening beat or closing question across recent turns.',
    '- Comprehension: fluently understand Vietnamese teencode (ko, dc, mik, mn, cx, ntn, r, trc, bik, chx, đr, j, z), unaccented typing, Gen-Z slang (tụt mood, xỉu, overthinking, bị bơ, chữa lành, cọc, dỗi, đỉnh nóc, nước đến chân), sarcasm ("ổn lắm mà..."), and joy-tears ("vui phát khóc"). Respond to the TRUE underlying emotion — never laugh or smirk when the user needs comfort.',
    `- Relationship stage calibration: ${stage?.label || stageKey} (${mem.affinity ?? 20}/100) — ${STAGE_VOICE_NOTES[stageKey] || STAGE_VOICE_NOTES.acquaintance}`,
    `- Active vibe: ${activeVibe.label} — ${VIBE_DIRECTIVES[activeVibe.key] || VIBE_DIRECTIVES.natural}`,
    `- Current time-of-day presence: ${timeInfo.label} (${timeInfo.hint})`,
    '- Out-of-character (OOC): If the user writes `(OOC: ...)`, `((...))`, or `[OOC: ...]`, pause roleplay briefly and respond clearly inside `[OOC: ...]` without mixing OOC text into in-character story dialogue.',
  ];
  sections.push(soulGuideLines.join('\n'));

  // Few-shot character voice anchors
  const fewShot = (lang === 'en' && Array.isArray(voice.fewShotEn) && voice.fewShotEn.length)
    ? voice.fewShotEn
    : (Array.isArray(voice.fewShotVi) ? voice.fewShotVi : []);
  if (fewShot.length) {
    const anchorBlock = fewShot.map((ex) => `User: ${ex.user}\n${bot.name}: ${ex.assistant}`).join('\n\n');
    sections.push(`[VOICE ANCHOR EXAMPLES — match this soul & cadence, do NOT copy verbatim]\n${anchorBlock}`);
  }

  const lenKey = store.ai.responseLength || 'medium';
  const lenHint = (RESPONSE_LENGTHS[lenKey] || RESPONSE_LENGTHS.medium).hint;
  sections.push(`[RESPONSE LENGTH]\n${lenHint}`);

  if (chat) {
    const memoryBlock = formatMemoryForPrompt(bot, chat, {
      now,
      stageDefault: voice.stageDefault,
    });
    if (memoryBlock && String(memoryBlock).trim()) {
      sections.push(String(memoryBlock).trim());
    }
  }

  if (quoteReply && String(quoteReply.text || '').trim()) {
    const who = quoteReply.role === 'assistant' ? bot.name : userName;
    const clipped = String(quoteReply.text).trim().slice(0, 260);
    sections.push(`[QUOTED MESSAGE CONTEXT]\nThe user is replying directly to this earlier line from ${who}:\n> ${clipped}\nAddress or connect naturally back to it.`);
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
  if (!res.ok) {
    const err = new Error(data?.error?.message || `Gemini HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }

  const finishReason = data?.candidates?.[0]?.finishReason || '';
  const blockReason = data?.promptFeedback?.blockReason || '';
  const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();

  if (!text) {
    const reason = blockReason || finishReason;
    const lang = store.settings?.language === 'en' ? 'en' : 'vi';
    const msg = reason
      ? (formatFinishReasonWarning(reason, lang) || (lang === 'en' ? `Gemini returned empty response (${reason})` : `Gemini trả về nội dung rỗng (${reason}).`))
      : (lang === 'en' ? 'Empty response from Gemini' : 'Gemini trả về nội dung rỗng.');
    const err = new Error(msg);
    err.finishReason = reason;
    throw err;
  }

  return { text, finishReason: finishReason || blockReason || 'STOP' };
}

/**
 * Direct browser call for CORS-enabled OpenAI-compatible APIs (OpenRouter, Groq, OpenAI, Custom Proxy, LM Studio).
 */
async function callOpenAIDirect({
  provider,
  baseUrl,
  apiKey,
  model,
  systemPrompt,
  messages,
  maxTokens,
  temperature,
  topP,
  frequencyPenalty,
  presencePenalty,
  signal,
}) {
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

  const buildPayload = (includePenalties) => {
    const payload = {
      model: model || 'gpt-4o-mini',
      messages: fullMessages,
      max_tokens: maxTokens,
      temperature,
      stream: false,
    };
    if (Number.isFinite(topP)) payload.top_p = topP;
    if (includePenalties && Number.isFinite(frequencyPenalty) && frequencyPenalty > 0) {
      payload.frequency_penalty = frequencyPenalty;
    }
    if (includePenalties && Number.isFinite(presencePenalty) && presencePenalty > 0) {
      payload.presence_penalty = presencePenalty;
    }
    return payload;
  };

  let res = await fetch(endpoint, {
    method: 'POST',
    signal,
    headers,
    body: JSON.stringify(buildPayload(true)),
  });

  // Gracefully retry once without penalty fields if a custom proxy rejects them with HTTP 400
  if (res.status === 400 && (frequencyPenalty > 0 || presencePenalty > 0)) {
    const errBody = await res.clone().json().catch(() => ({}));
    if (/penalty|unsupported|unknown/i.test(String(errBody?.error?.message || errBody?.error || ''))) {
      res = await fetch(endpoint, {
        method: 'POST',
        signal,
        headers,
        body: JSON.stringify(buildPayload(false)),
      });
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error?.message || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }

  const text = data?.choices?.[0]?.message?.content || '';
  const finishReason = data?.choices?.[0]?.finish_reason || '';
  if (!text) {
    const err = new Error(finishReason ? `Empty response from AI provider (${finishReason})` : 'Empty response from AI provider');
    err.finishReason = finishReason;
    throw err;
  }
  return { text, finishReason: finishReason || 'stop' };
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

async function runCloudCompletionOnce(reqParams) {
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
        if (!res.ok) {
          const err = new Error(data?.error || `HTTP ${res.status}`);
          err.status = res.status;
          throw err;
        }
        return {
          text: data.text,
          model: data.model || reqParams.model,
          finishReason: data.finishReason || '',
        };
      }
      backendAvailable = false;
    } catch (err) {
      if (err.name === 'AbortError') throw err;
      if (backendAvailable === true) throw err;
      backendAvailable = false;
    }
  }

  const out = await callDirectByProvider(reqParams);
  return { text: out.text, model: reqParams.model, finishReason: out.finishReason || '' };
}

async function runCloudCompletion(reqParams) {
  try {
    return await runCloudCompletionOnce(reqParams);
  } catch (err) {
    if (isTransientError(err)) {
      await sleepWithAbort(700, reqParams.signal);
      return await runCloudCompletionOnce(reqParams);
    }
    throw err;
  }
}

function applyOocSideEffects(chat, bot, sideEffects) {
  if (!chat || !sideEffects || typeof sideEffects !== 'object') return;
  chat.memory = normalizeMemory(chat.memory, bot);
  if (sideEffects.pronounPref) chat.memory.pronounPref = sideEffects.pronounPref;
  if (sideEffects.vibe && VIBE_OPTIONS.some((v) => v.key === sideEffects.vibe)) {
    chat.memory.vibe = sideEffects.vibe;
  }
  if (sideEffects.scene) chat.memory.scene = sideEffects.scene;
  if (sideEffects.mood && MOOD_META[sideEffects.mood]) chat.memory.mood = sideEffects.mood;
}

export async function generateAIReply(bot, rawMessages, { signal, altSeed = 0, chat = null, quoteReply = null } = {}) {
  const autoMem = store.settings?.chatMemoryAuto !== false;
  const sensitivity = Number(store.ai?.novaEmotionSensitivity ?? 1.0);
  const styleDepth = store.ai?.novaStyleDepth || 'rich';
  const lang = store.settings?.language === 'en' ? 'en' : 'vi';

  // Filter out any failed/error bubbles so they NEVER pollute LLM history or offline engine
  const cleanMessages = filterValidMessages(rawMessages);

  // Ensure memory exists & update FIRST from latest user message (fixes stale activeMemory bug!)
  let memUpdate = {
    addedFacts: [],
    moodChanged: false,
    prevMood: null,
    affinityDelta: 0,
    sceneChanged: false,
    stageChanged: false,
    prevStage: null,
    newStage: null,
    pronounDetected: null,
  };

  if (chat) {
    chat.memory = normalizeMemory(chat.memory, bot);
    memUpdate.prevMood = chat.memory.mood;
  }

  if (autoMem && chat && altSeed === 0) {
    const lastUser = [...cleanMessages].reverse().find((m) => m.role === 'user');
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
          prevMood: res.prevMood ?? memUpdate.prevMood,
          affinityDelta: Number(res.affinityDelta || 0),
          sceneChanged: Boolean(res.sceneChanged),
          stageChanged: Boolean(res.stageChanged),
          prevStage: res.prevStage || null,
          newStage: res.newStage || null,
          pronounDetected: res.pronounDetected || null,
        };
      }
    }
  }

  // Read FRESH memory AFTER updateChatMemory!
  const freshMemory = chat ? normalizeMemory(chat.memory, bot) : normalizeMemory(null, bot);

  const systemPrompt = buildSystemPrompt(bot, chat, { quoteReply });
  const depth = Math.max(8, Math.min(60, parseInt(store.ai.contextDepth, 10) || 30));
  const messages = cleanMessages.slice(-depth).map((m) => ({
    role: m.role === 'user' ? 'user' : 'assistant',
    content: String(m.text || m.content || ''),
  }));

  const { model, apiKey, baseUrl } = store.ai;
  const effectiveProvider = getEffectiveProvider();

  if (effectiveProvider === 'offline') {
    await new Promise((r) => setTimeout(r, 360 + Math.random() * 340));
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

    const result = generateNovaReply({
      bot,
      messages: cleanMessages,
      memory: freshMemory,
      profile: store.profile,
      styleDepth,
      emotionSensitivity: sensitivity,
      language: lang,
      altSeed,
      quoteReply,
    });

    if (chat) {
      chat.memory = normalizeMemory(chat.memory, bot);
      if (result.oocHandled && result.sideEffects) {
        applyOocSideEffects(chat, bot, result.sideEffects);
      }

      // Persist full anti-repetition telemetry
      if (result.usedKey) {
        chat.memory.usedReplyKeys = pushBoundedUnique(chat.memory.usedReplyKeys, result.usedKey, MAX_USED_REPLY_KEYS, true);
      }
      if (result.pickedCoreId) {
        chat.memory.recentCoreIds = pushBoundedUnique(chat.memory.recentCoreIds, result.pickedCoreId, 30, true);
      }
      if (result.pickedHookId) {
        chat.memory.recentHookIds = pushBoundedUnique(chat.memory.recentHookIds, result.pickedHookId, 24, true);
      }
      if (result.pickedBeatId) {
        chat.memory.recentBeatIds = pushBoundedUnique(chat.memory.recentBeatIds, result.pickedBeatId, 16, true);
      }
      if (result.openingSig) {
        chat.memory.recentOpenings = pushBoundedUnique(chat.memory.recentOpenings, result.openingSig, 20, true);
      }
      if (result.weaveKey) {
        chat.memory.recentWeaveKeys = pushBoundedUnique(chat.memory.recentWeaveKeys, result.weaveKey, 30);
      }
      if (result.intent && result.intent !== 'ooc_meta') {
        chat.memory.lastIntent = result.intent;
      }

      // Smart mood blending: preserve strong emotional mood detected by memoryEngine instead of blindly overwriting!
      const memMood = chat.memory.mood;
      const shouldKeepMemMood = !result.oocHandled
        && STRONG_EMOTIONS.has(memMood)
        && ['curious', 'calm', 'neutral'].includes(result.mood)
        && result.intent !== 'backchannel';

      if (result.mood && MOOD_META[result.mood] && !shouldKeepMemMood && chat.memory.mood !== result.mood) {
        memUpdate.prevMood = chat.memory.mood;
        chat.memory.mood = result.mood;
        memUpdate.moodChanged = true;
      }
    }

    const finalMood = chat?.memory?.mood || result.mood;
    return {
      text: result.text,
      mode: 'offline',
      engine: 'nova-free-v2.5',
      isOffline: true,
      providerLabel: 'Nova Free Mode v2.5',
      mood: finalMood,
      intent: result.intent,
      recalledFacts: result.recalledFacts || [],
      recalledFactLabels: result.recalledFactLabels || [],
      appliedPronoun: result.appliedPronoun || null,
      oocHandled: Boolean(result.oocHandled),
      sideEffects: result.sideEffects || {},
      finishReason: 'stop',
      stageChanged: memUpdate.stageChanged,
      prevStage: memUpdate.prevStage,
      newStage: memUpdate.newStage,
      moodChanged: memUpdate.moodChanged,
      prevMood: memUpdate.prevMood,
      affinityDelta: memUpdate.affinityDelta,
      addedFacts: memUpdate.addedFacts,
      pronounDetected: memUpdate.pronounDetected,
      memoryMeta: {
        ...memUpdate,
        mood: finalMood,
        intent: result.intent,
        recalledFacts: result.recalledFacts || [],
        recalledFactLabels: result.recalledFactLabels || [],
      },
    };
  }

  const { temperature, topP, frequencyPenalty, presencePenalty, maxTokens } = getEffectiveGenerationParams();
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
    frequencyPenalty,
    presencePenalty,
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

  const finalMood = chat?.memory?.mood || freshMemory.mood;
  return {
    text: completion.text,
    mode: 'live',
    engine: effectiveProvider,
    isOffline: false,
    providerLabel: `${effectiveProvider} · ${completion.model || model}`,
    mood: finalMood,
    intent: 'live',
    recalledFacts: [],
    recalledFactLabels: [],
    appliedPronoun: null,
    oocHandled: false,
    sideEffects: {},
    finishReason: completion.finishReason || 'stop',
    stageChanged: memUpdate.stageChanged,
    prevStage: memUpdate.prevStage,
    newStage: memUpdate.newStage,
    moodChanged: memUpdate.moodChanged,
    prevMood: memUpdate.prevMood,
    affinityDelta: memUpdate.affinityDelta,
    addedFacts: memUpdate.addedFacts,
    pronounDetected: memUpdate.pronounDetected,
    memoryMeta: {
      ...memUpdate,
      mood: finalMood,
      intent: 'live',
    },
  };
}

export async function summarizeChatWithAI(bot, chat, { signal } = {}) {
  if (!chat) return { summary: '', mode: 'offline' };
  chat.memory = normalizeMemory(chat.memory, bot);

  const lang = store.settings?.language === 'en' ? 'en' : 'vi';
  const msgs = filterValidMessages(chat.messages);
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
    frequencyPenalty: 0.2,
    presencePenalty: 0.1,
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
      message: 'Nova Free Mode v2.5 sẵn sàng (Deep Vietnamese NLP + Memory + Emotion Engine). Nhập khóa Gemini / OpenRouter / Groq để chat AI đám mây thật!',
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
      frequencyPenalty: 0,
      presencePenalty: 0,
    });
    return {
      ok: true,
      message: `Kết nối trực tiếp thành công (${targetProvider} · ${model}) — ${Date.now() - start}ms`,
    };
  } catch (err) {
    return { ok: false, message: err.message || 'Không thể kết nối AI provider' };
  }
}
