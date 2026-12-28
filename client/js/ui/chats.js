/* ═══════════════════════════════════════════════════
   NOVA AI v3.0 — My Chats History Page
   ═══════════════════════════════════════════════════ */

import { store, saveState, getBot, ensureChatMemory, t } from '../core/state.js';
import { MOOD_META, getRelationshipStage } from '../core/memoryEngine.js';
import { escapeHtml, stripMarkdownPreview, showConfirm, showToast } from './modal.js';

let chatFilterQuery = '';

export function updateChatBadges() {
  const count = store.chats.length;
  const sBadge = document.getElementById('sidebar-chat-badge');
  const mDot = document.getElementById('mobile-chat-dot');
  if (sBadge) {
    sBadge.textContent = String(count);
    sBadge.classList.toggle('hidden', count === 0);
  }
  if (mDot) {
    mDot.classList.toggle('hidden', count === 0);
  }
}

export function renderChatsPage({ onOpenChat, onGoHome, onChatsChanged }) {
  updateChatBadges();
  const page = document.getElementById('page-chats');
  if (!page) return;
  const lang = store.settings.language === 'en' ? 'en' : 'vi';

  page.innerHTML = `
    <div class="page-inner narrow">
      <div class="page-header">
        <div>
          <h1 class="page-title">${escapeHtml(t('chatsTitle'))}</h1>
          <p class="page-subtitle" id="chats-subtitle">
            ${lang === 'en' ? `${store.chats.length} conversations` : `${store.chats.length} cuộc trò chuyện`}
          </p>
        </div>
        <button class="btn btn-danger btn-sm" id="chats-delete-all">
          ${escapeHtml(t('deleteAll'))}
        </button>
      </div>

      <div class="search-box">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-3)" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <input type="text" id="chats-search-input" placeholder="${lang === 'en' ? 'Search conversations…' : 'Tìm trong lịch sử chat…'}" value="${escapeHtml(chatFilterQuery)}" />
      </div>

      <div class="chat-list" id="chats-list-container"></div>
    </div>
  `;

  page.querySelector('#chats-search-input')?.addEventListener('input', (e) => {
    chatFilterQuery = e.target.value;
    paintList({ onOpenChat, onGoHome, onChatsChanged });
  });

  page.querySelector('#chats-delete-all')?.addEventListener('click', () => {
    if (!store.chats.length) {
      showToast(lang === 'en' ? 'No chats to delete' : 'Không có cuộc trò chuyện nào để xóa');
      return;
    }
    showConfirm({
      title: lang === 'en' ? 'Delete all chats?' : 'Xóa toàn bộ lịch sử?',
      message: lang === 'en'
        ? 'Every conversation will be permanently removed.'
        : 'Tất cả cuộc trò chuyện sẽ bị xóa vĩnh viễn.',
      onConfirm: () => {
        store.chats = [];
        saveState();
        updateChatBadges();
        onChatsChanged();
        paintList({ onOpenChat, onGoHome, onChatsChanged });
        showToast(lang === 'en' ? 'All chats deleted' : 'Đã xóa tất cả trò chuyện', 'ok');
      },
    });
  });

  paintList({ onOpenChat, onGoHome, onChatsChanged });
}

