import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { store } from '../client/js/core/state.js';
import * as api from '../client/js/core/api.js';
import * as mem from '../client/js/core/memoryEngine.js';
import { SEED_BOTS } from '../client/js/data/seed.js';
import { formatRoleplayText, stripMarkdownPreview } from '../client/js/ui/modal.js';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const ELLEN = SEED_BOTS.find((b) => b.id === 'b_ellen');
const SHENHE = SEED_BOTS.find((b) => b.id === 'b_shenhe');

function resetStoreOffline() {
  store.ai.provider = 'auto';
  store.ai.apiKey = '';
  store.ai.model = 'nova-free-engine';
  store.ai.baseUrl = '';
  store.ai.roleplayPreset = 'balanced';
  store.ai.customSystemPrompt = '';
  store.settings.language = 'vi';
  store.settings.chatMemoryAuto = true;
  store.profile.name = 'Vanhleg';
}

describe('API Presets, System Prompt & Offline Orchestration', () => {
  beforeEach(() => resetStoreOffline());

  it('exports valid single-source ROLEPLAY_PRESETS and RESPONSE_LENGTHS', () => {
    for (const key of ['balanced', 'creative', 'precise', 'dramatic']) {
      const p = api.ROLEPLAY_PRESETS[key];
      assert.ok(p, `Missing preset ${key}`);
      assert.equal(typeof p.temperature, 'number');
      assert.equal(typeof p.topP, 'number');
      assert.equal(typeof p.frequencyPenalty, 'number');
      assert.equal(typeof p.presencePenalty, 'number');
      assert.ok(p.temperature >= 0 && p.temperature <= 1.5);
      assert.ok(p.topP >= 0.1 && p.topP <= 1);
    }
    assert.equal(api.ROLEPLAY_PRESETS.creative.temperature, 1.05);
    assert.equal(api.ROLEPLAY_PRESETS.creative.topP, 0.95);

    for (const key of ['short', 'medium', 'long', 'detailed']) {
      const l = api.RESPONSE_LENGTHS[key];
      assert.ok(l && l.hint && l.labelVi && l.labelEn, `Invalid RESPONSE_LENGTHS.${key}`);
    }
  });

  it('buildSystemPrompt includes Vietnamese soul guide, pronoun lock, anchors, time-of-day, OOC & quoteReply', () => {
    const chat = {
      id: 'c_prompt',
      botId: SHENHE.id,
      memory: mem.createDefaultMemory(SHENHE),
      messages: [{ id: 'm1', role: 'user', text: 'Chào cậu!' }],
    };
    chat.memory.pronounPref = 'minh_cau';
    chat.memory.vibe = 'healing';
    chat.memory.affinity = 55;
    chat.memory.userNameMentioned = 'An Nhiên';

    const prompt = api.buildSystemPrompt(SHENHE, chat, {
      now: new Date('2026-12-27T23:15:00'),
      quoteReply: { id: 'm0', role: 'assistant', text: 'Trà ấm đã pha xong rồi đây.' },
    });

    assert.ok(prompt.includes('[VIETNAMESE ROLEPLAY & SOUL GUIDE]'));
    assert.ok(prompt.includes('"mình"') && prompt.includes('"cậu"'), 'Pronoun lock missing');
    assert.ok(prompt.includes('nhỉ') && prompt.includes('nhé'), 'Natural particles missing');
    assert.ok(prompt.includes('Tôi hiểu cảm giác của bạn'), 'Anti-slop ban list missing');
    assert.ok(prompt.includes('teencode'), 'Teencode comprehension note missing');
    assert.ok(prompt.includes('55/100'), 'Relationship stage score missing');
    assert.ok(/Chữa lành|healing/i.test(prompt), 'Vibe directive missing');
    assert.ok(/khuya|đêm/i.test(prompt), 'Time-of-day cue missing');
    assert.ok(prompt.includes('OOC'), 'OOC protocol missing');
    assert.ok(prompt.includes('[VOICE ANCHOR EXAMPLES'), 'Few-shot anchor block missing');
    assert.ok(prompt.includes('[QUOTED MESSAGE CONTEXT]'), 'Quote reply context missing');
    assert.ok(prompt.includes('Trà ấm đã pha xong rồi đây.'), 'Quoted message text missing');
    assert.ok(prompt.includes('An Nhiên'), 'Mentioned name precedence missing');
  });

  it('generateAIReply uses fresh post-update memory on Turn 1 and preserves pet name Cậu Vàng', async () => {
    const chat = {
      id: 'c_fresh',
      botId: ELLEN.id,
      memory: mem.createDefaultMemory(ELLEN),
      messages: [
        { id: 'u1', role: 'user', text: 'Chào cậu, mình tên là Bảo Thy và nuôi con chó tên Cậu Vàng.' },
      ],
    };

    const res = await api.generateAIReply(ELLEN, chat.messages, { chat });
    assert.equal(res.isOffline, true);
    assert.equal(res.engine, 'nova-free-v2.5');
    assert.ok(typeof res.text === 'string' && res.text.length > 0);
    // Fresh memory updated on Turn 1
    assert.equal(chat.memory.userNameMentioned, 'Bảo Thy');
    assert.ok(chat.memory.facts.some((f) => f.category === 'pet' && f.text.includes('Cậu Vàng')));
    // Backward-compatible & v3.3 fields present
    assert.ok('mode' in res && 'providerLabel' in res && 'memoryMeta' in res);
    assert.ok('recalledFacts' in res && 'recalledFactLabels' in res && 'appliedPronoun' in res);
    assert.ok('oocHandled' in res && 'sideEffects' in res && 'finishReason' in res);
  });

  it('generateAIReply preserves strong emotion and filters out isError bubbles', async () => {
    const chat = {
      id: 'c_err',
      botId: ELLEN.id,
      memory: mem.createDefaultMemory(ELLEN),
      messages: [
        { id: 'e1', role: 'assistant', text: 'HTTP 500 Internal Error', isError: true },
        { id: 'u1', role: 'user', text: 'Trời ơi mình vui phát khóc luôn á!!' },
      ],
    };

    const res = await api.generateAIReply(ELLEN, chat.messages, { chat });
    assert.equal(res.mood, 'happy', `Expected happy mood preserved, got ${res.mood}`);
    assert.ok(!res.text.includes('HTTP 500'), 'isError message leaked into reply');
  });

  it('generateAIReply persists OOC sideEffects onto chat.memory', async () => {
    const chat = {
      id: 'c_ooc',
      botId: ELLEN.id,
      memory: mem.createDefaultMemory(ELLEN),
      messages: [
        { id: 'u1', role: 'user', text: '(OOC: đổi sang xưng mình - cậu, vibe chữa lành, cảnh quán cà phê nhỏ nhé)' },
      ],
    };

    const res = await api.generateAIReply(ELLEN, chat.messages, { chat });
    assert.equal(res.oocHandled, true);
    assert.equal(chat.memory.pronounPref, 'minh_cau');
    assert.equal(chat.memory.vibe, 'healing');
    assert.ok(/quán cà phê nhỏ/i.test(chat.memory.scene), `Expected OOC scene persisted, got: ${chat.memory.scene}`);
  });
});

