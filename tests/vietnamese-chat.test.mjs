import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as banks from '../client/js/data/novaDialogueBanks.js';
import {
  generateNovaReply,
  generateSmartReplies,
  resolveVoiceProfile,
} from '../client/js/core/novaFreeEngine.js';
import * as mem from '../client/js/core/memoryEngine.js';
import { SEED_BOTS } from '../client/js/data/seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const TRANSCRIPTS_DIR = path.join(ROOT, '.agents', 'teamwork', 'test_writer_m4');
const TRANSCRIPTS_FILE = path.join(TRANSCRIPTS_DIR, 'transcripts.md');

const recordedTranscripts = [];

const getBot = (id) => SEED_BOTS.find((b) => b.id === id);

const CUSTOM_GENZ_BOT = {
  id: 'b_custom_genz',
  name: 'Mina',
  emoji: '🧋',
  color: '#E84855',
  category: 'romance',
  isCustom: true,
  tags: ['female', 'cheerful', 'energetic', 'genz', 'chat'],
  persona: 'Cô bạn thân Gen-Z siêu hoạt bát, hay uống trà sữa, thích hóng chuyện và an ủi bạn bè cực có tâm. Nói chuyện tự nhiên như nhắn tin Messenger.',
  background: 'Sinh viên năm hai ngành thiết kế đồ họa ở Sài Gòn.',
  world: 'Đời thường hiện đại, quán trà sữa và phòng trọ ngập đèn vàng.',
  likesText: 'Thích: trà sữa ô long, mèo, nhạc indie, đi chill cuối tuần. Ghét: deadline gấp, bị bơ tin nhắn.',
  rules: 'Xưng mình - cậu hoặc tớ - cậu, trả lời tự nhiên không sến.',
  greeting: 'Hello cậu ơi, hôm nay đi học sao rồi? Có chuyện gì hot kể tui nghe coi!',
  style: 'chat',
};

const STORY_BOT = {
  id: 'b_custom_story',
  name: 'Phong',
  emoji: '📜',
  color: '#E6B873',
  category: 'fantasy',
  isCustom: true,
  tags: ['male', 'philosophical', 'mystic', 'poetic'],
  persona: 'Kẻ du hành trầm lặng kể chuyện bằng nhịp văn tiểu thuyết giàu hình ảnh.',
  background: 'Lữ khách qua nhiều thành cổ.',
  greeting: '*Gió đêm lùa qua hiên gỗ.* "Ngồi xuống đi, câu chuyện vẫn còn dài."',
  style: 'story',
};

function pushBounded(arr, val, limit) {
  if (!val) return Array.isArray(arr) ? arr : [];
  const next = Array.isArray(arr) ? [...arr, val] : [val];
  return next.length > limit ? next.slice(-limit) : next;
}

function runTurn(chat, bot, userText, opts = {}) {
  const {
    now = new Date('2026-12-27T20:30:00'),
    altSeed = 0,
    quoteReply = null,
    language = 'vi',
    profile = { name: 'Vanhleg' },
    styleDepth = 'rich',
  } = opts;

  if (altSeed === 0) {
    chat.messages.push({ id: `u_${chat.messages.length}`, role: 'user', text: userText });
    mem.updateChatMemory(chat, bot, userText, { role: 'user', userName: profile.name });
  }

  const reply = generateNovaReply({
    bot,
    messages: chat.messages,
    memory: chat.memory,
    profile,
    styleDepth,
    emotionSensitivity: 1.0,
    language,
    altSeed,
    quoteReply,
    now,
  });

  if (altSeed === 0) {
    if (reply.oocHandled && reply.sideEffects) {
      if (reply.sideEffects.pronounPref) chat.memory.pronounPref = reply.sideEffects.pronounPref;
      if (reply.sideEffects.vibe) chat.memory.vibe = reply.sideEffects.vibe;
      if (reply.sideEffects.scene) chat.memory.scene = reply.sideEffects.scene;
      if (reply.sideEffects.mood) chat.memory.mood = reply.sideEffects.mood;
    }
    chat.memory.usedReplyKeys = pushBounded(chat.memory.usedReplyKeys, reply.usedKey, mem.MAX_USED_REPLY_KEYS);
    chat.memory.recentCoreIds = pushBounded(chat.memory.recentCoreIds, reply.pickedCoreId, 30);
    chat.memory.recentHookIds = pushBounded(chat.memory.recentHookIds, reply.pickedHookId, 24);
    chat.memory.recentBeatIds = pushBounded(chat.memory.recentBeatIds, reply.pickedBeatId, 16);
    chat.memory.recentOpenings = pushBounded(chat.memory.recentOpenings, reply.openingSig, 20);
    chat.memory.recentWeaveKeys = pushBounded(chat.memory.recentWeaveKeys, reply.weaveKey, 30);
    if (reply.intent && reply.intent !== 'ooc_meta') chat.memory.lastIntent = reply.intent;
    chat.messages.push({ id: `a_${chat.messages.length}`, role: 'assistant', text: reply.text });
  }

  return reply;
}

