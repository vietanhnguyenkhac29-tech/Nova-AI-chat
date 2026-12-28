/* ═══════════════════════════════════════════════════
   NOVA AI v3.3 — Modular In-Chat UX Helpers
   Slash Commands, Smart Replies, In-Chat Search,
   Quick RP Syntax Wrapper, Emoji Reactions,
   Vietnamese Web Speech TTS & Typing Labels
   ═══════════════════════════════════════════════════ */

import { escapeHtml } from './modal.js';

export const REACTION_EMOJIS = ['❤️', '😊', '😮', '😂', '🥺', '🔥'];

export const SLASH_COMMANDS = [
  {
    cmd: '/me',
    argHintVi: '<hành động>',
    argHintEn: '<action>',
    descVi: 'Gửi hành động nhập vai dạng *hành động*',
    descEn: 'Send roleplay action wrapped in *asterisks*',
    needsArg: true,
    icon: '✦',
  },
  {
    cmd: '/ooc',
    argHintVi: '<chỉ dẫn>',
    argHintEn: '<direction>',
    descVi: 'Nhắn ngoài nhân vật (OOC: ...)',
    descEn: 'Send an Out-Of-Character note',
    needsArg: true,
    icon: '💬',
  },
  {
    cmd: '/scene',
    argHintVi: '<bối cảnh>',
    argHintEn: '<scene>',
    descVi: 'Đổi bối cảnh hiện tại trực tiếp',
    descEn: 'Update active scene live',
    needsArg: true,
    icon: '📍',
  },
  {
    cmd: '/mood',
    argHintVi: '<tâm trạng>',
    argHintEn: '<mood>',
    descVi: 'Đổi tâm trạng (calm, happy, shy, warm, teasing, worried, sad, angry, curious, intense)',
    descEn: 'Set character mood live',
    needsArg: true,
    icon: '😊',
  },
  {
    cmd: '/remember',
    argHintVi: '<ghi nhớ>',
    argHintEn: '<fact>',
    descVi: 'Thêm nhanh ký ức thủ công cho nhân vật',
    descEn: 'Add a manual memory fact',
    needsArg: true,
    icon: '🧠',
  },
  {
    cmd: '/pronoun',
    argHintVi: '<auto|anh_em|em_anh|chi_em|em_chi|minh_cau|to_cau|toi_ban|tao_may|ta_nguoi>',
    argHintEn: '<preset>',
    descVi: 'Khóa cách xưng hô tiếng Việt cho đoạn chat',
    descEn: 'Lock Vietnamese pronoun preset',
    needsArg: true,
    icon: '🗣',
  },
  {
    cmd: '/vibe',
    argHintVi: '<natural|deep_rp|playful|healing|storyteller>',
    argHintEn: '<vibe>',
    descVi: 'Đổi phong cách & năng lượng trò chuyện',
    descEn: 'Switch conversation vibe',
    needsArg: true,
    icon: '🎭',
  },
  {
    cmd: '/summary',
    argHintVi: '',
    argHintEn: '',
    descVi: 'Cập nhật tóm tắt cốt truyện ngay',
    descEn: 'Trigger plot summary update',
    needsArg: false,
    icon: '📝',
  },
  {
    cmd: '/search',
    argHintVi: '<từ khóa>',
    argHintEn: '<keyword>',
    descVi: 'Tìm kiếm tin nhắn trong đoạn chat',
    descEn: 'Open in-chat message search',
    needsArg: false,
    icon: '🔎',
  },
  {
    cmd: '/reset',
    argHintVi: '',
    argHintEn: '',
    descVi: 'Bắt đầu đoạn chat mới (có xác nhận)',
    descEn: 'Start fresh chat with confirmation',
    needsArg: false,
    icon: '↻',
  },
  {
    cmd: '/help',
    argHintVi: '',
    argHintEn: '',
    descVi: 'Xem danh sách tất cả lệnh nhanh',
    descEn: 'Show all available slash commands',
    needsArg: false,
    icon: '?',
  },
];

