/* ═══════════════════════════════════════════════════
   NOVA AI v3.0 — 3-Step Create / Edit Character Wizard
   (Fixes original likes_data crash & compresses avatars)
   ═══════════════════════════════════════════════════ */

import { PRESET_TAGS } from '../data/seed.js';
import { store, saveState, compressImageFile } from '../core/state.js';
import { escapeHtml, showToast } from './modal.js';

const EMOJIS = ['🌸', '⚔️', '🔮', '🌙', '✨', '🎭', '🦋', '🐉', '🌊', '🐺', '🤖', '🌿'];

let step = 1;
let tags = [];
let pendingAvatar = '';
let editingBotId = null;
let onSavedCb = null;

export function openCreatorModal(existingBot = null, onSaved = null) {
  onSavedCb = onSaved;
  editingBotId = existingBot?.id || null;
  step = 1;
  tags = existingBot ? [...(existingBot.tags || [])] : ['anime'];
  pendingAvatar = existingBot?.avatar || '';

  const lang = store.settings.language === 'en' ? 'en' : 'vi';
  const root = document.getElementById('creator-modal');
  if (!root) return;

  const val = (k) => escapeHtml(existingBot?.[k] || '');

  root.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true">
      <div class="modal-header">
        <h3 class="modal-title">${editingBotId
          ? (lang === 'en' ? 'Edit Character' : 'Chỉnh sửa nhân vật')
          : (lang === 'en' ? 'Create Character' : 'Tạo nhân vật mới')}</h3>
        <button class="icon-btn" id="cr-close" aria-label="Close">✕</button>
      </div>

      <div class="step-bar">
        <div class="step-pill active" data-step="1">1. ${lang === 'en' ? 'Basics' : 'Cơ bản'}</div>
        <div class="step-pill" data-step="2">2. ${lang === 'en' ? 'Memory' : 'Trí nhớ'}</div>
        <div class="step-pill" data-step="3">3. ${lang === 'en' ? 'Style' : 'Phong cách'}</div>
      </div>

      <div class="modal-body" id="cr-scroll">
        <!-- STEP 1 -->
        <div class="form-step active" data-panel="1">
          <div class="avatar-picker">
            <div class="avatar-drop" id="cr-ava-drop">
              ${pendingAvatar ? `<img src="${escapeHtml(pendingAvatar)}" alt="avatar" />` : '<span>🖼️</span>'}
            </div>
            <div style="display:flex;flex-direction:column;gap:7px">
              <div style="font-size:13px;font-weight:700">${lang === 'en' ? 'Character Portrait' : 'Ảnh đại diện nhân vật'}</div>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <input type="file" id="cr-ava-file" accept="image/*" class="hidden" />
                <button type="button" class="btn btn-ghost btn-sm" id="cr-ava-btn">${lang === 'en' ? 'Upload image' : 'Chọn ảnh'}</button>
                <button type="button" class="btn btn-danger btn-sm ${pendingAvatar ? '' : 'hidden'}" id="cr-ava-clear">${lang === 'en' ? 'Remove' : 'Xóa'}</button>
              </div>
              <span style="font-size:11px;color:var(--text-3)">${lang === 'en' ? 'Auto-compressed to save storage.' : 'Tự động nén ảnh để tiết kiệm bộ nhớ.'}</span>
            </div>
          </div>

          <div class="field-grid-2">
            <div class="form-group">
              <label class="form-label" for="cr-name">${lang === 'en' ? 'Name *' : 'Tên nhân vật *'}</label>
              <input id="cr-name" class="field-input" maxlength="50" placeholder="VD: Shenhe Wenne" value="${val('name')}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="cr-cat">${lang === 'en' ? 'Category' : 'Thể loại'}</label>
              <select id="cr-cat" class="field-select">
                ${['anime', 'romance', 'fantasy', 'scifi', 'adventure', 'horror'].map((c) => `
                  <option value="${c}" ${existingBot?.category === c ? 'selected' : ''}>${c.charAt(0).toUpperCase() + c.slice(1)}</option>
                `).join('')}
              </select>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="cr-persona">
              <span>${lang === 'en' ? 'Personality *' : 'Tính cách cốt lõi *'}</span>
              <span id="cr-persona-cnt" style="font-weight:500;color:var(--text-3)">${(existingBot?.persona || '').length}/800</span>
            </label>
            <textarea id="cr-persona" class="field-textarea" rows="4" maxlength="800" placeholder="${lang === 'en' ? 'Describe how they speak, think, and treat the user…' : 'Mô tả cách nói chuyện, tính cách, thái độ với người dùng…'}">${val('persona')}</textarea>
          </div>

          <div class="form-group">
            <label class="form-label">${lang === 'en' ? 'Tags' : 'Thẻ (Tags)'}</label>
            <div class="tags-box" id="cr-tags-box">
              <div id="cr-tags-list" style="display:contents"></div>
              <input id="cr-tags-input" type="text" placeholder="${lang === 'en' ? 'Enter or comma…' : 'Nhấn Enter để thêm…'}" />
            </div>
            <div class="preset-tags">
              ${PRESET_TAGS.map((tg) => `<button type="button" class="preset-tag" data-ptag="${tg}">+${tg}</button>`).join('')}
            </div>
          </div>

          <div class="setting-row">
            <div class="setting-info">
              <div class="setting-label">NSFW (18+)</div>
              <div class="setting-desc">${lang === 'en' ? 'Blur card when filter is enabled' : 'Tự động làm mờ thẻ khi bật bộ lọc'}</div>
            </div>
            <label class="toggle"><input type="checkbox" id="cr-nsfw" ${existingBot?.nsfw ? 'checked' : ''} /><span class="toggle-track"></span></label>
          </div>
        </div>

        <!-- STEP 2 -->
        <div class="form-step" data-panel="2">
          <div class="conn-banner warn">
            <span>🧠 ${lang === 'en'
              ? 'Permanent Memory is injected into every prompt so the AI stays deeply consistent.'
              : 'Trí nhớ vĩnh viễn luôn được gửi kèm mỗi tin nhắn để AI nhập vai nhất quán.'}</span>
          </div>
          <div class="form-group">
            <label class="form-label" for="cr-bg">${lang === 'en' ? 'Background & Backstory' : 'Tiểu sử & Quá khứ'}</label>
            <textarea id="cr-bg" class="field-textarea" rows="3">${val('background')}</textarea>
          </div>
          <div class="form-group">
            <label class="form-label" for="cr-world">${lang === 'en' ? 'World & Relationships' : 'Thế giới & Mối quan hệ'}</label>
            <textarea id="cr-world" class="field-textarea" rows="2">${val('world')}</textarea>
          </div>
          <div class="form-group">
            <label class="form-label" for="cr-app">${lang === 'en' ? 'Appearance & Habits' : 'Ngoại hình & Thói quen'}</label>
            <textarea id="cr-app" class="field-textarea" rows="2">${val('appearance')}</textarea>
          </div>
          <div class="form-group">
            <label class="form-label" for="cr-likes">${lang === 'en' ? 'Likes & Dislikes' : 'Sở thích & Điều ghét'}</label>
            <textarea id="cr-likes" class="field-textarea" rows="2">${val('likesText')}</textarea>
          </div>
          <div class="form-group">
            <label class="form-label" for="cr-rules">${lang === 'en' ? 'Rules & Boundaries' : 'Quy tắc ứng xử'}</label>
            <textarea id="cr-rules" class="field-textarea" rows="2">${val('rules')}</textarea>
          </div>
        </div>

        <!-- STEP 3 -->
        <div class="form-step" data-panel="3">
          <div class="form-group">
            <label class="form-label" for="cr-greeting">${lang === 'en' ? 'Opening Greeting' : 'Lời chào mở đầu'}</label>
            <textarea id="cr-greeting" class="field-textarea" rows="4" placeholder="*Nhân vật khẽ mỉm cười* &quot;Chào bạn!&quot;">${val('greeting')}</textarea>
            <span style="font-size:11px;color:var(--text-3)">${lang === 'en' ? 'Wrap actions in *asterisks*.' : 'Dùng *dấu sao* cho hành động / miêu tả cảnh.'}</span>
          </div>

          <div class="form-group">
            <label class="form-label">${lang === 'en' ? 'Writing Style' : 'Phong cách viết'}</label>
            <div class="style-grid" id="cr-styles">
              ${[
                { id: 'roleplay', title: '🎭 Roleplay', desc: lang === 'en' ? 'Actions + dialogue' : 'Hành động + thoại' },
                { id: 'chat', title: '💬 Casual Chat', desc: lang === 'en' ? 'Natural texting' : 'Nhắn tin tự nhiên' },
                { id: 'story', title: '📖 Story Mode', desc: lang === 'en' ? 'Rich narration' : 'Tự sự điện ảnh' },
              ].map((s) => `
                <label class="style-card ${(existingBot?.style || 'roleplay') === s.id ? 'active' : ''}">
                  <input type="radio" name="cr-style" value="${s.id}" ${(existingBot?.style || 'roleplay') === s.id ? 'checked' : ''} />
                  <div class="style-card-title">${s.title}</div>
                  <div class="style-card-desc">${s.desc}</div>
                </label>
              `).join('')}
            </div>
          </div>
        </div>
      </div>

      <div class="modal-footer">
        <button class="btn btn-ghost hidden" id="cr-prev">← ${lang === 'en' ? 'Back' : 'Quay lại'}</button>
        <button class="btn btn-ghost" id="cr-cancel">${lang === 'en' ? 'Cancel' : 'Hủy'}</button>
        <button class="btn btn-primary" id="cr-next">${lang === 'en' ? 'Next →' : 'Tiếp theo →'}</button>
      </div>
    </div>
  `;

  root.classList.remove('hidden');

  const close = () => {
    root.classList.add('hidden');
    root.innerHTML = '';
  };

  root.querySelector('#cr-close')?.addEventListener('click', close);
  root.querySelector('#cr-cancel')?.addEventListener('click', close);
  root.onclick = (e) => { if (e.target === root) close(); };

  // Avatar upload with compression
  const fileIn = root.querySelector('#cr-ava-file');
  const drop = root.querySelector('#cr-ava-drop');
  const clearBtn = root.querySelector('#cr-ava-clear');
  const triggerFile = () => fileIn?.click();
  root.querySelector('#cr-ava-btn')?.addEventListener('click', triggerFile);
  drop?.addEventListener('click', triggerFile);
  fileIn?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      pendingAvatar = await compressImageFile(file, 480, 0.82);
      drop.innerHTML = `<img src="${pendingAvatar}" alt="preview" />`;
      clearBtn?.classList.remove('hidden');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
  clearBtn?.addEventListener('click', () => {
    pendingAvatar = '';
    if (fileIn) fileIn.value = '';
    drop.innerHTML = '<span>🖼️</span>';
    clearBtn.classList.add('hidden');
  });

  // Persona counter
  const personaEl = root.querySelector('#cr-persona');
  const cntEl = root.querySelector('#cr-persona-cnt');
  personaEl?.addEventListener('input', () => {
    if (cntEl) cntEl.textContent = `${personaEl.value.length}/800`;
  });

  // Tags
  const renderTags = () => {
    const box = root.querySelector('#cr-tags-list');
    if (!box) return;
    box.innerHTML = tags.map((tg) => `
      <span class="tag-chip">#${escapeHtml(tg)} <button type="button" data-rm-tag="${escapeHtml(tg)}">×</button></span>
    `).join('');
    box.querySelectorAll('[data-rm-tag]').forEach((b) => {
      b.addEventListener('click', () => {
        tags = tags.filter((x) => x !== b.dataset.rmTag);
        renderTags();
      });
    });
  };
  const addTag = (raw) => {
    const clean = String(raw || '').trim().toLowerCase().replace(/[^a-z0-9àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ-]/g, '');
    if (!clean || tags.includes(clean) || tags.length >= 10) return;
    tags.push(clean);
    renderTags();
  };
  renderTags();

  const tagInput = root.querySelector('#cr-tags-input');
  tagInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(tagInput.value);
      tagInput.value = '';
    }
  });
  root.querySelectorAll('[data-ptag]').forEach((b) => {
    b.addEventListener('click', () => addTag(b.dataset.ptag));
  });

  // Style radio styling
  root.querySelectorAll('.style-card').forEach((card) => {
    card.addEventListener('click', () => {
      root.querySelectorAll('.style-card').forEach((c) => c.classList.remove('active'));
      card.classList.add('active');
    });
  });

  // Step switching
  const syncSteps = () => {
    root.querySelectorAll('.step-pill').forEach((p) => {
      const n = Number(p.dataset.step);
      p.classList.toggle('active', n === step);
      p.classList.toggle('done', n < step);
    });
    root.querySelectorAll('.form-step').forEach((f) => {
      f.classList.toggle('active', Number(f.dataset.panel) === step);
    });
    root.querySelector('#cr-prev')?.classList.toggle('hidden', step === 1);
    const nextBtn = root.querySelector('#cr-next');
    if (nextBtn) {
      nextBtn.textContent = step === 3
        ? (editingBotId ? (lang === 'en' ? 'Save Changes' : 'Lưu thay đổi') : (lang === 'en' ? 'Create Character' : 'Tạo nhân vật'))
        : (lang === 'en' ? 'Next →' : 'Tiếp theo →');
    }
    const sc = root.querySelector('#cr-scroll');
    if (sc) sc.scrollTop = 0;
  };

  root.querySelectorAll('.step-pill').forEach((p) => {
    p.addEventListener('click', () => {
      step = Number(p.dataset.step);
      syncSteps();
    });
  });

  root.querySelector('#cr-prev')?.addEventListener('click', () => {
    if (step > 1) { step--; syncSteps(); }
  });

  root.querySelector('#cr-next')?.addEventListener('click', () => {
    if (step === 1) {
      const nm = root.querySelector('#cr-name')?.value.trim();
      const ps = root.querySelector('#cr-persona')?.value.trim();
      if (!nm) { showToast(lang === 'en' ? 'Enter a character name' : 'Vui lòng nhập tên nhân vật', 'error'); return; }
      if (!ps) { showToast(lang === 'en' ? 'Describe the personality' : 'Vui lòng mô tả tính cách', 'error'); return; }
    }
    if (step < 3) {
      step++;
      syncSteps();
      return;
    }

    const data = {
      name: root.querySelector('#cr-name').value.trim(),
      category: root.querySelector('#cr-cat').value,
      persona: root.querySelector('#cr-persona').value.trim(),
      tags: [...tags],
      nsfw: root.querySelector('#cr-nsfw').checked,
      background: root.querySelector('#cr-bg').value.trim(),
      world: root.querySelector('#cr-world').value.trim(),
      appearance: root.querySelector('#cr-app').value.trim(),
      likesText: root.querySelector('#cr-likes').value.trim(),
      rules: root.querySelector('#cr-rules').value.trim(),
      greeting: root.querySelector('#cr-greeting').value.trim(),
      style: root.querySelector('input[name="cr-style"]:checked')?.value || 'roleplay',
      avatar: pendingAvatar,
    };

    if (editingBotId) {
      const idx = store.bots.findIndex((b) => b.id === editingBotId);
      if (idx !== -1) store.bots[idx] = { ...store.bots[idx], ...data };
      showToast(lang === 'en' ? 'Character updated!' : `Đã cập nhật ${data.name}!`, 'ok');
    } else {
      store.bots.unshift({
        id: `b_${Date.now()}`,
        emoji: EMOJIS[Math.floor(Math.random() * EMOJIS.length)],
        color: '#E84855',
        likesCount: 0,
        creator: store.profile.name || 'You',
        isCustom: true,
        createdAt: Date.now(),
        ...data,
      });
      showToast(lang === 'en' ? `${data.name} created!` : `Đã tạo ${data.name}!`, 'ok');
    }

    saveState();
    close();
    onSavedCb?.();
  });

  syncSteps();
}

export function closeCreatorModal() {
  const root = document.getElementById('creator-modal');
  if (root) {
    root.classList.add('hidden');
    root.innerHTML = '';
  }
}