describe('formatRoleplayText — XSS Safety & Rich Markdown', () => {
  it('neutralizes XSS payloads strictly before applying formatting', () => {
    const xss = '<script>alert(1)</script> <img src=x onerror="alert(2)">';
    const out = formatRoleplayText(xss);
    assert.ok(!out.includes('<script>'), `Unescaped script tag: ${out}`);
    assert.ok(!out.includes('<img'), `Unescaped img tag: ${out}`);
    assert.ok(out.includes('&lt;script&gt;'));
  });

  it('formats ***bold italic***, **bold**, multiline *action*, "dialogue", ((OOC)), > quote, ~~strike~~, and `code`', () => {
    assert.equal(
      formatRoleplayText('***nhấn mạnh***'),
      '<strong><em class="rp-action">nhấn mạnh</em></strong>',
    );
    assert.equal(formatRoleplayText('**đậm**'), '<strong>đậm</strong>');

    const multiAct = formatRoleplayText('*cô chậm rãi bước tới\nvà khẽ mỉm cười*');
    assert.ok(multiAct.includes('<em class="rp-action">'), `Multiline action failed: ${multiAct}`);

    const dlg = formatRoleplayText('"Chào cậu nhé!"');
    assert.ok(dlg.includes('<span class="rp-dialogue">&quot;Chào cậu nhé!&quot;</span>'), `Dialogue span failed: ${dlg}`);

    const ooc = formatRoleplayText('((tạm nghỉ xíu))');
    assert.ok(ooc.includes('<span class="rp-ooc">((tạm nghỉ xíu))</span>'), `OOC span failed: ${ooc}`);

    const quote = formatRoleplayText('> Lời nhắc ngày xưa\nCâu tiếp');
    assert.ok(quote.includes('<blockquote class="rp-quote">Lời nhắc ngày xưa</blockquote>'), `Quote failed: ${quote}`);

    const strike = formatRoleplayText('~~sai rồi~~');
    assert.equal(strike, '<del>sai rồi</del>');

    const code = formatRoleplayText('`*không nghiêng*`');
    assert.equal(code, '<code>*không nghiêng*</code>');

    // stripMarkdownPreview cleans strike & blockquote prefix
    assert.equal(stripMarkdownPreview('> ~~test~~ *hi*'), 'test hi');
  });
});