export const RP_SYNTAX_ITEMS = [
  { key: 'action', labelVi: '*Hành động*', labelEn: '*Action*', prefix: '*', suffix: '*', placeholderVi: 'hành động', placeholderEn: 'action' },
  { key: 'dialogue', labelVi: '"Lời thoại"', labelEn: '"Dialogue"', prefix: '"', suffix: '"', placeholderVi: 'lời thoại', placeholderEn: 'dialogue' },
  { key: 'ooc', labelVi: '((OOC))', labelEn: '((OOC))', prefix: '((', suffix: '))', placeholderVi: 'chỉ dẫn OOC', placeholderEn: 'OOC note' },
  { key: 'quote', labelVi: '> Trích dẫn', labelEn: '> Quote', prefix: '> ', suffix: '', placeholderVi: 'trích dẫn', placeholderEn: 'quote' },
  { key: 'slash', labelVi: '/ Lệnh nhanh', labelEn: '/ Commands', isSlash: true },
];

export function filterSlashCommands(rawInput) {
  const str = String(rawInput || '');
  if (!str.startsWith('/')) return [];
  // Only show popover while still typing the command token (before first space)
  if (/\s/.test(str)) return [];
  const q = str.slice(1).toLowerCase();
  return SLASH_COMMANDS.filter((item) => item.cmd.slice(1).startsWith(q));
}

export function createSlashPopoverController({ popoverEl, inputEl, getLang, onExecute }) {
  let matches = [];
  let activeIndex = 0;
  let visible = false;

  const hide = () => {
    visible = false;
    matches = [];
    activeIndex = 0;
    if (popoverEl) {
      popoverEl.classList.add('hidden');
      popoverEl.innerHTML = '';
    }
  };

  const render = () => {
    if (!popoverEl) return;
    if (!matches.length) {
      hide();
      return;
    }
    const lang = getLang();
    visible = true;
    popoverEl.classList.remove('hidden');
    popoverEl.innerHTML = `
      <div class="slash-popover-head">
        <span>${lang === 'en' ? 'Quick Commands' : 'Lệnh nhanh'}</span>
        <span class="slash-popover-hint">↑↓ · Tab · Enter</span>
      </div>
      <div class="slash-popover-list" role="listbox">
        ${matches.map((item, idx) => `
          <button type="button" class="slash-item ${idx === activeIndex ? 'active' : ''}" data-slash-idx="${idx}" role="option" aria-selected="${idx === activeIndex}">
            <span class="slash-item-icon">${escapeHtml(item.icon)}</span>
            <span class="slash-item-main">
              <span class="slash-item-cmd">${escapeHtml(item.cmd)}${(lang === 'en' ? item.argHintEn : item.argHintVi) ? ` <span class="slash-item-arg">${escapeHtml(lang === 'en' ? item.argHintEn : item.argHintVi)}</span>` : ''}</span>
              <span class="slash-item-desc">${escapeHtml(lang === 'en' ? item.descEn : item.descVi)}</span>
            </span>
          </button>
        `).join('')}
      </div>
    `;

    popoverEl.querySelectorAll('[data-slash-idx]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const idx = Number(btn.dataset.slashIdx);
        const picked = matches[idx];
        if (picked) selectCommand(picked);
      });
    });
  };

  const selectCommand = (item) => {
    if (!item) return;
    if (item.needsArg) {
      if (inputEl) {
        inputEl.value = `${item.cmd} `;
        inputEl.focus();
        inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      }
      hide();
      return;
    }
    hide();
    if (inputEl) {
      inputEl.value = '';
      inputEl.style.height = 'auto';
    }
    onExecute?.(item.cmd, '');
  };

  const update = () => {
    const val = inputEl?.value || '';
    matches = filterSlashCommands(val);
    if (!matches.length) {
      hide();
      return;
    }
    activeIndex = Math.min(activeIndex, matches.length - 1);
    render();
  };

  const handleKeyDown = (e) => {
    if (!visible || !matches.length) return false;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIndex = (activeIndex + 1) % matches.length;
      render();
      return true;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIndex = (activeIndex - 1 + matches.length) % matches.length;
      render();
      return true;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      hide();
      return true;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const picked = matches[activeIndex];
      if (picked && inputEl) {
        inputEl.value = `${picked.cmd}${picked.needsArg ? ' ' : ''}`;
        inputEl.focus();
        hide();
      }
      return true;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      const picked = matches[activeIndex];
      if (picked) {
        e.preventDefault();
        selectCommand(picked);
        return true;
      }
    }
    return false;
  };

  return {
    update,
    hide,
    handleKeyDown,
    isOpen: () => visible,
  };
}

