/* ═══════════════════════════════════════════════════
   NOVA AI v3.3 — Split-Pane Chat Room & Live Memory
   Features: Copy, Edit, Delete, Regenerate, Swipe (< 1/3 >),
   Reactions, Star/Pin, Quote-Reply, Vietnamese TTS, Search,
   Slash Commands, Smart Replies, Quick RP Insert, Typewriter,
   Pronoun/Vibe Switcher, Moment Timeline, .md/.json Export
   ═══════════════════════════════════════════════════ */

import { store, saveState, getBot, getChat, getTimeLabel, ensureChatMemory } from '../core/state.js';
import {
  FACT_CATEGORIES,
  VIBE_OPTIONS,
  MOOD_META,
  getRelationshipStage,
  addManualFact,
  removeFact,
} from '../core/memoryEngine.js';
import { PRONOUN_PRESETS, getTimeOfDayVi } from '../core/vietnameseNlp.js';
import { generateSmartReplies } from '../core/novaFreeEngine.js';
import { generateAIReply, getActiveEngineLabel, summarizeChatWithAI } from '../core/api.js';
import { escapeHtml, formatRoleplayText, stripMarkdownPreview, showConfirm, showToast } from './modal.js';
import {
  RP_SYNTAX_ITEMS,
  createSlashPopoverController,
  renderSmartRepliesHtml,
  wrapTextareaSelection,
  renderReactionPickerHtml,
  renderMessageReactionsHtml,
  createSearchController,
  isTtsAvailable,
  speakTextVi,
  stopSpeaking,
  getActiveTtsMsgId,
  getCharacterTypingLabel,
} from './chatExtras.js';

let activeAbort = null;
let editingMsgId = null;
let reactionPickerMsgId = null;
let quoteReplyDraft = null;
let lastSmartReplies = [];
let lastIntent = '';
let isGenerating = false;
let isSummarizing = false;
let mobileInfoOpen = false;
let activeInfoTab = 'profile';
let callbacks = {};
let slashCtrl = null;
let searchCtrl = null;
let typewriterTimer = null;
let typewriterMsgId = null;
let typewriterFullText = '';
let storageListenerBound = false;
let outsideClickBound = false;

function bindGlobalListenersOnce() {
  if (!storageListenerBound) {
    storageListenerBound = true;
    window.addEventListener('nova:storage-error', (e) => {
      const msg = e?.detail?.message || 'Không thể lưu dữ liệu vào trình duyệt.';
      showToast(msg, 'error', 4200);
    });
  }
  if (!outsideClickBound) {
    outsideClickBound = true;
    document.addEventListener('click', (e) => {
      if (!isChatOpen()) return;
      if (reactionPickerMsgId && !e.target.closest('.reaction-picker') && !e.target.closest('[data-act="react"]')) {
        reactionPickerMsgId = null;
        document.querySelectorAll('.reaction-picker').forEach((el) => el.remove());
      }
      const rpPop = document.getElementById('rp-syntax-popover');
      if (rpPop && !rpPop.classList.contains('hidden') && !e.target.closest('#rp-syntax-popover') && !e.target.closest('#rp-insert-btn')) {
        rpPop.classList.add('hidden');
      }
      const expMenu = document.getElementById('chat-export-menu');
      if (expMenu && !expMenu.classList.contains('hidden') && !e.target.closest('.chat-export-wrap')) {
        expMenu.classList.add('hidden');
      }
    });
  }
}

function getLang() {
  return store.settings.language === 'en' ? 'en' : 'vi';
}

function getMoodInfo(moodKey, lang) {
  const resolvedKey = MOOD_META?.[moodKey] ? moodKey : (MOOD_META?.calm ? 'calm' : 'neutral');
  const fallback = { labelVi: 'Bình tĩnh', labelEn: 'Calm', emoji: '😌' };
  const meta = MOOD_META?.[resolvedKey] || fallback;
  return {
    key: resolvedKey,
    emoji: meta.emoji || '😌',
    label: lang === 'en' ? (meta.labelEn || meta.labelVi || 'Calm') : (meta.labelVi || meta.labelEn || 'Bình tĩnh'),
    tone: String(resolvedKey || 'calm').replace(/[^a-z0-9_-]/gi, '').toLowerCase(),
  };
}

function getCategoryLabel(category, lang) {
  const key = String(category || 'note').toLowerCase();
  const found = FACT_CATEGORIES.find((c) => c.key === key);
  if (found) return lang === 'en' ? (found.en || found.label) : (found.vi || found.label);
  return key.charAt(0).toUpperCase() + key.slice(1);
}

function getPronounLabel(key, lang) {
  const found = PRONOUN_PRESETS.find((p) => p.key === key);
  if (!found) return lang === 'en' ? 'Auto' : 'Tự động';
  return found.key === 'auto' ? (lang === 'en' ? 'Auto' : 'Tự động') : found.label;
}

function getVibeLabel(key, lang) {
  const found = VIBE_OPTIONS.find((v) => v.key === key);
  if (!found) return lang === 'en' ? 'Natural' : 'Tự nhiên';
  return lang === 'en' ? (found.labelEn || found.label) : found.label;
}

function getStageInfo(affinity, lang) {
  const safeVal = Math.max(0, Math.min(100, Math.round(Number(affinity) || 0)));
  const stage = getRelationshipStage?.(safeVal, lang) || {
    key: 'acquaintance',
    label: lang === 'en' ? 'Acquaintance' : 'Quen biết',
    minAt: 0,
    nextAt: 100,
    percent: safeVal,
  };
  return { score: safeVal, ...stage };
}

function formatMemoryValue(raw) {
  if (raw == null) return '';
  return String(raw).trim();
}

function stopTypewriter(finishRender = false) {
  if (typewriterTimer) {
    clearTimeout(typewriterTimer);
    typewriterTimer = null;
  }
  const id = typewriterMsgId;
  const full = typewriterFullText;
  typewriterMsgId = null;
  typewriterFullText = '';
  if (finishRender && id) {
    const msgEl = document.querySelector(`.msg[data-msg-id="${CSS.escape(id)}"]`);
    const bubbleEl = msgEl?.querySelector('.msg-bubble');
    if (msgEl) msgEl.classList.remove('is-typing');
    if (bubbleEl) bubbleEl.innerHTML = formatRoleplayText(full);
  }
}

function startTypewriterReveal(msgId, fullText) {
  stopTypewriter(false);
  const text = String(fullText || '');
  if (!text || store.settings.typewriter === false || store.settings.reduceMotion) return;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const msgEl = document.querySelector(`.msg[data-msg-id="${CSS.escape(msgId)}"]`);
  const bubbleEl = msgEl?.querySelector('.msg-bubble');
  if (!msgEl || !bubbleEl) return;

  typewriterMsgId = msgId;
  typewriterFullText = text;
  msgEl.classList.add('is-typing');

  const chunks = text.split(/(\s+)/);
  let cursor = 0;
  let built = '';

  const finishOnClick = () => {
    stopTypewriter(true);
    bubbleEl.removeEventListener('click', finishOnClick);
  };
  bubbleEl.addEventListener('click', finishOnClick);

  const step = () => {
    if (typewriterMsgId !== msgId) return;
    // Reveal 1–2 word chunks smoothly (~16ms tick)
    const batch = text.length > 420 ? 4 : (text.length > 220 ? 3 : 2);
    for (let i = 0; i < batch && cursor < chunks.length; i += 1) {
      built += chunks[cursor];
      cursor += 1;
    }
    if (cursor >= chunks.length) {
      bubbleEl.removeEventListener('click', finishOnClick);
      stopTypewriter(true);
      searchCtrl?.reapply();
      return;
    }
    bubbleEl.innerHTML = `${formatRoleplayText(built)}<span class="tw-cursor" aria-hidden="true"></span>`;
    scrollBottom(false);
    typewriterTimer = setTimeout(step, 18);
  };

  bubbleEl.innerHTML = '<span class="tw-cursor" aria-hidden="true"></span>';
  typewriterTimer = setTimeout(step, 18);
}

export function openChatRoom(chatId, opts = {}) {
  bindGlobalListenersOnce();
  callbacks = opts;
  const chat = getChat(chatId);
  if (!chat) return;
  const bot = getBot(chat.botId);
  if (!bot) return;

  stopTypewriter(false);
  stopSpeaking();
  ensureChatMemory(chat);

  store.activeChatId = chatId;
  editingMsgId = null;
  reactionPickerMsgId = null;
  quoteReplyDraft = null;
  mobileInfoOpen = false;
  isSummarizing = false;

  const overlay = document.getElementById('chat-overlay');
  if (!overlay) return;

  overlay.setAttribute('aria-hidden', 'false');
  renderChatShell(chat, bot);
  refreshSmartReplies(chat, bot);
  overlay.classList.add('open');
  scrollBottom(false, true);

  setTimeout(() => overlay.querySelector('#chat-input')?.focus(), 220);
}

export function closeChatRoom() {
  stopTypewriter(false);
  stopSpeaking();
  if (activeAbort) {
    activeAbort.abort();
    activeAbort = null;
  }
  isGenerating = false;
  isSummarizing = false;
  editingMsgId = null;
  reactionPickerMsgId = null;
  quoteReplyDraft = null;
  mobileInfoOpen = false;
  store.activeChatId = null;

  const overlay = document.getElementById('chat-overlay');
  if (overlay) {
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
  }
  callbacks.onClose?.();
}

export function isChatOpen() {
  return Boolean(store.activeChatId);
}

function updateHeaderMood(chat) {
  const btn = document.getElementById('chat-peer-mood');
  if (!btn || !chat) return;
  const lang = getLang();
  const memory = ensureChatMemory(chat);
  const mood = getMoodInfo(memory.mood, lang);
  const titleText = `${lang === 'en' ? 'Mood' : 'Tâm trạng'}: ${mood.label}`;
  btn.innerHTML = `<span class="chat-peer-mood-emoji">${escapeHtml(mood.emoji)}</span><span class="chat-peer-mood-label">${escapeHtml(mood.label)}</span>`;
  btn.setAttribute('title', titleText);
  btn.setAttribute('aria-label', titleText);
}

function openInfoPaneToTab(tab, chat, bot) {
  const overlay = document.getElementById('chat-overlay');
  if (!overlay) return;
  activeInfoTab = tab === 'memory' ? 'memory' : 'profile';
  overlay.querySelectorAll('[data-info-tab]').forEach((b) => {
    const isAct = b.dataset.infoTab === activeInfoTab;
    b.classList.toggle('active', isAct);
    b.setAttribute('aria-selected', String(isAct));
  });
  overlay.querySelector('#info-tab-profile')?.classList.toggle('hidden', activeInfoTab !== 'profile');
  overlay.querySelector('#info-tab-memory')?.classList.toggle('hidden', activeInfoTab !== 'memory');

  const pane = overlay.querySelector('#chat-info-pane');
  if (window.innerWidth <= 1060) {
    mobileInfoOpen = true;
    pane?.classList.add('mobile-open');
  } else {
    store.infoPaneOpen = true;
    pane?.classList.remove('collapsed');
  }

  if (activeInfoTab === 'memory') {
    refreshMemoryPane(chat, bot, { preserveFocus: false, full: true });
  }
}

