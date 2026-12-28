/* ═══════════════════════════════════════════════════
   NOVA AI v3.2 — State Store, Personas & Safe Persistence
   ═══════════════════════════════════════════════════ */

import { SEED_BOTS, SEED_CHATS, I18N } from '../data/seed.js';
import { createDefaultMemory, normalizeMemory } from './memoryEngine.js';

const STORAGE_KEY = 'nova_v3_state';
const DEFAULT_PERSONA_COLOR = '#E84855';

const DEFAULT_PERSONA = {
  id: 'p_default',
  name: 'Vanhleg',
  handle: 'vanhleg',
  bio: 'Một lữ khách thích khám phá những câu chuyện nhập vai giàu cảm xúc.',
  color: DEFAULT_PERSONA_COLOR,
};

const DEFAULT_STATE = {
  page: 'home',
  filter: 'all',
  sortBy: 'popular',
  searchQuery: '',
  activeChatId: null,
  infoPaneOpen: true,
  favorites: ['b_shenhe'],
  settings: {
    darkMode: true,
    compact: false,
    showTags: true,
    nsfwFilter: true,
    language: 'vi',
    fontSize: 'md',
    bubbleStyle: 'modern',
    reduceMotion: false,
    autoScroll: true,
    chatMemoryAuto: true,
    typewriter: true,
    smartReplies: true,
    ttsAutoStripActions: true,
    defaultPronoun: 'auto',
  },
  personas: [DEFAULT_PERSONA],
  activePersonaId: DEFAULT_PERSONA.id,
  profile: {
    name: DEFAULT_PERSONA.name,
    handle: DEFAULT_PERSONA.handle,
    bio: DEFAULT_PERSONA.bio,
  },
  ai: {
    provider: 'auto',
    model: 'gemini-3.8-flash',
    apiKey: '',
    baseUrl: 'http://127.0.0.1:1234',
    temperature: 0.85,
    topP: 0.9,
    frequencyPenalty: 0.35,
    presencePenalty: 0.25,
    maxTokens: 700,
    contextDepth: 30,
    roleplayPreset: 'balanced',
    responseLength: 'medium',
    autoSummarizeEvery: 12,
    novaStyleDepth: 'rich',
    novaEmotionSensitivity: 1.0,
    customSystemPrompt: '',
  },
  bots: SEED_BOTS,
  chats: SEED_CHATS,
};

