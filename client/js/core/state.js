/* ═══════════════════════════════════════════════════
   NOVA AI v3.0 — State Store & Safe Persistence
   ═══════════════════════════════════════════════════ */

import { SEED_BOTS, SEED_CHATS, I18N } from '../data/seed.js';

const STORAGE_KEY = 'nova_v3_state';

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
  },
  profile: {
    name: 'Vanhleg',
    handle: 'vanhleg',
    bio: 'Một lữ khách thích khám phá những câu chuyện nhập vai giàu cảm xúc.',
  },
  ai: {
    provider: 'auto',
    model: 'gemini-3.8-flash',
    apiKey: '',
    baseUrl: 'http://127.0.0.1:1234',
    temperature: 0.85,
    maxTokens: 700,
    contextDepth: 20,
    customSystemPrompt: '',
  },
  bots: SEED_BOTS,
  chats: SEED_CHATS,
};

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
    likesText,
    creator: bot.creator || 'You',
    isCustom: Boolean(bot.isCustom || bot.creator === 'You'),
    tags: Array.isArray(bot.tags) ? bot.tags : [],
    persona: String(bot.persona || ''),
    background: String(bot.background || ''),
    world: String(bot.world || ''),
    appearance: String(bot.appearance || ''),
    rules: String(bot.rules || ''),
    greeting: String(bot.greeting || ''),
    style: ['roleplay', 'chat', 'story'].includes(bot.style) ? bot.style : 'roleplay',
    createdAt: bot.createdAt || Date.now(),
  };
}

function loadInitialState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const saved = JSON.parse(raw);

    const bots = Array.isArray(saved.bots) && saved.bots.length
      ? saved.bots.map(migrateBot).filter(Boolean)
      : structuredClone(SEED_BOTS);

    return {
      ...structuredClone(DEFAULT_STATE),
      favorites: Array.isArray(saved.favorites) ? saved.favorites : DEFAULT_STATE.favorites,
      settings: { ...DEFAULT_STATE.settings, ...(saved.settings || {}) },
      profile: { ...DEFAULT_STATE.profile, ...(saved.profile || {}) },
      ai: { ...DEFAULT_STATE.ai, ...(saved.ai || {}) },
      bots,
      chats: Array.isArray(saved.chats) ? saved.chats : structuredClone(SEED_CHATS),
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

export const store = loadInitialState();

export function t(key) {
  const lang = store.settings.language === 'en' ? 'en' : 'vi';
  return I18N[lang][key] || I18N.vi[key] || key;
}

export function saveState() {
  try {
    const payload = {
      favorites: store.favorites,
      settings: store.settings,
      profile: store.profile,
      ai: store.ai,
      bots: store.bots,
      chats: store.chats,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch (err) {
    console.warn('[NOVA] Failed to persist state:', err.message);
    return false;
  }
}

export function applyThemeSettings() {
  const root = document.documentElement;
  root.setAttribute('data-theme', store.settings.darkMode ? 'dark' : 'light');
  root.setAttribute('data-compact', store.settings.compact ? 'true' : 'false');
  root.setAttribute('data-show-tags', store.settings.showTags ? 'true' : 'false');
  root.setAttribute('data-nsfw-filter', store.settings.nsfwFilter ? 'true' : 'false');
  root.setAttribute('data-font-size', store.settings.fontSize || 'md');
  root.setAttribute('lang', store.settings.language || 'vi');

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });

  const name = store.profile.name || 'User';
  const handle = `@${(store.profile.handle || 'user').replace(/^@/, '')}`;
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
  const blob = new Blob(
    [JSON.stringify({ version: '3.0.0', exportedAt: new Date().toISOString(), ...store, ai: { ...store.ai, apiKey: '' } }, null, 2)],
    { type: 'application/json' }
  );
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
  if (Array.isArray(parsed.bots)) store.bots = parsed.bots.map(migrateBot).filter(Boolean);
  if (Array.isArray(parsed.chats)) store.chats = parsed.chats;
  if (Array.isArray(parsed.favorites)) store.favorites = parsed.favorites;
  if (parsed.profile) store.profile = { ...store.profile, ...parsed.profile };
  if (parsed.settings) store.settings = { ...store.settings, ...parsed.settings };
  saveState();
}

export function resetAllData() {
  localStorage.removeItem(STORAGE_KEY);
  const fresh = structuredClone(DEFAULT_STATE);
  Object.keys(fresh).forEach((k) => { store[k] = fresh[k]; });
  saveState();
}