export function renderSmartRepliesHtml(replies, lang) {
  if (!Array.isArray(replies) || !replies.length) return '';
  return replies.slice(0, 3).map((item, idx) => {
    const kind = ['action', 'reply', 'emotion'].includes(item.kind) ? item.kind : 'reply';
    const prefix = kind === 'action' ? '✦' : (kind === 'emotion' ? '♥' : '↳');
    return `
      <button type="button" class="smart-chip kind-${kind}" data-smart-idx="${idx}" title="${escapeHtml(item.text || '')}" aria-label="${escapeHtml(`${lang === 'en' ? 'Quick reply' : 'Gợi ý trả lời'}: ${item.label || item.text}`)}">
        <span class="smart-chip-icon" aria-hidden="true">${prefix}</span>
        <span class="smart-chip-label">${escapeHtml(item.label || item.text || '')}</span>
      </button>
    `;
  }).join('');
}

export function wrapTextareaSelection(textarea, prefix, suffix, placeholder = '') {
  if (!textarea) return;
  const start = textarea.selectionStart ?? textarea.value.length;
  const end = textarea.selectionEnd ?? textarea.value.length;
  const selected = textarea.value.slice(start, end);
  const inner = selected || placeholder;
  const replacement = `${prefix}${inner}${suffix}`;
  const before = textarea.value.slice(0, start);
  const after = textarea.value.slice(end);
  textarea.value = `${before}${replacement}${after}`;
  textarea.focus();
  const selStart = start + prefix.length;
  const selEnd = selStart + inner.length;
  try {
    textarea.setSelectionRange(selStart, selEnd);
  } catch { /* ignore */ }
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
}

export function renderReactionPickerHtml(msgId, currentReactions = {}) {
  const safeId = escapeHtml(msgId);
  return `
    <div class="reaction-picker" role="menu" data-reaction-picker="${safeId}">
      ${REACTION_EMOJIS.map((emoji) => {
        const active = Number(currentReactions?.[emoji] || 0) > 0;
        return `<button type="button" class="reaction-pick-btn ${active ? 'active' : ''}" data-react-msg="${safeId}" data-react-emoji="${escapeHtml(emoji)}" aria-label="${escapeHtml(emoji)}">${escapeHtml(emoji)}</button>`;
      }).join('')}
    </div>
  `;
}

export function renderMessageReactionsHtml(msgId, reactions) {
  if (!reactions || typeof reactions !== 'object') return '';
  const entries = Object.entries(reactions).filter(([, count]) => Number(count) > 0);
  if (!entries.length) return '';
  const safeId = escapeHtml(msgId);
  return `
    <div class="msg-reactions">
      ${entries.map(([emoji, count]) => `
        <button type="button" class="reaction-pill" data-react-msg="${safeId}" data-react-emoji="${escapeHtml(emoji)}" title="${escapeHtml(emoji)}">
          <span>${escapeHtml(emoji)}</span>
          ${Number(count) > 1 ? `<span class="reaction-count">${Number(count)}</span>` : ''}
        </button>
      `).join('')}
    </div>
  `;
}