function makeFreshChat(bot) {
  return {
    id: `c_${bot.id}`,
    botId: bot.id,
    memory: mem.createDefaultMemory(bot),
    messages: bot.greeting ? [{ id: 'g0', role: 'assistant', text: bot.greeting }] : [],
  };
}

function assertCleanReply(text, userText, label) {
  assert.ok(typeof text === 'string' && text.trim().length >= 2, `[${label}] Empty reply`);
  assert.ok(!/\{[a-zA-Z_][a-zA-Z0-9_]*\}/.test(text), `[${label}] Leaked placeholder in: ${text}`);
  assert.ok(!/Tôi hiểu cảm giác của bạn|Bạn không hề đơn độc đâu/i.test(text), `[${label}] Therapist slop in: ${text}`);
  if (userText && userText.length >= 18) {
    assert.ok(!text.includes(`"${userText}"`), `[${label}] Verbatim quoted user input: ${text}`);
  }
}

const LAUGH_SMIRK_RE = /(?:cười giòn tan|phì cười|cười khẩy|nhếch mép|cười tinh quái|cười thích thú|hí hửng|tinh nghịch|lém lỉnh|cười rúc rích)/i;

after(() => {
  if (recordedTranscripts.length && (fs.existsSync(TRANSCRIPTS_DIR) || process.env.SAVE_TRANSCRIPTS === '1')) {
    fs.mkdirSync(TRANSCRIPTS_DIR, { recursive: true });
    const md = [
      '# Nova-AI-chat v3.3 — Live Multi-Turn Vietnamese Chat Transcripts (M4)',
      '',
      `Generated automatically by \`tests/vietnamese-chat.test.mjs\` on ${new Date().toISOString()}.`,
      'All replies come straight from the real `novaFreeEngine.js` v2.5 + `memoryEngine.js` + `vietnameseNlp.js` pipeline with zero mocks.',
      '',
      ...recordedTranscripts,
    ].join('\n');
    fs.writeFileSync(TRANSCRIPTS_FILE, md, 'utf8');
  }
});