function renderMomentTimelineHtml(chat, memory, lang) {
  const milestones = Array.isArray(memory.milestones) ? [...memory.milestones].reverse() : [];
  const starred = (chat.messages || []).filter((m) => m.starred);

  if (!milestones.length && !starred.length) {
    return `<div class="mem-empty">${escapeHtml(lang === 'en'
      ? 'No milestones or starred moments yet. Tap ★ on a favorite message!'
      : 'Chưa có cột mốc hay tin nhắn đã ghim. Hãy bấm ★ trên tin nhắn bạn thích!')}</div>`;
  }

  const items = [];
  for (const ms of milestones.slice(0, 12)) {
    const label = typeof ms === 'string'
      ? ms
      : (ms?.label || ms?.text || `${ms?.from || ''} → ${ms?.to || ''}`.trim());
    if (!label) continue;
    items.push(`
      <div class="mem-moment-item">
        <span class="mem-moment-icon" aria-hidden="true">✦</span>
        <span class="mem-moment-text">${escapeHtml(label)}${ms?.at ? ` <span style="opacity:0.6">· ${escapeHtml(String(ms.at).slice(0, 10))}</span>` : ''}</span>
      </div>
    `);
  }
  for (const m of starred.slice(-16).reverse()) {
    const snippet = stripMarkdownPreview(m.text, 88);
    items.push(`
      <button type="button" class="mem-moment-item clickable" data-jump-msg="${escapeHtml(m.id)}">
        <span class="mem-moment-icon" aria-hidden="true">★</span>
        <span class="mem-moment-text">${escapeHtml(snippet)} <span style="opacity:0.6">· ${escapeHtml(m.time || '')}</span></span>
      </button>
    `);
  }
  return items.join('');
}

function renderMemoryTabHtml(chat, bot, lang) {
  const memory = ensureChatMemory(chat);
  const mood = getMoodInfo(memory.mood, lang);
  const stage = getStageInfo(memory.affinity, lang);
  const facts = Array.isArray(memory.facts) ? memory.facts : [];
  const moodHistory = Array.isArray(memory.moodHistory) ? memory.moodHistory.slice(-8) : [];
  const lastSum = Number(memory.lastSummarizedCount) || 0;
  const msgCount = Array.isArray(chat.messages) ? chat.messages.length : 0;
  const tod = getTimeOfDayVi();
  const activePronounKey = memory.pronounPref || 'auto';
  const activeVibeKey = memory.vibe || 'natural';

  const catOptions = FACT_CATEGORIES.map((c) => (
    `<option value="${escapeHtml(c.key)}">${escapeHtml(`${c.icon ? `${c.icon} ` : ''}${lang === 'en' ? (c.en || c.label) : (c.vi || c.label)}`)}</option>`
  )).join('');

  const factsHtml = facts.length
    ? facts.map((fact) => {
        const fid = escapeHtml(fact.id || '');
        const fcat = escapeHtml(getCategoryLabel(fact.category, lang));
        const ftext = escapeHtml(fact.text || '');
        const rawCat = escapeHtml(String(fact.category || 'note').toLowerCase());
        return `
          <div class="mem-fact-item" data-fact-id="${fid}">
            <div class="mem-fact-body">
              <span class="mem-fact-cat cat-${rawCat}">${fcat}</span>
              <span class="mem-fact-text">${ftext}</span>
            </div>
            <button type="button" class="mem-fact-del" data-del-fact="${fid}" title="${lang === 'en' ? 'Remove fact' : 'Xóa ký ức'}" aria-label="${lang === 'en' ? 'Remove fact' : 'Xóa ký ức'}">×</button>
          </div>
        `;
      }).join('')
    : `<div class="mem-empty">${escapeHtml(lang === 'en'
      ? 'No extracted facts yet. Chat naturally or add one below.'
      : 'Chưa có ký ức nào. Hãy trò chuyện tự nhiên hoặc thêm ở bên dưới.')}</div>`;

  const moodTrailHtml = moodHistory.length
    ? `<div class="mem-mood-trail">${moodHistory.map((mKey) => {
        const raw = typeof mKey === 'string' ? mKey : (mKey?.mood || 'calm');
        const info = getMoodInfo(raw, lang);
        return `<span class="mem-trail-chip" title="${escapeHtml(info.label)}">${escapeHtml(info.emoji)} ${escapeHtml(info.label)}</span>`;
      }).join('')}</div>`
    : '';

  const summarizeLabel = isSummarizing
    ? (lang === 'en' ? 'Summarizing…' : 'Đang tóm tắt…')
    : (lang === 'en' ? 'Summarize Now' : 'Cập nhật tóm tắt');

  return `
    <div class="mem-section">
      <div class="mem-mood-card">
        <div class="mem-card-label">${escapeHtml(lang === 'en' ? 'Current Mood & Stats' : 'Tâm trạng & Chỉ số')}</div>
        <div class="mem-mood-row">
          <span class="mem-mood-pill tone-${escapeHtml(mood.tone)}" id="mem-mood-pill">
            <span class="mem-mood-emoji">${escapeHtml(mood.emoji)}</span>
            <span class="mem-mood-label">${escapeHtml(mood.label)}</span>
          </span>
          ${memory.userNameMentioned ? `
            <span class="mem-user-tag" title="${lang === 'en' ? 'Remembered name' : 'Tên đã nhớ'}">
              ${escapeHtml(memory.userNameMentioned)}
            </span>
          ` : ''}
        </div>
        <div class="mem-stats-row">
          <div class="mem-stat-chip">
            <div class="mem-stat-val">${msgCount}</div>
            <div class="mem-stat-lbl">${lang === 'en' ? 'Messages' : 'Tin nhắn'}</div>
          </div>
          <div class="mem-stat-chip">
            <div class="mem-stat-val" title="${escapeHtml(tod.label)}">${escapeHtml(tod.label)}</div>
            <div class="mem-stat-lbl">${lang === 'en' ? 'Time vibe' : 'Khung giờ'}</div>
          </div>
          <div class="mem-stat-chip">
            <div class="mem-stat-val" title="${escapeHtml(getVibeLabel(activeVibeKey, lang))}">${escapeHtml(getVibeLabel(activeVibeKey, lang))}</div>
            <div class="mem-stat-lbl">Vibe</div>
          </div>
        </div>
        ${moodTrailHtml}
      </div>

      <div class="mem-affinity-card">
        <div class="mem-affinity-head">
          <span class="mem-card-label">${escapeHtml(lang === 'en' ? 'Relationship Affinity' : 'Độ thân thiết')}</span>
          <span class="mem-affinity-score" id="mem-affinity-score">${stage.score}/100</span>
        </div>
        <div class="mem-affinity-track" role="progressbar" aria-valuenow="${stage.score}" aria-valuemin="0" aria-valuemax="100">
          <div class="mem-affinity-fill" id="mem-affinity-fill" style="width:${stage.score}%"></div>
        </div>
        <div class="mem-affinity-foot">
          <span class="mem-affinity-stage" id="mem-affinity-stage">${escapeHtml(stage.label)}</span>
          <span class="mem-affinity-scale">${lang === 'en' ? 'Stranger → Soulmate' : 'Xa lạ → Tri kỷ'}</span>
        </div>
      </div>
    </div>

    <div class="info-block mem-block">
      <div class="info-block-title">${escapeHtml(lang === 'en' ? 'Addressing (Xưng hô)' : 'Xưng hô cuộc trò chuyện')}</div>
      <div class="mem-pill-grid" id="mem-pronoun-pills">
        ${PRONOUN_PRESETS.map((p) => {
          const shortLbl = p.key === 'auto'
            ? (lang === 'en' ? 'Auto' : 'Tự động')
            : p.label.replace(/\s*\([^)]*\)/g, '');
          return `<button type="button" class="mem-choice-pill ${activePronounKey === p.key ? 'active' : ''}" data-set-pronoun="${escapeHtml(p.key)}" title="${escapeHtml(p.label)}">${escapeHtml(shortLbl)}</button>`;
        }).join('')}
      </div>
    </div>

    <div class="info-block mem-block">
      <div class="info-block-title">${escapeHtml(lang === 'en' ? 'Conversation Vibe' : 'Phong cách & Vibe')}</div>
      <div class="mem-pill-grid" id="mem-vibe-pills">
        ${VIBE_OPTIONS.map((v) => `
          <button type="button" class="mem-choice-pill vibe ${activeVibeKey === v.key ? 'active' : ''}" data-set-vibe="${escapeHtml(v.key)}" title="${escapeHtml(v.desc || '')}">
            ${escapeHtml(lang === 'en' ? (v.labelEn || v.label) : v.label)}
          </button>
        `).join('')}
      </div>
    </div>

    <div class="info-block mem-block">
      <div class="info-block-title">${escapeHtml(lang === 'en' ? 'Moment Timeline' : 'Nhật ký khoảnh khắc')}</div>
      <div class="mem-timeline-list" id="mem-timeline-list">
        ${renderMomentTimelineHtml(chat, memory, lang)}
      </div>
    </div>

    <div class="info-block mem-block">
      <div class="info-block-title">${escapeHtml(lang === 'en' ? 'Active Scene' : 'Bối cảnh hiện tại')}</div>
      <div class="mem-scene-row">
        <input
          type="text"
          id="mem-scene-input"
          class="mem-input"
          value="${escapeHtml(memory.scene || '')}"
          placeholder="${escapeHtml(lang === 'en' ? 'e.g. Rainy rooftop café, Tokyo...' : 'VD: Quán cà phê sân thượng mưa...')}"
          maxlength="160"
        />
      </div>
    </div>

    <div class="info-block mem-block">
      <div class="info-block-title">${escapeHtml(lang === 'en' ? 'Pinned Story Notes' : 'Ghi chú cốt truyện ghim')}</div>
      <textarea
        id="mem-pinned-input"
        class="mem-textarea"
        rows="3"
        placeholder="${escapeHtml(lang === 'en' ? 'Key plot points, secret identity, current quest...' : 'Mốc cốt truyện, bí mật, nhiệm vụ hiện tại...')}"
      >${escapeHtml(memory.pinnedNotes || '')}</textarea>
      <div class="mem-save-row">
        <span class="mem-hint">${escapeHtml(lang === 'en' ? 'Always sent to the AI so key lore is never forgotten.' : 'Luôn gửi cho AI để không bao giờ quên chi tiết quan trọng.')}</span>
        <button type="button" class="btn btn-primary btn-sm mem-save-btn" id="mem-pinned-save">${escapeHtml(lang === 'en' ? 'Save' : 'Lưu')}</button>
      </div>
    </div>

    <div class="info-block mem-block">
      <div class="mem-block-head">
        <div class="info-block-title">${escapeHtml(lang === 'en' ? 'Remembered Facts' : 'Ký ức đã ghi nhớ')}</div>
        <span class="mem-count-pill" id="mem-facts-count">${facts.length}</span>
      </div>
      <div class="mem-facts-list" id="mem-facts-list">${factsHtml}</div>
      <div class="mem-fact-add">
        <div class="mem-fact-add-row">
          <input
            type="text"
            id="mem-fact-input"
            class="mem-input"
            placeholder="${escapeHtml(lang === 'en' ? 'Add a memory fact...' : 'Thêm ký ức mới...')}"
            maxlength="200"
          />
          <button type="button" class="btn btn-ghost btn-sm mem-add-btn" id="mem-fact-add">${escapeHtml(lang === 'en' ? 'Add' : 'Thêm')}</button>
        </div>
        <div class="mem-fact-cat-row">
          <select id="mem-fact-cat" class="mem-select" aria-label="${lang === 'en' ? 'Fact category' : 'Loại ký ức'}">
            ${catOptions}
          </select>
        </div>
      </div>
    </div>

    <div class="info-block mem-block">
      <div class="mem-block-head">
        <div class="info-block-title">${escapeHtml(lang === 'en' ? 'Plot Summary' : 'Tóm tắt cốt truyện')}</div>
        <span class="mem-summary-meta" id="mem-summary-meta">${escapeHtml(lang === 'en' ? `Synced ${lastSum}/${msgCount} msgs` : `Đã tóm tắt ${lastSum}/${msgCount} tin`)}</span>
      </div>
      <div class="mem-summary-text ${memory.summary ? '' : 'is-empty'}" id="mem-summary-text">
        ${escapeHtml(memory.summary || (lang === 'en' ? 'No summary yet. Click below to generate a compact plot recap.' : 'Chưa có tóm tắt. Bấm nút bên dưới để tạo bản tóm tắt cốt truyện.'))}
      </div>
      <button type="button" class="btn btn-sm mem-summarize-btn" id="mem-summary-btn" ${isSummarizing ? 'disabled' : ''}>
        ${isSummarizing
          ? '<span class="mem-spinner" aria-hidden="true"></span>'
          : '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3z"/></svg>'}
        <span>${escapeHtml(summarizeLabel)}</span>
      </button>
    </div>
  `;
}

