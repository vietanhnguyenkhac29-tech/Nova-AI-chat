/* ═══════════════════════════════════════════════════
   NOVA AI v3.0 — Discover / Home Page
   ═══════════════════════════════════════════════════ */

import { CATEGORIES } from '../data/seed.js';
import { store, saveState, getBot, formatNumber, t } from '../core/state.js';
import { escapeHtml, renderAvatarHtml, showConfirm, showToast } from './modal.js';

export function renderDiscover({ onOpenChat, onStartBotChat, onOpenCreator, onGoSettings, onChatsChanged }) {
  const page = document.getElementById('page-home');
  if (!page) return;
  const lang = store.settings.language === 'en' ? 'en' : 'vi';

  const heroThumbs = store.bots
    .filter((b) => b.avatar)
    .slice(0, 3)
    .map((b) => `<img class="hero-thumb" src="${escapeHtml(b.avatar)}" alt="${escapeHtml(b.name)}" />`)
    .join('');

  page.innerHTML = `
    <div class="page-inner">
      <div class="hero-banner">
        <div class="hero-copy">
          <div class="hero-kicker">✦ ${escapeHtml(t('heroKicker'))}</div>
          <h1 class="hero-title">${escapeHtml(t('heroTitle'))}</h1>
          <p class="hero-desc">${escapeHtml(t('heroDesc'))}</p>
          <div class="hero-actions">
            <button class="btn btn-primary" id="hero-create-btn">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              ${escapeHtml(t('heroCta'))}
            </button>
            <button class="btn btn-ghost" id="hero-ai-btn">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M2 12h3M19 12h3"/></svg>
              ${escapeHtml(t('heroSecondary'))}
            </button>
          </div>
        </div>
        <div class="hero-thumbs" aria-hidden="true">${heroThumbs}</div>
      </div>

      <div class="discover-toolbar">
        <div class="search-box">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="var(--text-3)" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input type="text" id="discover-search" placeholder="${escapeHtml(t('searchPlaceholder'))}" value="${escapeHtml(store.searchQuery)}" autocomplete="off" />
          <button class="search-clear ${store.searchQuery ? '' : 'hidden'}" id="discover-search-clear" aria-label="Clear search">✕</button>
        </div>
        <select class="sort-select" id="discover-sort" aria-label="Sort characters">
          <option value="popular" ${store.sortBy === 'popular' ? 'selected' : ''}>${escapeHtml(t('sortPopular'))}</option>
          <option value="newest" ${store.sortBy === 'newest' ? 'selected' : ''}>${escapeHtml(t('sortNewest'))}</option>
          <option value="name" ${store.sortBy === 'name' ? 'selected' : ''}>${escapeHtml(t('sortName'))}</option>
        </select>
      </div>

      <div class="filter-row" id="discover-chips">
        ${CATEGORIES.map((c) => `
          <button class="chip ${store.filter === c.id ? 'active' : ''}" data-filter="${c.id}">
            ${c.id === 'favorites' ? '♥ ' : ''}${escapeHtml(c[lang])}
          </button>
        `).join('')}
      </div>

      <div>
        <div class="section-head" style="margin-bottom:10px">
          <h2 class="section-title">${escapeHtml(t('recentTitle'))}</h2>
        </div>
        <div class="recent-strip" id="recent-strip"></div>
      </div>

      <div>
        <div class="section-head" style="margin-bottom:14px">
          <h2 class="section-title">${escapeHtml(t('popularTitle'))}</h2>
          <span class="section-count" id="discover-count"></span>
        </div>
        <div class="bot-grid" id="discover-grid"></div>
      </div>
    </div>
  `;

  const searchInput = page.querySelector('#discover-search');
  const clearBtn = page.querySelector('#discover-search-clear');
  const sortSelect = page.querySelector('#discover-sort');

  page.querySelector('#hero-create-btn')?.addEventListener('click', () => onOpenCreator(null));
  page.querySelector('#hero-ai-btn')?.addEventListener('click', () => onGoSettings('ai'));

  searchInput?.addEventListener('input', (e) => {
    store.searchQuery = e.target.value;
    clearBtn?.classList.toggle('hidden', !store.searchQuery);
    paintBotGrid({ onStartBotChat, onOpenChat, onOpenCreator, onChatsChanged });
  });

  clearBtn?.addEventListener('click', () => {
    store.searchQuery = '';
    if (searchInput) searchInput.value = '';
    clearBtn.classList.add('hidden');
    paintBotGrid({ onStartBotChat, onOpenChat, onOpenCreator, onChatsChanged });
    searchInput?.focus();
  });

  sortSelect?.addEventListener('change', (e) => {
    store.sortBy = e.target.value;
    paintBotGrid({ onStartBotChat, onOpenChat, onOpenCreator, onChatsChanged });
  });

  page.querySelectorAll('#discover-chips .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      store.filter = chip.dataset.filter;
      page.querySelectorAll('#discover-chips .chip').forEach((c) => c.classList.toggle('active', c === chip));
      paintBotGrid({ onStartBotChat, onOpenChat, onOpenCreator, onChatsChanged });
    });
  });

  paintRecentStrip({ onOpenChat, onOpenCreator });
  paintBotGrid({ onStartBotChat, onOpenChat, onOpenCreator, onChatsChanged });
}