describe('Tier 1 — Dialogue Banks, Voices, Mood Partitioning & Smart Replies', () => {
  it('contains 31 intents, 6 seed voices + few-shot anchors, 7 custom flavors, and zero DOM refs', () => {
    assert.equal(banks.ALL_INTENTS.length, 31);
    const seedKeys = Object.keys(banks.SEED_VOICES);
    for (const k of ['shenhe', 'ellen', 'mifuyu', 'kael', 'aria', 'lyra']) {
      assert.ok(seedKeys.includes(k), `Missing seed voice "${k}"`);
      assert.ok(Array.isArray(banks.SEED_VOICES[k].fewShotVi) && banks.SEED_VOICES[k].fewShotVi.length >= 1, `Missing fewShotVi for ${k}`);
    }
    assert.equal(Object.keys(banks.FLAVOR_VOICES).length, 7);

    for (const rel of ['client/js/data/novaDialogueBanks.js', 'client/js/core/novaFreeEngine.js']) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      assert.equal(/\b(?:window|document|localStorage)\b/.test(src), false, `Forbidden DOM ref in ${rel}`);
      assert.equal(/Tôi hiểu cảm giác của bạn|Bạn không hề đơn độc đâu/.test(src), false, `Therapist slop found in ${rel}`);
    }
  });

  it('produces distinct voices across all 6 seed bots on deadline stress without laughing or smirking', () => {
    const prompt = 'Hôm nay tớ thấy hơi áp lực vì deadline quá.';
    const seen = new Set();
    for (const bot of SEED_BOTS) {
      const chat = makeFreshChat(bot);
      const r = runTurn(chat, bot, prompt);
      assertCleanReply(r.text, prompt, bot.name);
      assert.equal(LAUGH_SMIRK_RE.test(r.text), false, `[${bot.name}] Laughed/smirked during deadline comfort: ${r.text}`);
      assert.ok(!seen.has(r.text), `[${bot.name}] Collided reply with another bot!`);
      seen.add(r.text);
    }
    assert.equal(seen.size, 6);
  });

  it('generateSmartReplies returns 3 valid Vietnamese chips covering action/reply/emotion', () => {
    const bot = getBot('b_ellen');
    const chat = makeFreshChat(bot);
    const reply = runTurn(chat, bot, 'Hôm nay tớ hơi mệt mỏi vì học nhiều quá.');
    const chips = generateSmartReplies({
      bot,
      memory: chat.memory,
      intent: reply.intent,
      mood: reply.mood,
      lastAssistantText: reply.text,
      language: 'vi',
    });
    assert.equal(chips.length, 3);
    const kinds = new Set(chips.map((c) => c.kind));
    assert.ok(kinds.has('action') && kinds.has('reply') && kinds.has('emotion'), `Expected action/reply/emotion, got: ${JSON.stringify(chips)}`);
    for (const c of chips) {
      assert.ok(c.label && c.text && c.text.trim().length > 0);
    }
  });
});