/* ── Safe In-Chat Search & Highlight Controller ── */
function clearHighlights(root) {
  if (!root) return;
  root.querySelectorAll('mark.chat-search-hit').forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    parent.replaceChild(document.createTextNode(mark.textContent || ''), mark);
    parent.normalize();
  });
}

function highlightQueryInElement(el, lowerQuery, hitsOut) {
  if (!el || !lowerQuery) return;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
  const textNodes = [];
  let node;
  while ((node = walker.nextNode())) {
    if (node.nodeValue && node.nodeValue.toLowerCase().includes(lowerQuery)) {
      textNodes.push(node);
    }
  }
  const qLen = lowerQuery.length;
  for (const tNode of textNodes) {
    const raw = tNode.nodeValue;
    const lower = raw.toLowerCase();
    let idx = lower.indexOf(lowerQuery);
    if (idx < 0) continue;
    const frag = document.createDocumentFragment();
    let cursor = 0;
    while (idx >= 0) {
      if (idx > cursor) frag.appendChild(document.createTextNode(raw.slice(cursor, idx)));
      const mark = document.createElement('mark');
      mark.className = 'chat-search-hit';
      mark.textContent = raw.slice(idx, idx + qLen);
      frag.appendChild(mark);
      hitsOut.push(mark);
      cursor = idx + qLen;
      idx = lower.indexOf(lowerQuery, cursor);
    }
    if (cursor < raw.length) frag.appendChild(document.createTextNode(raw.slice(cursor)));
    tNode.parentNode?.replaceChild(frag, tNode);
  }
}

export function createSearchController({ barEl, inputEl, countEl, getFeedInner }) {
  let hits = [];
  let activeHit = -1;
  let query = '';

  const updateCounter = () => {
    if (!countEl) return;
    if (!query.trim()) {
      countEl.textContent = '';
      return;
    }
    countEl.textContent = hits.length ? `${activeHit + 1}/${hits.length}` : '0/0';
  };

  const focusHit = (idx) => {
    if (!hits.length) return;
    hits.forEach((h) => h.classList.remove('active'));
    activeHit = ((idx % hits.length) + hits.length) % hits.length;
    const el = hits[activeHit];
    el.classList.add('active');
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    updateCounter();
  };

  const applyHighlights = (shouldScroll = false) => {
    const inner = getFeedInner?.();
    if (!inner) return;
    clearHighlights(inner);
    hits = [];
    const q = query.trim().toLowerCase();
    if (!q) {
      activeHit = -1;
      updateCounter();
      return;
    }
    inner.querySelectorAll('.msg-bubble').forEach((bubble) => {
      highlightQueryInElement(bubble, q, hits);
    });
    if (hits.length) {
      if (shouldScroll || activeHit < 0 || activeHit >= hits.length) {
        activeHit = hits.length - 1;
      }
      if (shouldScroll) {
        focusHit(activeHit);
      } else {
        hits[activeHit]?.classList.add('active');
        updateCounter();
      }
    } else {
      activeHit = -1;
      updateCounter();
    }
  };

  const open = (prefill = '') => {
    if (!barEl) return;
    barEl.classList.remove('hidden');
    if (typeof prefill === 'string' && prefill) {
      query = prefill;
      if (inputEl) inputEl.value = prefill;
      applyHighlights(true);
    }
    inputEl?.focus();
  };

  const close = () => {
    query = '';
    hits = [];
    activeHit = -1;
    if (inputEl) inputEl.value = '';
    if (barEl) barEl.classList.add('hidden');
    clearHighlights(getFeedInner?.());
    updateCounter();
  };

  const setQuery = (val) => {
    query = String(val || '');
    applyHighlights(true);
  };

  return {
    open,
    close,
    setQuery,
    prev: () => focusHit(activeHit - 1),
    next: () => focusHit(activeHit + 1),
    reapply: () => applyHighlights(false),
    isOpen: () => Boolean(barEl && !barEl.classList.contains('hidden')),
  };
}