export function paintRecentStrip({ onOpenChat, onOpenCreator }) {
  const strip = document.getElementById('recent-strip');
  if (!strip) return;

  const lang = store.settings.language === 'en' ? 'en' : 'vi';
  const items = [];

  items.push(`
    <div class="recent-item" id="recent-add-btn" role="button" tabindex="0">
      <div class="recent-ring add">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
      </div>
      <span class="recent-label">${lang === 'en' ? 'New Bot' : 'Tạo mới'}</span>
    </div>
  `);

  store.chats.slice(0, 10).forEach((chat) => {
    const bot = getBot(chat.botId);
    if (!bot) return;
    const inner = bot.avatar
      ? `<img class="recent-img" src="${escapeHtml(bot.avatar)}" alt="${escapeHtml(bot.name)}" />`
      : `<div class="recent-img">${escapeHtml(bot.emoji || '✨')}</div>`;
    items.push(`
      <div class="recent-item" data-chat-id="${escapeHtml(chat.id)}" role="button" tabindex="0">
        <div class="recent-ring">${inner}</div>
        <span class="recent-label">${escapeHtml(bot.name.split(' ')[0])}</span>
      </div>
    `);
  });

  strip.innerHTML = items.join('');

  strip.querySelector('#recent-add-btn')?.addEventListener('click', () => onOpenCreator(null));
  strip.querySelectorAll('[data-chat-id]').forEach((el) => {
    el.addEventListener('click', () => onOpenChat(el.dataset.chatId));
  });
}