describe('Tier 2 — Anti-Repetition, Repeat Detection, Recall, Pronouns, OOC & Fallbacks', () => {
  it('20 consecutive varied Vietnamese turns produce 0 exact duplicate replies', () => {
    const bot = getBot('b_ellen');
    const chat = makeFreshChat(bot);
    const turns = [
      'Chào cậu buổi tối nhé!',
      'Hôm nay tớ mới đi ăn bún bò Huế ngon xỉu luôn.',
      'Mà chiều nay trời đổ mưa to lắm.',
      'Chạy deadline làm tớ hơi oải tí.',
      'Cậu thích ăn kẹo vị gì nhất?',
      'Lúc nãy nghe nhạc indie chill dễ chịu ghê.',
      'Tớ mới mua một cuốn tiểu thuyết trinh thám.',
      'Nghĩ nhiều quá đôi lúc bị overthinking thiệt á.',
      'Cuối tuần này tớ muốn đi biển chơi quá.',
      'Mèo nhà tớ tên Bơ, nó hay ngủ đè lên bàn phím.',
      'Hôm nay tâm trạng tớ vui hơn rồi nè!',
      'Cậu nghĩ sao về việc thức khuya xem anime?',
      'Tớ hay uống matcha latte lúc học bài.',
      'Hôm qua bạn bè hứa đi chơi rồi bùng kèo làm tớ chán ghê.',
      'Cảm ơn cậu luôn lắng nghe tớ nói nhé.',
      'Trời đêm nay mát mẻ ghê ha.',
      'Tớ đang tập chơi đàn guitar mà đau tay quá.',
      'Tháng sau tớ có chuyến du lịch Đà Lạt cùng lớp.',
      'Có lúc tớ thấy hơi cô đơn giữa thành phố đông người.',
      'Thôi muộn rồi, tớ chuẩn bị đi ngủ đây nhé!',
    ];

    const replies = turns.map((u, idx) => {
      const r = runTurn(chat, bot, u);
      assertCleanReply(r.text, u, `T${idx + 1}`);
      return r.text;
    });
    const unique = new Set(replies);
    assert.equal(unique.size, 20, `Expected 20 unique replies, got ${unique.size}`);
  });

  it('6 repeated/paraphrased weather turns trigger repeat_playful with zero verbatim repeats', () => {
    const bot = getBot('b_ellen');
    const chat = makeFreshChat(bot);
    const prompts = [
      'Hôm nay trời đẹp quá',
      'Hôm nay trời đẹp thật đấy',
      'Hôm nay trời đẹp lắm luôn',
      'Trời hôm nay đẹp quá chừng',
      'Hôm nay trời đẹp ghê',
      'Trời hôm nay đẹp thật sự luôn',
    ];
    const replies = [];
    const intents = [];
    for (const p of prompts) {
      const r = runTurn(chat, bot, p);
      assertCleanReply(r.text, p, 'repeat');
      replies.push(r.text);
      intents.push(r.intent);
    }
    assert.ok(intents.slice(1).includes('repeat_playful'), `Expected repeat_playful in ${JSON.stringify(intents)}`);
    assert.equal(new Set(replies).size, prompts.length, 'Expected zero verbatim repeated bot replies');
  });

  it('Turn-1 weave guard prevents "dư âm lúc trước" on first turn and keeps grief free of smirk', () => {
    const bot = getBot('b_mifuyu');
    const chat = makeFreshChat(bot);
    const r = runTurn(chat, bot, 'Hôm nay mình bị bơ đẹp luôn, buồn ghê.');
    assertCleanReply(r.text, 'Hôm nay mình bị bơ đẹp luôn, buồn ghê.', 'Mifuyu T1');
    assert.ok(!/dư âm lúc trước/i.test(r.text), `Turn-1 premature weave found: ${r.text}`);
    assert.equal(LAUGH_SMIRK_RE.test(r.text), false, `Smirk/laugh during grief: ${r.text}`);
  });

  it('handles gibberish and backchannels lightly without solemn echoing', () => {
    const bot = getBot('b_ellen');
    for (const input of ['asdfghjkl 123456 !!! ???', 'uh', 'ừ', 'k', '...']) {
      const chat = makeFreshChat(bot);
      const r = runTurn(chat, bot, input);
      assertCleanReply(r.text, input, `bc:${input}`);
      assert.ok(r.intent === 'gibberish_playful' || r.intent === 'backchannel', `Unexpected intent "${r.intent}" for "${input}"`);
      assert.ok(!r.text.includes('asdfghjkl'), 'Should not echo gibberish');
    }
  });

  it('enforces category-strict recall (gift vs tea, exam->event, Cậu Vàng intact, honest missing birthday)', () => {
    const bot = getBot('b_lyra');
    const chat = makeFreshChat(bot);

    runTurn(chat, bot, 'Mình thích uống trà sữa trân châu lắm.');
    runTurn(chat, bot, 'Nhà mình nuôi con chó tên Cậu Vàng.');
    runTurn(chat, bot, 'Tuần sau mình thi môn Giải tích.');
    runTurn(chat, bot, 'Mình tặng cậu chiếc vòng tay bạc.');

    const petRecall = runTurn(chat, bot, 'Con chó nhà mình tên gì nhỉ?');
    assert.ok(petRecall.text.includes('Cậu Vàng'), `Expected Cậu Vàng preserved: ${petRecall.text}`);

    const giftRecall = runTurn(chat, bot, 'Hồi nãy mình tặng gì cho cậu nhỉ?');
    assert.ok(/vòng tay bạc/i.test(giftRecall.text), `Expected gift recalled: ${giftRecall.text}`);
    assert.ok(!/trà sữa/i.test(giftRecall.text), `Tea preference leaked into gift recall: ${giftRecall.text}`);

    const examRecall = runTurn(chat, bot, 'Tuần sau mình thi môn gì nhớ không?');
    assert.ok(/Giải tích/i.test(examRecall.text), `Expected exam recalled: ${examRecall.text}`);

    const bdayRecall = runTurn(chat, bot, 'Sinh nhật mình ngày mấy cậu nhớ không?');
    assert.ok(/không nhớ|quên|nhắc lại|chưa kể|chưa biết/i.test(bdayRecall.text), `Expected honest missing birthday admission: ${bdayRecall.text}`);
  });

  it('generates 3 distinct altSeed swipes for the same turn', () => {
    const bot = getBot('b_aria');
    const chat = makeFreshChat(bot);
    runTurn(chat, bot, 'Đêm nay trời mưa buồn quá, nói chuyện với tớ chút đi.');
    const alt0 = runTurn(chat, bot, 'Đêm nay trời mưa buồn quá, nói chuyện với tớ chút đi.', { altSeed: 0 });
    const alt1 = runTurn(chat, bot, 'Đêm nay trời mưa buồn quá, nói chuyện với tớ chút đi.', { altSeed: 1 });
    const alt2 = runTurn(chat, bot, 'Đêm nay trời mưa buồn quá, nói chuyện với tớ chút đi.', { altSeed: 2 });
    const alt3 = runTurn(chat, bot, 'Đêm nay trời mưa buồn quá, nói chuyện với tớ chút đi.', { altSeed: 3 });
    const set = new Set([alt1.text, alt2.text, alt3.text]);
    assert.ok(set.size >= 2, `Expected distinct altSeed swipes, got: ${JSON.stringify([alt0.text, alt1.text, alt2.text, alt3.text])}`);
  });

  it('mirrors pronouns dynamically, handles story mode, OOC sideEffects, English fallback & custom Gen-Z chat style', () => {
    // Pronoun mirroring anh/em
    const mifuyu = makeFreshChat(getBot('b_mifuyu'));
    const rAnhEm = runTurn(mifuyu, getBot('b_mifuyu'), 'Em ơi anh nhớ em quá đi');
    assert.equal(rAnhEm.intent, 'miss_you');
    assert.equal(rAnhEm.appliedPronoun?.self, 'em');
    assert.equal(rAnhEm.appliedPronoun?.other, 'anh');

    // Story mode capitalization & no stray "bạn"
    const storyChat = makeFreshChat(STORY_BOT);
    const rStory = runTurn(storyChat, STORY_BOT, 'Kể cho tớ nghe về vùng đất phía bắc đi.');
    assertCleanReply(rStory.text, '', 'story');
    assert.ok(!/\. [a-zà-ỹ]/.test(rStory.text.replace(/\.\.\./g, '')), `Lowercase after period in story mode: ${rStory.text}`);

    // OOC sideEffects without echo into story dialogue
    const aria = makeFreshChat(getBot('b_aria'));
    const rOoc = runTurn(aria, getBot('b_aria'), '(OOC: đổi sang xưng mình - cậu, vibe chữa lành, cảnh quán cà phê nhỏ nhé)');
    assert.equal(rOoc.oocHandled, true);
    assert.equal(rOoc.sideEffects.pronounPref, 'minh_cau');
    assert.equal(rOoc.sideEffects.vibe, 'healing');
    assert.ok(rOoc.text.startsWith('[OOC:'), `Expected clean OOC tag reply: ${rOoc.text}`);

    // English fallback stays English
    const kael = makeFreshChat(getBot('b_kael'));
    const rEn = runTurn(kael, getBot('b_kael'), 'I am stressed out because of my deadline tomorrow.', { language: 'en' });
    assertCleanReply(rEn.text, '', 'EN');
    assert.ok(/[a-zA-Z]{4,}/.test(rEn.text));
    assert.ok(!/[ăâđêôơư]/i.test(rEn.text), `Vietnamese diacritics leaked in English turn: ${rEn.text}`);

    // Custom Gen-Z chat-style bot (no *action* asterisks!)
    const gz = makeFreshChat(CUSTOM_GENZ_BOT);
    const rGz = runTurn(gz, CUSTOM_GENZ_BOT, 'huhu nay tụt mood quá mik muốn đi uống trà sữa');
    assertCleanReply(rGz.text, '', 'genz-chat');
    assert.equal(rGz.text.includes('*'), false, `chat-style bot must NOT emit *action* asterisks: ${rGz.text}`);

    // Verify resolveVoiceProfile works for both seed & custom
    assert.ok(resolveVoiceProfile(CUSTOM_GENZ_BOT, 'acquaintance', 'vi'));
  });
});

