/* ═══════════════════════════════════════════════════
   NOVA AI v3.0 — Application Entry Point
   ═══════════════════════════════════════════════════ */

import { store, saveState, applyThemeSettings, getBot, getTimeLabel } from './core/state.js';
import { fetchServerAiStatus } from './core/api.js';
import { renderDiscover, paintRecentStrip, paintBotGrid } from './ui/discover.js';
import { renderChatsPage, updateChatBadges } from './ui/chats.js';
import { openChatRoom, closeChatRoom, isChatOpen } from './ui/chatRoom.js';
import { openCreatorModal, closeCreatorModal } from './ui/creator.js';
import { renderSettings, syncEngineBadge } from './ui/settings.js';

function navigate(page, opts = {}) {
  store.page = page;
  document.querySelectorAll('.page').forEach((el) => el.classList.remove('active'));
  document.getElementById(`page-${page}`)?.classList.add('active');
  document.querySelectorAll('[data-page]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.page === page);
  });

  if (page === 'home') renderHomeView();
  if (page === 'chats') renderChatsView();
  if (page === 'settings') renderSettings({ focusSection: opts.focusSection || null, onDataChanged: refreshAll });
}

function handleStartBotChat(botId) {
  let chat = store.chats.find((c) => c.botId === botId);
  if (!chat) {
    const bot = getBot(botId);
    if (!bot) return;
    const greeting = bot.greeting?.trim()
      || `*${bot.name} nhìn bạn với ánh mắt đầy hứng thú.* "Chào bạn! Rất vui được gặp."`;
    const now = getTimeLabel();
    chat = {
      id: `c_${Date.now()}`,
      botId,
      messages: [{
        id: `m_${Date.now()}`,
        role: 'assistant',
        text: greeting,
        alternatives: [greeting],
        activeAlt: 0,
        time: now,
      }],
      lastTime: now,
      updatedAt: Date.now(),
    };
    store.chats.unshift(chat);
    saveState();
    updateChatBadges();
  }
  handleOpenChat(chat.id);
}

function handleOpenChat(chatId) {
  openChatRoom(chatId, {
    onClose: () => {
      updateChatBadges();
      refreshAll();
    },
    onGoSettings: (section) => navigate('settings', { focusSection: section }),
    onEditBot: (bot) => openCreatorModal(bot, refreshAll),
  });
}

function handleOpenCreator(bot = null) {
  openCreatorModal(bot, refreshAll);
}

function renderHomeView() {
  renderDiscover({
    onOpenChat: handleOpenChat,
    onStartBotChat: handleStartBotChat,
    onOpenCreator: handleOpenCreator,
    onGoSettings: (section) => navigate('settings', { focusSection: section }),
    onChatsChanged: updateChatBadges,
  });
}

function renderChatsView() {
  renderChatsPage({
    onOpenChat: handleOpenChat,
    onGoHome: () => navigate('home'),
    onChatsChanged: () => {
      updateChatBadges();
      paintRecentStrip({ onOpenChat: handleOpenChat, onOpenCreator: handleOpenCreator });
    },
  });
}

function refreshAll() {
  updateChatBadges();
  syncEngineBadge();
  if (store.page === 'home') {
    paintRecentStrip({ onOpenChat: handleOpenChat, onOpenCreator: handleOpenCreator });
    paintBotGrid({
      onStartBotChat: handleStartBotChat,
      onOpenChat: handleOpenChat,
      onOpenCreator: handleOpenCreator,
      onChatsChanged: updateChatBadges,
    });
  } else if (store.page === 'chats') {
    renderChatsView();
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  applyThemeSettings();
  updateChatBadges();
  syncEngineBadge();

  // Wire navigation
  document.querySelectorAll('[data-page]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.page));
  });

  document.getElementById('sidebar-create-btn')?.addEventListener('click', () => handleOpenCreator(null));
  document.getElementById('mobile-create-btn')?.addEventListener('click', () => handleOpenCreator(null));
  document.getElementById('sidebar-user-btn')?.addEventListener('click', () => navigate('settings'));

  document.getElementById('mobile-search-btn')?.addEventListener('click', () => {
    navigate('home');
    setTimeout(() => document.getElementById('discover-search')?.focus(), 140);
  });

  document.getElementById('mobile-theme-btn')?.addEventListener('click', () => {
    store.settings.darkMode = !store.settings.darkMode;
    applyThemeSettings();
    saveState();
  });

  // Global keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const confirmModal = document.getElementById('confirm-modal');
      if (confirmModal && !confirmModal.classList.contains('hidden')) {
        confirmModal.classList.add('hidden');
        confirmModal.innerHTML = '';
        return;
      }
      const creatorModal = document.getElementById('creator-modal');
      if (creatorModal && !creatorModal.classList.contains('hidden')) {
        closeCreatorModal();
        return;
      }
      if (isChatOpen()) {
        closeChatRoom();
      }
    }
  });

  navigate('home');

  // Probe server AI availability in background
  await fetchServerAiStatus();
  syncEngineBadge();
});
