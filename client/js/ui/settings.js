/* ═══════════════════════════════════════════════════
   NOVA AI v3.0 — Fully Working Settings Page
   Persona Editor, 3-Color Palette, Theme, Language,
   Multi-Provider Free AI Setup, Backup & Reset
   ═══════════════════════════════════════════════════ */

import { AI_PROVIDERS } from '../data/seed.js';
import {
  store, saveState, applyThemeSettings, t,
  exportBackupJson, importBackupJson, resetAllData,
} from '../core/state.js';
import { testAIConnection, getActiveEngineLabel } from '../core/api.js';
import { escapeHtml, showConfirm, showToast } from './modal.js';

export function syncEngineBadge() {
  const info = getActiveEngineLabel();
  const dot = document.getElementById('sidebar-ai-dot');
  const label = document.getElementById('sidebar-ai-label');
  if (dot) dot.classList.toggle('connected', info.live);
  if (label) label.textContent = info.text;
}

export function renderSettings({ focusSection = null, onDataChanged }) {
  const page = document.getElementById('page-settings');
  if (!page) return;
  const lang = store.settings.language === 'en' ? 'en' : 'vi';
  const activeProv = AI_PROVIDERS.find((p) => p.id === store.ai.provider) || AI_PROVIDERS[0];

  page.innerHTML = `
    <div class="page-inner narrow">
      <div class="page-header">
        <div>
          <h1 class="page-title">${escapeHtml(t('settingsTitle'))}</h1>
          <p class="page-subtitle">${escapeHtml(t('settingsSubtitle'))}</p>
        </div>
      </div>

      <!-- USER PERSONA -->
      <section class="settings-card">
        <div class="settings-card-title">${lang === 'en' ? 'User Persona (Injected into AI)' : 'Hồ sơ Persona (Gửi kèm cho AI)'}</div>
        <div class="profile-header">
          <div class="user-ava lg">${escapeHtml((store.profile.name || 'V').charAt(0).toUpperCase())}</div>
          <div class="profile-meta">
            <div class="profile-name">${escapeHtml(store.profile.name)}</div>
            <div class="profile-bio">@${escapeHtml((store.profile.handle || 'vanhleg').replace(/^@/, ''))}</div>
          </div>
        </div>
        <div class="field-grid-2">
          <div class="form-group">
            <label class="form-label" for="st-pname">${lang === 'en' ? 'Display Name' : 'Tên hiển thị'}</label>
            <input id="st-pname" class="field-input" maxlength="40" value="${escapeHtml(store.profile.name)}" />
          </div>
          <div class="form-group">
            <label class="form-label" for="st-phandle">Handle</label>
            <input id="st-phandle" class="field-input" maxlength="30" value="${escapeHtml(store.profile.handle)}" />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label" for="st-pbio">${lang === 'en' ? 'Persona Bio (How characters see you)' : 'Mô tả Persona của bạn'}</label>
          <textarea id="st-pbio" class="field-textarea" rows="2" maxlength="400">${escapeHtml(store.profile.bio)}</textarea>
        </div>
        <div style="display:flex;justify-content:flex-end">
          <button class="btn btn-primary btn-sm" id="st-save-profile">${lang === 'en' ? 'Save Persona' : 'Lưu Persona'}</button>
        </div>
      </section>

      <!-- AI BACKEND -->
      <section class="settings-card" id="settings-ai-section">
        <div class="settings-card-title">
          <span>${lang === 'en' ? 'AI Backend (Free & Custom)' : 'Kết nối AI (Miễn phí & Proxy)'}</span>
          <span style="font-size:11px;text-transform:none;letter-spacing:0;color:var(--text-2)" id="st-engine-chip">${escapeHtml(getActiveEngineLabel().text)}</span>
        </div>

        <div class="setting-row stack">
          <label class="setting-label" for="st-provider">${lang === 'en' ? 'AI Provider' : 'Nhà cung cấp AI'}</label>
          <select id="st-provider" class="field-select">
            ${AI_PROVIDERS.map((p) => `
              <option value="${p.id}" ${store.ai.provider === p.id ? 'selected' : ''}>${escapeHtml(lang === 'en' ? p.labelEn : p.label)}</option>
            `).join('')}
          </select>
          <div class="setting-desc" id="st-provider-hint">${escapeHtml(lang === 'en' ? activeProv.hintEn : activeProv.hintVi)}</div>
        </div>

        <div class="setting-row stack ${activeProv.id === 'auto' ? 'hidden' : ''}" id="st-model-row">
          <label class="setting-label" for="st-model">${lang === 'en' ? 'Model ID' : 'Tên Model'}</label>
          <input id="st-model" class="field-input" value="${escapeHtml(store.ai.model)}" placeholder="${escapeHtml(activeProv.defaultModel)}" />
          <div class="preset-tags" id="st-model-presets">
            ${(activeProv.presets || []).map((m) => `<button type="button" class="preset-tag" data-m="${escapeHtml(m)}">${escapeHtml(m)}</button>`).join('')}
          </div>
        </div>

        <div class="setting-row stack ${activeProv.needsUrl ? '' : 'hidden'}" id="st-url-row">
          <label class="setting-label" for="st-url">Endpoint URL</label>
          <input id="st-url" class="field-input" value="${escapeHtml(store.ai.baseUrl)}" placeholder="${escapeHtml(activeProv.urlPlaceholder || 'http://127.0.0.1:1234')}" />
        </div>

        <div class="setting-row stack ${activeProv.needsKey || activeProv.id === 'gemini' || activeProv.id === 'custom' ? '' : 'hidden'}" id="st-key-row">
          <label class="setting-label" for="st-apikey">API Key (${lang === 'en' ? 'stored locally in browser' : 'chỉ lưu trên trình duyệt của bạn'})</label>
          <div class="inline-row">
            <input id="st-apikey" type="password" class="field-input" style="flex:1" value="${escapeHtml(store.ai.apiKey)}" placeholder="${escapeHtml(activeProv.keyPlaceholder || 'API Key…')}" />
            <button type="button" class="btn btn-ghost btn-sm" id="st-toggle-key">${lang === 'en' ? 'Show' : 'Hiện'}</button>
          </div>
          <div class="setting-desc">${lang === 'en'
            ? 'For production, store keys in server .env instead of the browser.'
            : 'Khuyên dùng: khi triển khai công khai hãy đặt khóa trong file .env của server để bảo mật tối đa.'}</div>
        </div>

        <div class="field-grid-2">
          <div class="setting-row stack">
            <div class="setting-label">${lang === 'en' ? 'Temperature (Creativity)' : 'Độ sáng tạo (Temperature)'}</div>
            <div class="range-row">
              <input id="st-temp" type="range" min="0" max="1.5" step="0.05" value="${store.ai.temperature}" />
              <span class="range-val" id="st-temp-val">${store.ai.temperature}</span>
            </div>
          </div>
          <div class="setting-row stack">
            <label class="setting-label" for="st-tokens">${lang === 'en' ? 'Max Tokens' : 'Độ dài phản hồi'}</label>
            <select id="st-tokens" class="field-select">
              ${[300, 500, 700, 1000, 1500, 2048].map((n) => `<option value="${n}" ${Number(store.ai.maxTokens) === n ? 'selected' : ''}>${n} tokens</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="setting-row stack">
          <label class="setting-label" for="st-sys">${lang === 'en' ? 'Global System Prompt (Optional)' : 'Chỉ dẫn bổ sung toàn cục (Tùy chọn)'}</label>
          <textarea id="st-sys" class="field-textarea" rows="2" placeholder="${lang === 'en' ? 'e.g. Always reply in rich Vietnamese prose…' : 'VD: Luôn xưng hô tự nhiên, giàu cảm xúc…'}">${escapeHtml(store.ai.customSystemPrompt || '')}</textarea>
        </div>

        <div class="conn-banner" id="st-conn-banner">
          <span id="st-conn-msg">${lang === 'en' ? 'Tap Test Connection to verify your AI provider.' : 'Bấm "Kiểm tra kết nối" để thử AI ngay.'}</span>
          <button class="btn btn-ghost btn-sm" id="st-test-btn">${lang === 'en' ? 'Test Connection' : 'Kiểm tra kết nối'}</button>
        </div>
      </section>

      <!-- APPEARANCE & 3-COLOR THEME -->
      <section class="settings-card">
        <div class="settings-card-title">${lang === 'en' ? 'Appearance & 3-Color System' : 'Giao diện & Hệ 3 màu CSS chủ đạo'}</div>
        <div class="color-showcase">
          <div class="color-tile">
            <span class="color-chip" style="background:var(--c-obsidian)"></span>
            <div>
              <div class="color-chip-label">${store.settings.darkMode ? 'Obsidian' : 'Alabaster'}</div>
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
            <div class="setting-desc">${lang === 'en' ? 'Switch Obsidian dark / Alabaster light' : 'Chuyển đổi giữa nền tối Obsidian và sáng Alabaster'}</div>
          </div>
          <label class="toggle"><input type="checkbox" id="st-dark" ${store.settings.darkMode ? 'checked' : ''} /><span class="toggle-track"></span></label>
        </div>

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
      </section>

      <!-- DATA BACKUP -->
      <section class="settings-card">
        <div class="settings-card-title">${lang === 'en' ? 'Data & Backup' : 'Dữ liệu & Sao lưu'}</div>
        <div class="inline-row">
          <button class="btn btn-ghost btn-sm" id="st-export-btn">${lang === 'en' ? 'Export Backup (.json)' : 'Xuất sao lưu (.json)'}</button>
          <input type="file" id="st-import-file" accept=".json,application/json" class="hidden" />
          <button class="btn btn-ghost btn-sm" id="st-import-btn">${lang === 'en' ? 'Import Backup' : 'Nhập sao lưu'}</button>
          <button class="btn btn-danger btn-sm" id="st-reset-btn" style="margin-left:auto">${lang === 'en' ? 'Reset All Data' : 'Đặt lại dữ liệu'}</button>
        </div>
      </section>
    </div>
  `;

  // Persona save
  page.querySelector('#st-save-profile')?.addEventListener('click', () => {
    store.profile.name = page.querySelector('#st-pname').value.trim() || 'User';
    store.profile.handle = page.querySelector('#st-phandle').value.trim().replace(/^@/, '') || 'user';
    store.profile.bio = page.querySelector('#st-pbio').value.trim();
    saveState();
    applyThemeSettings();
    renderSettings({ onDataChanged });
    showToast(lang === 'en' ? 'Persona saved!' : 'Đã lưu Persona!', 'ok');
  });

  // Provider switching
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
    saveState();
    syncEngineBadge();
  });
  page.querySelectorAll('#st-model-presets [data-m]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.ai.model = btn.dataset.m;
      const inp = page.querySelector('#st-model');
      if (inp) inp.value = btn.dataset.m;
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
    const chip = page.querySelector('#st-engine-chip');
    if (chip) chip.textContent = getActiveEngineLabel().text;
  });
  page.querySelector('#st-toggle-key')?.addEventListener('click', (e) => {
    const inp = page.querySelector('#st-apikey');
    if (!inp) return;
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    e.target.textContent = show ? (lang === 'en' ? 'Hide' : 'Ẩn') : (lang === 'en' ? 'Show' : 'Hiện');
  });

  const tempRange = page.querySelector('#st-temp');
  tempRange?.addEventListener('input', () => {
    store.ai.temperature = Number(tempRange.value);
    const val = page.querySelector('#st-temp-val');
    if (val) val.textContent = tempRange.value;
    saveState();
  });
  page.querySelector('#st-tokens')?.addEventListener('change', (e) => {
    store.ai.maxTokens = Number(e.target.value);
    saveState();
  });
  page.querySelector('#st-sys')?.addEventListener('input', (e) => {
    store.ai.customSystemPrompt = e.target.value;
    saveState();
  });

  // Live Test Connection
  page.querySelector('#st-test-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const banner = page.querySelector('#st-conn-banner');
    const msg = page.querySelector('#st-conn-msg');
    btn.disabled = true;
    btn.textContent = '…';
    banner.className = 'conn-banner';
    msg.textContent = lang === 'en' ? 'Testing connection…' : 'Đang kiểm tra kết nối…';

    const res = await testAIConnection();
    banner.className = `conn-banner ${res.ok ? 'ok' : 'err'}`;
    msg.textContent = res.message;
    btn.disabled = false;
    btn.textContent = lang === 'en' ? 'Test Connection' : 'Kiểm tra kết nối';
    syncEngineBadge();
  });

  // Appearance toggles
  page.querySelector('#st-dark')?.addEventListener('change', (e) => {
    store.settings.darkMode = e.target.checked;
    applyThemeSettings();
    saveState();
    renderSettings({ onDataChanged });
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

  // Data backup
  page.querySelector('#st-export-btn')?.addEventListener('click', () => {
    exportBackupJson();
    showToast(lang === 'en' ? 'Backup exported!' : 'Đã xuất file sao lưu!', 'ok');
  });
  const impFile = page.querySelector('#st-import-file');
  page.querySelector('#st-import-btn')?.addEventListener('click', () => impFile?.click());
  impFile?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      importBackupJson(await file.text());
      applyThemeSettings();
      onDataChanged?.();
      renderSettings({ onDataChanged });
      showToast(lang === 'en' ? 'Backup restored!' : 'Đã khôi phục dữ liệu!', 'ok');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
  page.querySelector('#st-reset-btn')?.addEventListener('click', () => {
    showConfirm({
      title: lang === 'en' ? 'Reset all data?' : 'Đặt lại toàn bộ dữ liệu?',
      message: lang === 'en'
        ? 'Restores default characters and clears custom chats and settings.'
        : 'Khôi phục nhân vật mặc định và xóa toàn bộ chat, cài đặt tùy chỉnh.',
      onConfirm: () => {
        resetAllData();
        applyThemeSettings();
        syncEngineBadge();
        onDataChanged?.();
        renderSettings({ onDataChanged });
        showToast(lang === 'en' ? 'Data reset!' : 'Đã đặt lại dữ liệu!', 'ok');
      },
    });
  });

  if (focusSection === 'ai') {
    setTimeout(() => page.querySelector('#settings-ai-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  }
}