function paintList({ onOpenChat, onGoHome, onChatsChanged }) {
  const list = document.getElementById('chats-list-container');
  if (!list) return;
  const lang = store.settings.language === 'en' ? 'en' : 'vi';
  const q = chatFilterQuery.trim().toLowerCase();

  const sorted = [...store.chats]
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .filter((chat) => {
      const bot = getBot(chat.botId);
      if (!bot) return false;
      if (!q) return true;
      const last = chat.messages[chat.messages.length - 1]?.text || '';
      return bot.name.toLowerCase().includes(q) || last.toLowerCase().includes(q);
    });

  if (!sorted.length) {
    list.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">💬</div>
        <div class="empty-title">${lang === 'en' ? 'No conversations yet' : 'Chưa có cuộc trò chuyện nào'}</div>
        <div class="empty-desc">${lang === 'en' ? 'Pick a character from Discover to begin your story.' : 'Chọn một nhân vật ở trang Khám phá để bắt đầu nhập vai.'}</div>
        <button class="btn btn-primary btn-sm" id="chats-empty-go">${escapeHtml(t('navHome'))}</button>
      </div>
    `;
    list.querySelector('#chats-empty-go')?.addEventListener('click', onGoHome);
    return;
  }

  list.innerHTML = sorted.map((chat) => {
    const bot = getBot(chat.botId);
    const memory = ensureChatMemory(chat);
    const moodMeta = MOOD_META?.[memory.mood] || MOOD_META?.calm || { emoji: '😌', labelVi: 'Bình tĩnh', labelEn: 'Calm' };
    const moodLabel = lang === 'en' ? (moodMeta.labelEn || moodMeta.labelVi) : (moodMeta.labelVi || moodMeta.labelEn);
    const affinity = Math.max(0, Math.min(100, Math.round(Number(memory.affinity) || 0)));
    const stage = getRelationshipStage?.(affinity, lang) || { label: lang === 'en' ? 'Acquaintance' : 'Quen biết' };
    const last = chat.messages[chat.messages.length - 1];
    const preview = last ? stripMarkdownPreview(last.text, 80) : (lang === 'en' ? 'Start chatting…' : 'Bắt đầu trò chuyện…');
    const ava = bot.avatar
      ? `<img src="${escapeHtml(bot.avatar)}" alt="${escapeHtml(bot.name)}" />`
      : escapeHtml(bot.emoji || '✨');

    return `
      <div class="chat-row" data-chat-id="${escapeHtml(chat.id)}">
        <div class="chat-row-ava">${ava}</div>
        <div class="chat-row-body">
          <div class="chat-row-name">
            <span class="chat-row-title">${escapeHtml(bot.name)}</span>
            <span class="msg-count-pill">${chat.messages.length}</span>
            <span class="chat-mini-badge mood" title="${escapeHtml(`${lang === 'en' ? 'Mood' : 'Tâm trạng'}: ${moodLabel}`)}">${escapeHtml(moodMeta.emoji || '😌')}</span>
            <span class="chat-mini-badge stage" title="${escapeHtml(lang === 'en' ? 'Relationship affinity' : 'Độ thân thiết')}">${escapeHtml(stage.label)} · ${affinity}</span>
          </div>
          <div class="chat-row-preview">${escapeHtml(preview)}</div>
        </div>
        <div class="chat-row-meta">
          <span class="chat-row-time">${escapeHtml(chat.lastTime || '')}</span>
          <button class="icon-btn" data-del-chat="${escapeHtml(chat.id)}" title="${lang === 'en' ? 'Delete chat' : 'Xóa chat'}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--danger)" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
          </button>
        </div>
      </div>
    `;
  }).join('');

  list.querySelectorAll('.chat-row').forEach((row) => {
    const id = row.dataset.chatId;
    row.addEventListener('click', (e) => {
      if (e.target.closest('[data-del-chat]')) return;
      onOpenChat(id);
    });
    row.querySelector('[data-del-chat]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const chat = store.chats.find((c) => c.id === id);
      const bot = chat ? getBot(chat.botId) : null;
      showConfirm({
        title: lang === 'en' ? 'Delete conversation?' : 'Xóa cuộc trò chuyện?',
        message: lang === 'en'
          ? `Remove all messages with ${bot?.name || 'this character'}?`
          : `Xóa toàn bộ tin nhắn với ${bot?.name || 'nhân vật này'}?`,
        onConfirm: () => {
          store.chats = store.chats.filter((c) => c.id !== id);
          saveState();
          updateChatBadges();
          onChatsChanged();
          paintList({ onOpenChat, onGoHome, onChatsChanged });
          showToast(lang === 'en' ? 'Chat deleted' : 'Đã xóa cuộc trò chuyện', 'ok');
        },
      });
    });
  });
}