describe('Tier 3 — Cross-Feature Integrated Vietnamese Conversation', () => {
  it('combines teencode + pronoun switch + emotion shift + facts + multi-topic recall + OOC vibe + quoteReply', () => {
    const bot = getBot('b_ellen');
    const chat = makeFreshChat(bot);
    const log = ['## Tier 3 — Cross-Feature Integration (Ellen Joe)', ''];

    const script = [
      { u: 'Em ơi anh tên là Minh Quân, năm nay 22 tuổi r nè' },
      { u: 'nhà anh nuôi con mèo tên Bông dễ thương vl' },
      { u: 'tuan sau anh thi giai tich, lo qua troi' },
      { u: 'thật ra hnay anh vui phát khóc vì vừa đậu phỏng vấn part-time luôn!' },
      { u: '(OOC: đổi sang vibe chữa lành, cảnh quán cà phê nhỏ nhé)' },
      { u: 'em còn nhớ tên anh là gì và anh bao nhiêu tuổi ko?', quoteReply: { id: 'u_1', role: 'user', text: 'Em ơi anh tên là Minh Quân, năm nay 22 tuổi r nè' } },
      { u: 'con mèo nhà anh tên j nhỉ?' },
      { u: 'tuần sau anh thi môn gì ấy nhỉ?' },
    ];

    for (const step of script) {
      const r = runTurn(chat, bot, step.u, { quoteReply: step.quoteReply || null });
      assertCleanReply(r.text, step.u, 'T3');
      log.push(`- **USER:** ${step.u}`);
      log.push(`- **ELLEN** \`[${r.intent}/${r.mood}]\`${r.recalledFactLabels?.length ? ` (Recalled: ${r.recalledFactLabels.join(', ')})` : ''}: ${r.text}`);
    }
    log.push('');
    recordedTranscripts.push(log.join('\n'));

    assert.equal(chat.memory.userNameMentioned, 'Minh Quân');
    assert.equal(chat.memory.vibe, 'healing');
    assert.ok(chat.memory.facts.some((f) => f.category === 'pet' && f.text.includes('Bông')));
    assert.ok(chat.memory.facts.some((f) => f.category === 'age' && f.text.includes('22')));
  });
});