describe('Server Proxy Parity, Service Worker Coverage & CSP Hygiene', () => {
  it('server/routes/ai.js loads cleanly in CommonJS and meets parity contracts', () => {
    const aiRouter = require('../server/routes/ai.js');
    assert.equal(typeof aiRouter, 'function', 'Express router must be exported');

    const src = fs.readFileSync(path.join(ROOT, 'server/routes/ai.js'), 'utf8');
    assert.ok(src.includes('.slice(-60)'), 'Expected .slice(-60) message history parity');
    assert.ok(src.includes('!m.isError'), 'Expected !m.isError filter parity');
    assert.ok(src.includes('topP') && src.includes('top_p'), 'Expected topP/top_p forwarding');
    assert.ok(src.includes('frequency_penalty') && src.includes('presence_penalty'), 'Expected penalty forwarding');
    assert.ok(src.includes('finishReason'), 'Expected finishReason returned');
    assert.ok(!/(?:AIzaSy|sk-proj-|sk-ant-|gsk_|sk-or-v1-)[A-Za-z0-9_-]{12,}/.test(src), 'No hardcoded API keys allowed');
  });

  it('client/sw.js uses nova-v3.3.0 and caches 100% of JS/CSS files under client/', () => {
    const swSrc = fs.readFileSync(path.join(ROOT, 'client/sw.js'), 'utf8');
    assert.ok(swSrc.includes("const CACHE_NAME = 'nova-v3.3.0';"), 'Expected CACHE_NAME === nova-v3.3.0');

    const clientDir = path.join(ROOT, 'client');
    const missing = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(js|css)$/.test(entry.name)) {
          const rel = `./${path.relative(clientDir, full).replace(/\\/g, '/')}`;
          if (rel === './sw.js') continue;
          if (!swSrc.includes(`'${rel}'`) && !swSrc.includes(`"${rel}"`)) {
            missing.push(rel);
          }
        }
      }
    };
    walk(clientDir);
    assert.deepEqual(missing, [], `Files missing from client/sw.js STATIC_ASSETS: ${missing.join(', ')}`);
  });

  it('client/index.html and client/js/ui/*.js are CSP-clean (no inline <script> or on*= handlers)', () => {
    const indexHtml = fs.readFileSync(path.join(ROOT, 'client/index.html'), 'utf8');
    const inlineScripts = [...indexHtml.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)]
      .filter((m) => m[1].trim().length > 0);
    assert.equal(inlineScripts.length, 0, 'Found inline <script> body in client/index.html');
    assert.equal(/\bon(?:click|change|input|submit|error|load)\s*=/i.test(indexHtml), false, 'Found inline on*= in index.html');

    const uiDir = path.join(ROOT, 'client/js/ui');
    for (const file of fs.readdirSync(uiDir)) {
      if (!file.endsWith('.js')) continue;
      const src = fs.readFileSync(path.join(uiDir, file), 'utf8');
      assert.equal(
        /\bon(?:click|change|input|submit|error|load)\s*=\s*["']/i.test(src),
        false,
        `Found inline on*= handler in client/js/ui/${file}`,
      );
    }
  });
});
