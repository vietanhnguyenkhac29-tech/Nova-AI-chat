/* ═══════════════════════════════════════════════════
   NOVA AI v3.0 — Safe DOM Helpers, Toasts & Confirm
   ═══════════════════════════════════════════════════ */

import { t } from '../core/state.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Safely format roleplay messages:
 * - Escapes HTML FIRST (100% XSS-safe)
 * - `code` -> <code> (protected from downstream markdown formatting)
 * - > blockquote lines -> <blockquote class="rp-quote">
 * - ~~strike~~ -> <del>
 * - ***bold italic*** -> <strong><em class="rp-action">
 * - **bold** -> <strong>
 * - multiline *action* -> <em class="rp-action">
 * - ((OOC)) / [OOC: ...] / (OOC: ...) -> <span class="rp-ooc">
 * - "spoken dialogue" -> <span class="rp-dialogue">
 * - clean \n -> <br> without extra breaks around blockquotes
 */
export function formatRoleplayText(raw) {
  const safe = escapeHtml(raw);
  const codeTokens = [];
  let text = safe.replace(/`([^`\n]+)`/g, (_, code) => {
    const idx = codeTokens.length;
    codeTokens.push(`<code>${code}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });

  // Protect OOC tags first so quotes/asterisks inside OOC stay quiet
  const oocTokens = [];
  text = text.replace(/\(\(([^)\n]+)\)\)|\[(OOC[^\]]*)\]|\((OOC[^)]*)\)/gi, (match) => {
    const idx = oocTokens.length;
    oocTokens.push(`<span class="rp-ooc">${match}</span>`);
    return `\u0000OOC${idx}\u0000`;
  });

  // Line-based blockquote handling (note: escapeHtml encodes > as &gt;)
  const lines = text.split('\n');
  const blocks = [];
  let quoteBuf = [];
  const flushQuote = () => {
    if (!quoteBuf.length) return;
    blocks.push(`<blockquote class="rp-quote">${quoteBuf.join('<br>')}</blockquote>`);
    quoteBuf = [];
  };
  for (const line of lines) {
    const qMatch = line.match(/^\s*&gt;\s?(.*)$/);
    if (qMatch) {
      quoteBuf.push(qMatch[1]);
    } else {
      flushQuote();
      blocks.push(line);
    }
  }
  flushQuote();

  // Join non-blockquote lines with <br>; avoid ugly extra <br> around <blockquote>
  let html = '';
  for (let i = 0; i < blocks.length; i += 1) {
    const cur = blocks[i];
    const isQ = cur.startsWith('<blockquote class="rp-quote">');
    if (i > 0) {
      const prevIsQ = blocks[i - 1].startsWith('<blockquote class="rp-quote">');
      if (!isQ && !prevIsQ) html += '<br>';
    }
    html += cur;
  }

  // Inline markdown (tokenize *** so ** and * never double-wrap it)
  const biTokens = [];
  html = html.replace(/~~([\s\S]+?)~~/g, '<del>$1</del>');
  html = html.replace(/\*\*\*([\s\S]+?)\*\*\*/g, (_, inner) => {
    const idx = biTokens.length;
    biTokens.push(`<strong><em class="rp-action">${inner}</em></strong>`);
    return `\u0000BI${idx}\u0000`;
  });
  html = html.replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>');
  // Multiline *action* (stops at blank line gap so a stray * never swallows whole chat)
  html = html.replace(/\*([^*\n](?:[^*]|(?:\n(?!\n)))*?)\*/g, '<em class="rp-action">*$1*</em>');

  // Spoken dialogue tint using escaped &quot; so HTML attribute quotes are NEVER touched
  html = html.replace(/&quot;([^&\n]{1,360}|(?:(?!&quot;)[\s\S]){1,360})&quot;/g, (full, inner) => {
    const trimmed = inner.trim();
    if (!trimmed) return full;
    return `<span class="rp-dialogue">&quot;${inner}&quot;</span>`;
  });

  // Restore protected tokens
  html = html.replace(/\u0000BI(\d+)\u0000/g, (_, idx) => biTokens[Number(idx)] || '');
  html = html.replace(/\u0000OOC(\d+)\u0000/g, (_, idx) => oocTokens[Number(idx)] || '');
  html = html.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeTokens[Number(idx)] || '');
  return html;
}

export function stripMarkdownPreview(raw, maxLen = 72) {
  const plain = String(raw || '')
    .replace(/\*+/g, '')
    .replace(/`+/g, '')
    .replace(/~~+/g, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > maxLen ? `${plain.slice(0, maxLen)}…` : plain;
}

export function showToast(message, type = 'info', duration = 2800) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);

  while (container.children.length > 3) {
    container.firstElementChild.remove();
  }

  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    el.style.transition = 'opacity 180ms ease, transform 180ms ease';
    setTimeout(() => el.remove(), 200);
  }, duration);
}

export function showConfirm({ title, message, confirmText, danger = true, onConfirm }) {
  const root = document.getElementById('confirm-modal');
  if (!root) return;

  root.innerHTML = `
    <div class="modal sm" role="dialog" aria-modal="true">
      <div class="confirm-icon">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
      </div>
      <h3 class="modal-title">${escapeHtml(title)}</h3>
      <p style="font-size:13.5px;color:var(--text-2);line-height:1.5">${escapeHtml(message)}</p>
      <div style="display:flex;gap:10px;width:100%;margin-top:8px">
        <button class="btn btn-ghost" style="flex:1" id="cfm-cancel">${escapeHtml(t('cancel'))}</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" style="flex:1" id="cfm-ok">${escapeHtml(confirmText || t('confirm'))}</button>
      </div>
    </div>
  `;

  root.classList.remove('hidden');

  const close = () => {
    root.classList.add('hidden');
    root.innerHTML = '';
  };

  root.querySelector('#cfm-cancel')?.addEventListener('click', close);
  root.querySelector('#cfm-ok')?.addEventListener('click', () => {
    close();
    if (typeof onConfirm === 'function') onConfirm();
  });
  root.onclick = (e) => {
    if (e.target === root) close();
  };
}

export function renderAvatarHtml(bot, cls = '') {
  if (bot?.avatar) {
    return `<img src="${escapeHtml(bot.avatar)}" alt="${escapeHtml(bot.name)}" class="${cls}" loading="lazy" />`;
  }
  return `<div class="bot-emoji-fallback" style="background:linear-gradient(145deg,${escapeHtml(bot?.color || '#E84855')}30,var(--bg-card))">${escapeHtml(bot?.emoji || '✨')}</div>`;
}
