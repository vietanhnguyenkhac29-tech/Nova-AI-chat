/* ═══════════════════════════════════════════════════
   NOVA AI v3.2 — 5-Tab Settings Interface
   Multi-Persona, AI Backend, Memory & Roleplay,
   3-Color Appearance & Bubble Style, Storage & Backup
   ═══════════════════════════════════════════════════ */

import { AI_PROVIDERS } from '../data/seed.js';
import {
  store, saveState, applyThemeSettings, t,
  exportBackupJson, importBackupJson, resetAllData,
  getStorageUsage, getActivePersona, setActivePersona,
  upsertPersona, deletePersona,
} from '../core/state.js';
import {
  testAIConnection,
  getActiveEngineLabel,
  ROLEPLAY_PRESETS as API_ROLEPLAY_PRESETS,
  RESPONSE_LENGTHS as API_RESPONSE_LENGTHS,
} from '../core/api.js';
import { PRONOUN_PRESETS } from '../core/vietnameseNlp.js';
import { escapeHtml, showConfirm, showToast } from './modal.js';

const TAB_IDS = ['persona', 'ai', 'memory', 'appearance', 'data'];

const ROLEPLAY_PRESETS = Object.values(API_ROLEPLAY_PRESETS || {}).map((p) => ({
  id: p.id,
  labelVi: p.labelVi,
  labelEn: p.labelEn,
  temp: Number(p.temperature),
  topP: Number(p.topP),
  frequencyPenalty: Number(p.frequencyPenalty ?? 0.35),
  presencePenalty: Number(p.presencePenalty ?? 0.25),
}));

const RESPONSE_LENGTHS = Object.values(API_RESPONSE_LENGTHS || {});

const PERSONA_SWATCHES = [
  { hex: '#E84855', labelVi: 'Crimson', labelEn: 'Crimson' },
  { hex: '#E6B873', labelVi: 'Champagne', labelEn: 'Champagne' },
  { hex: '#0E1116', labelVi: 'Obsidian', labelEn: 'Obsidian' },
  { hex: '#CF3241', labelVi: 'Đỏ trầm', labelEn: 'Deep Crimson' },
  { hex: '#A87624', labelVi: 'Đồng vàng', labelEn: 'Antique Gold' },
];

const FREE_KEY_LINKS = [
  {
    id: 'gemini',
    label: 'Google AI Studio',
    badgeVi: 'Miễn phí',
    badgeEn: 'Free',
    url: 'https://aistudio.google.com/apikey',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    badgeVi: ':free',
    badgeEn: ':free',
    url: 'https://openrouter.ai/keys',
  },
  {
    id: 'groq',
    label: 'Groq Console',
    badgeVi: 'Siêu nhanh',
    badgeEn: 'Fast',
    url: 'https://console.groq.com/keys',
  },
];

const NOVA_DEPTHS = [
  { id: 'concise', labelVi: 'Ngắn gọn', labelEn: 'Concise', descVi: 'Nhịp nhanh, đối thoại tự nhiên', descEn: 'Snappy, natural dialogue' },
  { id: 'rich', labelVi: 'Giàu cảm xúc', labelEn: 'Rich', descVi: 'Cân bằng hành động & nội tâm', descEn: 'Balanced action & emotion' },
  { id: 'cinematic', labelVi: 'Điện ảnh', labelEn: 'Cinematic', descVi: 'Miêu tả sâu, giàu hình ảnh', descEn: 'Vivid, immersive narration' },
];

const AUTO_SUM_STEPS = [6, 12, 18, 24, 0];

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

let activeTab = 'persona';
let editingPersonaId = null;
let selectedPersonaColor = '#E84855';

function safeHex(val, fallback = '#E84855') {
  return typeof val === 'string' && HEX_RE.test(val.trim()) ? val.trim() : fallback;
}

function getLang() {
  return store.settings.language === 'en' ? 'en' : 'vi';
}

function readPersonas() {
  if (Array.isArray(store.personas) && store.personas.length) return store.personas;
  const active = getActivePersona?.() || store.profile || {};
  return [{
    id: active.id || 'p_default',
    name: active.name || 'User',
    handle: active.handle || 'user',
    bio: active.bio || '',
    color: safeHex(active.color),
  }];
}

function readActivePersonaId(personas) {
  return store.activePersonaId || getActivePersona?.()?.id || personas[0]?.id || 'p_default';
}

function readStorageStats() {
  try {
    const raw = getStorageUsage?.() || {};
    const usedKB = Number(raw.usedKB ?? raw.kb ?? raw.usedKb ?? (raw.bytes ? raw.bytes / 1024 : 0)) || 0;
    const limitKB = Number(raw.limitKB ?? raw.maxKB ?? raw.maxKb ?? raw.quotaKB ?? 5120) || 5120;
    const percent = raw.percent != null
      ? Number(raw.percent)
      : (limitKB > 0 ? (usedKB / limitKB) * 100 : 0);
    return {
      usedKB: Math.round(usedKB * 10) / 10,
      limitKB: Math.round(limitKB),
      percent: Math.max(0, Math.min(100, Math.round(percent * 10) / 10)),
    };
  } catch {
    return { usedKB: 0, limitKB: 5120, percent: 0 };
  }
}

function needsMissingKeyWarning(prov) {
  if (!prov || !prov.needsKey || prov.id === 'auto' || prov.id === 'lmstudio') return false;
  return !String(store.ai.apiKey || '').trim();
}

function detectRoleplayPreset(temp, topP) {
  const tVal = Number(temp);
  const pVal = Number(topP);
  const match = ROLEPLAY_PRESETS.find(
    (p) => Math.abs(p.temp - tVal) < 0.01 && Math.abs(p.topP - pVal) < 0.01,
  );
  return match ? match.id : '';
}

function tabIcon(id) {
  switch (id) {
    case 'persona':
      return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
    case 'ai':
      return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.2 5.8L20 10l-5.8 2.2L12 18l-2.2-5.8L4 10l5.8-2.2L12 2z"/></svg>';
    case 'memory':
      return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-5.04Z"/><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-5.04Z"/></svg>';
    case 'appearance':
      return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" opacity="0.22"/></svg>';
    default:
      return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>';
  }
}

