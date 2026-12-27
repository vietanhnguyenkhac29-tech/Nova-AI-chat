/* ═══════════════════════════════════════════════════
   NOVA AI v3.2 — Split-Pane Chat Room & Live Memory
   Features: Copy, Edit, Delete, Regenerate, Swipe (< 1/3 >),
   Stop Generation, Export Markdown, 2-Tab Profile/Memory Pane
   ═══════════════════════════════════════════════════ */

import { store, saveState, getBot, getChat, getTimeLabel, ensureChatMemory } from '../core/state.js';
import { MOOD_META, getRelationshipStage, addManualFact, removeFact } from '../core/memoryEngine.js';
import { generateAIReply, getActiveEngineLabel, summarizeChatWithAI } from '../core/api.js';
import { escapeHtml, formatRoleplayText, showConfirm, showToast } from './modal.js';

let activeAbort = null;
let editingMsgId = null;
let isGenerating = false;
let isSummarizing = false;
let mobileInfoOpen = false;
let activeInfoTab = 'profile';
let callbacks = {};

const FACT_CATEGORIES = [
  { key: 'note', vi: 'Ghi chú', en: 'Note' },
  { key: 'preference', vi: 'Sở thích', en: 'Preference' },
  { key: 'promise', vi: 'Lời hứa', en: 'Promise' },
  { key: 'gift', vi: 'Quà tặng', en: 'Gift' },
  { key: 'secret', vi: 'Bí mật', en: 'Secret' },
  { key: 'event', vi: 'Sự kiện', en: 'Event' },
  { key: 'name', vi: 'Tên gọi', en: 'Name' },
  { key: 'location', vi: 'Địa điểm', en: 'Location' },
];

function getLang() {
  return store.settings.language === 'en' ? 'en' : 'vi';
}

function getMoodInfo(moodKey, lang) {
  const resolvedKey = MOOD_META?.[moodKey] ? moodKey : (MOOD_META?.calm ? 'calm' : 'neutral');
  const fallback = { labelVi: 'Bình tĩnh', labelEn: 'Calm', emoji: '😌', tone: '' };
  const meta = MOOD_META?.[resolvedKey] || fallback;
  return {
    emoji: meta.emoji || '😌',
    label: lang === 'en' ? (meta.labelEn || meta.labelVi || 'Calm') : (meta.labelVi || meta.labelEn || 'Bình tĩnh'),
    tone: String(resolvedKey || 'calm').replace(/[^a-z0-9_-]/gi, '').toLowerCase(),
  };
}

