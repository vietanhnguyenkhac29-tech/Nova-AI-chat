/* ═══════════════════════════════════════════════════
   NOVA AI v3.0 — Split-Pane Chat Room
   Features: Copy, Edit, Delete, Regenerate, Swipe (< 1/3 >),
   Stop Generation, Export Markdown, Live Character Memory Pane
   ═══════════════════════════════════════════════════ */

import { store, saveState, getBot, getChat, getTimeLabel } from '../core/state.js';
import { generateAIReply, getActiveEngineLabel } from '../core/api.js';
import { escapeHtml, formatRoleplayText, showConfirm, showToast } from './modal.js';

let activeAbort = null;
let editingMsgId = null;
let isGenerating = false;
let mobileInfoOpen = false;
let callbacks = {};

export function openChatRoom(chatId, opts = {}) {
  callbacks = opts;
  const chat = getChat(chatId);
  if (!chat) return;
  const bot = getBot(chat.botId);
  if (!bot) return;

  store.activeChatId = chatId;
  editingMsgId = null;
  mobileInfoOpen = false;

  const overlay = document.getElementById('chat-overlay');
  if (!overlay) return;

  overlay.setAttribute('aria-hidden', 'false');
  renderChatShell(chat, bot);
  overlay.classList.add('open');
  scrollBottom(false);

  setTimeout(() => overlay.querySelector('#chat-input')?.focus(), 220);
}

export function closeChatRoom() {
  if (activeAbort) {
    activeAbort.abort();
    activeAbort = null;
  }
  isGenerating = false;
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

function renderChatShell(chat, bot) {
  const overlay = document.getElementById('chat-overlay');
  const lang = store.settings.language === 'en' ? 'en' : 'vi';
  const engine = getActiveEngineLabel();

  const peerAva = bot.avatar
    ? `<img src="${escapeHtml(bot.avatar)}" alt="${escapeHtml(bot.name)}" />`
    : escapeHtml(bot.emoji || '✨');

  const memoryBlocks = [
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
                <span>${escapeHtml(engine.text)}</span>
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
              <textarea id="chat-input" rows="1" placeholder="${lang === 'en' ? `Message ${bot.name}… (use *asterisks* for actions)` : `Nhắn cho ${bot.name}… (dùng *dấu sao* để tả hành động)`}"></textarea>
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
          <div>
            <h2 class="info-name">${escapeHtml(bot.name)}</h2>
            <div class="info-sub">${escapeHtml(bot.category)} · ${bot.nsfw ? '18+' : 'SFW'} · ${escapeHtml(bot.style)}</div>
          </div>
          ${(bot.tags || []).length ? `<div class="info-tags">${bot.tags.map((tag) => `<span class="info-tag">#${escapeHtml(tag)}</span>`).join('')}</div>` : ''}
          ${memoryBlocks.map((b) => `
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
      </aside>
    </div>
  `;

  overlay.querySelector('#chat-back-btn')?.addEventListener('click', closeChatRoom);
  overlay.querySelector('#chat-engine-strip')?.addEventListener('click', () => {
    closeChatRoom();
    callbacks.onGoSettings?.('ai');
  });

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
  const lang = store.settings.language === 'en' ? 'en' : 'vi';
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
        showToast('Không thể sao chép', 'error');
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

async function runGeneration(chat, bot, appendAlternative) {
  const controller = new AbortController();
  activeAbort = controller;
  setGeneratingUI(true);

  const history = appendAlternative ? chat.messages.slice(0, -1) : chat.messages;
  const lastMsg = chat.messages[chat.messages.length - 1];
  const altSeed = appendAlternative ? (lastMsg?.alternatives?.length || 1) : 0;

  try {
    const result = await generateAIReply(bot, history, { signal: controller.signal, altSeed });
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
  } catch (err) {
    if (err.name !== 'AbortError') {
      showToast(err.message || 'Lỗi kết nối AI', 'error', 4200);
      if (!appendAlternative) {
        chat.messages.push({
          id: `m_${Date.now()}_e`,
          role: 'assistant',
          text: `*Kết nối bị gián đoạn.* \`${err.message}\` — Hãy kiểm tra **Cài đặt → AI Backend** hoặc chuyển sang **Nova Free Mode**.`,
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

function scrollBottom(smooth = true) {
  const feed = document.getElementById('messages-feed');
  if (!feed) return;
  requestAnimationFrame(() => {
    feed.scrollTo({ top: feed.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  });
}

function exportChatMarkdown(chat, bot) {
  const userName = store.profile.name || 'User';
  const lines = [
    `# NOVA AI Chat — ${bot.name}`,
    `_Exported: ${new Date().toLocaleString()}_`,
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
  showToast('Đã xuất lịch sử trò chuyện (.md)', 'ok');
}
