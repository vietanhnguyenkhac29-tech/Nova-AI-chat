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
 * - Escapes HTML first (100% XSS-safe)
 * - **bold** -> <strong>
 * - *action narration* -> <em class="rp-action">
 * - `code` -> <code>
 * - newline -> <br>
 */
export function formatRoleplayText(raw) {
  let safe = escapeHtml(raw);
  safe = safe.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  safe = safe.replace(/\*([^*\n]+)\*/g, '<em class="rp-action">*$1*</em>');
  safe = safe.replace(/\n/g, '<br>');
  return safe;
}

export function stripMarkdownPreview(raw, maxLen = 72) {
  const plain = String(raw || '')
    .replace(/\*+/g, '')
    .replace(/`+/g, '')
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