function getCategoryLabel(category, lang) {
  const key = String(category || 'note').toLowerCase();
  const found = FACT_CATEGORIES.find((c) => c.key === key);
  if (found) return lang === 'en' ? found.en : found.vi;
  return key.charAt(0).toUpperCase() + key.slice(1);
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

export function openChatRoom(chatId, opts = {}) {
  callbacks = opts;
  const chat = getChat(chatId);
  if (!chat) return;
  const bot = getBot(chat.botId);
  if (!bot) return;

  ensureChatMemory(chat);

  store.activeChatId = chatId;
  editingMsgId = null;
  mobileInfoOpen = false;
  isSummarizing = false;

  const overlay = document.getElementById('chat-overlay');
  if (!overlay) return;

  overlay.setAttribute('aria-hidden', 'false');
  renderChatShell(chat, bot);
  overlay.classList.add('open');
  scrollBottom(false, true);

  setTimeout(() => overlay.querySelector('#chat-input')?.focus(), 220);
}

export function closeChatRoom() {
  if (activeAbort) {
    activeAbort.abort();
    activeAbort = null;
  }
  isGenerating = false;
  isSummarizing = false;
  editingMsgId = null;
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
  const el = document.getElementById('chat-peer-mood');
  if (!el || !chat) return;
  const lang = getLang();
  const memory = ensureChatMemory(chat);
  const mood = getMoodInfo(memory.mood, lang);
  el.textContent = mood.emoji;
  el.setAttribute('title', `${lang === 'en' ? 'Mood' : 'Tâm trạng'}: ${mood.label}`);
  el.setAttribute('aria-label', `${lang === 'en' ? 'Mood' : 'Tâm trạng'}: ${mood.label}`);
}

function renderMemoryTabHtml(chat, bot, lang) {
  const memory = ensureChatMemory(chat);
  const mood = getMoodInfo(memory.mood, lang);
  const stage = getStageInfo(memory.affinity, lang);
  const facts = Array.isArray(memory.facts) ? memory.facts : [];
  const lastSum = Number(memory.lastSummarizedCount) || 0;
  const msgCount = Array.isArray(chat.messages) ? chat.messages.length : 0;

  const moodTitle = lang === 'en' ? 'Current Mood' : 'Tâm trạng hiện tại';
  const affinityTitle = lang === 'en' ? 'Relationship Affinity' : 'Độ thân thiết';
  const sceneTitle = lang === 'en' ? 'Active Scene' : 'Bối cảnh hiện tại';
  const scenePlaceholder = lang === 'en' ? 'e.g. Rainy rooftop café, Tokyo...' : 'VD: Quán cà phê sân thượng mưa...';
  const notesTitle = lang === 'en' ? 'Pinned Story Notes' : 'Ghi chú cốt truyện ghim';
  const notesHint = lang === 'en'
    ? 'Always sent to the AI so key lore is never forgotten.'
    : 'Luôn gửi cho AI để không bao giờ quên chi tiết quan trọng.';
  const notesPlaceholder = lang === 'en'
    ? 'Key plot points, secret identity, current quest...'
    : 'Mốc cốt truyện, bí mật, nhiệm vụ hiện tại...';
  const saveLabel = lang === 'en' ? 'Save' : 'Lưu';
  const factsTitle = lang === 'en' ? 'Remembered Facts' : 'Ký ức đã ghi nhớ';
  const factPlaceholder = lang === 'en' ? 'Add a memory fact...' : 'Thêm ký ức mới...';
  const addLabel = lang === 'en' ? 'Add' : 'Thêm';
  const emptyFacts = lang === 'en'
    ? 'No extracted facts yet. Chat naturally or add one below.'
    : 'Chưa có ký ức nào. Hãy trò chuyện tự nhiên hoặc thêm ở bên dưới.';
  const summaryTitle = lang === 'en' ? 'Plot Summary' : 'Tóm tắt cốt truyện';
  const summaryEmpty = lang === 'en'
    ? 'No summary yet. Click below to generate a compact plot recap.'
    : 'Chưa có tóm tắt. Bấm nút bên dưới để tạo bản tóm tắt cốt truyện.';
  const summarizeLabel = isSummarizing
    ? (lang === 'en' ? 'Summarizing…' : 'Đang tóm tắt…')
    : (lang === 'en' ? 'Summarize Now' : 'Cập nhật tóm tắt');
  const syncLabel = lang === 'en'
    ? `Synced ${lastSum}/${msgCount} msgs`
    : `Đã tóm tắt ${lastSum}/${msgCount} tin`;

  const catOptions = FACT_CATEGORIES.slice(0, 6).map((c) => (
    `<option value="${escapeHtml(c.key)}">${escapeHtml(lang === 'en' ? c.en : c.vi)}</option>`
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
    : `<div class="mem-empty">${escapeHtml(emptyFacts)}</div>`;

  return `
    <div class="mem-section">
      <div class="mem-mood-card">
        <div class="mem-card-label">${escapeHtml(moodTitle)}</div>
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
      </div>

      <div class="mem-affinity-card">
        <div class="mem-affinity-head">
          <span class="mem-card-label">${escapeHtml(affinityTitle)}</span>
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
      <div class="info-block-title">${escapeHtml(sceneTitle)}</div>
      <div class="mem-scene-row">
        <input
          type="text"
          id="mem-scene-input"
          class="mem-input"
          value="${escapeHtml(memory.scene || '')}"
          placeholder="${escapeHtml(scenePlaceholder)}"
          maxlength="160"
        />
      </div>
    </div>

    <div class="info-block mem-block">
      <div class="info-block-title">${escapeHtml(notesTitle)}</div>
      <textarea
        id="mem-pinned-input"
        class="mem-textarea"
        rows="3"
        placeholder="${escapeHtml(notesPlaceholder)}"
      >${escapeHtml(memory.pinnedNotes || '')}</textarea>
      <div class="mem-save-row">
        <span class="mem-hint">${escapeHtml(notesHint)}</span>
        <button type="button" class="btn btn-primary btn-sm mem-save-btn" id="mem-pinned-save">${escapeHtml(saveLabel)}</button>
      </div>
    </div>

    <div class="info-block mem-block">
      <div class="mem-block-head">
        <div class="info-block-title">${escapeHtml(factsTitle)}</div>
        <span class="mem-count-pill" id="mem-facts-count">${facts.length}</span>
      </div>
      <div class="mem-facts-list" id="mem-facts-list">${factsHtml}</div>
      <div class="mem-fact-add">
        <div class="mem-fact-add-row">
          <input
            type="text"
            id="mem-fact-input"
            class="mem-input"
            placeholder="${escapeHtml(factPlaceholder)}"
            maxlength="200"
          />
          <button type="button" class="btn btn-ghost btn-sm mem-add-btn" id="mem-fact-add">${escapeHtml(addLabel)}</button>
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
        <div class="info-block-title">${escapeHtml(summaryTitle)}</div>
        <span class="mem-summary-meta" id="mem-summary-meta">${escapeHtml(syncLabel)}</span>
      </div>
      <div class="mem-summary-text ${memory.summary ? '' : 'is-empty'}" id="mem-summary-text">
        ${escapeHtml(memory.summary || summaryEmpty)}
      </div>
      <button type="button" class="btn btn-gold btn-sm mem-summarize-btn" id="mem-summary-btn" ${isSummarizing ? 'disabled' : ''}>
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

function bindMemoryEvents(chat, bot) {
  const memPanel = document.getElementById('info-tab-memory');
  if (!memPanel) return;
  const lang = getLang();

  // Active scene input (save on blur or Enter)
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
    // Return focus to fact input for rapid additions
    document.getElementById('mem-fact-input')?.focus();
  };
  memPanel.querySelector('#mem-fact-add')?.addEventListener('click', handleAddFact);
  factInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddFact();
    }
  });

  // Delete fact buttons
  bindFactDeleteButtons(memPanel, chat, bot);

  // Summarize Now button
  memPanel.querySelector('#mem-summary-btn')?.addEventListener('click', () => {
    handleManualSummarize(chat, bot);
  });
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
    const emptyFacts = lang === 'en'
      ? 'No extracted facts yet. Chat naturally or add one below.'
      : 'Chưa có ký ức nào. Hãy trò chuyện tự nhiên hoặc thêm ở bên dưới.';
    listEl.innerHTML = `<div class="mem-empty">${escapeHtml(emptyFacts)}</div>`;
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
    const summaryEmpty = lang === 'en'
      ? 'No summary yet. Click below to generate a compact plot recap.'
      : 'Chưa có tóm tắt. Bấm nút bên dưới để tạo bản tóm tắt cốt truyện.';
    textEl.textContent = memory.summary || summaryEmpty;
    textEl.classList.toggle('is-empty', !memory.summary);
  }
  if (metaEl) {
    metaEl.textContent = lang === 'en'
      ? `Synced ${lastSum}/${msgCount} msgs`
      : `Đã tóm tắt ${lastSum}/${msgCount} tin`;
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

/**
 * Refresh the Memory Tab DOM in place without stealing focus from composer
 * or clobbering active edits inside memory inputs.
 */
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
    if (prevFocusId && prevFocusId === 'chat-input') {
      document.getElementById('chat-input')?.focus();
    }
    return;
  }

  // Targeted patch so focus and in-progress typing stay completely undisturbed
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

  const sceneInput = memPanel.querySelector('#mem-scene-input');
  if (sceneInput && document.activeElement !== sceneInput) {
    sceneInput.value = memory.scene || '';
  }

  const pinnedInput = memPanel.querySelector('#mem-pinned-input');
  if (pinnedInput && document.activeElement !== pinnedInput) {
    pinnedInput.value = memory.pinnedNotes || '';
  }

  renderFactsListOnly(chat, bot);
  updateSummaryDom(chat);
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
      showToast(
        lang === 'en' ? 'Plot summary updated!' : 'Đã cập nhật tóm tắt cốt truyện!',
        'ok',
        2200
      );
    }
  } catch (err) {
    if (err.name !== 'AbortError' && store.activeChatId === chat.id) {
      showToast(
        err.message || (lang === 'en' ? 'Failed to summarize chat' : 'Không thể tóm tắt đoạn chat'),
        'error',
        3200
      );
    }
  } finally {
    isSummarizing = false;
    if (store.activeChatId === chat.id) {
      updateSummaryDom(chat);
    }
  }
}

async function maybeAutoSummarize(chat, bot, resultMode) {
  if (isSummarizing) return;
  if (resultMode !== 'live') return;
  if (!store.settings.chatMemoryAuto) return;
  const every = Number(store.ai.autoSummarizeEvery) || 0;
  if (every <= 0) return;

  const memory = ensureChatMemory(chat);
  const delta = chat.messages.length - (Number(memory.lastSummarizedCount) || 0);
  if (delta < every) return;

  isSummarizing = true;
  if (activeInfoTab === 'memory' && store.activeChatId === chat.id) {
    updateSummaryDom(chat);
  }
  try {
    await summarizeChatWithAI(bot, chat);
    saveState();
  } catch (err) {
    console.warn('[NOVA] Auto-summarize skipped:', err?.message || err);
  } finally {
    isSummarizing = false;
    if (activeInfoTab === 'memory' && store.activeChatId === chat.id) {
      updateSummaryDom(chat);
    }
  }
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

  overlay.innerHTML = `
    <div class="chat-shell">
      <div class="chat-main">
        <header class="chat-topbar">
          <button class="icon-btn" id="chat-back-btn" aria-label="Back">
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
                <span class="chat-peer-mood" id="chat-peer-mood" title="${escapeHtml(`${lang === 'en' ? 'Mood' : 'Tâm trạng'}: ${mood.label}`)}" aria-label="${escapeHtml(`${lang === 'en' ? 'Mood' : 'Tâm trạng'}: ${mood.label}`)}">${escapeHtml(mood.emoji)}</span>
              </div>
            </div>
          </div>

          <div class="chat-topbar-actions">
            <button class="icon-btn" id="chat-new-btn" title="${lang === 'en' ? 'New chat with character' : 'Bắt đầu đoạn chat mới'}">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            </button>
            <button class="icon-btn" id="chat-export-btn" title="${lang === 'en' ? 'Export Markdown' : 'Xuất lịch sử (.md)'}">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            </button>
            <button class="icon-btn" id="chat-info-toggle" title="${lang === 'en' ? 'Character Memory' : 'Hồ sơ & Trí nhớ nhân vật'}">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
            </button>
          </div>
        </header>

        <div class="engine-strip ${engine.live ? 'live' : ''}" id="chat-engine-strip">
          <span>${engine.live
            ? `● ${lang === 'en' ? 'Connected to' : 'Đang kết nối'}: ${escapeHtml(engine.text)}`
            : `✦ ${lang === 'en' ? 'Nova Free Mode (offline demo) — tap to add free Gemini / OpenRouter / Groq key' : 'Đang dùng Nova Free Mode — bấm để gắn khóa Gemini / OpenRouter / Groq miễn phí'}`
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
        </div>

        <div class="chat-composer">
          <div class="composer-inner">
            <button class="regen-btn" id="chat-regen-btn" title="${lang === 'en' ? 'Regenerate reply' : 'Tạo lại câu trả lời'}">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
            </button>
            <div class="composer-box">
              <textarea id="chat-input" rows="1" placeholder="${escapeHtml(lang === 'en' ? `Message ${bot.name}… (use *asterisks* for actions)` : `Nhắn cho ${bot.name}… (dùng *dấu sao* để tả hành động)`)}"></textarea>
            </div>
            <button class="send-btn" id="chat-send-btn" aria-label="Send message">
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

      if (targetTab === 'memory') {
        refreshMemoryPane(chat, bot, { preserveFocus: false, full: true });
      }
    });
  });

  // Bind memory tab controls immediately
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
  overlay.querySelector('#chat-peer-toggle')?.addEventListener('click', toggleInfo);
  overlay.querySelector('#info-close-mobile')?.addEventListener('click', () => {
    mobileInfoOpen = false;
    overlay.querySelector('#chat-info-pane')?.classList.remove('mobile-open');
  });

  overlay.querySelector('#info-edit-bot-btn')?.addEventListener('click', () => {
    closeChatRoom();
    callbacks.onEditBot?.(bot);
  });

  overlay.querySelector('#chat-new-btn')?.addEventListener('click', () => {
    showConfirm({
      title: lang === 'en' ? 'Start fresh chat?' : 'Bắt đầu cuộc trò chuyện mới?',
      message: lang === 'en'
        ? `Reset conversation with ${bot.name} to the opening message?`
        : `Tạo đoạn chat mới với ${bot.name} từ lời chào đầu tiên?`,
      confirmText: lang === 'en' ? 'New Chat' : 'Tạo mới',
      danger: false,
      onConfirm: () => {
        const newChat = {
          id: `c_${Date.now()}`,
          botId: bot.id,
          messages: [{
            id: `m_${Date.now()}`,
            role: 'assistant',
            text: bot.greeting || `*${bot.name} mỉm cười chào bạn.* "Xin chào!"`,
            alternatives: [bot.greeting || `*${bot.name} mỉm cười chào bạn.* "Xin chào!"`],
            activeAlt: 0,
            time: getTimeLabel(),
          }],
          lastTime: getTimeLabel(),
          updatedAt: Date.now(),
        };
        ensureChatMemory(newChat);
        store.chats.unshift(newChat);
        saveState();
        openChatRoom(newChat.id, callbacks);
      },
    });
  });

  overlay.querySelector('#chat-export-btn')?.addEventListener('click', () => exportChatMarkdown(chat, bot));

  const input = overlay.querySelector('#chat-input');
  input?.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 132)}px`;
  });
  input?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendOrStop(chat, bot);
    }
  });

  overlay.querySelector('#chat-send-btn')?.addEventListener('click', () => handleSendOrStop(chat, bot));
  overlay.querySelector('#chat-regen-btn')?.addEventListener('click', () => handleRegenerate(chat, bot));

  renderMessages(chat, bot);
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

  container.innerHTML = chat.messages.map((msg, idx) => {
    const isUser = msg.role === 'user';
    const isEditing = editingMsgId === msg.id;
    const alts = Array.isArray(msg.alternatives) && msg.alternatives.length ? msg.alternatives : [msg.text];
    const activeAlt = Math.min(Math.max(0, msg.activeAlt || 0), alts.length - 1);
    const isLastAssistant = !isUser && idx === chat.messages.length - 1;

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

    return `
      <div class="msg ${isUser ? 'user' : 'assistant'}" data-msg-id="${escapeHtml(msg.id)}">
        <div class="msg-ava">${isUser ? escapeHtml(userInitial) : botAva}</div>
        <div class="msg-content">
          <div class="msg-author">${escapeHtml(isUser ? userName : bot.name)}</div>
          <div class="msg-bubble">${bubbleHtml}</div>
          <div class="msg-footer">
            <span>${escapeHtml(msg.time || '')}</span>
            ${!isUser && alts.length > 1 ? `
              <span class="swipe-bar">
                <button class="swipe-btn" data-swipe="prev" data-msg="${escapeHtml(msg.id)}" ${activeAlt === 0 ? 'disabled' : ''}>‹</button>
                <span>${activeAlt + 1}/${alts.length}</span>
                <button class="swipe-btn" data-swipe="next" data-msg="${escapeHtml(msg.id)}" ${activeAlt === alts.length - 1 ? 'disabled' : ''}>›</button>
              </span>
            ` : ''}
            <span class="msg-actions">
              <button class="msg-act-btn" data-act="copy" data-msg="${escapeHtml(msg.id)}" title="Copy">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              </button>
              <button class="msg-act-btn" data-act="edit" data-msg="${escapeHtml(msg.id)}" title="Edit">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
              </button>
              ${isLastAssistant ? `
                <button class="msg-act-btn" data-act="regen" title="${lang === 'en' ? 'Generate alternative' : 'Tạo phản hồi khác'}">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
                </button>
              ` : ''}
              <button class="msg-act-btn danger" data-act="delete" data-msg="${escapeHtml(msg.id)}" title="Delete">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
              </button>
            </span>
          </div>
        </div>
      </div>
    `;
  }).join('');

  // Bind message actions
  container.querySelectorAll('[data-edit-cancel]').forEach((b) => {
    b.addEventListener('click', () => {
      editingMsgId = null;
      renderMessages(chat, bot);
    });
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
}

function setGeneratingUI(busy) {
  isGenerating = busy;
  const typing = document.getElementById('typing-row');
  const sendBtn = document.getElementById('chat-send-btn');
  typing?.classList.toggle('hidden', !busy);
  if (sendBtn) {
    sendBtn.classList.toggle('stop', busy);
    sendBtn.innerHTML = busy
      ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>`
      : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`;
  }
  if (busy) scrollBottom(true);
}

async function handleSendOrStop(chat, bot) {
  if (isGenerating) {
    activeAbort?.abort();
    activeAbort = null;
    setGeneratingUI(false);
    return;
  }

  const input = document.getElementById('chat-input');
  const text = input?.value.trim();
  if (!text) return;

  input.value = '';
  input.style.height = 'auto';

  const now = getTimeLabel();
  chat.messages.push({ id: `m_${Date.now()}`, role: 'user', text, time: now });
  chat.lastTime = now;
  chat.updatedAt = Date.now();
  saveState();
  renderMessages(chat, bot);
  scrollBottom(true);

  await runGeneration(chat, bot, false);
}

async function handleRegenerate(chat, bot) {
  if (isGenerating || !chat.messages.length) return;
  const last = chat.messages[chat.messages.length - 1];
  const keepAsSwipe = last && last.role === 'assistant';
  await runGeneration(chat, bot, keepAsSwipe);
}

function notifyMemoryUpdates(memoryMeta, chat, lang) {
  if (!memoryMeta) return;
  const added = Array.isArray(memoryMeta.addedFacts) ? memoryMeta.addedFacts : [];
  if (added.length) {
    const first = typeof added[0] === 'string' ? added[0] : (added[0]?.text || '');
    const clipped = first.length > 48 ? `${first.slice(0, 46)}…` : first;
    const more = added.length > 1 ? ` (+${added.length - 1})` : '';
    const msg = lang === 'en'
      ? `🧠 Remembered: ${clipped}${more}`
      : `🧠 Đã ghi nhớ: ${clipped}${more}`;
    showToast(msg, 'info', 2800);
  } else if (memoryMeta.sceneChanged) {
    const scene = ensureChatMemory(chat).scene || '';
    if (scene) {
      const clipped = scene.length > 44 ? `${scene.slice(0, 42)}…` : scene;
      const msg = lang === 'en'
        ? `📍 Scene: ${clipped}`
        : `📍 Bối cảnh: ${clipped}`;
      showToast(msg, 'info', 2600);
    }
  }
}

async function runGeneration(chat, bot, appendAlternative) {
  const controller = new AbortController();
  activeAbort = controller;
  setGeneratingUI(true);

  const lang = getLang();
  ensureChatMemory(chat);
  const history = appendAlternative ? chat.messages.slice(0, -1) : chat.messages;
  const lastMsg = chat.messages[chat.messages.length - 1];
  const altSeed = appendAlternative ? (lastMsg?.alternatives?.length || 1) : 0;

  try {
    const result = await generateAIReply(bot, history, { signal: controller.signal, altSeed, chat });
    const now = getTimeLabel();

    if (appendAlternative && lastMsg && lastMsg.role === 'assistant') {
      if (!Array.isArray(lastMsg.alternatives)) lastMsg.alternatives = [lastMsg.text];
      lastMsg.alternatives.push(result.text);
      lastMsg.activeAlt = lastMsg.alternatives.length - 1;
      lastMsg.text = result.text;
      lastMsg.time = now;
    } else {
      chat.messages.push({
        id: `m_${Date.now()}_a`,
        role: 'assistant',
        text: result.text,
        alternatives: [result.text],
        activeAlt: 0,
        time: now,
      });
    }

    chat.lastTime = now;
    chat.updatedAt = Date.now();
    saveState();
    renderMessages(chat, bot);
    scrollBottom(true);

    // Refresh Memory tab & header mood without stealing composer focus
    refreshMemoryPane(chat, bot, { preserveFocus: true, full: false });
    notifyMemoryUpdates(result.memoryMeta, chat, lang);

    // Auto-summarize silently in live mode when threshold reached
    maybeAutoSummarize(chat, bot, result.mode);
  } catch (err) {
    if (err.name !== 'AbortError') {
      showToast(err.message || (lang === 'en' ? 'AI connection error' : 'Lỗi kết nối AI'), 'error', 4200);
      if (!appendAlternative) {
        chat.messages.push({
          id: `m_${Date.now()}_e`,
          role: 'assistant',
          text: lang === 'en'
            ? `*Connection interrupted.* \`${err.message}\` — Please check **Settings → AI Backend** or switch to **Nova Free Mode**.`
            : `*Kết nối bị gián đoạn.* \`${err.message}\` — Hãy kiểm tra **Cài đặt → AI Backend** hoặc chuyển sang **Nova Free Mode**.`,
          alternatives: [],
          activeAlt: 0,
          time: getTimeLabel(),
        });
        renderMessages(chat, bot);
        scrollBottom(true);
      }
    }
  } finally {
    if (activeAbort === controller) activeAbort = null;
    setGeneratingUI(false);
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
  const headerExtras = [];
  if (memory.scene) headerExtras.push(`_Scene: ${memory.scene}_`);
  if (memory.summary) headerExtras.push(`\n> **Summary:** ${memory.summary}`);

  const lines = [
    `# NOVA AI Chat — ${bot.name}`,
    `_Exported: ${new Date().toLocaleString()}_`,
    ...headerExtras,
    '',
    ...chat.messages.map((m) => `### ${m.role === 'user' ? userName : bot.name} (${m.time || ''})\n${m.text}\n`),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/markdown' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `nova-chat-${bot.name.toLowerCase().replace(/\s+/g, '-')}.md`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(lang === 'en' ? 'Exported chat history (.md)' : 'Đã xuất lịch sử trò chuyện (.md)', 'ok');
}