function getPersonaListHtml(personas, activeId, lang) {
  const canDelete = personas.length > 1;
  return personas.map((p) => {
    const isActive = p.id === activeId;
    const isEditing = p.id === editingPersonaId;
    const color = safeHex(p.color, '#E84855');
    const ink = color.toLowerCase() === '#e6b873' ? '#0E1116' : '#FFFFFF';
    const initial = (p.name || 'U').trim().charAt(0).toUpperCase() || 'U';
    const handle = String(p.handle || 'user').replace(/^@/, '');
    const bio = p.bio || (lang === 'en' ? 'No bio yet.' : 'Chưa có mô tả.');

    return `
      <div class="persona-card ${isActive ? 'active' : ''}" data-persona-switch="${escapeHtml(p.id)}" role="button" tabindex="0">
        <div class="persona-ava" style="background:${escapeHtml(color)};color:${ink}">${escapeHtml(initial)}</div>
        <div class="persona-card-body">
          <div class="persona-card-top">
            <span class="persona-card-name">${escapeHtml(p.name || 'User')}</span>
            <span class="persona-card-handle">@${escapeHtml(handle)}</span>
            ${isActive ? `<span class="persona-active-pill">${lang === 'en' ? 'Active' : 'Đang dùng'}</span>` : ''}
            ${isEditing && !isActive ? `<span class="persona-card-handle">· ${lang === 'en' ? 'Editing' : 'Đang sửa'}</span>` : ''}
          </div>
          <div class="persona-card-bio">${escapeHtml(bio)}</div>
        </div>
        <div class="persona-card-actions">
          <button type="button" class="persona-icon-action" data-persona-edit="${escapeHtml(p.id)}" title="${lang === 'en' ? 'Edit persona' : 'Chỉnh sửa'}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button type="button" class="persona-icon-action danger" data-persona-del="${escapeHtml(p.id)}" ${canDelete ? '' : 'disabled'} title="${canDelete ? (lang === 'en' ? 'Delete persona' : 'Xóa persona') : (lang === 'en' ? 'Keep at least one persona' : 'Cần giữ tối thiểu 1 persona')}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function getStorageMeterHtml(lang) {
  const stats = readStorageStats();
  const barClass = stats.percent >= 85 ? 'danger' : (stats.percent >= 65 ? 'warn' : '');
  const personasCount = readPersonas().length;
  const botsCount = Array.isArray(store.bots) ? store.bots.length : 0;
  const chatsCount = Array.isArray(store.chats) ? store.chats.length : 0;

  return `
    <div class="storage-meter">
      <div class="storage-meter-head">
        <span class="storage-meter-title">${lang === 'en' ? 'Browser Storage (localStorage)' : 'Dung lượng lưu trữ (localStorage)'}</span>
        <span class="storage-meter-val" id="st-storage-val">${stats.usedKB} KB / ${stats.limitKB} KB (${stats.percent}%)</span>
      </div>
      <div class="storage-bar-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${stats.percent}">
        <div class="storage-bar-fill ${barClass}" id="st-storage-bar" style="width:${Math.max(stats.usedKB > 0 ? 2 : 0, stats.percent)}%"></div>
      </div>
      <div class="storage-stats-grid">
        <div class="storage-stat">
          <span class="storage-stat-num">${botsCount}</span>
          <span class="storage-stat-label">${lang === 'en' ? 'Characters' : 'Nhân vật'}</span>
        </div>
        <div class="storage-stat">
          <span class="storage-stat-num">${chatsCount}</span>
          <span class="storage-stat-label">${lang === 'en' ? 'Chats' : 'Cuộc trò chuyện'}</span>
        </div>
        <div class="storage-stat">
          <span class="storage-stat-num">${personasCount}</span>
          <span class="storage-stat-label">Persona</span>
        </div>
      </div>
    </div>
  `;
}

export function syncEngineBadge() {
  const info = getActiveEngineLabel();
  const dot = document.getElementById('sidebar-ai-dot');
  const label = document.getElementById('sidebar-ai-label');
  if (dot) dot.classList.toggle('connected', info.live);
  if (label) label.textContent = info.text;

  const chip = document.getElementById('st-engine-chip');
  const chipText = document.getElementById('st-engine-chip-text');
  if (chip) chip.classList.toggle('live', info.live);
  if (chipText) chipText.textContent = info.text;
}

export function renderSettings({ focusSection = null, onDataChanged } = {}) {
  const page = document.getElementById('page-settings');
  if (!page) return;

  const prevScroll = page.scrollTop;
  if (focusSection && TAB_IDS.includes(focusSection)) {
    activeTab = focusSection;
  }

  const lang = getLang();
  const personas = readPersonas();
  const activePersonaId = readActivePersonaId(personas);
  if (editingPersonaId && editingPersonaId !== '__new__' && !personas.some((p) => p.id === editingPersonaId)) {
    editingPersonaId = activePersonaId;
  }
  if (editingPersonaId === null) {
    editingPersonaId = activePersonaId;
  }
  const editingPersona = editingPersonaId === '__new__'
    ? { id: '', name: '', handle: '', bio: '', color: '#E84855' }
    : (personas.find((p) => p.id === editingPersonaId) || personas[0]);
  selectedPersonaColor = safeHex(editingPersona?.color, '#E84855');

  const activeProv = AI_PROVIDERS.find((p) => p.id === store.ai.provider) || AI_PROVIDERS[0];
  const engineInfo = getActiveEngineLabel();
  const tempVal = Number(store.ai.temperature ?? 0.85);
  const topPVal = Number(store.ai.topP ?? 0.90);
  const freqPenaltyVal = Math.max(0, Math.min(2, Number(store.ai.frequencyPenalty ?? 0.35)));
  const presPenaltyVal = Math.max(0, Math.min(2, Number(store.ai.presencePenalty ?? 0.25)));
  const defaultPronoun = PRONOUN_PRESETS.some((p) => p.key === store.settings.defaultPronoun)
    ? store.settings.defaultPronoun
    : 'auto';
  const activePreset = ROLEPLAY_PRESETS.some((p) => p.id === store.ai.roleplayPreset)
    ? store.ai.roleplayPreset
    : detectRoleplayPreset(tempVal, topPVal);
  const contextDepth = Math.max(8, Math.min(60, parseInt(store.ai.contextDepth, 10) || 30));
  const autoSumEvery = store.ai.autoSummarizeEvery == null ? 12 : Number(store.ai.autoSummarizeEvery);
  const novaDepth = ['concise', 'rich', 'cinematic'].includes(store.ai.novaStyleDepth) ? store.ai.novaStyleDepth : 'rich';
  const emotionSens = Math.max(0.5, Math.min(1.5, Number(store.ai.novaEmotionSensitivity ?? 1.0)));
  const respLen = ['short', 'medium', 'long', 'detailed'].includes(store.ai.responseLength) ? store.ai.responseLength : 'medium';
  const bubbleStyle = store.settings.bubbleStyle === 'novel' ? 'novel' : 'modern';
  const showKeyWarning = needsMissingKeyWarning(activeProv);

  const tabs = [
    { id: 'persona', label: lang === 'en' ? 'Persona' : 'Persona' },
    { id: 'ai', label: lang === 'en' ? 'AI Backend' : 'Kết nối AI' },
    { id: 'memory', label: lang === 'en' ? 'Memory & RP' : 'Trí nhớ & RP' },
    { id: 'appearance', label: lang === 'en' ? 'Appearance' : 'Giao diện' },
    { id: 'data', label: lang === 'en' ? 'Data' : 'Dữ liệu' },
  ];

  page.innerHTML = `
    <div class="page-inner narrow">
      <div class="page-header">
        <div>
          <h1 class="page-title">${escapeHtml(t('settingsTitle'))}</h1>
          <p class="page-subtitle">${escapeHtml(t('settingsSubtitle'))}</p>
        </div>
      </div>

      <!-- 5-TAB NAVIGATION -->
      <nav class="settings-tabs" role="tablist" aria-label="${lang === 'en' ? 'Settings tabs' : 'Các mục cài đặt'}">
        ${tabs.map((tab) => `
          <button
            type="button"
            role="tab"
            class="settings-tab ${activeTab === tab.id ? 'active' : ''}"
            data-st-tab="${tab.id}"
            aria-selected="${activeTab === tab.id ? 'true' : 'false'}"
          >
            ${tabIcon(tab.id)}
            <span>${escapeHtml(tab.label)}</span>
          </button>
        `).join('')}
      </nav>

      <!-- ═══ TAB 1: PERSONA ═══ -->
      <div class="settings-panel ${activeTab === 'persona' ? '' : 'hidden'}" data-st-panel="persona">
        <section class="settings-card">
          <div class="settings-card-title">
            <span>${lang === 'en' ? 'Saved Personas' : 'Danh sách Persona đã lưu'} (${personas.length})</span>
            <button type="button" class="btn btn-ghost btn-sm" id="st-new-persona">
              + ${lang === 'en' ? 'New Persona' : 'Tạo mới'}
            </button>
          </div>
          <div class="setting-desc" style="margin-top:-6px">
            ${lang === 'en'
              ? 'Click a card to switch your active roleplay identity immediately.'
              : 'Nhấn vào thẻ để chuyển nhanh danh tính nhập vai đang dùng.'}
          </div>
          <div class="persona-list" id="st-persona-list">
            ${getPersonaListHtml(personas, activePersonaId, lang)}
          </div>
        </section>

        <section class="settings-card" id="st-persona-form-card">
          <div class="settings-card-title">
            <span id="st-persona-form-title">
              ${editingPersonaId === '__new__'
                ? (lang === 'en' ? 'Create New Persona' : 'Tạo Persona mới')
                : `${lang === 'en' ? 'Edit Persona' : 'Chỉnh sửa Persona'}: ${escapeHtml(editingPersona?.name || '')}`}
            </span>
          </div>

          <div class="profile-header">
            <div class="user-ava lg" id="st-p-preview-ava" style="background:${escapeHtml(selectedPersonaColor)};color:${selectedPersonaColor.toLowerCase() === '#e6b873' ? '#0E1116' : '#FFFFFF'}">
              ${escapeHtml((editingPersona?.name || 'N').trim().charAt(0).toUpperCase() || 'N')}
            </div>
            <div class="profile-meta">
              <div class="profile-name" id="st-p-preview-name">${escapeHtml(editingPersona?.name || (lang === 'en' ? 'New Persona' : 'Persona mới'))}</div>
              <div class="profile-bio" id="st-p-preview-handle">@${escapeHtml((editingPersona?.handle || 'user').replace(/^@/, ''))}</div>
            </div>
          </div>

          <div class="field-grid-2">
            <div class="form-group">
              <label class="form-label" for="st-pname">${lang === 'en' ? 'Display Name' : 'Tên hiển thị'}</label>
              <input id="st-pname" class="field-input" maxlength="40" placeholder="${lang === 'en' ? 'e.g. Traveler' : 'VD: Lữ khách'}" value="${escapeHtml(editingPersona?.name || '')}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="st-phandle">Handle</label>
              <input id="st-phandle" class="field-input" maxlength="30" placeholder="vanhleg" value="${escapeHtml((editingPersona?.handle || '').replace(/^@/, ''))}" />
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="st-pbio">${lang === 'en' ? 'Persona Bio (Sent to AI)' : 'Mô tả Persona (Gửi kèm cho AI)'}</label>
            <textarea id="st-pbio" class="field-textarea" rows="3" maxlength="400" placeholder="${lang === 'en' ? 'How characters perceive you…' : 'Cách các nhân vật nhìn nhận bạn…'}">${escapeHtml(editingPersona?.bio || '')}</textarea>
          </div>

          <div class="form-group">
            <label class="form-label">${lang === 'en' ? 'Accent Swatch (3-Color Palette)' : 'Màu nhấn (Hệ 3 màu)'}</label>
            <div class="swatch-row" id="st-persona-swatches">
              ${PERSONA_SWATCHES.map((sw) => `
                <button type="button" class="accent-swatch ${selectedPersonaColor.toLowerCase() === sw.hex.toLowerCase() ? 'active' : ''}" data-pcolor="${sw.hex}">
                  <span class="accent-swatch-dot" style="background:${sw.hex}"></span>
                  <span>${escapeHtml(lang === 'en' ? sw.labelEn : sw.labelVi)}</span>
                </button>
              `).join('')}
            </div>
          </div>

          <div class="inline-row" style="justify-content:flex-end">
            ${editingPersonaId === '__new__'
              ? `<button type="button" class="btn btn-ghost btn-sm" id="st-cancel-new-persona">${lang === 'en' ? 'Cancel' : 'Hủy'}</button>`
              : ''}
            <button type="button" class="btn btn-primary btn-sm" id="st-save-profile">
              ${editingPersonaId === '__new__'
                ? (lang === 'en' ? 'Create & Activate' : 'Tạo & Kích hoạt')
                : (lang === 'en' ? 'Save Persona' : 'Lưu Persona')}
            </button>
          </div>
        </section>
      </div>

      <!-- ═══ TAB 2: AI BACKEND ═══ -->
      <div class="settings-panel ${activeTab === 'ai' ? '' : 'hidden'}" data-st-panel="ai">
        <section class="settings-card" id="settings-ai-section">
          <div class="settings-card-title">
            <span>${lang === 'en' ? 'AI Backend & Provider' : 'Kết nối AI & Nhà cung cấp'}</span>
            <span class="engine-chip ${engineInfo.live ? 'live' : ''}" id="st-engine-chip">
              <span class="engine-chip-dot"></span>
              <span id="st-engine-chip-text">${escapeHtml(engineInfo.text)}</span>
            </span>
          </div>

          <div class="setting-row stack">
            <label class="setting-label" for="st-provider">${lang === 'en' ? 'AI Provider' : 'Nhà cung cấp AI'}</label>
            <select id="st-provider" class="field-select">
              ${AI_PROVIDERS.map((p) => `
                <option value="${escapeHtml(p.id)}" ${store.ai.provider === p.id ? 'selected' : ''}>${escapeHtml(lang === 'en' ? p.labelEn : p.label)}</option>
              `).join('')}
            </select>
            <div class="setting-desc" id="st-provider-hint">${escapeHtml(lang === 'en' ? activeProv.hintEn : activeProv.hintVi)}</div>
            <div class="quick-links-row" aria-label="${lang === 'en' ? 'Free API key links' : 'Link lấy API key miễn phí'}">
              ${FREE_KEY_LINKS.map((lk) => `
                <a class="key-link-pill ${store.ai.provider === lk.id ? 'active' : ''}" href="${lk.url}" target="_blank" rel="noopener noreferrer">
                  <span>${escapeHtml(lk.label)}</span>
                  <span class="key-link-badge">${escapeHtml(lang === 'en' ? lk.badgeEn : lk.badgeVi)}</span>
                  <span aria-hidden="true">↗</span>
                </a>
              `).join('')}
            </div>
          </div>

          <div class="conn-banner warn ${showKeyWarning ? '' : 'hidden'}" id="st-key-warning">
            <span>⚠️ ${lang === 'en'
              ? `Enter an API key for ${escapeHtml(activeProv.labelEn)} to send live cloud requests, or switch back to Nova Free Mode.`
              : `Vui lòng nhập API key cho ${escapeHtml(activeProv.label)} để chat AI đám mây thật, hoặc chuyển về Nova Free Mode.`}</span>
          </div>

          <div class="setting-row stack ${activeProv.id === 'auto' ? 'hidden' : ''}" id="st-model-row">
            <label class="setting-label" for="st-model">${lang === 'en' ? 'Model ID' : 'Tên Model'}</label>
            <input id="st-model" class="field-input" value="${escapeHtml(store.ai.model)}" placeholder="${escapeHtml(activeProv.defaultModel || '')}" />
            <div class="preset-tags" id="st-model-presets">
              ${(activeProv.presets || []).map((m) => `
                <button type="button" class="preset-tag ${store.ai.model === m ? 'active' : ''}" data-m="${escapeHtml(m)}">${escapeHtml(m)}</button>
              `).join('')}
            </div>
          </div>

          <div class="setting-row stack ${activeProv.needsUrl ? '' : 'hidden'}" id="st-url-row">
            <label class="setting-label" for="st-url">Endpoint URL</label>
            <input id="st-url" class="field-input" value="${escapeHtml(store.ai.baseUrl || '')}" placeholder="${escapeHtml(activeProv.urlPlaceholder || 'http://127.0.0.1:1234')}" />
          </div>

          <div class="setting-row stack ${activeProv.needsKey || activeProv.id === 'gemini' || activeProv.id === 'custom' ? '' : 'hidden'}" id="st-key-row">
            <label class="setting-label" for="st-apikey">
              API Key <span style="font-weight:500;color:var(--text-3)">(${lang === 'en' ? 'stored locally only' : 'chỉ lưu trên trình duyệt của bạn'})</span>
            </label>
            <div class="inline-row">
              <input id="st-apikey" type="password" class="field-input" style="flex:1;min-width:180px" value="${escapeHtml(store.ai.apiKey || '')}" placeholder="${escapeHtml(activeProv.keyPlaceholder || 'API Key…')}" autocomplete="off" />
              <button type="button" class="btn btn-ghost btn-sm" id="st-toggle-key">${lang === 'en' ? 'Show' : 'Hiện'}</button>
            </div>
            <div class="setting-desc">${lang === 'en'
              ? 'For public deployments, store API keys in server .env instead of the browser.'
              : 'Khuyên dùng: khi triển khai công khai hãy đặt khóa trong file .env của server để bảo mật tối đa.'}</div>
          </div>

          <div class="conn-banner" id="st-conn-banner">
            <span id="st-conn-msg">${lang === 'en' ? 'Tap Test Connection to verify your AI provider.' : 'Bấm "Kiểm tra kết nối" để thử AI ngay.'}</span>
            <button type="button" class="btn btn-ghost btn-sm" id="st-test-btn">${lang === 'en' ? 'Test Connection' : 'Kiểm tra kết nối'}</button>
          </div>
        </section>

        <section class="settings-card">
          <div class="settings-card-title">${lang === 'en' ? 'Generation & Roleplay Presets' : 'Preset Nhập vai & Tham số AI'}</div>

          <div class="setting-row stack">
            <div class="setting-label">${lang === 'en' ? 'Roleplay Presets' : 'Preset phong cách'}</div>
            <div class="preset-chip-grid" id="st-rp-presets">
              ${ROLEPLAY_PRESETS.map((pr) => `
                <button type="button" class="preset-chip ${activePreset === pr.id ? 'active' : ''}" data-preset="${pr.id}">
                  <span class="preset-chip-title">${escapeHtml(lang === 'en' ? pr.labelEn : pr.labelVi)}</span>
                  <span class="preset-chip-sub">T ${pr.temp.toFixed(2)} · P ${pr.topP.toFixed(2)}</span>
                </button>
              `).join('')}
            </div>
          </div>

          <div class="field-grid-2">
            <div class="setting-row stack">
              <div class="setting-label">${lang === 'en' ? 'Temperature (Creativity)' : 'Độ sáng tạo (Temperature)'}</div>
              <div class="range-row">
                <input id="st-temp" type="range" min="0" max="1.5" step="0.05" value="${tempVal}" />
                <span class="range-val" id="st-temp-val">${tempVal.toFixed(2)}</span>
              </div>
              <div class="range-scale-labels"><span>0.0</span><span>0.75</span><span>1.5</span></div>
            </div>
            <div class="setting-row stack">
              <div class="setting-label">${lang === 'en' ? 'Top-P (Sampling)' : 'Độ đa dạng (Top-P)'}</div>
              <div class="range-row">
                <input id="st-topp" type="range" min="0.1" max="1.0" step="0.05" value="${topPVal}" />
                <span class="range-val" id="st-topp-val">${topPVal.toFixed(2)}</span>
              </div>
              <div class="range-scale-labels"><span>0.1</span><span>0.55</span><span>1.0</span></div>
            </div>
          </div>

          <div class="field-grid-2">
            <div class="setting-row stack">
              <div class="setting-label">${lang === 'en' ? 'Frequency Penalty (Anti-repeat)' : 'Chống lặp từ (Frequency Penalty)'}</div>
              <div class="range-row">
                <input id="st-freqpen" type="range" min="0" max="1.5" step="0.05" value="${freqPenaltyVal}" />
                <span class="range-val" id="st-freqpen-val">${freqPenaltyVal.toFixed(2)}</span>
              </div>
              <div class="range-scale-labels"><span>0.0</span><span>0.75</span><span>1.5</span></div>
            </div>
            <div class="setting-row stack">
              <div class="setting-label">${lang === 'en' ? 'Presence Penalty (Fresh topics)' : 'Đa dạng ý mới (Presence Penalty)'}</div>
              <div class="range-row">
                <input id="st-prespen" type="range" min="0" max="1.5" step="0.05" value="${presPenaltyVal}" />
                <span class="range-val" id="st-prespen-val">${presPenaltyVal.toFixed(2)}</span>
              </div>
              <div class="range-scale-labels"><span>0.0</span><span>0.75</span><span>1.5</span></div>
            </div>
          </div>
          <div class="setting-desc" style="margin-top:-6px">${lang === 'en'
            ? 'Helps OpenAI-compatible providers (OpenRouter, Groq, Ollama, LM Studio) avoid repeating phrases.'
            : 'Giúp AI (OpenRouter, Groq, Ollama, LM Studio) hạn chế lặp câu và giữ hội thoại tự nhiên hơn.'}</div>

          <div class="field-grid-2">
            <div class="setting-row stack">
              <label class="setting-label" for="st-tokens">${lang === 'en' ? 'Max Tokens' : 'Giới hạn Token'}</label>
              <select id="st-tokens" class="field-select">
                ${[300, 500, 700, 1000, 1500, 2048].map((n) => `
                  <option value="${n}" ${Number(store.ai.maxTokens) === n ? 'selected' : ''}>${n} tokens</option>
                `).join('')}
              </select>
            </div>
            <div class="setting-row stack">
              <label class="setting-label" for="st-resplen">${lang === 'en' ? 'Response Length' : 'Độ dài phản hồi'}</label>
              <select id="st-resplen" class="field-select">
                ${RESPONSE_LENGTHS.map((rl) => `
                  <option value="${rl.id}" ${respLen === rl.id ? 'selected' : ''}>${escapeHtml(lang === 'en' ? rl.labelEn : rl.labelVi)}</option>
                `).join('')}
              </select>
            </div>
          </div>

          <div class="setting-row stack">
            <label class="setting-label" for="st-sys">${lang === 'en' ? 'Global System Prompt (Optional)' : 'Chỉ dẫn bổ sung toàn cục (Tùy chọn)'}</label>
            <textarea id="st-sys" class="field-textarea" rows="3" placeholder="${lang === 'en' ? 'e.g. Always reply in vivid, expressive Vietnamese prose…' : 'VD: Luôn xưng hô tự nhiên, giàu cảm xúc, giữ nhịp truyện cuốn hút…'}">${escapeHtml(store.ai.customSystemPrompt || '')}</textarea>
          </div>
        </section>
      </div>

      <!-- ═══ TAB 3: MEMORY & ROLEPLAY ═══ -->
      <div class="settings-panel ${activeTab === 'memory' ? '' : 'hidden'}" data-st-panel="memory">
        <section class="settings-card">
          <div class="settings-card-title">${lang === 'en' ? 'Story Memory & Context' : 'Trí nhớ & Ngữ cảnh câu chuyện'}</div>

          <div class="setting-row stack">
            <div class="setting-label">${lang === 'en' ? 'Context Depth (Gemini / OpenRouter / Groq)' : 'Độ sâu ngữ cảnh (Gemini / OpenRouter / Groq)'}</div>
            <div class="range-row">
              <input id="st-ctxdepth" type="range" min="8" max="60" step="1" value="${contextDepth}" />
              <span class="range-val" id="st-ctxdepth-val">${contextDepth} ${lang === 'en' ? 'msgs' : 'tin'}</span>
            </div>
            <div class="range-scale-labels"><span>8</span><span>30</span><span>60</span></div>
            <div class="setting-desc">${lang === 'en'
              ? 'Number of recent messages sent to Gemini, OpenRouter, or Groq on each turn. Higher values remember more details but use more tokens.'
              : 'Số tin nhắn gần nhất gửi kèm cho Gemini, OpenRouter hoặc Groq mỗi lượt. Giá trị cao giúp nhớ lâu hơn nhưng tốn thêm token.'}</div>
          </div>

          <div class="setting-row">
            <div class="setting-info">
              <div class="setting-label">${lang === 'en' ? 'Auto-extract & remember story plot' : 'Tự động trích xuất & ghi nhớ cốt truyện'}</div>
              <div class="setting-desc">${lang === 'en'
                ? 'Automatically tracks scene changes, promises, gifts, mood, and relationship affinity.'
                : 'Tự động ghi lại bối cảnh, lời hứa, quà tặng, tâm trạng và độ thân thiết qua từng lượt chat.'}</div>
            </div>
            <label class="toggle"><input type="checkbox" id="st-memauto" ${store.settings.chatMemoryAuto !== false ? 'checked' : ''} /><span class="toggle-track"></span></label>
          </div>

          <div class="setting-row stack">
            <label class="setting-label" for="st-autosum">${lang === 'en' ? 'Auto-Summarize Every' : 'Tự động tóm tắt mỗi'}</label>
            <select id="st-autosum" class="field-select">
              ${AUTO_SUM_STEPS.map((n) => `
                <option value="${n}" ${autoSumEvery === n ? 'selected' : ''}>
                  ${n === 0
                    ? (lang === 'en' ? '0 — Off (Manual only)' : '0 — Tắt (Chỉ tóm tắt thủ công)')
                    : (lang === 'en' ? `${n} messages` : `${n} tin nhắn`)}
                </option>
              `).join('')}
            </select>
            <div class="preset-chip-grid cols-5" id="st-autosum-pills">
              ${AUTO_SUM_STEPS.map((n) => `
                <button type="button" class="preset-chip ${autoSumEvery === n ? 'active' : ''}" data-autosum="${n}">
                  <span class="preset-chip-title">${n === 0 ? (lang === 'en' ? 'Off' : 'Tắt') : `${n}`}</span>
                  <span class="preset-chip-sub">${n === 0 ? 'manual' : (lang === 'en' ? 'msgs' : 'tin')}</span>
                </button>
              `).join('')}
            </div>
          </div>
        </section>

        <section class="settings-card">
          <div class="settings-card-title">${lang === 'en' ? 'Nova Free Mode Tuning' : 'Tinh chỉnh Nova Free Mode'}</div>

          <div class="setting-row stack">
            <div class="setting-label">${lang === 'en' ? 'Narrative Style Depth' : 'Độ sâu phong cách viết'}</div>
            <div class="preset-chip-grid cols-3" id="st-nova-depth">
              ${NOVA_DEPTHS.map((d) => `
                <button type="button" class="preset-chip ${novaDepth === d.id ? 'active' : ''}" data-depth="${d.id}">
                  <span class="preset-chip-title">${escapeHtml(lang === 'en' ? d.labelEn : d.labelVi)}</span>
                  <span class="preset-chip-sub">${escapeHtml(lang === 'en' ? d.descEn : d.descVi)}</span>
                </button>
              `).join('')}
            </div>
          </div>

          <div class="setting-row stack">
            <div class="setting-label">${lang === 'en' ? 'Emotion Sensitivity' : 'Độ nhạy cảm xúc (Emotion Sensitivity)'}</div>
            <div class="range-row">
              <input id="st-emusens" type="range" min="0.5" max="1.5" step="0.05" value="${emotionSens}" />
              <span class="range-val" id="st-emusens-val">${emotionSens.toFixed(2)}×</span>
            </div>
            <div class="range-scale-labels">
              <span>${lang === 'en' ? '0.5× Calm' : '0.5× Ổn định'}</span>
              <span>1.0×</span>
              <span>${lang === 'en' ? '1.5× Expressive' : '1.5× Nhạy cảm'}</span>
            </div>
            <div class="setting-desc">${lang === 'en'
              ? 'Scales how quickly character mood and relationship affinity react to your words in Nova Free Mode.'
              : 'Điều chỉnh tốc độ thay đổi tâm trạng và độ thân thiết của nhân vật theo lời nói của bạn.'}</div>
          </div>

          <div class="setting-row stack">
            <label class="setting-label" for="st-defpronoun">${lang === 'en' ? 'Default Addressing (New Chats)' : 'Xưng hô mặc định (đoạn chat mới)'}</label>
            <select id="st-defpronoun" class="field-select">
              ${PRONOUN_PRESETS.map((p) => `
                <option value="${escapeHtml(p.key)}" ${defaultPronoun === p.key ? 'selected' : ''}>${escapeHtml(p.label)}</option>
              `).join('')}
            </select>
            <div class="setting-desc">${lang === 'en'
              ? 'Applied to new conversations; you can always switch per chat inside the Memory tab or with /pronoun.'
              : 'Áp dụng cho các cuộc trò chuyện mới. Bạn vẫn có thể đổi riêng từng chat trong mục Trí nhớ hoặc gõ /pronoun.'}</div>
          </div>
        </section>
      </div>

      <!-- ═══ TAB 4: APPEARANCE ═══ -->
      <div class="settings-panel ${activeTab === 'appearance' ? '' : 'hidden'}" data-st-panel="appearance">
        <section class="settings-card">
          <div class="settings-card-title">${lang === 'en' ? '3-Color Design System' : 'Hệ 3 màu CSS chủ đạo'}</div>
          <div class="color-showcase">
            <div class="color-tile">
              <span class="color-chip" style="background:var(--c-obsidian)"></span>
              <div>
                <div class="color-chip-label" id="lbl-base">${store.settings.darkMode ? 'Obsidian' : 'Alabaster'}</div>
                <div class="color-chip-hex" id="hex-base">${store.settings.darkMode ? '#0E1116' : '#F5F2EC'}</div>
              </div>
            </div>
            <div class="color-tile">
              <span class="color-chip" style="background:var(--c-crimson)"></span>
              <div>
                <div class="color-chip-label">Crimson</div>
                <div class="color-chip-hex" id="hex-accent">${store.settings.darkMode ? '#E84855' : '#CF3241'}</div>
              </div>
            </div>
            <div class="color-tile">
              <span class="color-chip" style="background:var(--c-champagne)"></span>
              <div>
                <div class="color-chip-label">Champagne</div>
                <div class="color-chip-hex" id="hex-gold">${store.settings.darkMode ? '#E6B873' : '#A87624'}</div>
              </div>
            </div>
          </div>

          <div class="setting-row">
            <div class="setting-info">
              <div class="setting-label">${lang === 'en' ? 'Dark Mode' : 'Chế độ tối'}</div>
              <div class="setting-desc">${lang === 'en' ? 'Switch Obsidian dark / Alabaster light without losing scroll position' : 'Chuyển đổi nền tối Obsidian và sáng Alabaster mượt mà'}</div>
            </div>
            <label class="toggle"><input type="checkbox" id="st-dark" ${store.settings.darkMode ? 'checked' : ''} /><span class="toggle-track"></span></label>
          </div>

          <div class="field-grid-2">
            <div class="setting-row stack">
              <label class="setting-label" for="st-lang">${lang === 'en' ? 'Language' : 'Ngôn ngữ'}</label>
              <select id="st-lang" class="field-select">
                <option value="vi" ${store.settings.language === 'vi' ? 'selected' : ''}>Tiếng Việt</option>
                <option value="en" ${store.settings.language === 'en' ? 'selected' : ''}>English</option>
              </select>
            </div>
            <div class="setting-row stack">
              <label class="setting-label" for="st-font">${lang === 'en' ? 'Chat Font Size' : 'Cỡ chữ tin nhắn'}</label>
              <select id="st-font" class="field-select">
                <option value="sm" ${store.settings.fontSize === 'sm' ? 'selected' : ''}>${lang === 'en' ? 'Small' : 'Nhỏ'}</option>
                <option value="md" ${store.settings.fontSize === 'md' ? 'selected' : ''}>${lang === 'en' ? 'Medium' : 'Vừa'}</option>
                <option value="lg" ${store.settings.fontSize === 'lg' ? 'selected' : ''}>${lang === 'en' ? 'Large' : 'Lớn'}</option>
              </select>
            </div>
          </div>

          <div class="setting-row stack">
            <div class="setting-label">${lang === 'en' ? 'Chat Bubble Style' : 'Kiểu bong bóng chat'}</div>
            <div class="bubble-style-grid" id="st-bubble-style">
              <button type="button" class="bubble-style-card ${bubbleStyle === 'modern' ? 'active' : ''}" data-bubble="modern">
                <div class="bubble-preview" aria-hidden="true">
                  <div class="bp-line bot-modern"></div>
                  <div class="bp-line user-modern"></div>
                </div>
                <div class="bubble-style-title">${lang === 'en' ? 'Modern' : 'Hiện đại (Modern)'}</div>
                <div class="bubble-style-desc">${lang === 'en' ? 'Rounded messenger bubbles with clear contrast.' : 'Bong bóng bo tròn hiện đại, dễ theo dõi hội thoại.'}</div>
              </button>
              <button type="button" class="bubble-style-card ${bubbleStyle === 'novel' ? 'active' : ''}" data-bubble="novel">
                <div class="bubble-preview" aria-hidden="true">
                  <div class="bp-line bot-novel"></div>
                  <div class="bp-line user-novel"></div>
                </div>
                <div class="bubble-style-title">${lang === 'en' ? 'Novel' : 'Tiểu thuyết (Novel)'}</div>
                <div class="bubble-style-desc">${lang === 'en' ? 'Full-width prose paragraphs with subtle accent bar.' : 'Khung văn bản rộng kiểu tiểu thuyết với vạch nhấn tinh tế.'}</div>
              </button>
            </div>
          </div>
        </section>

        <section class="settings-card">
          <div class="settings-card-title">${lang === 'en' ? 'Display & Motion' : 'Hiển thị & Chuyển động'}</div>

          <div class="setting-row">
            <div class="setting-info">
              <div class="setting-label">${lang === 'en' ? 'Compact Grid' : 'Lưới thu gọn'}</div>
              <div class="setting-desc">${lang === 'en' ? 'Display more characters per row' : 'Hiển thị nhiều thẻ nhân vật hơn trên mỗi hàng'}</div>
            </div>
            <label class="toggle"><input type="checkbox" id="st-compact" ${store.settings.compact ? 'checked' : ''} /><span class="toggle-track"></span></label>
          </div>

          <div class="setting-row">
            <div class="setting-info">
              <div class="setting-label">${lang === 'en' ? 'Show Tags on Cards' : 'Hiện thẻ Tag trên ảnh'}</div>
            </div>
            <label class="toggle"><input type="checkbox" id="st-tags" ${store.settings.showTags ? 'checked' : ''} /><span class="toggle-track"></span></label>
          </div>

          <div class="setting-row">
            <div class="setting-info">
              <div class="setting-label">${lang === 'en' ? 'NSFW Blur Filter' : 'Làm mờ nội dung 18+'}</div>
              <div class="setting-desc">${lang === 'en' ? 'Hover card to preview' : 'Di chuột lên ảnh để xem rõ'}</div>
            </div>
            <label class="toggle"><input type="checkbox" id="st-nsfw" ${store.settings.nsfwFilter ? 'checked' : ''} /><span class="toggle-track"></span></label>
          </div>

          <div class="setting-row">
            <div class="setting-info">
              <div class="setting-label">${lang === 'en' ? 'Auto-scroll Chat' : 'Tự động cuộn tin nhắn'}</div>
              <div class="setting-desc">${lang === 'en' ? 'Scroll to the latest reply automatically' : 'Tự cuộn xuống tin nhắn mới nhất khi AI trả lời'}</div>
            </div>
            <label class="toggle"><input type="checkbox" id="st-autoscroll" ${store.settings.autoScroll !== false ? 'checked' : ''} /><span class="toggle-track"></span></label>
          </div>

          <div class="setting-row">
            <div class="setting-info">
              <div class="setting-label">${lang === 'en' ? 'Smooth Typewriter Reveal' : 'Hiệu ứng gõ chữ mượt (Typewriter)'}</div>
              <div class="setting-desc">${lang === 'en' ? 'Reveal new replies smoothly word-by-word (tap bubble to skip)' : 'Hiện phản hồi mới mượt mà từng nhịp chữ (bấm vào bong bóng để bỏ qua)'}</div>
            </div>
            <label class="toggle"><input type="checkbox" id="st-typewriter" ${store.settings.typewriter !== false ? 'checked' : ''} /><span class="toggle-track"></span></label>
          </div>

          <div class="setting-row">
            <div class="setting-info">
              <div class="setting-label">${lang === 'en' ? 'Smart Reply Suggestions' : 'Gợi ý trả lời nhanh (Smart Replies)'}</div>
              <div class="setting-desc">${lang === 'en' ? 'Show 3 contextual Vietnamese quick replies above the composer' : 'Hiện 3 gợi ý trả lời tiếng Việt theo ngữ cảnh ngay trên ô nhập tin'}</div>
            </div>
            <label class="toggle"><input type="checkbox" id="st-smartreplies" ${store.settings.smartReplies !== false ? 'checked' : ''} /><span class="toggle-track"></span></label>
          </div>

          <div class="setting-row">
            <div class="setting-info">
              <div class="setting-label">${lang === 'en' ? 'TTS: Read Spoken Dialogue Only' : 'Đọc giọng Việt lọc hành động *...* (TTS)'}</div>
              <div class="setting-desc">${lang === 'en' ? 'Skip *action* narration and [OOC] tags when reading aloud' : 'Tự động bỏ qua phần mô tả *hành động* và [OOC] khi đọc thành tiếng'}</div>
            </div>
            <label class="toggle"><input type="checkbox" id="st-tts-strip" ${store.settings.ttsAutoStripActions !== false ? 'checked' : ''} /><span class="toggle-track"></span></label>
          </div>

          <div class="setting-row">
            <div class="setting-info">
              <div class="setting-label">${lang === 'en' ? 'Reduce Motion' : 'Giảm hiệu ứng chuyển động'}</div>
              <div class="setting-desc">${lang === 'en' ? 'Minimize transitions and animations' : 'Hạn chế hiệu ứng động để dịu mắt và mượt hơn'}</div>
            </div>
            <label class="toggle"><input type="checkbox" id="st-reducemotion" ${store.settings.reduceMotion ? 'checked' : ''} /><span class="toggle-track"></span></label>
          </div>
        </section>
      </div>

      <!-- ═══ TAB 5: DATA & BACKUP ═══ -->
      <div class="settings-panel ${activeTab === 'data' ? '' : 'hidden'}" data-st-panel="data">
        <section class="settings-card">
          <div class="settings-card-title">${lang === 'en' ? 'Storage Usage' : 'Dung lượng lưu trữ'}</div>
          <div id="st-storage-meter-wrap">${getStorageMeterHtml(lang)}</div>
        </section>

        <section class="settings-card">
          <div class="settings-card-title">${lang === 'en' ? 'Backup & Restore' : 'Sao lưu & Khôi phục'}</div>
          <div class="setting-row stack">
            <div class="setting-desc">
              ${lang === 'en'
                ? 'Export all characters, chats, story memories, personas, and settings as JSON. Your API key is automatically stripped from backups for safety.'
                : 'Xuất toàn bộ nhân vật, lịch sử chat, trí nhớ cốt truyện, persona và cài đặt ra file JSON. Khóa API sẽ tự động được gỡ bỏ khỏi file sao lưu để bảo mật.'}
            </div>
            <div class="inline-row">
              <button type="button" class="btn btn-primary btn-sm" id="st-export-btn">${lang === 'en' ? 'Export Backup (.json)' : 'Xuất sao lưu (.json)'}</button>
              <input type="file" id="st-import-file" accept=".json,application/json" class="hidden" />
              <button type="button" class="btn btn-ghost btn-sm" id="st-import-btn">${lang === 'en' ? 'Import Backup (.json)' : 'Nhập sao lưu (.json)'}</button>
              <button type="button" class="btn btn-danger btn-sm" id="st-reset-btn" style="margin-left:auto">${lang === 'en' ? 'Reset All Data' : 'Đặt lại dữ liệu'}</button>
            </div>
          </div>
        </section>
      </div>
    </div>
  `;

  // Restore scroll position on re-render
  page.scrollTop = prevScroll;

  const refreshStorageMeter = () => {
    const wrap = page.querySelector('#st-storage-meter-wrap');
    if (wrap) wrap.innerHTML = getStorageMeterHtml(getLang());
  };

  // Tab switching (in-place, preserves unsaved form drafts)
  page.querySelectorAll('[data-st-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.stTab;
      if (!TAB_IDS.includes(next)) return;
      activeTab = next;
      page.querySelectorAll('[data-st-tab]').forEach((el) => {
        const isOn = el.dataset.stTab === next;
        el.classList.toggle('active', isOn);
        el.setAttribute('aria-selected', isOn ? 'true' : 'false');
      });
      page.querySelectorAll('[data-st-panel]').forEach((panel) => {
        panel.classList.toggle('hidden', panel.dataset.stPanel !== next);
      });
      if (next === 'data') refreshStorageMeter();
    });
  });

  // ── TAB 1: Multi-Persona Manager ──
  const pnameInp = page.querySelector('#st-pname');
  const phandleInp = page.querySelector('#st-phandle');
  const previewAva = page.querySelector('#st-p-preview-ava');
  const previewName = page.querySelector('#st-p-preview-name');
  const previewHandle = page.querySelector('#st-p-preview-handle');

  const updatePersonaPreview = () => {
    const n = pnameInp?.value.trim() || (lang === 'en' ? 'New Persona' : 'Persona mới');
    const h = (phandleInp?.value.trim() || 'user').replace(/^@/, '');
    if (previewAva) {
      previewAva.textContent = n.charAt(0).toUpperCase() || 'N';
      const hex = safeHex(selectedPersonaColor);
      previewAva.style.background = hex;
      previewAva.style.color = hex.toLowerCase() === '#e6b873' ? '#0E1116' : '#FFFFFF';
    }
    if (previewName) previewName.textContent = n;
    if (previewHandle) previewHandle.textContent = `@${h}`;
  };

  pnameInp?.addEventListener('input', updatePersonaPreview);
  phandleInp?.addEventListener('input', updatePersonaPreview);

  page.querySelectorAll('[data-pcolor]').forEach((sw) => {
    sw.addEventListener('click', () => {
      selectedPersonaColor = safeHex(sw.dataset.pcolor);
      page.querySelectorAll('[data-pcolor]').forEach((b) => {
        b.classList.toggle('active', b === sw);
      });
      updatePersonaPreview();
    });
  });

  page.querySelector('#st-new-persona')?.addEventListener('click', () => {
    editingPersonaId = '__new__';
    renderSettings({ onDataChanged });
    setTimeout(() => page.querySelector('#st-pname')?.focus(), 40);
  });

  page.querySelector('#st-cancel-new-persona')?.addEventListener('click', () => {
    editingPersonaId = readActivePersonaId(readPersonas());
    renderSettings({ onDataChanged });
  });

  page.querySelectorAll('[data-persona-edit]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      editingPersonaId = btn.dataset.personaEdit;
      renderSettings({ onDataChanged });
      page.querySelector('#st-persona-form-card')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  });

  page.querySelectorAll('[data-persona-del]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.personaDel;
      const list = readPersonas();
      if (list.length <= 1) {
        showToast(lang === 'en' ? 'Cannot delete the last persona.' : 'Không thể xóa persona cuối cùng.', 'error');
        return;
      }
      const target = list.find((p) => p.id === id);
      showConfirm({
        title: lang === 'en' ? 'Delete persona?' : 'Xóa persona này?',
        message: lang === 'en'
          ? `Remove "${target?.name || 'Persona'}" permanently?`
          : `Bạn có chắc muốn xóa persona "${target?.name || 'Persona'}"?`,
        onConfirm: () => {
          deletePersona(id);
          saveState();
          applyThemeSettings();
          if (editingPersonaId === id) {
            editingPersonaId = readActivePersonaId(readPersonas());
          }
          onDataChanged?.();
          renderSettings({ onDataChanged });
          showToast(lang === 'en' ? 'Persona deleted.' : 'Đã xóa persona.', 'ok');
        },
      });
    });
  });

  page.querySelectorAll('[data-persona-switch]').forEach((card) => {
    const switchFn = () => {
      const id = card.dataset.personaSwitch;
      if (!id) return;
      setActivePersona(id);
      editingPersonaId = id;
      saveState();
      applyThemeSettings();
      onDataChanged?.();
      renderSettings({ onDataChanged });
      const active = getActivePersona?.() || store.profile;
      showToast(
        lang === 'en' ? `Switched to ${active?.name || 'Persona'}` : `Đã chuyển sang ${active?.name || 'Persona'}`,
        'ok',
      );
    };
    card.addEventListener('click', switchFn);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        switchFn();
      }
    });
  });

  page.querySelector('#st-save-profile')?.addEventListener('click', () => {
    const name = page.querySelector('#st-pname')?.value.trim() || 'User';
    const handle = (page.querySelector('#st-phandle')?.value.trim() || 'user').replace(/^@/, '') || 'user';
    const bio = page.querySelector('#st-pbio')?.value.trim() || '';
    const isCreating = editingPersonaId === '__new__';
    const payload = {
      ...(isCreating ? {} : { id: editingPersonaId }),
      name,
      handle,
      bio,
      color: safeHex(selectedPersonaColor),
    };

    const prevIds = new Set(readPersonas().map((p) => p.id));
    const res = upsertPersona(payload);
    if (isCreating) {
      const createdId = (res && typeof res === 'object' ? res.id : (typeof res === 'string' ? res : null))
        || readPersonas().find((p) => !prevIds.has(p.id))?.id;
      if (createdId) {
        setActivePersona(createdId);
        editingPersonaId = createdId;
      } else {
        editingPersonaId = readActivePersonaId(readPersonas());
      }
    }
    saveState();
    applyThemeSettings();
    onDataChanged?.();
    renderSettings({ onDataChanged });
    showToast(
      isCreating
        ? (lang === 'en' ? 'Persona created & activated!' : 'Đã tạo và kích hoạt Persona!')
        : (lang === 'en' ? 'Persona saved!' : 'Đã lưu Persona!'),
      'ok',
    );
  });

  // ── TAB 2: AI Backend ──
  const syncKeyWarning = () => {
    const warnEl = page.querySelector('#st-key-warning');
    if (!warnEl) return;
    const prov = AI_PROVIDERS.find((x) => x.id === store.ai.provider) || AI_PROVIDERS[0];
    warnEl.classList.toggle('hidden', !needsMissingKeyWarning(prov));
  };

  const syncPresetHighlights = () => {
    const matched = detectRoleplayPreset(store.ai.temperature, store.ai.topP);
    store.ai.roleplayPreset = matched || store.ai.roleplayPreset || 'custom';
    page.querySelectorAll('#st-rp-presets [data-preset]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.preset === matched);
    });
  };

  const provSel = page.querySelector('#st-provider');
  provSel?.addEventListener('change', () => {
    store.ai.provider = provSel.value;
    const p = AI_PROVIDERS.find((x) => x.id === provSel.value) || AI_PROVIDERS[0];
    if (p.defaultModel && p.id !== 'auto') store.ai.model = p.defaultModel;
    saveState();
    syncEngineBadge();
    renderSettings({ focusSection: 'ai', onDataChanged });
  });

  page.querySelector('#st-model')?.addEventListener('input', (e) => {
    store.ai.model = e.target.value.trim();
    page.querySelectorAll('#st-model-presets [data-m]').forEach((b) => {
      b.classList.toggle('active', b.dataset.m === store.ai.model);
    });
    saveState();
    syncEngineBadge();
  });

  page.querySelectorAll('#st-model-presets [data-m]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.ai.model = btn.dataset.m;
      const inp = page.querySelector('#st-model');
      if (inp) inp.value = btn.dataset.m;
      page.querySelectorAll('#st-model-presets [data-m]').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      saveState();
      syncEngineBadge();
    });
  });

  page.querySelector('#st-url')?.addEventListener('input', (e) => {
    store.ai.baseUrl = e.target.value.trim();
    saveState();
  });

  page.querySelector('#st-apikey')?.addEventListener('input', (e) => {
    store.ai.apiKey = e.target.value.trim();
    saveState();
    syncEngineBadge();
    syncKeyWarning();
  });

  page.querySelector('#st-toggle-key')?.addEventListener('click', (e) => {
    const inp = page.querySelector('#st-apikey');
    if (!inp) return;
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    e.currentTarget.textContent = show ? (lang === 'en' ? 'Hide' : 'Ẩn') : (lang === 'en' ? 'Show' : 'Hiện');
  });

  const tempRange = page.querySelector('#st-temp');
  const topPRange = page.querySelector('#st-topp');
  const freqRange = page.querySelector('#st-freqpen');
  const presRange = page.querySelector('#st-prespen');

  page.querySelectorAll('#st-rp-presets [data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = ROLEPLAY_PRESETS.find((p) => p.id === btn.dataset.preset);
      if (!preset) return;
      store.ai.roleplayPreset = preset.id;
      store.ai.temperature = preset.temp;
      store.ai.topP = preset.topP;
      store.ai.frequencyPenalty = preset.frequencyPenalty;
      store.ai.presencePenalty = preset.presencePenalty;
      if (tempRange) tempRange.value = String(preset.temp);
      if (topPRange) topPRange.value = String(preset.topP);
      if (freqRange) freqRange.value = String(preset.frequencyPenalty);
      if (presRange) presRange.value = String(preset.presencePenalty);
      const tValEl = page.querySelector('#st-temp-val');
      const pValEl = page.querySelector('#st-topp-val');
      const fValEl = page.querySelector('#st-freqpen-val');
      const prValEl = page.querySelector('#st-prespen-val');
      if (tValEl) tValEl.textContent = preset.temp.toFixed(2);
      if (pValEl) pValEl.textContent = preset.topP.toFixed(2);
      if (fValEl) fValEl.textContent = preset.frequencyPenalty.toFixed(2);
      if (prValEl) prValEl.textContent = preset.presencePenalty.toFixed(2);
      page.querySelectorAll('#st-rp-presets [data-preset]').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      saveState();
    });
  });

  tempRange?.addEventListener('input', () => {
    const val = Number(tempRange.value);
    store.ai.temperature = val;
    const out = page.querySelector('#st-temp-val');
    if (out) out.textContent = val.toFixed(2);
    syncPresetHighlights();
    saveState();
  });

  topPRange?.addEventListener('input', () => {
    const val = Number(topPRange.value);
    store.ai.topP = val;
    const out = page.querySelector('#st-topp-val');
    if (out) out.textContent = val.toFixed(2);
    syncPresetHighlights();
    saveState();
  });

  freqRange?.addEventListener('input', () => {
    const val = Number(freqRange.value);
    store.ai.frequencyPenalty = val;
    const out = page.querySelector('#st-freqpen-val');
    if (out) out.textContent = val.toFixed(2);
    saveState();
  });

  presRange?.addEventListener('input', () => {
    const val = Number(presRange.value);
    store.ai.presencePenalty = val;
    const out = page.querySelector('#st-prespen-val');
    if (out) out.textContent = val.toFixed(2);
    saveState();
  });

  page.querySelector('#st-tokens')?.addEventListener('change', (e) => {
    store.ai.maxTokens = Number(e.target.value);
    saveState();
  });

  page.querySelector('#st-resplen')?.addEventListener('change', (e) => {
    store.ai.responseLength = e.target.value;
    saveState();
  });

  page.querySelector('#st-sys')?.addEventListener('input', (e) => {
    store.ai.customSystemPrompt = e.target.value;
    saveState();
  });

  page.querySelector('#st-test-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const banner = page.querySelector('#st-conn-banner');
    const msg = page.querySelector('#st-conn-msg');
    btn.disabled = true;
    btn.textContent = '…';
    if (banner) banner.className = 'conn-banner';
    if (msg) msg.textContent = lang === 'en' ? 'Testing connection…' : 'Đang kiểm tra kết nối…';

    const res = await testAIConnection();
    if (banner) banner.className = `conn-banner ${res.ok ? 'ok' : 'err'}`;
    if (msg) msg.textContent = res.message;
    btn.disabled = false;
    btn.textContent = lang === 'en' ? 'Test Connection' : 'Kiểm tra kết nối';
    syncEngineBadge();
  });

  // ── TAB 3: Memory & Roleplay ──
  const ctxRange = page.querySelector('#st-ctxdepth');
  ctxRange?.addEventListener('input', () => {
    const val = parseInt(ctxRange.value, 10) || 30;
    store.ai.contextDepth = val;
    const out = page.querySelector('#st-ctxdepth-val');
    if (out) out.textContent = `${val} ${lang === 'en' ? 'msgs' : 'tin'}`;
    saveState();
  });

  page.querySelector('#st-memauto')?.addEventListener('change', (e) => {
    store.settings.chatMemoryAuto = e.target.checked;
    saveState();
  });

  const autoSumSel = page.querySelector('#st-autosum');
  const setAutoSum = (val) => {
    store.ai.autoSummarizeEvery = val;
    if (autoSumSel) autoSumSel.value = String(val);
    page.querySelectorAll('#st-autosum-pills [data-autosum]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.autosum) === val);
    });
    saveState();
  };
  autoSumSel?.addEventListener('change', () => setAutoSum(Number(autoSumSel.value)));
  page.querySelectorAll('#st-autosum-pills [data-autosum]').forEach((btn) => {
    btn.addEventListener('click', () => setAutoSum(Number(btn.dataset.autosum)));
  });

  page.querySelectorAll('#st-nova-depth [data-depth]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.ai.novaStyleDepth = btn.dataset.depth;
      page.querySelectorAll('#st-nova-depth [data-depth]').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      saveState();
    });
  });

  const emuRange = page.querySelector('#st-emusens');
  emuRange?.addEventListener('input', () => {
    const val = Number(emuRange.value);
    store.ai.novaEmotionSensitivity = val;
    const out = page.querySelector('#st-emusens-val');
    if (out) out.textContent = `${val.toFixed(2)}×`;
    saveState();
  });

  page.querySelector('#st-defpronoun')?.addEventListener('change', (e) => {
    store.settings.defaultPronoun = e.target.value || 'auto';
    saveState();
  });

  // ── TAB 4: Appearance (CRITICAL: in-place Dark/Light update!) ──
  page.querySelector('#st-dark')?.addEventListener('change', (e) => {
    const isDark = e.target.checked;
    store.settings.darkMode = isDark;
    applyThemeSettings();
    saveState();
    const lblBase = page.querySelector('#lbl-base');
    const hexBase = page.querySelector('#hex-base');
    const hexAccent = page.querySelector('#hex-accent');
    const hexGold = page.querySelector('#hex-gold');
    if (lblBase) lblBase.textContent = isDark ? 'Obsidian' : 'Alabaster';
    if (hexBase) hexBase.textContent = isDark ? '#0E1116' : '#F5F2EC';
    if (hexAccent) hexAccent.textContent = isDark ? '#E84855' : '#CF3241';
    if (hexGold) hexGold.textContent = isDark ? '#E6B873' : '#A87624';
  });

  page.querySelector('#st-compact')?.addEventListener('change', (e) => {
    store.settings.compact = e.target.checked;
    applyThemeSettings();
    saveState();
  });

  page.querySelector('#st-tags')?.addEventListener('change', (e) => {
    store.settings.showTags = e.target.checked;
    applyThemeSettings();
    saveState();
  });

  page.querySelector('#st-nsfw')?.addEventListener('change', (e) => {
    store.settings.nsfwFilter = e.target.checked;
    applyThemeSettings();
    saveState();
  });

  page.querySelector('#st-autoscroll')?.addEventListener('change', (e) => {
    store.settings.autoScroll = e.target.checked;
    saveState();
  });

  page.querySelector('#st-typewriter')?.addEventListener('change', (e) => {
    store.settings.typewriter = e.target.checked;
    saveState();
  });

  page.querySelector('#st-smartreplies')?.addEventListener('change', (e) => {
    store.settings.smartReplies = e.target.checked;
    saveState();
  });

  page.querySelector('#st-tts-strip')?.addEventListener('change', (e) => {
    store.settings.ttsAutoStripActions = e.target.checked;
    saveState();
  });

  page.querySelector('#st-reducemotion')?.addEventListener('change', (e) => {
    store.settings.reduceMotion = e.target.checked;
    applyThemeSettings();
    saveState();
  });

  page.querySelector('#st-lang')?.addEventListener('change', (e) => {
    store.settings.language = e.target.value;
    applyThemeSettings();
    saveState();
    onDataChanged?.();
    renderSettings({ onDataChanged });
  });

  page.querySelector('#st-font')?.addEventListener('change', (e) => {
    store.settings.fontSize = e.target.value;
    applyThemeSettings();
    saveState();
  });

  page.querySelectorAll('#st-bubble-style [data-bubble]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.settings.bubbleStyle = btn.dataset.bubble === 'novel' ? 'novel' : 'modern';
      page.querySelectorAll('#st-bubble-style [data-bubble]').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      applyThemeSettings();
      saveState();
    });
  });

  // ── TAB 5: Data & Backup ──
  page.querySelector('#st-export-btn')?.addEventListener('click', () => {
    exportBackupJson();
    showToast(
      lang === 'en' ? 'Backup exported (API key stripped)!' : 'Đã xuất sao lưu (đã gỡ API key)!',
      'ok',
    );
  });

  const impFile = page.querySelector('#st-import-file');
  page.querySelector('#st-import-btn')?.addEventListener('click', () => impFile?.click());
  impFile?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      importBackupJson(await file.text());
      applyThemeSettings();
      syncEngineBadge();
      onDataChanged?.();
      editingPersonaId = null;
      renderSettings({ onDataChanged });
      showToast(lang === 'en' ? 'Backup restored!' : 'Đã khôi phục dữ liệu!', 'ok');
    } catch (err) {
      showToast(err.message || (lang === 'en' ? 'Invalid backup file' : 'File sao lưu không hợp lệ'), 'error');
    }
  });

  page.querySelector('#st-reset-btn')?.addEventListener('click', () => {
    showConfirm({
      title: lang === 'en' ? 'Reset all data?' : 'Đặt lại toàn bộ dữ liệu?',
      message: lang === 'en'
        ? 'Restores default characters and clears custom chats, personas, memories, and settings.'
        : 'Khôi phục nhân vật mặc định và xóa toàn bộ chat, persona, trí nhớ và cài đặt tùy chỉnh.',
      onConfirm: () => {
        resetAllData();
        applyThemeSettings();
        syncEngineBadge();
        onDataChanged?.();
        editingPersonaId = null;
        renderSettings({ onDataChanged });
        showToast(lang === 'en' ? 'Data reset!' : 'Đã đặt lại dữ liệu!', 'ok');
      },
    });
  });

  if (focusSection === 'ai') {
    setTimeout(() => page.querySelector('#settings-ai-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  }
}