function updateTabBadge(chat) {
  const badge = document.getElementById('info-tab-mem-badge');
  if (!badge || !chat) return;
  const memory = ensureChatMemory(chat);
  const count = Array.isArray(memory.facts) ? memory.facts.length : 0;
  badge.textContent = count > 0 ? String(count) : '';
  badge.classList.toggle('hidden', count === 0);
}

function jumpToMessage(msgId) {
  const el = document.querySelector(`.msg[data-msg-id="${CSS.escape(String(msgId))}"]`);
  if (!el) return;
  if (window.innerWidth <= 1060 && mobileInfoOpen) {
    mobileInfoOpen = false;
    document.getElementById('chat-info-pane')?.classList.remove('mobile-open');
  }
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.remove('flash-highlight');
  void el.offsetWidth;
  el.classList.add('flash-highlight');
  setTimeout(() => el.classList.remove('flash-highlight'), 1500);
}

function bindMemoryEvents(chat, bot) {
  const memPanel = document.getElementById('info-tab-memory');
  if (!memPanel) return;
  const lang = getLang();

  // Pronoun switcher pills
  memPanel.querySelectorAll('[data-set-pronoun]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.setPronoun;
      if (!key) return;
      const memory = ensureChatMemory(chat);
      memory.pronounPref = key;
      saveState();
      memPanel.querySelectorAll('[data-set-pronoun]').forEach((b) => b.classList.toggle('active', b === btn));
      refreshSmartReplies(chat, bot);
      showToast(
        lang === 'en'
          ? `Addressing: ${getPronounLabel(key, lang)}`
          : `Đã đổi xưng hô: ${getPronounLabel(key, lang)}`,
        'ok',
        2000
      );
    });
  });

  // Vibe switcher pills
  memPanel.querySelectorAll('[data-set-vibe]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.setVibe;
      if (!key) return;
      const memory = ensureChatMemory(chat);
      memory.vibe = key;
      saveState();
      memPanel.querySelectorAll('[data-set-vibe]').forEach((b) => b.classList.toggle('active', b === btn));
      refreshSmartReplies(chat, bot);
      showToast(
        lang === 'en'
          ? `Vibe: ${getVibeLabel(key, lang)}`
          : `Đã đổi phong cách: ${getVibeLabel(key, lang)}`,
        'ok',
        2000
      );
    });
  });

  // Jump to starred moment
  memPanel.querySelectorAll('[data-jump-msg]').forEach((btn) => {
    btn.addEventListener('click', () => jumpToMessage(btn.dataset.jumpMsg));
  });

  // Active scene input
  const sceneInput = memPanel.querySelector('#mem-scene-input');
  const saveScene = (showFeedback = false) => {
    const memory = ensureChatMemory(chat);
    const nextScene = formatMemoryValue(sceneInput?.value);
    if (nextScene === (memory.scene || '')) return;
    memory.scene = nextScene;
    saveState();
    if (showFeedback) {
      showToast(
        nextScene
          ? (lang === 'en' ? `Scene updated: ${nextScene}` : `Đã cập nhật bối cảnh: ${nextScene}`)
          : (lang === 'en' ? 'Scene cleared' : 'Đã xóa bối cảnh'),
        'ok',
        1800
      );
    }
  };
  sceneInput?.addEventListener('blur', () => saveScene(false));
  sceneInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      saveScene(true);
      sceneInput.blur();
    }
  });

  // Pinned story notes save button
  const pinnedInput = memPanel.querySelector('#mem-pinned-input');
  memPanel.querySelector('#mem-pinned-save')?.addEventListener('click', () => {
    const memory = ensureChatMemory(chat);
    memory.pinnedNotes = String(pinnedInput?.value || '').trim();
    saveState();
    showToast(lang === 'en' ? 'Story notes saved!' : 'Đã lưu ghi chú cốt truyện!', 'ok', 1800);
  });

  // Add manual fact
  const factInput = memPanel.querySelector('#mem-fact-input');
  const factCat = memPanel.querySelector('#mem-fact-cat');
  const handleAddFact = () => {
    const val = formatMemoryValue(factInput?.value);
    if (!val) return;
    const memory = ensureChatMemory(chat);
    const cat = factCat?.value || 'note';
    addManualFact(memory, val, cat);
    saveState();
    if (factInput) factInput.value = '';
    refreshMemoryPane(chat, bot, { preserveFocus: true, full: true });
    showToast(lang === 'en' ? 'Memory added!' : 'Đã thêm ký ức!', 'ok', 1600);
    document.getElementById('mem-fact-input')?.focus();
  };
  memPanel.querySelector('#mem-fact-add')?.addEventListener('click', handleAddFact);
  factInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddFact();
    }
  });

  bindFactDeleteButtons(memPanel, chat, bot);
  memPanel.querySelector('#mem-summary-btn')?.addEventListener('click', () => handleManualSummarize(chat, bot));
}

function bindFactDeleteButtons(root, chat, bot) {
  const lang = getLang();
  root.querySelectorAll('[data-del-fact]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fid = btn.dataset.delFact;
      if (!fid) return;
      const memory = ensureChatMemory(chat);
      removeFact(memory, fid);
      saveState();
      refreshMemoryPane(chat, bot, { preserveFocus: true, full: false });
      showToast(lang === 'en' ? 'Memory removed' : 'Đã xóa ký ức', 'info', 1500);
    });
  });
}

function renderFactsListOnly(chat, bot) {
  const listEl = document.getElementById('mem-facts-list');
  const countEl = document.getElementById('mem-facts-count');
  if (!listEl) return;
  const lang = getLang();
  const memory = ensureChatMemory(chat);
  const facts = Array.isArray(memory.facts) ? memory.facts : [];

  if (countEl) countEl.textContent = String(facts.length);
  updateTabBadge(chat);

  if (!facts.length) {
    listEl.innerHTML = `<div class="mem-empty">${escapeHtml(lang === 'en'
      ? 'No extracted facts yet. Chat naturally or add one below.'
      : 'Chưa có ký ức nào. Hãy trò chuyện tự nhiên hoặc thêm ở bên dưới.')}</div>`;
    return;
  }

  listEl.innerHTML = facts.map((fact) => {
    const fid = escapeHtml(fact.id || '');
    const fcat = escapeHtml(getCategoryLabel(fact.category, lang));
    const ftext = escapeHtml(fact.text || '');
    const rawCat = escapeHtml(String(fact.category || 'note').toLowerCase());
    return `
      <div class="mem-fact-item" data-fact-id="${fid}">
        <div class="mem-fact-body">
          <span class="mem-fact-cat cat-${rawCat}">${fcat}</span>
          <span class="mem-fact-text">${ftext}</span>
        </div>
        <button type="button" class="mem-fact-del" data-del-fact="${fid}" title="${lang === 'en' ? 'Remove fact' : 'Xóa ký ức'}" aria-label="${lang === 'en' ? 'Remove fact' : 'Xóa ký ức'}">×</button>
      </div>
    `;
  }).join('');

  bindFactDeleteButtons(listEl, chat, bot);
}

function updateSummaryDom(chat) {
  const textEl = document.getElementById('mem-summary-text');
  const metaEl = document.getElementById('mem-summary-meta');
  const btn = document.getElementById('mem-summary-btn');
  const lang = getLang();
  const memory = ensureChatMemory(chat);
  const lastSum = Number(memory.lastSummarizedCount) || 0;
  const msgCount = Array.isArray(chat.messages) ? chat.messages.length : 0;

  if (textEl) {
    textEl.textContent = memory.summary || (lang === 'en'
      ? 'No summary yet. Click below to generate a compact plot recap.'
      : 'Chưa có tóm tắt. Bấm nút bên dưới để tạo bản tóm tắt cốt truyện.');
    textEl.classList.toggle('is-empty', !memory.summary);
  }
  if (metaEl) {
    metaEl.textContent = lang === 'en' ? `Synced ${lastSum}/${msgCount} msgs` : `Đã tóm tắt ${lastSum}/${msgCount} tin`;
  }
  if (btn) {
    btn.disabled = isSummarizing;
    const label = isSummarizing
      ? (lang === 'en' ? 'Summarizing…' : 'Đang tóm tắt…')
      : (lang === 'en' ? 'Summarize Now' : 'Cập nhật tóm tắt');
    btn.innerHTML = isSummarizing
      ? `<span class="mem-spinner" aria-hidden="true"></span><span>${escapeHtml(label)}</span>`
      : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3z"/></svg><span>${escapeHtml(label)}</span>`;
  }
}