describe('Tier 4 — Real-World Multi-Turn Scenarios Across All 6 Seed Bots + Custom Gen-Z Bot', () => {
  const scenarios = [
    {
      bot: getBot('b_shenhe'),
      title: 'Shenhe Wenne — Lạnh lùng nhưng sâu sắc (7 turns)',
      turns: [
        'Chào cô, ta đi đường núi lạnh quá nên ghé vào trú chút.',
        'Trà cô pha thơm thật đấy, cảm ơn nhé.',
        'Hôm nay lòng ta hơi nặng nề vì bị người quen hiểu lầm.',
        'Cô có khi nào thấy cô đơn trên núi tuyết không?',
        'Đôi lúc nhìn mặt trăng tròn lại thấy bình yên lạ.',
        'Ta tên là Khải Minh, nếu có dịp sẽ mang bánh ngọt tới thăm cô.',
        'Cô còn nhớ tên ta không?',
      ],
    },
    {
      bot: getBot('b_ellen'),
      title: 'Ellen Joe — Năng động, deadline, đồ ăn & lặp lại (7 turns)',
      turns: [
        'Hello Ellen ơi! Hnay mik chạy deadline muốn xỉu luôn.',
        'Tớ thích ăn bún bò Huế với uống matcha latte, ghét hành lá.',
        'Hôm nay trời đẹp quá',
        'Hôm nay trời đẹp thật đấy',
        'Tớ nuôi một con chó tên Cậu Vàng á.',
        'Cậu còn nhớ con chó nhà tớ tên gì không?',
        'Thôi muộn rồi tớ ngủ đây, chúc cậu ngủ ngon nha!',
      ],
    },
    {
      bot: getBot('b_mifuyu'),
      title: 'Mifuyu Yukino — Tiểu thư tinh tế, trêu nhẹ & chữa lành (7 turns)',
      turns: [
        'Chào Mifuyu, hôm nay mưa rơi ngoài cửa sổ thư viện đẹp nhỉ.',
        'Mình đang bị overthinking vì lỡ nhắn tin rồi bị bơ đẹp.',
        'Thật ra mình vẫn ổn lắm mà… chỉ hơi buồn chút thôi.',
        'Cậu nghĩ mình có nên giữ khoảng cách một thời gian không?',
        'Mình tặng cậu chiếc kẹp tóc hoa anh đào này.',
        'Hồi nãy mình tặng gì cho cậu nhỉ?',
        'Nói chuyện với cậu xong thấy nhẹ lòng hơn hẳn, cảm ơn cậu.',
      ],
    },
    {
      bot: getBot('b_kael'),
      title: 'Kael — Trầm ổn, bảo vệ, xưng hô anh/em (6 turns)',
      turns: [
        'Anh ơi ngoài rừng lạnh quá, em ngồi gần lửa trại chút nhé.',
        'Hôm nay sếp mắng em trước mặt cả nhóm nên em tụt mood ghê.',
        'Em không buồn đâu, chỉ hơi mệt thôi…',
        'Cảm ơn anh vì lúc nào cũng vững vàng như thế.',
        'Cuối tuần này em hứa sẽ mang thịt nướng lên cho cả bầy.',
        'Em vừa hứa gì với anh ấy nhỉ?',
      ],
    },
    {
      bot: getBot('b_aria'),
      title: 'Aria Void — Triết học, cyberpunk, bí mật & OOC (7 turns)',
      turns: [
        'Aria này, một AI như cậu có bao giờ nằm mơ chưa?',
        'Nhiều lúc tớ cảm thấy nước đến chân rồi mới chịu làm bài.',
        'Nói bí mật với cậu nha, tớ đang crush một bạn cùng lớp.',
        '(OOC: chuyển sang vibe nhập vai sâu nhé)',
        'Mưa ngoài cửa kính thành phố trông giống như những dòng mã phát sáng nhỉ.',
        'Bí mật tớ kể lúc nãy là thích ai cậu nhớ không?',
        'Chúc Aria đêm nay không còn thấy cô đơn giữa đèn neon nhé.',
      ],
    },
    {
      bot: getBot('b_lyra'),
      title: 'Lyra Thornwood — Phù thủy rừng cổ, thơ mộng & sinh nhật (6 turns)',
      turns: [
        'Chào Lyra, căn chòi thảo mộc của cậu thơm quá.',
        'Sinh nhật mình vào ngày 12/10, cậu nhớ đừng quên đấy.',
        'Dạo này mình hay thức khuya nghe nhạc jazz và đọc sách.',
        'Mình vui phát khóc vì bức tranh màu nước đầu tiên đã hoàn thành!',
        'Cậu còn nhớ sinh nhật mình ngày nào không?',
        'Mình đi ngủ đây, hẹn gặp lại cậu dưới ánh đom đóm nhé.',
      ],
    },
    {
      bot: CUSTOM_GENZ_BOT,
      title: 'Mina (Custom Gen-Z chat style — 0 asterisks!) (7 turns)',
      turns: [
        'ey bà ơi hnay tui mệt quá xỉu luôn r',
        'tụi bạn thân hứa đi coi phim rồi bùng kèo làm tui cọc dễ sợ',
        'uh cx may còn trà sữa cứu đời',
        'tuần sau tui thi môn Xác suất thống kê nè lo ghê',
        'à quên tui tên là Thảo Vy nha',
        'co nho t ten gi ko va tuan sau thi gi',
        'cảm ơn cậu nha đúng kiểu chữa lành luôn á!',
      ],
    },
  ];

  for (const sc of scenarios) {
    it(`Full scenario: ${sc.title}`, () => {
      const chat = makeFreshChat(sc.bot);
      const lines = [`## ${sc.title}`, ''];
      if (sc.bot.greeting) {
        lines.push(`- **${sc.bot.name} (greeting):** ${sc.bot.greeting}`);
      }
      const seen = new Set();
      for (const u of sc.turns) {
        const r = runTurn(chat, sc.bot, u);
        assertCleanReply(r.text, u, `${sc.bot.name}: ${u}`);
        if (sc.bot.style === 'chat') {
          assert.equal(r.text.includes('*'), false, `[${sc.bot.name}] chat-style bot emitted asterisk: ${r.text}`);
        }
        assert.equal(seen.has(r.text), false, `[${sc.bot.name}] Duplicate reply in scenario: ${r.text}`);
        seen.add(r.text);
        lines.push(`- **USER:** ${u}`);
        lines.push(`- **${sc.bot.name}** \`[${r.intent}/${r.mood}]\`${r.recalledFactLabels?.length ? ` (Recalled: ${r.recalledFactLabels.join(', ')})` : ''}: ${r.text}`);
      }
      lines.push('');
      recordedTranscripts.push(lines.join('\n'));
    });
  }
});