/* ── Vietnamese Read-Aloud TTS (Web Speech API) ── */
let activeTtsMsgId = null;

export function isTtsAvailable() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function getActiveTtsMsgId() {
  return activeTtsMsgId;
}

export function stopSpeaking() {
  if (!isTtsAvailable()) return;
  try {
    window.speechSynthesis.cancel();
  } catch { /* ignore */ }
  activeTtsMsgId = null;
}

function cleanTextForTts(raw, stripActions = true) {
  let text = String(raw || '');
  // Remove OOC notes always
  text = text.replace(/\(\([^)\n]*\)\)|\[OOC[^\]]*\]|\(OOC[^)]*\)/gi, ' ');
  if (stripActions) {
    text = text.replace(/\*[^*]*\*/g, ' ');
  } else {
    text = text.replace(/\*/g, '');
  }
  text = text
    .replace(/`([^`]*)`/g, '$1')
    .replace(/~~([^~]*)~~/g, '$1')
    .replace(/^\s*>\s?/gm, '')
    .replace(/["""«»]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text;
}

function pickVietnameseVoice() {
  if (!isTtsAvailable()) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  return (
    voices.find((v) => /^vi[-_]?VN$/i.test(v.lang))
    || voices.find((v) => /^vi\b/i.test(v.lang))
    || voices.find((v) => /vietnam/i.test(v.name || ''))
    || null
  );
}

export function speakTextVi(rawText, { msgId = null, stripActions = true, onEnd, onError } = {}) {
  if (!isTtsAvailable()) {
    onError?.('TTS unavailable');
    return false;
  }
  const spoken = cleanTextForTts(rawText, stripActions);
  if (!spoken) {
    onError?.('Empty spoken text');
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(spoken);
    const viVoice = pickVietnameseVoice();
    if (viVoice) utter.voice = viVoice;
    utter.lang = viVoice?.lang || 'vi-VN';
    utter.rate = 0.98;
    utter.pitch = 1.0;
    activeTtsMsgId = msgId;
    utter.onend = () => {
      if (activeTtsMsgId === msgId) activeTtsMsgId = null;
      onEnd?.();
    };
    utter.onerror = () => {
      if (activeTtsMsgId === msgId) activeTtsMsgId = null;
      onError?.('TTS error');
    };
    window.speechSynthesis.speak(utter);
    return true;
  } catch (err) {
    activeTtsMsgId = null;
    onError?.(err?.message || 'TTS error');
    return false;
  }
}

/* ── Character-Flavored Typing Indicator ── */
const TYPING_FLAVORS_VI = {
  b_shenhe: 'đang trầm ngâm',
  b_ellen: 'đang gõ nhanh',
  b_mifuyu: 'đang chọn từng chữ',
  b_kael: 'đang lắng nghe',
  b_aria: 'đang kết nối cảm xúc',
  b_lyra: 'đang viết dưới ánh đom đóm',
};

const TYPING_FLAVORS_EN = {
  b_shenhe: 'is reflecting quietly',
  b_ellen: 'is typing fast',
  b_mifuyu: 'is choosing each word',
  b_kael: 'is listening closely',
  b_aria: 'is tuning emotional resonance',
  b_lyra: 'is writing beneath fireflies',
};

export function getCharacterTypingLabel(bot, lang = 'vi') {
  const name = bot?.name || (lang === 'en' ? 'Character' : 'Nhân vật');
  const shortName = name.split(' ')[0];
  const map = lang === 'en' ? TYPING_FLAVORS_EN : TYPING_FLAVORS_VI;
  const verb = map[bot?.id] || (lang === 'en' ? 'is thinking' : 'đang suy nghĩ');
  return `${shortName} ${verb}...`;
}