function refreshMemoryPane(chat, bot, { preserveFocus = true, full = false } = {}) {
  updateTabBadge(chat);
  updateHeaderMood(chat);

  if (activeInfoTab !== 'memory') return;
  const memPanel = document.getElementById('info-tab-memory');
  if (!memPanel) return;

  const lang = getLang();
  const memory = ensureChatMemory(chat);

  if (full) {
    const prevFocusId = preserveFocus ? document.activeElement?.id : null;
    memPanel.innerHTML = renderMemoryTabHtml(chat, bot, lang);
    bindMemoryEvents(chat, bot);
    if (prevFocusId === 'chat-input') {
      document.getElementById('chat-input')?.focus();
    }
    return;
  }

  const moodPill = memPanel.querySelector('#mem-mood-pill');
  if (moodPill) {
    const mood = getMoodInfo(memory.mood, lang);
    moodPill.className = `mem-mood-pill tone-${mood.tone}`;
    moodPill.innerHTML = `<span class="mem-mood-emoji">${escapeHtml(mood.emoji)}</span><span class="mem-mood-label">${escapeHtml(mood.label)}</span>`;
  }

  const stage = getStageInfo(memory.affinity, lang);
  const scoreEl = memPanel.querySelector('#mem-affinity-score');
  const fillEl = memPanel.querySelector('#mem-affinity-fill');
  const stageEl = memPanel.querySelector('#mem-affinity-stage');
  const trackEl = fillEl?.parentElement;
  if (scoreEl) scoreEl.textContent = `${stage.score}/100`;
  if (fillEl) fillEl.style.width = `${stage.score}%`;
  if (stageEl) stageEl.textContent = stage.label;
  if (trackEl) trackEl.setAttribute('aria-valuenow', String(stage.score));

  const timelineEl = memPanel.querySelector('#mem-timeline-list');
  if (timelineEl) {
    timelineEl.innerHTML = renderMomentTimelineHtml(chat, memory, lang);
    timelineEl.querySelectorAll('[data-jump-msg]').forEach((btn) => {
      btn.addEventListener('click', () => jumpToMessage(btn.dataset.jumpMsg));
    });
  }

  const sceneInput = memPanel.querySelector('#mem-scene-input');
  if (sceneInput && document.activeElement !== sceneInput) {
    sceneInput.value = memory.scene || '';
  }

  const pinnedInput = memPanel.querySelector('#mem-pinned-input');
  if (pinnedInput && document.activeElement !== pinnedInput) {
    pinnedInput.value = memory.pinnedNotes || '';
  }

  memPanel.querySelectorAll('[data-set-pronoun]').forEach((b) => {
    b.classList.toggle('active', b.dataset.setPronoun === (memory.pronounPref || 'auto'));
  });
  memPanel.querySelectorAll('[data-set-vibe]').forEach((b) => {
    b.classList.toggle('active', b.dataset.setVibe === (memory.vibe || 'natural'));
  });

  renderFactsListOnly(chat, bot);
  updateSummaryDom(chat);
}

function refreshSmartReplies(chat, bot) {
  const bar = document.getElementById('smart-replies-bar');
  if (!bar) return;
  const lang = getLang();
  const input = document.getElementById('chat-input');
  const userTyping = Boolean(input && input.value.trim().length > 0);
  if (store.settings.smartReplies === false || isGenerating || userTyping) {
    bar.classList.add('hidden');
    return;
  }

  const memory = ensureChatMemory(chat);
  const lastAssistant = [...(chat.messages || [])].reverse().find((m) => m.role === 'assistant' && !m.isError);
  try {
    lastSmartReplies = generateSmartReplies({
      bot,
      memory,
      intent: lastIntent || memory.lastIntent || '',
      mood: memory.mood || 'calm',
      lastAssistantText: lastAssistant?.text || '',
      language: lang,
    }) || [];
  } catch {
    lastSmartReplies = [];
  }

  if (!lastSmartReplies.length) {
    bar.classList.add('hidden');
    bar.innerHTML = '';
    return;
  }
  bar.innerHTML = renderSmartRepliesHtml(lastSmartReplies, lang);
  bar.classList.remove('hidden');

  bar.querySelectorAll('[data-smart-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.smartIdx);
      const picked = lastSmartReplies[idx];
      if (!picked || !picked.text) return;
      const inp = document.getElementById('chat-input');
      // If template ends with ellipsis, insert so user can complete it naturally
      if (/(\.\.\.|…)\s*\*?$/.test(picked.text.trim()) && inp) {
        inp.value = picked.text;
        inp.focus();
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        bar.classList.add('hidden');
        return;
      }
      sendMessageText(chat, bot, picked.text);
    });
  });
}

function updateQuotePreviewBar() {
  const bar = document.getElementById('reply-preview-bar');
  if (!bar) return;
  const lang = getLang();
  if (!quoteReplyDraft) {
    bar.classList.add('hidden');
    bar.innerHTML = '';
    return;
  }
  const snippet = stripMarkdownPreview(quoteReplyDraft.text, 92);
  bar.innerHTML = `
    <div class="reply-preview-body">
      <span class="reply-preview-label">↩ ${escapeHtml(lang === 'en' ? 'Replying to' : 'Trả lời')} ${escapeHtml(quoteReplyDraft.author || '')}:</span>
      <span class="reply-preview-text">${escapeHtml(snippet)}</span>
    </div>
    <button type="button" class="reply-preview-close" id="reply-preview-close" aria-label="${lang === 'en' ? 'Cancel quote' : 'Hủy trích dẫn'}">✕</button>
  `;
  bar.classList.remove('hidden');
  bar.querySelector('#reply-preview-close')?.addEventListener('click', () => {
    quoteReplyDraft = null;
    updateQuotePreviewBar();
  });
}

async function handleManualSummarize(chat, bot) {
  if (isSummarizing) return;
  const lang = getLang();
  isSummarizing = true;
  updateSummaryDom(chat);
  try {
    await summarizeChatWithAI(bot, chat);
    saveState();
    if (store.activeChatId === chat.id) {
      showToast(lang === 'en' ? 'Plot summary updated!' : 'Đã cập nhật tóm tắt cốt truyện!', 'ok', 2200);
    }
  } catch (err) {
    if (err.name !== 'AbortError' && store.activeChatId === chat.id) {
      showToast(err.message || (lang === 'en' ? 'Failed to summarize chat' : 'Không thể tóm tắt đoạn chat'), 'error', 3200);
    }
  } finally {
    isSummarizing = false;
    if (store.activeChatId === chat.id) updateSummaryDom(chat);
  }
}

async function maybeAutoSummarize(chat, bot, resultMode) {
  if (isSummarizing || resultMode !== 'live' || !store.settings.chatMemoryAuto) return;
  const every = Number(store.ai.autoSummarizeEvery) || 0;
  if (every <= 0) return;

  const memory = ensureChatMemory(chat);
  const delta = chat.messages.length - (Number(memory.lastSummarizedCount) || 0);
  if (delta < every) return;

  isSummarizing = true;
  if (activeInfoTab === 'memory' && store.activeChatId === chat.id) updateSummaryDom(chat);
  try {
    await summarizeChatWithAI(bot, chat);
    saveState();
  } catch (err) {
    console.warn('[NOVA] Auto-summarize skipped:', err?.message || err);
  } finally {
    isSummarizing = false;
    if (activeInfoTab === 'memory' && store.activeChatId === chat.id) updateSummaryDom(chat);
  }
}

function startFreshChatWithBot(bot) {
  const greeting = bot.greeting || `*${bot.name} mỉm cười chào bạn.* "Xin chào!"`;
  const now = getTimeLabel();
  const newChat = {
    id: `c_${Date.now()}`,
    botId: bot.id,
    messages: [{
      id: `m_${Date.now()}`,
      role: 'assistant',
      text: greeting,
      alternatives: [greeting],
      activeAlt: 0,
      time: now,
      createdAt: Date.now(),
    }],
    lastTime: now,
    updatedAt: Date.now(),
  };
  const mem = ensureChatMemory(newChat);
  if (store.settings.defaultPronoun && store.settings.defaultPronoun !== 'auto') {
    mem.pronounPref = store.settings.defaultPronoun;
  }
  store.chats.unshift(newChat);
  saveState();
  openChatRoom(newChat.id, callbacks);
}