function sanitizePersona(raw, fallbackId) {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' && raw.id.trim()
    ? raw.id.trim()
    : (fallbackId || `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
  const name = String(raw.name || 'User').trim().slice(0, 40) || 'User';
  const handle = String(raw.handle || name.toLowerCase().replace(/\s+/g, ''))
    .trim()
    .replace(/^@+/, '')
    .slice(0, 30) || 'user';
  const bio = String(raw.bio || '').trim().slice(0, 400);
  const color = typeof raw.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(raw.color.trim())
    ? raw.color.trim()
    : DEFAULT_PERSONA_COLOR;
  return { id, name, handle, bio, color };
}

function migratePersonas(saved) {
  let personas = [];
  if (Array.isArray(saved?.personas) && saved.personas.length > 0) {
    personas = saved.personas.map((p) => sanitizePersona(p)).filter(Boolean);
  }
  if (personas.length === 0) {
    const legacy = saved?.profile && typeof saved.profile === 'object'
      ? { ...DEFAULT_PERSONA, ...saved.profile, id: DEFAULT_PERSONA.id }
      : DEFAULT_PERSONA;
    personas = [sanitizePersona(legacy, DEFAULT_PERSONA.id)];
  }
  const candidateId = typeof saved?.activePersonaId === 'string' ? saved.activePersonaId : '';
  const active = personas.find((p) => p.id === candidateId) || personas[0];
  return { personas, activePersonaId: active.id };
}

function syncProfileFromPersona(persona) {
  const active = persona || DEFAULT_PERSONA;
  store.profile = {
    name: active.name,
    handle: active.handle,
    bio: active.bio,
  };
}

function migrateBot(bot) {
  if (!bot || typeof bot !== 'object') return null;
  const likesCount = typeof bot.likesCount === 'number'
    ? bot.likesCount
    : (typeof bot.likes === 'number' ? bot.likes : 0);
  const likesText = typeof bot.likesText === 'string'
    ? bot.likesText
    : (typeof bot.likes_data === 'string' ? bot.likes_data : (typeof bot.likes === 'string' ? bot.likes : ''));

  return {
    id: bot.id || `b_${Date.now()}`,
    name: String(bot.name || 'Unnamed'),
    emoji: bot.emoji || '✨',
    avatar: bot.avatar || '',
    color: bot.color || '#E84855',
    category: bot.category || 'anime',
    nsfw: Boolean(bot.nsfw),
    likesCount,
    creator: bot.creator || 'You',
    isCustom: Boolean(bot.isCustom || bot.creator === 'You'),
    tags: Array.isArray(bot.tags) ? bot.tags : [],
    persona: String(bot.persona || ''),
    background: String(bot.background || ''),
    world: String(bot.world || ''),
    appearance: String(bot.appearance || ''),
    likesText: String(likesText || ''),
    rules: String(bot.rules || ''),
    greeting: String(bot.greeting || ''),
    style: ['roleplay', 'chat', 'story'].includes(bot.style) ? bot.style : 'roleplay',
    createdAt: bot.createdAt || Date.now(),
  };
}

function migrateChatMemory(chats, bots) {
  if (!Array.isArray(chats)) return [];
  const botMap = new Map((bots || []).map((b) => [b.id, b]));
  return chats
    .filter((c) => c && typeof c === 'object')
    .map((chat) => ({
      ...chat,
      messages: Array.isArray(chat.messages) ? chat.messages : [],
      memory: normalizeMemory(chat.memory, botMap.get(chat.botId) || null),
    }));
}

function loadInitialState() {
  const fallback = structuredClone(DEFAULT_STATE);
  fallback.chats = migrateChatMemory(fallback.chats, fallback.bots);
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const saved = JSON.parse(raw);

    const bots = Array.isArray(saved.bots) && saved.bots.length
      ? saved.bots.map(migrateBot).filter(Boolean)
      : structuredClone(SEED_BOTS);

    const { personas, activePersonaId } = migratePersonas(saved);
    const activePersona = personas.find((p) => p.id === activePersonaId) || personas[0];
    const chats = Array.isArray(saved.chats)
      ? migrateChatMemory(saved.chats, bots)
      : migrateChatMemory(structuredClone(SEED_CHATS), bots);

    const mergedSettings = { ...DEFAULT_STATE.settings, ...(saved.settings || {}) };
    mergedSettings.bubbleStyle = mergedSettings.bubbleStyle === 'novel' ? 'novel' : 'modern';

    const mergedAi = { ...DEFAULT_STATE.ai, ...(saved.ai || {}) };
    if (typeof saved?.ai?.contextDepth === 'undefined') {
      mergedAi.contextDepth = DEFAULT_STATE.ai.contextDepth;
    }

    return {
      ...structuredClone(DEFAULT_STATE),
      favorites: Array.isArray(saved.favorites) ? saved.favorites : DEFAULT_STATE.favorites,
      settings: mergedSettings,
      personas,
      activePersonaId,
      profile: {
        name: activePersona.name,
        handle: activePersona.handle,
        bio: activePersona.bio,
      },
      ai: mergedAi,
      bots,
      chats,
    };
  } catch {
    return fallback;
  }
}

export const store = loadInitialState();

export function t(key) {
  const lang = store.settings.language === 'en' ? 'en' : 'vi';
  return I18N[lang][key] || I18N.vi[key] || key;
}

export function getActivePersona() {
  if (!Array.isArray(store.personas) || store.personas.length === 0) {
    const migrated = sanitizePersona({ ...DEFAULT_PERSONA, ...(store.profile || {}) }, DEFAULT_PERSONA.id);
    store.personas = [migrated];
    store.activePersonaId = migrated.id;
    syncProfileFromPersona(migrated);
    return migrated;
  }
  const active = store.personas.find((p) => p.id === store.activePersonaId) || store.personas[0];
  store.activePersonaId = active.id;
  syncProfileFromPersona(active);
  return active;
}

export function setActivePersona(id) {
  if (!Array.isArray(store.personas)) return null;
  const target = store.personas.find((p) => p.id === id);
  if (!target) return null;
  store.activePersonaId = target.id;
  syncProfileFromPersona(target);
  return target;
}

export function upsertPersona(data) {
  if (!data || typeof data !== 'object') return null;
  if (!Array.isArray(store.personas)) store.personas = [];

  const existingIdx = data.id
    ? store.personas.findIndex((p) => p.id === data.id)
    : -1;

  let saved;
  if (existingIdx >= 0) {
    saved = sanitizePersona({ ...store.personas[existingIdx], ...data }, store.personas[existingIdx].id);
    store.personas[existingIdx] = saved;
  } else {
    saved = sanitizePersona(data);
    store.personas.push(saved);
  }

  if (data.activate === true || store.personas.length === 1 || store.activePersonaId === saved.id) {
    store.activePersonaId = saved.id;
    syncProfileFromPersona(saved);
  }
  return saved;
}

export function deletePersona(id) {
  if (!Array.isArray(store.personas) || store.personas.length <= 1) return false;
  const idx = store.personas.findIndex((p) => p.id === id);
  if (idx < 0) return false;
  store.personas.splice(idx, 1);
  if (store.activePersonaId === id) {
    const next = store.personas[0];
    store.activePersonaId = next.id;
    syncProfileFromPersona(next);
  }
  return true;
}

export function ensureChatMemory(chat) {
  if (!chat || typeof chat !== 'object') return createDefaultMemory(null);
  const bot = getBot(chat.botId);
  chat.memory = normalizeMemory(chat.memory, bot);
  return chat.memory;
}

let saveErrorHandler = null;
let lastSaveErrorAt = 0;

export function setSaveErrorHandler(fn) {
  saveErrorHandler = typeof fn === 'function' ? fn : null;
}

export function saveState() {
  try {
    const active = getActivePersona();
    syncProfileFromPersona(active);
    const payload = {
      favorites: store.favorites,
      settings: store.settings,
      personas: store.personas,
      activePersonaId: store.activePersonaId,
      profile: store.profile,
      ai: store.ai,
      bots: store.bots,
      chats: store.chats,
    };
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    }
    return true;
  } catch (err) {
    console.warn('[NOVA] Failed to persist state:', err.message);
    const now = Date.now();
    if (now - lastSaveErrorAt > 4000) {
      lastSaveErrorAt = now;
      const isQuota = err?.name === 'QuotaExceededError' || /quota/i.test(String(err?.message || ''));
      const lang = store.settings?.language === 'en' ? 'en' : 'vi';
      const message = isQuota
        ? (lang === 'en'
          ? 'Browser storage is full! Export backup (.json) and delete old chats.'
          : 'Bộ nhớ trình duyệt đã đầy! Hãy xuất sao lưu (.json) và xóa bớt chat cũ.')
        : (lang === 'en'
          ? 'Could not save data locally.'
          : 'Không thể lưu dữ liệu vào trình duyệt.');
      if (saveErrorHandler) {
        try { saveErrorHandler({ message, isQuota, error: err }); } catch { /* ignore */ }
      }
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent !== 'undefined') {
        try {
          window.dispatchEvent(new CustomEvent('nova:storage-error', { detail: { message, isQuota } }));
        } catch { /* ignore */ }
      }
    }
    return false;
  }
}

export function getStorageUsage() {
  const limitKB = 5120;
  let usedBytes = 0;
  let stateBytes = 0;
  try {
    if (typeof localStorage !== 'undefined') {
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (!key) continue;
        const val = localStorage.getItem(key) || '';
        const entryBytes = (key.length + val.length) * 2;
        usedBytes += entryBytes;
        if (key === STORAGE_KEY) stateBytes = entryBytes;
      }
    }
  } catch {
    try {
      const est = JSON.stringify({
        favorites: store.favorites,
        settings: store.settings,
        personas: store.personas,
        activePersonaId: store.activePersonaId,
        profile: store.profile,
        ai: store.ai,
        bots: store.bots,
        chats: store.chats,
      }).length * 2;
      usedBytes = est;
      stateBytes = est;
    } catch { /* ignore */ }
  }
  const usedKB = Number((usedBytes / 1024).toFixed(1));
  const stateKB = Number((stateBytes / 1024).toFixed(1));
  const percent = Math.min(100, Number(((usedKB / limitKB) * 100).toFixed(1)));
  return {
    usedBytes,
    usedKB,
    stateKB,
    limitKB,
    percent,
    chatsCount: Array.isArray(store.chats) ? store.chats.length : 0,
    botsCount: Array.isArray(store.bots) ? store.bots.length : 0,
    personasCount: Array.isArray(store.personas) ? store.personas.length : 0,
  };
}

export function applyThemeSettings() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', store.settings.darkMode ? 'dark' : 'light');
  root.setAttribute('data-compact', store.settings.compact ? 'true' : 'false');
  root.setAttribute('data-show-tags', store.settings.showTags ? 'true' : 'false');
  root.setAttribute('data-nsfw-filter', store.settings.nsfwFilter ? 'true' : 'false');
  root.setAttribute('data-font-size', store.settings.fontSize || 'md');
  root.setAttribute('data-bubble-style', store.settings.bubbleStyle === 'novel' ? 'novel' : 'modern');
  root.setAttribute('data-reduce-motion', store.settings.reduceMotion ? 'true' : 'false');
  root.setAttribute('lang', store.settings.language || 'vi');

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute('content', store.settings.darkMode ? '#0E1116' : '#F5F2EC');
  }

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });

  const active = getActivePersona();
  const name = active.name || store.profile.name || 'User';
  const handle = `@${(active.handle || store.profile.handle || 'user').replace(/^@/, '')}`;
  const initial = name.trim().charAt(0).toUpperCase() || 'V';

  const sAva = document.getElementById('sidebar-user-ava');
  const mAva = document.getElementById('mobile-user-ava');
  const sName = document.getElementById('sidebar-user-name');
  const sHandle = document.getElementById('sidebar-user-handle');
  if (sAva) sAva.textContent = initial;
  if (mAva) mAva.textContent = initial;
  if (sName) sName.textContent = name;
  if (sHandle) sHandle.textContent = handle;
}

export function getBot(botId) {
  return store.bots.find((b) => b.id === botId) || null;
}

export function getChat(chatId) {
  return store.chats.find((c) => c.id === chatId) || null;
}

export function getTimeLabel() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatNumber(n) {
  const val = Number(n) || 0;
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(val);
}

/**
 * Compress uploaded image files via Canvas so localStorage never overflows.
 */
export function compressImageFile(file, maxSize = 420, quality = 0.8) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      return reject(new Error('File phải là hình ảnh'));
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh'));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Ảnh không hợp lệ'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

export function exportBackupJson() {
  const active = getActivePersona();
  syncProfileFromPersona(active);
  const safeChats = (store.chats || []).map((chat) => ({
    ...chat,
    memory: normalizeMemory(chat.memory, getBot(chat.botId)),
  }));
  const payload = {
    version: '3.3.0',
    exportedAt: new Date().toISOString(),
    favorites: store.favorites,
    settings: store.settings,
    personas: store.personas,
    activePersonaId: store.activePersonaId,
    profile: store.profile,
    ai: { ...store.ai, apiKey: '' },
    bots: store.bots,
    chats: safeChats,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `nova-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function importBackupJson(jsonText) {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object') throw new Error('Invalid JSON backup');
  if (Array.isArray(parsed.bots)) {
    store.bots = parsed.bots.map(migrateBot).filter(Boolean);
  }
  if (Array.isArray(parsed.chats)) {
    store.chats = migrateChatMemory(parsed.chats, store.bots);
  }
  if (Array.isArray(parsed.favorites)) store.favorites = parsed.favorites;

  if (Array.isArray(parsed.personas) || parsed.profile) {
    const { personas, activePersonaId } = migratePersonas(parsed);
    store.personas = personas;
    store.activePersonaId = activePersonaId;
    const active = personas.find((p) => p.id === activePersonaId) || personas[0];
    syncProfileFromPersona(active);
  }

  if (parsed.settings && typeof parsed.settings === 'object') {
    store.settings = { ...DEFAULT_STATE.settings, ...store.settings, ...parsed.settings };
    store.settings.bubbleStyle = store.settings.bubbleStyle === 'novel' ? 'novel' : 'modern';
    if (typeof store.settings.typewriter !== 'boolean') store.settings.typewriter = true;
    if (typeof store.settings.smartReplies !== 'boolean') store.settings.smartReplies = true;
    if (typeof store.settings.ttsAutoStripActions !== 'boolean') store.settings.ttsAutoStripActions = true;
    if (typeof store.settings.defaultPronoun !== 'string' || !store.settings.defaultPronoun) {
      store.settings.defaultPronoun = 'auto';
    }
  }
  if (parsed.ai && typeof parsed.ai === 'object') {
    const currentKey = store.ai.apiKey || '';
    store.ai = { ...DEFAULT_STATE.ai, ...store.ai, ...parsed.ai };
    if (!Number.isFinite(Number(store.ai.frequencyPenalty))) store.ai.frequencyPenalty = DEFAULT_STATE.ai.frequencyPenalty;
    if (!Number.isFinite(Number(store.ai.presencePenalty))) store.ai.presencePenalty = DEFAULT_STATE.ai.presencePenalty;
    if (!parsed.ai.apiKey && currentKey) store.ai.apiKey = currentKey;
  }
  saveState();
}

export function resetAllData() {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(STORAGE_KEY);
  }
  const fresh = structuredClone(DEFAULT_STATE);
  fresh.chats = migrateChatMemory(fresh.chats, fresh.bots);
  Object.keys(fresh).forEach((k) => { store[k] = fresh[k]; });
  syncProfileFromPersona(store.personas[0]);
  saveState();
}