export function paintBotGrid({ onStartBotChat, onOpenChat, onOpenCreator, onChatsChanged }) {
  const grid = document.getElementById('discover-grid');
  const countEl = document.getElementById('discover-count');
  if (!grid) return;

  const lang = store.settings.language === 'en' ? 'en' : 'vi';
  const q = store.searchQuery.trim().toLowerCase();

  let bots = [...store.bots];

  if (store.filter === 'favorites') {
    bots = bots.filter((b) => store.favorites.includes(b.id));
  } else if (store.filter !== 'all') {
    bots = bots.filter((b) => b.category === store.filter || (b.tags || []).includes(store.filter));
  }

  if (q) {
    bots = bots.filter((b) =>
      b.name.toLowerCase().includes(q)
      || (b.category || '').toLowerCase().includes(q)
      || (b.persona || '').toLowerCase().includes(q)
      || (b.tags || []).some((tag) => tag.toLowerCase().includes(q))
    );
  }

  if (store.sortBy === 'popular') {
    bots.sort((a, b) => (b.likesCount || 0) - (a.likesCount || 0));
  } else if (store.sortBy === 'newest') {
    bots.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  } else if (store.sortBy === 'name') {
    bots.sort((a, b) => a.name.localeCompare(b.name));
  }

  if (countEl) {
    countEl.textContent = lang === 'en'
      ? `${bots.length} character${bots.length !== 1 ? 's' : ''}`
      : `${bots.length} nhân vật`;
  }

  if (!bots.length) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column:1/-1">
        <div class="empty-icon">✦</div>
        <div class="empty-title">${lang === 'en' ? 'No characters found' : 'Không tìm thấy nhân vật phù hợp'}</div>
        <div class="empty-desc">${lang === 'en' ? 'Try another search keyword or create your own character.' : 'Hãy thử từ khóa khác hoặc tạo ngay nhân vật của riêng bạn.'}</div>
      </div>
    `;
    return;
  }

  grid.innerHTML = bots.map((bot, idx) => {
    const isLiked = store.favorites.includes(bot.id);
    const tags = (bot.tags || []).slice(0, 3).map((tag) => `<span class="tag-pill-card">#${escapeHtml(tag)}</span>`).join('');
    return `
      <article class="bot-card" data-bot-id="${escapeHtml(bot.id)}" data-nsfw="${bot.nsfw ? 'true' : 'false'}" style="animation-delay:${Math.min(idx * 45, 320)}ms">
        <div class="bot-media">
          ${renderAvatarHtml(bot)}
          <div class="bot-scrim"></div>
          <div class="bot-badges-top">
            <span class="cat-pill">${escapeHtml(bot.category)}</span>
            ${bot.nsfw ? '<span class="nsfw-pill">18+</span>' : ''}
          </div>
          ${bot.nsfw ? `<div class="nsfw-overlay-hint"><span>18+</span><small>${lang === 'en' ? 'Hover to reveal' : 'Di chuột để xem'}</small></div>` : ''}
          <div class="card-actions-hover">
            ${bot.isCustom ? `
              <button class="card-mini-btn owner-btn" data-act="edit" title="${lang === 'en' ? 'Edit' : 'Chỉnh sửa'}">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
              </button>
              <button class="card-mini-btn owner-btn" data-act="delete" title="${lang === 'en' ? 'Delete' : 'Xóa'}">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
              </button>
            ` : ''}
            <button class="card-mini-btn ${isLiked ? 'liked' : ''}" data-act="like" title="${lang === 'en' ? 'Favorite' : 'Yêu thích'}">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="${isLiked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
            </button>
          </div>
          <div class="bot-tags-overlay">${tags}</div>
        </div>
        <div class="bot-body">
          <h3 class="bot-name">${escapeHtml(bot.name)}</h3>
          <p class="bot-desc">${escapeHtml(bot.persona || bot.greeting || '')}</p>
          <div class="bot-footer">
            <span>@${escapeHtml(bot.creator.toLowerCase().replace(/\s+/g, ''))}</span>
            <span class="bot-likes">♥ ${formatNumber((bot.likesCount || 0) + (isLiked ? 1 : 0))}</span>
          </div>
        </div>
      </article>
    `;
  }).join('');

  grid.querySelectorAll('.bot-card').forEach((card) => {
    const botId = card.dataset.botId;
    const bot = getBot(botId);
    if (!bot) return;

    card.addEventListener('click', (e) => {
      if (e.target.closest('[data-act]')) return;
      onStartBotChat(botId);
    });

    card.querySelector('[data-act="like"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = store.favorites.indexOf(botId);
      if (idx >= 0) {
        store.favorites.splice(idx, 1);
      } else {
        store.favorites.push(botId);
      }
      saveState();
      paintBotGrid({ onStartBotChat, onOpenChat, onOpenCreator, onChatsChanged });
    });

    card.querySelector('[data-act="edit"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      onOpenCreator(bot);
    });

    card.querySelector('[data-act="delete"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      showConfirm({
        title: lang === 'en' ? `Delete ${bot.name}?` : `Xóa ${bot.name}?`,
        message: lang === 'en'
          ? 'This will remove the character and all associated chats.'
          : 'Nhân vật và toàn bộ lịch sử trò chuyện liên quan sẽ bị xóa vĩnh viễn.',
        onConfirm: () => {
          store.bots = store.bots.filter((b) => b.id !== botId);
          store.chats = store.chats.filter((c) => c.botId !== botId);
          store.favorites = store.favorites.filter((id) => id !== botId);
          saveState();
          paintBotGrid({ onStartBotChat, onOpenChat, onOpenCreator, onChatsChanged });
          if (typeof onOpenChat === 'function') {
            paintRecentStrip({ onOpenChat, onOpenCreator });
          }
          if (typeof onChatsChanged === 'function') onChatsChanged();
          showToast(lang === 'en' ? `${bot.name} deleted` : `Đã xóa ${bot.name}`, 'ok');
        },
      });
    });
  });
}