function renderChatShell(chat, bot) {
  const overlay = document.getElementById('chat-overlay');
  const lang = getLang();
  const engine = getActiveEngineLabel();
  const memory = ensureChatMemory(chat);
  const mood = getMoodInfo(memory.mood, lang);
  const factCount = Array.isArray(memory.facts) ? memory.facts.length : 0;

  const peerAva = bot.avatar
    ? `<img src="${escapeHtml(bot.avatar)}" alt="${escapeHtml(bot.name)}" />`
    : escapeHtml(bot.emoji || '✨');

  const profileBlocks = [
    { title: lang === 'en' ? 'Personality' : 'Tính cách', text: bot.persona },
    { title: lang === 'en' ? 'Background & Lore' : 'Tiểu sử & Cốt truyện', text: bot.background },
    { title: lang === 'en' ? 'World & Relationships' : 'Thế giới & Quan hệ', text: bot.world },
    { title: lang === 'en' ? 'Appearance' : 'Ngoại hình & Thói quen', text: bot.appearance },
    { title: lang === 'en' ? 'Likes & Dislikes' : 'Thích & Ghét', text: bot.likesText },
    { title: lang === 'en' ? 'Rules & Boundaries' : 'Quy tắc & Giới hạn', text: bot.rules },
  ].filter((b) => b.text && b.text.trim());

  const rpSyntaxChips = RP_SYNTAX_ITEMS.map((item) => `
    <button type="button" class="rp-syntax-chip" data-rp-key="${escapeHtml(item.key)}">
      ${escapeHtml(lang === 'en' ? item.labelEn : item.labelVi)}
    </button>
  `).join('');

  overlay.innerHTML = `
    <div class="chat-shell">
      <div class="chat-main">
        <header class="chat-topbar">
          <button class="icon-btn" id="chat-back-btn" aria-label="${lang === 'en' ? 'Back' : 'Quay lại'}">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
          </button>

          <div class="chat-peer" id="chat-peer-toggle">
            <div class="chat-peer-ava">${peerAva}</div>
            <div style="min-width:0">
              <div class="chat-peer-name">${escapeHtml(bot.name)}</div>
              <div class="chat-peer-status">
                <span class="ai-status-dot ${engine.live ? 'connected' : ''}" style="width:6px;height:6px;animation:none"></span>
                <span class="chat-peer-engine">${escapeHtml(engine.text)}</span>
                <span class="chat-peer-sep" aria-hidden="true">·</span>
                <button type="button" class="chat-peer-mood-btn" id="chat-peer-mood" title="${escapeHtml(`${lang === 'en' ? 'Mood' : 'Tâm trạng'}: ${mood.label}`)}" aria-label="${escapeHtml(`${lang === 'en' ? 'Mood' : 'Tâm trạng'}: ${mood.label}`)}">
                  <span class="chat-peer-mood-emoji">${escapeHtml(mood.emoji)}</span>
                  <span class="chat-peer-mood-label">${escapeHtml(mood.label)}</span>
                </button>
              </div>
            </div>
          </div>

          <div class="chat-topbar-actions">
            <button class="icon-btn" id="chat-search-toggle" title="${lang === 'en' ? 'Search messages' : 'Tìm trong đoạn chat'}" aria-label="${lang === 'en' ? 'Search messages' : 'Tìm trong đoạn chat'}">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            </button>
            <button class="icon-btn" id="chat-new-btn" title="${lang === 'en' ? 'New chat with character' : 'Bắt đầu đoạn chat mới'}">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            </button>
            <div class="chat-export-wrap">
              <button class="icon-btn" id="chat-export-btn" title="${lang === 'en' ? 'Export chat' : 'Xuất lịch sử chat'}" aria-label="${lang === 'en' ? 'Export chat' : 'Xuất lịch sử chat'}">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              </button>
              <div class="chat-dropdown-menu hidden" id="chat-export-menu" role="menu">
                <button type="button" class="chat-dropdown-item" id="chat-export-md">📄 ${lang === 'en' ? 'Export Markdown (.md)' : 'Xuất Markdown (.md)'}</button>
                <button type="button" class="chat-dropdown-item" id="chat-export-json">🗂 ${lang === 'en' ? 'Export JSON (.json)' : 'Xuất JSON (.json)'}</button>
              </div>
            </div>
            <button class="icon-btn" id="chat-info-toggle" title="${lang === 'en' ? 'Character Memory' : 'Hồ sơ & Trí nhớ nhân vật'}">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
            </button>
          </div>
        </header>

        <div class="chat-search-bar hidden" id="chat-search-bar">
          <input type="text" class="chat-search-input" id="chat-search-input" placeholder="${lang === 'en' ? 'Search in this chat…' : 'Tìm tin nhắn trong cuộc trò chuyện…'}" autocomplete="off" />
          <span class="chat-search-count" id="chat-search-count"></span>
          <button type="button" class="chat-search-btn" id="chat-search-prev" title="${lang === 'en' ? 'Previous match' : 'Kết quả trước'}" aria-label="Previous">▲</button>
          <button type="button" class="chat-search-btn" id="chat-search-next" title="${lang === 'en' ? 'Next match' : 'Kết quả tiếp'}" aria-label="Next">▼</button>
          <button type="button" class="chat-search-btn" id="chat-search-close" title="${lang === 'en' ? 'Close search' : 'Đóng tìm kiếm'}" aria-label="Close">✕</button>
        </div>

        <div class="engine-strip ${engine.live ? 'live' : ''}" id="chat-engine-strip">
          <span>${engine.live
            ? `● ${lang === 'en' ? 'Connected to' : 'Đang kết nối'}: ${escapeHtml(engine.text)}`
            : `✦ ${lang === 'en' ? 'Nova Free Mode — tap to add free Gemini / OpenRouter / Groq key' : 'Đang dùng Nova Free Mode — bấm để gắn khóa Gemini / OpenRouter / Groq miễn phí'}`
          }</span>
        </div>

        <div class="messages-feed" id="messages-feed">
          <div class="messages-inner" id="messages-inner"></div>
        </div>

        <div class="typing-row hidden" id="typing-row">
          <div class="msg-ava" style="width:30px;height:30px">${peerAva}</div>
          <div class="typing-bubble">
            <span class="typing-dot"></span>
            <span class="typing-dot"></span>
            <span class="typing-dot"></span>
          </div>
          <span class="typing-label" id="typing-label">${escapeHtml(getCharacterTypingLabel(bot, lang))}</span>
        </div>

        <div class="smart-replies-bar hidden" id="smart-replies-bar" aria-label="${lang === 'en' ? 'Smart reply suggestions' : 'Gợi ý trả lời nhanh'}"></div>

        <div class="chat-composer">
          <div class="reply-preview-bar hidden" id="reply-preview-bar"></div>
          <div class="composer-inner">
            <div class="slash-popover hidden" id="slash-popover"></div>
            <button class="regen-btn" id="chat-regen-btn" title="${lang === 'en' ? 'Regenerate reply' : 'Tạo lại câu trả lời'}">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
            </button>
            <div class="composer-box">
              <textarea id="chat-input" rows="1" placeholder="${escapeHtml(lang === 'en' ? `Message ${bot.name}… (type / for commands)` : `Nhắn cho ${bot.name}… (gõ / xem lệnh nhanh)`)}"></textarea>
              <button type="button" class="rp-insert-btn" id="rp-insert-btn" title="${lang === 'en' ? 'Quick RP syntax' : 'Chèn cú pháp nhập vai'}" aria-label="${lang === 'en' ? 'Quick RP syntax' : 'Chèn cú pháp nhập vai'}">✦</button>
              <div class="rp-syntax-popover hidden" id="rp-syntax-popover">${rpSyntaxChips}</div>
            </div>
            <button class="send-btn" id="chat-send-btn" aria-label="${lang === 'en' ? 'Send message' : 'Gửi tin nhắn'}">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
            </button>
          </div>
        </div>
      </div>

      <aside class="chat-info-pane ${store.infoPaneOpen ? '' : 'collapsed'}" id="chat-info-pane">
        <div class="info-hero">
          <button class="icon-btn info-close-mobile" id="info-close-mobile" aria-label="Close info">✕</button>
          ${bot.avatar
            ? `<img src="${escapeHtml(bot.avatar)}" alt="${escapeHtml(bot.name)}" />`
            : `<div class="info-hero-emoji" style="background:linear-gradient(150deg,${escapeHtml(bot.color)}33,var(--bg-card))">${escapeHtml(bot.emoji || '✨')}</div>`}
          <div class="info-hero-scrim"></div>
        </div>
        <div class="info-body">
          <div class="info-head">
            <h2 class="info-name">${escapeHtml(bot.name)}</h2>
            <div class="info-sub">${escapeHtml(bot.category)} · ${bot.nsfw ? '18+' : 'SFW'} · ${escapeHtml(bot.style)}</div>
          </div>

          <div class="info-tabs" role="tablist" aria-label="${lang === 'en' ? 'Character panel tabs' : 'Chuyển mục hồ sơ'}">
            <button type="button" class="info-tab ${activeInfoTab === 'profile' ? 'active' : ''}" data-info-tab="profile" role="tab" aria-selected="${activeInfoTab === 'profile'}">
              ${lang === 'en' ? 'Profile' : 'Hồ sơ'}
            </button>
            <button type="button" class="info-tab ${activeInfoTab === 'memory' ? 'active' : ''}" data-info-tab="memory" role="tab" aria-selected="${activeInfoTab === 'memory'}">
              <span>${lang === 'en' ? 'Memory' : 'Trí nhớ'}</span>
              <span class="info-tab-badge ${factCount > 0 ? '' : 'hidden'}" id="info-tab-mem-badge">${factCount > 0 ? factCount : ''}</span>
            </button>
          </div>

          <div class="info-tab-panel ${activeInfoTab === 'profile' ? '' : 'hidden'}" id="info-tab-profile" role="tabpanel">
            ${(bot.tags || []).length ? `<div class="info-tags">${bot.tags.map((tag) => `<span class="info-tag">#${escapeHtml(tag)}</span>`).join('')}</div>` : ''}
            ${profileBlocks.map((b) => `
              <div class="info-block">
                <div class="info-block-title">${escapeHtml(b.title)}</div>
                <div class="info-block-text">${escapeHtml(b.text)}</div>
              </div>
            `).join('')}
            ${bot.isCustom ? `
              <button class="btn btn-ghost btn-sm" id="info-edit-bot-btn" style="width:100%">
                ${lang === 'en' ? 'Edit Character' : 'Chỉnh sửa nhân vật'}
              </button>
            ` : ''}
          </div>

          <div class="info-tab-panel ${activeInfoTab === 'memory' ? '' : 'hidden'}" id="info-tab-memory" role="tabpanel">
            ${renderMemoryTabHtml(chat, bot, lang)}
          </div>
        </div>
      </aside>
    </div>
  `;

  overlay.querySelector('#chat-back-btn')?.addEventListener('click', closeChatRoom);
  overlay.querySelector('#chat-engine-strip')?.addEventListener('click', () => {
    closeChatRoom();
    callbacks.onGoSettings?.('ai');
  });

  // Mood pill opens Memory tab directly!
  overlay.querySelector('#chat-peer-mood')?.addEventListener('click', (e) => {
    e.stopPropagation();
    openInfoPaneToTab('memory', chat, bot);
  });

  // Search controller
  searchCtrl = createSearchController({
    barEl: overlay.querySelector('#chat-search-bar'),
    inputEl: overlay.querySelector('#chat-search-input'),
    countEl: overlay.querySelector('#chat-search-count'),
    getFeedInner: () => document.getElementById('messages-inner'),
  });
  overlay.querySelector('#chat-search-toggle')?.addEventListener('click', () => {
    if (searchCtrl.isOpen()) searchCtrl.close();
    else searchCtrl.open('');
  });
  overlay.querySelector('#chat-search-input')?.addEventListener('input', (e) => searchCtrl.setQuery(e.target.value));
  overlay.querySelector('#chat-search-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); searchCtrl.close(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (e.shiftKey) searchCtrl.prev(); else searchCtrl.next(); }
  });
  overlay.querySelector('#chat-search-prev')?.addEventListener('click', () => searchCtrl.prev());
  overlay.querySelector('#chat-search-next')?.addEventListener('click', () => searchCtrl.next());
  overlay.querySelector('#chat-search-close')?.addEventListener('click', () => searchCtrl.close());

  // Export menu (.md & .json)
  const expMenu = overlay.querySelector('#chat-export-menu');
  overlay.querySelector('#chat-export-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    expMenu?.classList.toggle('hidden');
  });
  overlay.querySelector('#chat-export-md')?.addEventListener('click', () => {
    expMenu?.classList.add('hidden');
    exportChatMarkdown(chat, bot);
  });
  overlay.querySelector('#chat-export-json')?.addEventListener('click', () => {
    expMenu?.classList.add('hidden');
    exportChatJson(chat, bot);
  });

  // Tab switcher
  overlay.querySelectorAll('[data-info-tab]').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      const targetTab = tabBtn.dataset.infoTab === 'memory' ? 'memory' : 'profile';
      if (activeInfoTab === targetTab) return;
      activeInfoTab = targetTab;
      overlay.querySelectorAll('[data-info-tab]').forEach((b) => {
        const isAct = b.dataset.infoTab === targetTab;
        b.classList.toggle('active', isAct);
        b.setAttribute('aria-selected', String(isAct));
      });
      overlay.querySelector('#info-tab-profile')?.classList.toggle('hidden', targetTab !== 'profile');
      overlay.querySelector('#info-tab-memory')?.classList.toggle('hidden', targetTab !== 'memory');
      if (targetTab === 'memory') refreshMemoryPane(chat, bot, { preserveFocus: false, full: true });
    });
  });

  bindMemoryEvents(chat, bot);

  const toggleInfo = () => {
    const pane = overlay.querySelector('#chat-info-pane');
    if (window.innerWidth <= 1060) {
      mobileInfoOpen = !mobileInfoOpen;
      pane?.classList.toggle('mobile-open', mobileInfoOpen);
    } else {
      store.infoPaneOpen = !store.infoPaneOpen;
      pane?.classList.toggle('collapsed', !store.infoPaneOpen);
    }
  };
  overlay.querySelector('#chat-info-toggle')?.addEventListener('click', toggleInfo);
  overlay.querySelector('#chat-peer-toggle')?.addEventListener('click', (e) => {
    if (e.target.closest('#chat-peer-mood')) return;
    toggleInfo();
  });
  overlay.querySelector('#info-close-mobile')?.addEventListener('click', () => {
    mobileInfoOpen = false;
    overlay.querySelector('#chat-info-pane')?.classList.remove('mobile-open');
  });

  overlay.querySelector('#info-edit-bot-btn')?.addEventListener('click', () => {
    closeChatRoom();
    callbacks.onEditBot?.(bot);
  });

  overlay.querySelector('#chat-new-btn')?.addEventListener('click', () => confirmNewChat(bot));

  // Composer input, Slash popover & Quick RP Syntax popover
  const input = overlay.querySelector('#chat-input');
  const slashPopover = overlay.querySelector('#slash-popover');
  const rpPopover = overlay.querySelector('#rp-syntax-popover');

  slashCtrl = createSlashPopoverController({
    popoverEl: slashPopover,
    inputEl: input,
    getLang,
    onExecute: (cmd, arg) => executeSlashCommand(chat, bot, cmd, arg),
  });

  overlay.querySelector('#rp-insert-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    rpPopover?.classList.toggle('hidden');
  });
  rpPopover?.querySelectorAll('[data-rp-key]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const item = RP_SYNTAX_ITEMS.find((x) => x.key === chip.dataset.rpKey);
      rpPopover.classList.add('hidden');
      if (!item || !input) return;
      if (item.isSlash) {
        input.value = '/';
        input.focus();
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
      wrapTextareaSelection(
        input,
        item.prefix,
        item.suffix,
        lang === 'en' ? item.placeholderEn : item.placeholderVi
      );
    });
  });

  input?.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 132)}px`;
    slashCtrl?.update();
    refreshSmartReplies(chat, bot);
  });
  input?.addEventListener('keydown', (e) => {
    if (slashCtrl?.handleKeyDown(e)) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendOrStop(chat, bot);
    }
  });

  overlay.querySelector('#chat-send-btn')?.addEventListener('click', () => handleSendOrStop(chat, bot));
  overlay.querySelector('#chat-regen-btn')?.addEventListener('click', () => handleRegenerate(chat, bot));

  renderMessages(chat, bot);
}

function confirmNewChat(bot) {
  const lang = getLang();
  showConfirm({
    title: lang === 'en' ? 'Start fresh chat?' : 'Bắt đầu cuộc trò chuyện mới?',
    message: lang === 'en'
      ? `Reset conversation with ${bot.name} to the opening message?`
      : `Tạo đoạn chat mới với ${bot.name} từ lời chào đầu tiên?`,
    confirmText: lang === 'en' ? 'New Chat' : 'Tạo mới',
    danger: false,
    onConfirm: () => startFreshChatWithBot(bot),
  });
}

function executeSlashCommand(chat, bot, rawCmd, rawArg) {
  const lang = getLang();
  const cmd = String(rawCmd || '').toLowerCase();
  const arg = String(rawArg || '').trim();
  const memory = ensureChatMemory(chat);

  if (cmd === '/me') {
    if (!arg) { showToast(lang === 'en' ? 'Usage: /me <action>' : 'Cú pháp: /me <hành động>', 'info'); return; }
    sendMessageText(chat, bot, `*${arg.replace(/^\*+|\*+$/g, '')}*`);
    return;
  }
  if (cmd === '/ooc') {
    if (!arg) { showToast(lang === 'en' ? 'Usage: /ooc <direction>' : 'Cú pháp: /ooc <chỉ dẫn>', 'info'); return; }
    sendMessageText(chat, bot, `(OOC: ${arg})`);
    return;
  }
  if (cmd === '/scene') {
    if (!arg) { showToast(lang === 'en' ? 'Usage: /scene <location>' : 'Cú pháp: /scene <bối cảnh>', 'info'); return; }
    memory.scene = arg.slice(0, 160);
    saveState();
    refreshMemoryPane(chat, bot, { preserveFocus: true, full: false });
    showToast(lang === 'en' ? `📍 Scene: ${memory.scene}` : `📍 Bối cảnh: ${memory.scene}`, 'ok', 2400);
    return;
  }
  if (cmd === '/mood') {
    const validKeys = Object.keys(MOOD_META || {});
    const target = arg.toLowerCase();
    if (!validKeys.includes(target)) {
      showToast(`${lang === 'en' ? 'Valid moods' : 'Tâm trạng hợp lệ'}: ${validKeys.join(', ')}`, 'info', 4200);
      return;
    }
    memory.mood = target;
    if (!Array.isArray(memory.moodHistory)) memory.moodHistory = [];
    memory.moodHistory.push(target);
    if (memory.moodHistory.length > 20) memory.moodHistory = memory.moodHistory.slice(-20);
    saveState();
    refreshMemoryPane(chat, bot, { preserveFocus: true, full: true });
    refreshSmartReplies(chat, bot);
    const info = getMoodInfo(target, lang);
    showToast(`${info.emoji} ${lang === 'en' ? 'Mood set:' : 'Đã đặt tâm trạng:'} ${info.label}`, 'ok', 2400);
    return;
  }
  if (cmd === '/remember') {
    if (!arg) { showToast(lang === 'en' ? 'Usage: /remember <fact>' : 'Cú pháp: /remember <ghi nhớ>', 'info'); return; }
    addManualFact(memory, arg.slice(0, 200), 'note');
    saveState();
    refreshMemoryPane(chat, bot, { preserveFocus: true, full: true });
    showToast(lang === 'en' ? `🧠 Remembered: ${arg}` : `🧠 Đã ghi nhớ: ${arg}`, 'ok', 2400);
    return;
  }
  if (cmd === '/pronoun') {
    const match = PRONOUN_PRESETS.find((p) => p.key === arg.toLowerCase());
    if (!match) {
      showToast(`${lang === 'en' ? 'Valid presets' : 'Xưng hô hợp lệ'}: ${PRONOUN_PRESETS.map((p) => p.key).join(', ')}`, 'info', 4500);
      return;
    }
    memory.pronounPref = match.key;
    saveState();
    refreshMemoryPane(chat, bot, { preserveFocus: true, full: false });
    refreshSmartReplies(chat, bot);
    showToast(lang === 'en' ? `Addressing: ${match.label}` : `Đã đổi xưng hô: ${match.label}`, 'ok', 2400);
    return;
  }
  if (cmd === '/vibe') {
    const match = VIBE_OPTIONS.find((v) => v.key === arg.toLowerCase());
    if (!match) {
      showToast(`${lang === 'en' ? 'Valid vibes' : 'Vibe hợp lệ'}: ${VIBE_OPTIONS.map((v) => v.key).join(', ')}`, 'info', 4200);
      return;
    }
    memory.vibe = match.key;
    saveState();
    refreshMemoryPane(chat, bot, { preserveFocus: true, full: false });
    refreshSmartReplies(chat, bot);
    showToast(lang === 'en' ? `Vibe: ${getVibeLabel(match.key, lang)}` : `Đã đổi phong cách: ${match.label}`, 'ok', 2400);
    return;
  }
  if (cmd === '/summary') {
    openInfoPaneToTab('memory', chat, bot);
    handleManualSummarize(chat, bot);
    return;
  }
  if (cmd === '/search') {
    searchCtrl?.open(arg);
    return;
  }
  if (cmd === '/reset') {
    confirmNewChat(bot);
    return;
  }
  if (cmd === '/help') {
    const listText = SLASH_COMMANDS.map((c) => `**${c.cmd}** ${lang === 'en' ? c.argHintEn : c.argHintVi} — ${lang === 'en' ? c.descEn : c.descVi}`).join('\n');
    const now = getTimeLabel();
    chat.messages.push({
      id: `m_${Date.now()}_help`,
      role: 'assistant',
      text: `((OOC · ${lang === 'en' ? 'Slash Commands Guide' : 'Hướng dẫn lệnh nhanh'}))\n${listText}`,
      alternatives: [],
      activeAlt: 0,
      isError: true,
      time: now,
      createdAt: Date.now(),
    });
    // Actually keep help ephemeral (don't pollute AI context; marked isError so api.js ignores it)
    renderMessages(chat, bot);
    scrollBottom(true);
    return;
  }
  showToast(lang === 'en' ? `Unknown command: ${cmd}. Try /help` : `Không rõ lệnh ${cmd}. Gõ /help để xem danh sách.`, 'info', 2600);
}

function renderMessages(chat, bot) {
  const container = document.getElementById('messages-inner');
  if (!container) return;
  const lang = getLang();
  const userName = store.profile.name || 'You';
  const userInitial = userName.charAt(0).toUpperCase() || 'V';
  const botAva = bot.avatar
    ? `<img src="${escapeHtml(bot.avatar)}" alt="${escapeHtml(bot.name)}" />`
    : escapeHtml(bot.emoji || '✨');
  const ttsReady = isTtsAvailable();
  const activeTtsId = getActiveTtsMsgId();

  container.innerHTML = chat.messages.map((msg, idx) => {
    const isUser = msg.role === 'user';
    const isError = Boolean(msg.isError);
    const isEditing = editingMsgId === msg.id;
    const alts = Array.isArray(msg.alternatives) && msg.alternatives.length ? msg.alternatives : [msg.text];
    const activeAlt = Math.min(Math.max(0, msg.activeAlt || 0), alts.length - 1);
    const isLastAssistant = !isUser && !isError && idx === chat.messages.length - 1;
    const isStarred = Boolean(msg.starred);
    const isSpeakingThis = ttsReady && activeTtsId === msg.id;
    const recalled = !isUser && Array.isArray(msg.recalledFactLabels) ? msg.recalledFactLabels : [];

    const quoteRefHtml = msg.replyTo?.text
      ? `<div class="msg-quote-ref" data-jump-msg="${escapeHtml(msg.replyTo.id || '')}" title="${lang === 'en' ? 'Jump to quoted message' : 'Xem tin nhắn gốc'}">
           <span class="msg-quote-author">↩ ${escapeHtml(msg.replyTo.author || '')}</span>
           <span class="msg-quote-text">${escapeHtml(stripMarkdownPreview(msg.replyTo.text, 70))}</span>
         </div>`
      : '';

    const bubbleHtml = isEditing
      ? `
        <div class="msg-edit-box">
          <textarea id="edit-msg-ta">${escapeHtml(msg.text)}</textarea>
          <div style="display:flex;gap:8px;justify-content:flex-end">
            <button class="btn btn-ghost btn-sm" data-edit-cancel>${lang === 'en' ? 'Cancel' : 'Hủy'}</button>
            <button class="btn btn-primary btn-sm" data-edit-save="${escapeHtml(msg.id)}">${lang === 'en' ? 'Save' : 'Lưu'}</button>
          </div>
        </div>
      `
      : formatRoleplayText(msg.text);

    const recalledHtml = recalled.length
      ? `<div class="msg-recalled-row">${recalled.slice(0, 3).map((lbl) => `<span class="recalled-chip" title="${escapeHtml(lbl)}">🧠 ${lang === 'en' ? 'Recalled' : 'Nhớ lại'}: ${escapeHtml(lbl)}</span>`).join('')}</div>`
      : '';

    const reactionsHtml = renderMessageReactionsHtml(msg.id, msg.reactions);
    const pickerHtml = reactionPickerMsgId === msg.id ? renderReactionPickerHtml(msg.id, msg.reactions) : '';

    return `
      <div class="msg ${isUser ? 'user' : 'assistant'} ${isError ? 'is-error' : ''}" data-msg-id="${escapeHtml(msg.id)}">
        <div class="msg-ava">${isUser ? escapeHtml(userInitial) : botAva}</div>
        <div class="msg-content">
          <div class="msg-author">${escapeHtml(isUser ? userName : bot.name)} ${isStarred ? '<span class="msg-star-dot" title="Đã ghim">★</span>' : ''}</div>
          ${quoteRefHtml}
          <div class="msg-bubble">${bubbleHtml}</div>
          ${recalledHtml}
          ${reactionsHtml}
          <div class="msg-footer">
            ${pickerHtml}
            <span>${escapeHtml(msg.time || '')}</span>
            ${!isUser && !isError && alts.length > 1 ? `
              <span class="swipe-bar">
                <button class="swipe-btn" data-swipe="prev" data-msg="${escapeHtml(msg.id)}" ${activeAlt === 0 ? 'disabled' : ''}>‹</button>
                <span>${activeAlt + 1}/${alts.length}</span>
                <button class="swipe-btn" data-swipe="next" data-msg="${escapeHtml(msg.id)}" ${activeAlt === alts.length - 1 ? 'disabled' : ''}>›</button>
              </span>
            ` : ''}
            <span class="msg-actions">
              <button class="msg-act-btn" data-act="react" data-msg="${escapeHtml(msg.id)}" title="${lang === 'en' ? 'React' : 'Thả cảm xúc'}" aria-label="${lang === 'en' ? 'React' : 'Thả cảm xúc'}">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>
              </button>
              <button class="msg-act-btn ${isStarred ? 'starred' : ''}" data-act="star" data-msg="${escapeHtml(msg.id)}" title="${isStarred ? (lang === 'en' ? 'Unpin moment' : 'Bỏ ghim khoảnh khắc') : (lang === 'en' ? 'Pin moment' : 'Ghim khoảnh khắc')}" aria-label="${isStarred ? (lang === 'en' ? 'Unpin moment' : 'Bỏ ghim khoảnh khắc') : (lang === 'en' ? 'Pin moment' : 'Ghim khoảnh khắc')}">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="${isStarred ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
              </button>
              ${!isError ? `
                <button class="msg-act-btn" data-act="reply" data-msg="${escapeHtml(msg.id)}" title="${lang === 'en' ? 'Quote reply' : 'Trích dẫn trả lời'}" aria-label="${lang === 'en' ? 'Quote reply' : 'Trích dẫn trả lời'}">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg>
                </button>
              ` : ''}
              ${ttsReady && !isError ? `
                <button class="msg-act-btn ${isSpeakingThis ? 'tts-playing' : ''}" data-act="tts" data-msg="${escapeHtml(msg.id)}" title="${isSpeakingThis ? (lang === 'en' ? 'Stop reading' : 'Dừng đọc') : (lang === 'en' ? 'Read aloud' : 'Đọc giọng Việt')}" aria-label="${isSpeakingThis ? (lang === 'en' ? 'Stop reading' : 'Dừng đọc') : (lang === 'en' ? 'Read aloud' : 'Đọc giọng Việt')}">
                  ${isSpeakingThis
                    ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>'
                    : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>'}
                </button>
              ` : ''}
              <button class="msg-act-btn" data-act="copy" data-msg="${escapeHtml(msg.id)}" title="${lang === 'en' ? 'Copy' : 'Sao chép'}">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              </button>
              <button class="msg-act-btn" data-act="edit" data-msg="${escapeHtml(msg.id)}" title="${lang === 'en' ? 'Edit' : 'Sửa'}">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
              </button>
              ${isLastAssistant ? `
                <button class="msg-act-btn" data-act="regen" title="${lang === 'en' ? 'Generate alternative' : 'Tạo phản hồi khác'}">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
                </button>
              ` : ''}
              <button class="msg-act-btn danger" data-act="delete" data-msg="${escapeHtml(msg.id)}" title="${lang === 'en' ? 'Delete' : 'Xóa'}">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
              </button>
            </span>
          </div>
        </div>
      </div>
    `;
  }).join('');

  // Bind quote jumps
  container.querySelectorAll('[data-jump-msg]').forEach((el) => {
    el.addEventListener('click', () => {
      if (el.dataset.jumpMsg) jumpToMessage(el.dataset.jumpMsg);
    });
  });

  // Bind reaction toggle (both picker buttons and existing pills)
  container.querySelectorAll('[data-react-msg]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const msg = chat.messages.find((m) => m.id === btn.dataset.reactMsg);
      const emoji = btn.dataset.reactEmoji;
      if (!msg || !emoji) return;
      if (!msg.reactions || typeof msg.reactions !== 'object') msg.reactions = {};
      if (Number(msg.reactions[emoji] || 0) > 0) {
        delete msg.reactions[emoji];
      } else {
        msg.reactions[emoji] = 1;
      }
      reactionPickerMsgId = null;
      saveState();
      renderMessages(chat, bot);
    });
  });

  container.querySelectorAll('[data-act="react"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.msg;
      reactionPickerMsgId = reactionPickerMsgId === id ? null : id;
      renderMessages(chat, bot);
    });
  });

  container.querySelectorAll('[data-act="star"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const msg = chat.messages.find((m) => m.id === btn.dataset.msg);
      if (!msg) return;
      msg.starred = !msg.starred;
      saveState();
      renderMessages(chat, bot);
      refreshMemoryPane(chat, bot, { preserveFocus: true, full: false });
      showToast(
        msg.starred
          ? (lang === 'en' ? '★ Pinned to Moment Timeline!' : '★ Đã ghim vào Nhật ký khoảnh khắc!')
          : (lang === 'en' ? 'Moment unpinned' : 'Đã bỏ ghim khoảnh khắc'),
        msg.starred ? 'gold' : 'info',
        1800
      );
    });
  });

  container.querySelectorAll('[data-act="reply"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const msg = chat.messages.find((m) => m.id === btn.dataset.msg);
      if (!msg) return;
      quoteReplyDraft = {
        id: msg.id,
        author: msg.role === 'user' ? (store.profile.name || 'You') : bot.name,
        text: msg.text,
      };
      updateQuotePreviewBar();
      document.getElementById('chat-input')?.focus();
    });
  });

  container.querySelectorAll('[data-act="tts"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const msg = chat.messages.find((m) => m.id === btn.dataset.msg);
      if (!msg) return;
      if (getActiveTtsMsgId() === msg.id) {
        stopSpeaking();
        renderMessages(chat, bot);
        return;
      }
      const ok = speakTextVi(msg.text, {
        msgId: msg.id,
        stripActions: store.settings.ttsAutoStripActions !== false,
        onEnd: () => { if (store.activeChatId === chat.id) renderMessages(chat, bot); },
        onError: () => {
          showToast(lang === 'en' ? 'Voice playback unavailable on this browser.' : 'Trình duyệt này chưa hỗ trợ đọc giọng Việt.', 'info', 2400);
          if (store.activeChatId === chat.id) renderMessages(chat, bot);
        },
      });
      if (ok) renderMessages(chat, bot);
    });
  });

  container.querySelectorAll('[data-edit-cancel]').forEach((b) => {
    b.addEventListener('click', () => { editingMsgId = null; renderMessages(chat, bot); });
  });

  container.querySelectorAll('[data-edit-save]').forEach((b) => {
    b.addEventListener('click', () => {
      const id = b.dataset.editSave;
      const val = container.querySelector('#edit-msg-ta')?.value.trim();
      const target = chat.messages.find((m) => m.id === id);
      if (target && val) {
        target.text = val;
        if (Array.isArray(target.alternatives) && target.alternatives.length) {
          target.alternatives[target.activeAlt || 0] = val;
        }
        saveState();
      }
      editingMsgId = null;
      renderMessages(chat, bot);
    });
  });

  container.querySelectorAll('[data-swipe]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const msg = chat.messages.find((m) => m.id === btn.dataset.msg);
      if (!msg || !Array.isArray(msg.alternatives)) return;
      const delta = btn.dataset.swipe === 'next' ? 1 : -1;
      const nextIdx = Math.min(Math.max(0, (msg.activeAlt || 0) + delta), msg.alternatives.length - 1);
      msg.activeAlt = nextIdx;
      msg.text = msg.alternatives[nextIdx];
      saveState();
      renderMessages(chat, bot);
    });
  });

  container.querySelectorAll('[data-act="copy"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const msg = chat.messages.find((m) => m.id === btn.dataset.msg);
      if (!msg) return;
      try {
        await navigator.clipboard.writeText(msg.text);
        showToast(lang === 'en' ? 'Copied!' : 'Đã sao chép!', 'ok', 1600);
      } catch {
        showToast(lang === 'en' ? 'Could not copy' : 'Không thể sao chép', 'error');
      }
    });
  });

  container.querySelectorAll('[data-act="edit"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      editingMsgId = btn.dataset.msg;
      renderMessages(chat, bot);
      container.querySelector('#edit-msg-ta')?.focus();
    });
  });

  container.querySelectorAll('[data-act="regen"]').forEach((btn) => {
    btn.addEventListener('click', () => handleRegenerate(chat, bot));
  });

  container.querySelectorAll('[data-act="delete"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      chat.messages = chat.messages.filter((m) => m.id !== btn.dataset.msg);
      saveState();
      renderMessages(chat, bot);
      if (activeInfoTab === 'memory') updateSummaryDom(chat);
    });
  });

  if (searchCtrl?.isOpen()) searchCtrl.reapply();
}

function setGeneratingUI(busy, bot = null) {
  isGenerating = busy;
  const lang = getLang();
  const typing = document.getElementById('typing-row');
  const typingLbl = document.getElementById('typing-label');
  const sendBtn = document.getElementById('chat-send-btn');
  const smartBar = document.getElementById('smart-replies-bar');
  if (typingLbl && bot) typingLbl.textContent = getCharacterTypingLabel(bot, lang);
  typing?.classList.toggle('hidden', !busy);
  if (busy) smartBar?.classList.add('hidden');
  if (sendBtn) {
    sendBtn.classList.toggle('stop', busy);
    sendBtn.setAttribute(
      'aria-label',
      busy
        ? (lang === 'en' ? 'Stop reply' : 'Dừng trả lời')
        : (lang === 'en' ? 'Send message' : 'Gửi tin nhắn')
    );
    sendBtn.innerHTML = busy
      ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>`
      : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`;
  }
  if (busy) scrollBottom(true);
}

async function sendMessageText(chat, bot, rawText) {
  const text = String(rawText || '').trim();
  if (!text) return;

  // Handle direct slash command execution (e.g. "/scene Quán trà mưa")
  if (text.startsWith('/')) {
    const spaceIdx = text.search(/\s/);
    const cmd = spaceIdx >= 0 ? text.slice(0, spaceIdx) : text;
    const arg = spaceIdx >= 0 ? text.slice(spaceIdx + 1).trim() : '';
    const known = SLASH_CMD_SET.has(cmd.toLowerCase());
    if (known) {
      executeSlashCommand(chat, bot, cmd, arg);
      return;
    }
  }

  const input = document.getElementById('chat-input');
  if (input) {
    input.value = '';
    input.style.height = 'auto';
  }
  slashCtrl?.hide();

  const quoteSnapshot = quoteReplyDraft ? { ...quoteReplyDraft } : null;
  quoteReplyDraft = null;
  updateQuotePreviewBar();

  const now = getTimeLabel();
  const userMsg = {
    id: `m_${Date.now()}`,
    role: 'user',
    text,
    time: now,
    createdAt: Date.now(),
    ...(quoteSnapshot ? { replyTo: quoteSnapshot } : {}),
  };
  chat.messages.push(userMsg);
  chat.lastTime = now;
  chat.updatedAt = Date.now();
  saveState();
  renderMessages(chat, bot);
  scrollBottom(true);

  await runGeneration(chat, bot, false, quoteSnapshot);
}

const SLASH_CMD_SET = new Set([
  '/me', '/ooc', '/scene', '/mood', '/remember', '/pronoun', '/vibe', '/summary', '/search', '/reset', '/help',
]);

async function handleSendOrStop(chat, bot) {
  if (typewriterMsgId) {
    stopTypewriter(true);
  }
  if (isGenerating) {
    activeAbort?.abort();
    activeAbort = null;
    setGeneratingUI(false, bot);
    refreshSmartReplies(chat, bot);
    return;
  }

  const input = document.getElementById('chat-input');
  const text = input?.value.trim();
  if (!text) return;
  await sendMessageText(chat, bot, text);
}

async function handleRegenerate(chat, bot) {
  if (isGenerating || !chat.messages.length) return;
  stopTypewriter(true);
  const last = chat.messages[chat.messages.length - 1];
  const keepAsSwipe = last && last.role === 'assistant' && !last.isError;
  await runGeneration(chat, bot, keepAsSwipe, null);
}

function notifyResultEffects(result, chat, lang) {
  if (!result) return;
  const meta = result.memoryMeta || result;

  if (result.stageChanged && result.newStage) {
    const prevLbl = result.prevStage?.label || '';
    const nextLbl = result.newStage?.label || '';
    const score = Math.round(Number(ensureChatMemory(chat).affinity) || 0);
    showToast(
      `✨ ${prevLbl ? `${prevLbl} → ` : ''}${nextLbl} · ${score}/100`,
      'gold',
      4200
    );
  }

  const side = result.sideEffects || {};
  const sideNotes = [];
  if (side.scene) sideNotes.push(lang === 'en' ? `Scene: ${side.scene}` : `Bối cảnh: ${side.scene}`);
  if (side.pronounPref) sideNotes.push(lang === 'en' ? `Addressing: ${getPronounLabel(side.pronounPref, lang)}` : `Xưng hô: ${getPronounLabel(side.pronounPref, lang)}`);
  if (side.vibe) sideNotes.push(`Vibe: ${getVibeLabel(side.vibe, lang)}`);
  if (side.mood) sideNotes.push(`${getMoodInfo(side.mood, lang).emoji} ${getMoodInfo(side.mood, lang).label}`);
  if (sideNotes.length) {
    showToast(`✦ OOC · ${sideNotes.join(' · ')}`, 'info', 3000);
  } else if (result.pronounDetected?.label) {
    showToast(
      lang === 'en'
        ? `🗣 Switched addressing: ${result.pronounDetected.label}`
        : `🗣 Tự động xưng hô: ${result.pronounDetected.label}`,
      'info',
      2400
    );
  }

  const added = Array.isArray(meta.addedFacts) ? meta.addedFacts : [];
  if (added.length) {
    const first = typeof added[0] === 'string' ? added[0] : (added[0]?.text || '');
    const clipped = first.length > 48 ? `${first.slice(0, 46)}…` : first;
    const more = added.length > 1 ? ` (+${added.length - 1})` : '';
    showToast(lang === 'en' ? `🧠 Remembered: ${clipped}${more}` : `🧠 Đã ghi nhớ: ${clipped}${more}`, 'info', 2800);
  } else if (meta.sceneChanged && !side.scene) {
    const scene = ensureChatMemory(chat).scene || '';
    if (scene) {
      const clipped = scene.length > 44 ? `${scene.slice(0, 42)}…` : scene;
      showToast(lang === 'en' ? `📍 Scene: ${clipped}` : `📍 Bối cảnh: ${clipped}`, 'info', 2600);
    }
  }
}

async function runGeneration(chat, bot, appendAlternative, quoteReply = null) {
  const controller = new AbortController();
  activeAbort = controller;
  setGeneratingUI(true, bot);

  const lang = getLang();
  ensureChatMemory(chat);
  const history = appendAlternative ? chat.messages.slice(0, -1) : chat.messages;
  const lastMsg = chat.messages[chat.messages.length - 1];
  const altSeed = appendAlternative ? (lastMsg?.alternatives?.length || 1) : 0;

  try {
    const result = await generateAIReply(bot, history, {
      signal: controller.signal,
      altSeed,
      chat,
      quoteReply,
    });
    const now = getTimeLabel();
    const recalledLabels = Array.isArray(result.recalledFactLabels) ? result.recalledFactLabels : [];
    lastIntent = result.intent || '';

    let targetMsgId;
    if (appendAlternative && lastMsg && lastMsg.role === 'assistant' && !lastMsg.isError) {
      if (!Array.isArray(lastMsg.alternatives)) lastMsg.alternatives = [lastMsg.text];
      lastMsg.alternatives.push(result.text);
      lastMsg.activeAlt = lastMsg.alternatives.length - 1;
      lastMsg.text = result.text;
      lastMsg.time = now;
      lastMsg.recalledFactLabels = recalledLabels;
      if (result.appliedPronoun) lastMsg.appliedPronoun = result.appliedPronoun;
      targetMsgId = lastMsg.id;
    } else {
      targetMsgId = `m_${Date.now()}_a`;
      chat.messages.push({
        id: targetMsgId,
        role: 'assistant',
        text: result.text,
        alternatives: [result.text],
        activeAlt: 0,
        time: now,
        createdAt: Date.now(),
        ...(recalledLabels.length ? { recalledFactLabels: recalledLabels } : {}),
        ...(result.appliedPronoun ? { appliedPronoun: result.appliedPronoun } : {}),
      });
    }

    chat.lastTime = now;
    chat.updatedAt = Date.now();
    saveState();
    renderMessages(chat, bot);
    scrollBottom(true);

    // Smooth skippable typewriter reveal for non-OOC fresh replies
    if (!result.oocHandled && store.activeChatId === chat.id) {
      startTypewriterReveal(targetMsgId, result.text);
    }

    refreshMemoryPane(chat, bot, { preserveFocus: true, full: false });
    notifyResultEffects(result, chat, lang);
    maybeAutoSummarize(chat, bot, result.mode);
  } catch (err) {
    if (err.name !== 'AbortError') {
      showToast(err.message || (lang === 'en' ? 'AI connection error' : 'Lỗi kết nối AI'), 'error', 4200);
      if (!appendAlternative) {
        const now = getTimeLabel();
        chat.messages.push({
          id: `m_${Date.now()}_e`,
          role: 'assistant',
          isError: true,
          text: lang === 'en'
            ? `*Connection interrupted.* \`${err.message}\` — Please check **Settings → AI Backend** or switch to **Nova Free Mode**.`
            : `*Kết nối bị gián đoạn.* \`${err.message}\` — Hãy kiểm tra **Cài đặt → AI Backend** hoặc chuyển sang **Nova Free Mode**.`,
          alternatives: [],
          activeAlt: 0,
          time: now,
          createdAt: Date.now(),
        });
        saveState();
        renderMessages(chat, bot);
        scrollBottom(true);
      }
    }
  } finally {
    if (activeAbort === controller) activeAbort = null;
    setGeneratingUI(false, bot);
    refreshSmartReplies(chat, bot);
  }
}

function scrollBottom(smooth = true, force = false) {
  if (!force && store.settings.autoScroll === false) return;
  const feed = document.getElementById('messages-feed');
  if (!feed) return;
  requestAnimationFrame(() => {
    feed.scrollTo({ top: feed.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  });
}

function exportChatMarkdown(chat, bot) {
  const lang = getLang();
  const userName = store.profile.name || 'User';
  const memory = ensureChatMemory(chat);
  const mood = getMoodInfo(memory.mood, lang);
  const stage = getStageInfo(memory.affinity, lang);
  const facts = Array.isArray(memory.facts) ? memory.facts : [];
  const starred = (chat.messages || []).filter((m) => m.starred);

  const lines = [
    `# NOVA AI Chat — ${bot.name}`,
    `_Exported: ${new Date().toLocaleString()}_`,
    `- **Mood:** ${mood.emoji} ${mood.label}`,
    `- **Affinity:** ${stage.score}/100 (${stage.label})`,
    `- **Addressing (Xưng hô):** ${getPronounLabel(memory.pronounPref || 'auto', lang)}`,
    `- **Vibe:** ${getVibeLabel(memory.vibe || 'natural', lang)}`,
  ];
  if (memory.scene) lines.push(`- **Scene:** ${memory.scene}`);
  if (memory.summary) lines.push('', `> **Summary:** ${memory.summary}`);
  if (facts.length) {
    lines.push('', '## Remembered Facts', ...facts.map((f) => `- [${getCategoryLabel(f.category, lang)}] ${f.text}`));
  }
  if (starred.length) {
    lines.push('', '## Starred Moments ★', ...starred.map((m) => `- (${m.time || ''}) **${m.role === 'user' ? userName : bot.name}:** ${stripMarkdownPreview(m.text, 220)}`));
  }
  lines.push('', '## Transcript', '');
  for (const m of chat.messages) {
    if (m.isError) continue;
    const tag = m.starred ? ' ★' : '';
    lines.push(`### ${m.role === 'user' ? userName : bot.name} (${m.time || ''})${tag}\n${m.text}\n`);
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `nova-chat-${bot.name.toLowerCase().replace(/\s+/g, '-')}.md`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(lang === 'en' ? 'Exported chat history (.md)' : 'Đã xuất lịch sử trò chuyện (.md)', 'ok');
}

function exportChatJson(chat, bot) {
  const lang = getLang();
  const safePayload = {
    version: '3.3.0',
    exportedAt: new Date().toISOString(),
    character: {
      id: bot.id,
      name: bot.name,
      category: bot.category,
      style: bot.style,
    },
    chat: {
      id: chat.id,
      botId: chat.botId,
      lastTime: chat.lastTime,
      updatedAt: chat.updatedAt,
      memory: ensureChatMemory(chat),
      messages: (chat.messages || []).filter((m) => !m.isError),
    },
  };
  const blob = new Blob([JSON.stringify(safePayload, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `nova-chat-${bot.name.toLowerCase().replace(/\s+/g, '-')}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(lang === 'en' ? 'Exported chat (.json)' : 'Đã xuất cuộc trò chuyện (.json)', 'ok');
}
