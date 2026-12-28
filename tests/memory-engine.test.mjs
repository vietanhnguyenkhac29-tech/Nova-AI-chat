import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as nlp from '../client/js/core/vietnameseNlp.js';
import * as mem from '../client/js/core/memoryEngine.js';
import { SEED_BOTS } from '../client/js/data/seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function makeChat(bot, overrides = {}) {
  return {
    id: `c_test_${bot.id}`,
    botId: bot.id,
    messages: [],
    memory: mem.createDefaultMemory(bot),
    ...overrides,
  };
}

const ELLEN = SEED_BOTS.find((b) => b.id === 'b_ellen');
const SHENHE = SEED_BOTS.find((b) => b.id === 'b_shenhe');
const MIFUYU = SEED_BOTS.find((b) => b.id === 'b_mifuyu');

describe('Tier 1 — vietnameseNlp.js Core Feature Coverage', () => {
  it('stripDiacritics folds Vietnamese accents and đ/Đ cleanly', () => {
    assert.equal(nlp.stripDiacritics('Tiếng Việt đầy đủ dấu đ Đ'), 'Tieng Viet day du dau d D');
    assert.equal(nlp.stripDiacritics('Bún bò Huế ở Đà Nẵng'), 'Bun bo Hue o Da Nang');
    assert.equal(nlp.stripDiacritics(''), '');
  });

  it('normalizeVietnamese expands common teencode accurately', () => {
    const cases = [
      ['ko', 'không'],
      ['dc', 'được'],
      ['ntn', 'như thế nào'],
      ['j', 'gì'],
      ['mik', 'mình'],
      ['mn', 'mọi người'],
      ['cx', 'cũng'],
      ['r', 'rồi'],
      ['trc', 'trước'],
      ['bik', 'biết'],
      ['ny', 'người yêu'],
      ['chx', 'chưa'],
      ['đr', 'đúng rồi'],
      ['uk', 'ừ'],
      ['vl', 'vãi'],
      ['mun', 'muốn'],
      ['vs', 'với'],
      ['ms', 'mới'],
      ['lm', 'làm'],
      ['đg', 'đang'],
      ['t', 'tôi'],
      ['m', 'mày'],
    ];

    for (const [slang, expected] of cases) {
      const input = slang === 'r' || slang === 'j' || slang === 't' || slang === 'm'
        ? `hôm nay ${slang} mệt quá`
        : `${slang} nhé`;
      const out = nlp.normalizeVietnamese(input);
      assert.ok(
        out.expanded.includes(expected) || out.tokens.includes(expected.split(' ')[0]),
        `Expected teencode "${slang}" in "${input}" to expand to "${expected}", got: "${out.expanded}"`,
      );
    }

    const combined = nlp.normalizeVietnamese('co nho t ten j ko mik chx bik');
    assert.ok(combined.folded.includes('nho'));
    assert.ok(combined.expanded.includes('không'));
    assert.ok(combined.expanded.includes('mình'));
    assert.ok(combined.expanded.includes('chưa'));
    assert.ok(combined.expanded.includes('biết'));
  });

  it('detectLanguage keeps Vietnamese greetings & particles as vi and English as en', () => {
    for (const s of ['hi em', 'ok nhỉ', 'bye anh', 'hello cậu', 'hey bạn ơi', 'ko sao đâu']) {
      assert.equal(nlp.detectLanguage(s), 'vi', `Expected "${s}" -> 'vi'`);
    }
    for (const s of [
      'Hello, how are you doing today?',
      'I am feeling a bit stressed about my midterm exam tomorrow.',
      'Good morning! Can you tell me a story about the forest?',
    ]) {
      assert.equal(nlp.detectLanguage(s), 'en', `Expected "${s}" -> 'en'`);
    }
  });

  it('NEGATION_RE / isNegatedBefore / isClauseNegated handle Unicode boundaries accurately', () => {
    assert.ok(nlp.NEGATION_RE instanceof RegExp);

    // Must NOT match 'k' inside 'ok'
    assert.equal(nlp.isNegatedBefore('ok yêu em', 'ok yêu em'.indexOf('yêu')), false);
    assert.equal(nlp.isNegatedBefore('ok đẹp lắm', 'ok đẹp lắm'.indexOf('đẹp')), false);
    assert.equal(nlp.isClauseNegated('ok yêu em', /yêu/i), false);

    // Genuine negations
    assert.equal(nlp.isNegatedBefore('anh ko yêu em à', 'anh ko yêu em à'.indexOf('yêu')), true);
    assert.equal(nlp.isClauseNegated('mình không buồn đâu', /buồn/i), true);
    assert.equal(nlp.isClauseNegated('hôm nay chẳng thích gì cả', /thích/i), true);
  });

  it('detectPronounPair recognizes all pairs, respects vocative priority, and rejects third-party', () => {
    const p1 = nlp.detectPronounPair('Em ơi anh nhớ em quá');
    assert.ok(p1, 'Expected pronoun pair for Em ơi anh nhớ em quá');
    assert.equal(p1.userSelf, 'anh');
    assert.equal(p1.userCallsBot, 'em');

    const p2 = nlp.detectPronounPair('Em chào anh ạ, em mới đi học về');
    assert.ok(p2);
    assert.equal(p2.userSelf, 'em');
    assert.equal(p2.userCallsBot, 'anh');

    const p3 = nlp.detectPronounPair('Chị ơi em buồn quá chị nghe em kể nhé');
    assert.ok(p3);
    assert.equal(p3.userSelf, 'em');
    assert.equal(p3.userCallsBot, 'chị');

    const p4 = nlp.detectPronounPair('Em ơi chị vừa nấu xong bữa tối cho em nè');
    assert.ok(p4);
    assert.equal(p4.userSelf, 'chị');
    assert.equal(p4.userCallsBot, 'em');

    const p5 = nlp.detectPronounPair('Mình kể cậu nghe chuyện này nhé');
    assert.ok(p5);
    assert.equal(p5.userSelf, 'mình');
    assert.equal(p5.userCallsBot, 'cậu');

    const p6 = nlp.detectPronounPair('Tớ thích nói chuyện với cậu lắm');
    assert.ok(p6);
    assert.equal(p6.userSelf, 'tớ');
    assert.equal(p6.userCallsBot, 'cậu');

    const p7 = nlp.detectPronounPair('Tao nói mày nghe nè');
    assert.ok(p7);
    assert.equal(p7.userSelf, 'tao');
    assert.equal(p7.userCallsBot, 'mày');

    const p8 = nlp.detectPronounPair('Tôi muốn hỏi bạn một câu');
    assert.ok(p8);
    assert.equal(p8.userSelf, 'tôi');
    assert.equal(p8.userCallsBot, 'bạn');

    // Third-party references must NOT trigger pronoun switching
    assert.equal(nlp.detectPronounPair('Hôm nay bạn cùng lớp kể chuyện vui lắm'), null);
    assert.equal(nlp.detectPronounPair('Anh ấy đi làm về muộn rồi'), null);
  });

  it('PRONOUN_PRESETS and resolvePronounConfig expose 10 presets and follow priority', () => {
    assert.equal(nlp.PRONOUN_PRESETS.length, 10);
    const keys = nlp.PRONOUN_PRESETS.map((p) => p.key);
    for (const k of ['auto', 'anh_em', 'em_anh', 'chi_em', 'em_chi', 'minh_cau', 'to_cau', 'toi_ban', 'tao_may', 'ta_nguoi']) {
      assert.ok(keys.includes(k), `Missing pronoun preset "${k}"`);
    }
    const explicit = nlp.resolvePronounConfig('minh_cau', { botSelf: 'em', botCallsUser: 'anh' }, { self: 'ta', other: 'ngươi' });
    assert.equal(explicit.self, 'mình');
    assert.equal(explicit.other, 'cậu');

    const auto = nlp.resolvePronounConfig('auto', { botSelf: 'em', botCallsUser: 'anh', label: 'anh/em', register: 'warm' }, { self: 'ta', other: 'ngươi' });
    assert.equal(auto.self, 'em');
    assert.equal(auto.other, 'anh');

    const fallback = nlp.resolvePronounConfig('auto', null, { self: 'ta', other: 'ngươi', call: 'lữ khách' });
    assert.equal(fallback.self, 'ta');
    assert.equal(fallback.other, 'ngươi');
  });

  it('flipPerspectiveVi strips prefixes, flips pronouns, and protects proper names', () => {
    const giftFlipped = nlp.flipPerspectiveVi('Đã tặng/đưa: mình tặng cậu bó hoa', { botSelf: 'tớ', botCallsUser: 'cậu' });
    assert.ok(!/^Đã tặng\/đưa:/i.test(giftFlipped), `Prefix not stripped: ${giftFlipped}`);
    assert.ok(giftFlipped.includes('cậu') || giftFlipped.includes('tớ'), `Expected flipped pronouns: ${giftFlipped}`);

    const petName1 = nlp.flipPerspectiveVi('con chó tên Cậu Vàng', { botSelf: 'mình', botCallsUser: 'cậu' });
    assert.ok(petName1.includes('Cậu Vàng'), `Proper pet name corrupted: ${petName1}`);

    const petName2 = nlp.flipPerspectiveVi('Thú cưng: Nhà mình nuôi con chó tên Cậu Vàng', { botSelf: 'mình', botCallsUser: 'cậu' });
    assert.ok(!/^Thú cưng:/i.test(petName2), `Prefix not stripped: ${petName2}`);
    assert.ok(petName2.includes('Nhà cậu'), `Expected "Nhà cậu", got: ${petName2}`);
    assert.ok(petName2.includes('Cậu Vàng'), `Proper pet name corrupted: ${petName2}`);

    const personName = nlp.flipPerspectiveVi('mình tên là Anh Khoa', { botSelf: 'mình', botCallsUser: 'cậu' });
    assert.ok(personName.includes('Anh Khoa'), `Proper person name corrupted: ${personName}`);
    assert.ok(personName.startsWith('cậu'), `Expected flipped subject: ${personName}`);

    const emBe = nlp.flipPerspectiveVi('tên là Em Bé', { botSelf: 'anh', botCallsUser: 'em' });
    assert.ok(emBe.includes('Em Bé'), `Proper name Em Bé corrupted: ${emBe}`);

    // Newline terminates proper-name masking
    const multiLine = nlp.flipPerspectiveVi('tên Minh\nmình thích trà', { botSelf: 'tớ', botCallsUser: 'cậu' });
    assert.ok(multiLine.includes('tên Minh'), `Expected Minh preserved: ${multiLine}`);
    assert.ok(multiLine.includes('cậu thích trà'), `Expected second line flipped: ${multiLine}`);
  });

  it('capitalizeViSentences capitalizes sentence starts and quotes after *action*', () => {
    assert.equal(
      nlp.capitalizeViSentences('*bước tới gần* "chào cậu. hôm nay ổn không?"'),
      '*Bước tới gần* "Chào cậu. Hôm nay ổn không?"',
    );
    assert.equal(
      nlp.capitalizeViSentences('tớ nghe rồi. đừng lo nhé! cậu ăn chưa?'),
      'Tớ nghe rồi. Đừng lo nhé! Cậu ăn chưa?',
    );
  });

  it('parseStructuredInput parses slash commands, OOC variants, and *actions*', () => {
    const cmd = nlp.parseStructuredInput('/scene Quán cà phê mưa');
    assert.equal(cmd.isCommand, true);
    assert.equal(cmd.command, 'scene');
    assert.equal(cmd.commandArg, 'Quán cà phê mưa');

    for (const ooc of ['(OOC: đổi xưng hô sang mình - cậu)', '((tạm dừng chút nhé))', '[OOC: chill thôi]', 'OOC: nhớ ngắn gọn']) {
      const parsed = nlp.parseStructuredInput(ooc);
      assert.equal(parsed.isOoc, true, `Expected OOC for "${ooc}"`);
      assert.ok(parsed.oocText.length > 0, `Expected oocText for "${ooc}"`);
    }

    const act = nlp.parseStructuredInput('*mỉm cười khẽ* Chào cậu nhé');
    assert.equal(act.isOoc, false);
    assert.equal(act.isCommand, false);
    assert.deepEqual(act.actions, ['mỉm cười khẽ']);
    assert.ok(act.spoken.includes('Chào cậu nhé'));
  });
});

describe('Tier 1 — memoryEngine.js Scene, Facts, Recall, Prompt Sync & Migration', () => {
  it('exports 13 FACT_CATEGORIES, 5 VIBE_OPTIONS, 11 MOOD_META, and MAX_USED_REPLY_KEYS=100', () => {
    assert.equal(mem.FACT_CATEGORIES.length, 13);
    assert.equal(mem.VIBE_OPTIONS.length, 5);
    assert.equal(Object.keys(mem.MOOD_META).length, 11);
    assert.equal(mem.MAX_USED_REPLY_KEYS, 100);
    assert.equal(mem.MAX_FACTS, 40);
  });

  it('extractScene accepts valid Vietnamese places and rejects garbage phrases', () => {
    const valid = ['Tụi mình đến quán cà phê mưa đi', 'Chúng ta bước vào thư viện cổ'];
    for (const line of valid) {
      const chat = makeChat(ELLEN);
      const res = mem.updateChatMemory(chat, ELLEN, line, { role: 'user' });
      assert.equal(res.sceneChanged, true, `Expected valid scene for "${line}"`);
      assert.ok(chat.memory.scene.length >= 3, `Scene too short for "${line}": ${chat.memory.scene}`);
    }

    const invalid = [
      'Người khác hoài cứ nhìn mình mãi',
      'Mình bị overthinking nhiều quá',
      'Nước đến chân rồi mới lo chạy',
      'Chân mình đau quá',
    ];
    for (const line of invalid) {
      const chat = makeChat(ELLEN);
      const beforeScene = chat.memory.scene;
      const res = mem.updateChatMemory(chat, ELLEN, line, { role: 'user' });
      assert.equal(res.sceneChanged, false, `Expected false scene rejected for "${line}", got "${chat.memory.scene}"`);
      assert.equal(chat.memory.scene, beforeScene, `Scene should stay unchanged for "${line}"`);
    }
  });

  it('extractFacts captures all personal categories accurately', () => {
    const samples = [
      { text: 'Mình tên là Minh Anh nhé', cat: 'name' },
      { text: 'Năm nay mình 21 tuổi rồi', cat: 'age' },
      { text: 'Nhà mình nuôi một con mèo tên Bơ', cat: 'pet' },
      { text: 'Mình đang làm lập trình viên frontend', cat: 'job' },
      { text: 'Sinh nhật mình vào ngày 15/08', cat: 'birthday' },
      { text: 'Tuần sau mình thi môn Giải tích.', cat: 'event' },
      { text: 'Nói bí mật với cậu nha, mình thích hát karaoke lúc khuya', cat: 'secret' },
      { text: 'Sở thích của mình là vẽ màu nước và chơi guitar', cat: 'hobby' },
      { text: 'Em thích ăn bún bò Huế với uống matcha latte, ghét hành lá', cat: 'preference' },
      { text: 'Mình tặng cậu chiếc vòng tay bạc làm kỷ niệm nhé', cat: 'gift' },
      { text: 'Cuối tuần này mình hứa sẽ dẫn cậu đi ăn kem', cat: 'promise' },
      { text: 'Mình sống ở Hà Nội', cat: 'location' },
    ];

    for (const s of samples) {
      const chat = makeChat(ELLEN);
      mem.updateChatMemory(chat, ELLEN, s.text, { role: 'user' });
      const cats = chat.memory.facts.map((f) => f.category);
      assert.ok(
        cats.includes(s.cat),
        `Expected category "${s.cat}" for "${s.text}", got categories: [${cats.join(', ')}] facts: ${JSON.stringify(chat.memory.facts.map((f) => f.text))}`,
      );
    }
  });

  it('extractFacts excludes conjunction thi, past exams, deadline vents, and third-party events', () => {
    for (const line of [
      'Mai mình thì đi chơi.',
      'mai minh thi di choi',
      'Bạn bè hứa đi thi rồi bùng kèo.',
      'Bạn cùng lớp mai thi Toán.',
      'Hôm nay mình thi xong rồi.',
      'Hôm nay tớ áp lực deadline quá',
    ]) {
      const chat = makeChat(ELLEN);
      mem.updateChatMemory(chat, ELLEN, line, { role: 'user' });
      const eventFacts = chat.memory.facts.filter((f) => f.category === 'event');
      assert.equal(eventFacts.length, 0, `Expected 0 event facts for "${line}", got: ${JSON.stringify(eventFacts)}`);
    }
  });

  it('detectMemoryRecall isolates topics strictly without folded cho/chó collision', () => {
    const rPet = mem.detectMemoryRecall('Con mèo nhà mình tên gì?');
    assert.equal(rPet.isRecall, true);
    assert.deepEqual(rPet.topics, ['pet']);

    const rGift = mem.detectMemoryRecall('Hồi nãy mình tặng gì cho cậu nhỉ?');
    assert.equal(rGift.isRecall, true);
    assert.ok(rGift.topics.includes('gift'), `Expected gift topic: ${JSON.stringify(rGift)}`);
    assert.ok(!rGift.topics.includes('pet'), `Should NOT falsely include pet due to "cho": ${JSON.stringify(rGift)}`);

    const rNameAge = mem.detectMemoryRecall('bạn còn nhớ tên mình là gì và mình bao nhiêu tuổi không?');
    assert.equal(rNameAge.isRecall, true);
    assert.ok(rNameAge.topics.includes('name'));
    assert.ok(rNameAge.topics.includes('age'));

    const rPromiseExam = mem.detectMemoryRecall('cuối tuần mình hứa gì và tuần sau phải làm gì?');
    assert.equal(rPromiseExam.isRecall, true);
    assert.ok(rPromiseExam.topics.includes('promise'), `Expected promise: ${JSON.stringify(rPromiseExam)}`);
    assert.ok(rPromiseExam.topics.includes('exam'), `Expected exam: ${JSON.stringify(rPromiseExam)}`);

    const rSecret = mem.detectMemoryRecall('bí mật mình kể là thích ai');
    assert.equal(rSecret.isRecall, true);
    assert.ok(rSecret.topics.includes('secret'), `Expected secret: ${JSON.stringify(rSecret)}`);

    const rTeencode = mem.detectMemoryRecall('co nho t ten gi ko');
    assert.equal(rTeencode.isRecall, true);
    assert.ok(rTeencode.topics.includes('name'), `Expected name for teencode: ${JSON.stringify(rTeencode)}`);

    const rFoldedDog = mem.detectMemoryRecall('con cho nha minh ten gi?');
    assert.equal(rFoldedDog.isRecall, true);
    assert.ok(rFoldedDog.topics.includes('pet'), `Expected pet for folded dog: ${JSON.stringify(rFoldedDog)}`);

    const rNoPetPrep = mem.detectMemoryRecall('em cho anh hoi ten minh la gi?');
    assert.equal(rNoPetPrep.isRecall, true);
    assert.ok(rNoPetPrep.topics.includes('name'));
    assert.ok(!rNoPetPrep.topics.includes('pet'));
  });

  it('formatMemoryForPrompt syncs affinity score, msg count, name precedence, pronoun lock, vibe, and time-of-day', () => {
    const chat = makeChat(SHENHE);
    chat.memory.userNameMentioned = 'Hoàng Nam';
    chat.memory.pronounPref = 'minh_cau';
    chat.memory.vibe = 'healing';
    chat.memory.affinity = 64;
    chat.memory.summary = 'Độ thân thiết: (20/100) · Diễn biến (2 tin)';
    chat.messages = Array.from({ length: 12 }, (_, i) => ({
      id: `m${i}`,
      role: i % 2 === 0 ? 'user' : 'assistant',
      text: `Tin nhắn số ${i}`,
    }));

    const promptBlock = mem.formatMemoryForPrompt(SHENHE, chat, {
      now: new Date('2026-12-27T23:30:00'),
      stageDefault: { self: 'ta', other: 'ngươi' },
    });

    assert.ok(promptBlock.includes('64/100'), `Expected synced affinity 64/100 in prompt block:\n${promptBlock}`);
    assert.ok(promptBlock.includes('12 tin') || promptBlock.includes('12 msgs'), `Expected synced msg count in prompt block:\n${promptBlock}`);
    assert.ok(promptBlock.includes('Hoàng Nam'), `Expected mentioned name precedence in:\n${promptBlock}`);
    assert.ok(promptBlock.includes('mình') && promptBlock.includes('cậu'), `Expected locked pronoun pair in:\n${promptBlock}`);
    assert.ok(/chữa lành|healing/i.test(promptBlock), `Expected vibe in:\n${promptBlock}`);
    assert.ok(/khuya|đêm|late/i.test(promptBlock), `Expected late-night time-of-day cue in:\n${promptBlock}`);
  });

  it('normalizeMemory migrates legacy v3.2 objects seamlessly with safe defaults', () => {
    const legacy = {
      mood: 'warm',
      affinity: 38,
      scene: 'Thư viện cũ',
      pinnedNote: 'Đừng quên trà hoa cúc',
      facts: [{ id: 'f1', category: 'name', text: 'Minh' }],
      usedReplyKeys: ['old_k1'],
    };
    const migrated = mem.normalizeMemory(legacy, MIFUYU);
    assert.equal(migrated.mood, 'warm');
    assert.equal(migrated.affinity, 38);
    assert.equal(migrated.scene, 'Thư viện cũ');
    assert.equal(migrated.pronounPref, 'auto');
    assert.equal(migrated.vibe, 'natural');
    assert.ok(Array.isArray(migrated.recentTopics));
    assert.ok(Array.isArray(migrated.moodHistory));
    assert.ok(Array.isArray(migrated.milestones));
    assert.ok(Array.isArray(migrated.recentUserNorms));
    assert.ok(Array.isArray(migrated.recentOpenings));
    assert.ok(Array.isArray(migrated.recentCoreIds));
    assert.ok(Array.isArray(migrated.recentHookIds));
    assert.ok(Array.isArray(migrated.recentBeatIds));
    assert.ok(Array.isArray(migrated.recentWeaveKeys));
    assert.deepEqual(migrated.usedReplyKeys, ['old_k1']);
  });

  it('tracks stageChanged milestone and moodHistory across turns', () => {
    const chat = makeChat(ELLEN);
    // Stranger/Acquaintance boundary is typically 25 or 30; place right below next threshold
    const startStage = mem.getRelationshipStage(24, 'vi');
    let bumped = false;
    chat.memory.affinity = 24;
    for (let i = 0; i < 12; i += 1) {
      const res = mem.updateChatMemory(chat, ELLEN, 'Cảm ơn cậu nhiều lắm, tớ thích trò chuyện với cậu, cậu tuyệt vời quá!', { role: 'user' });
      if (res.stageChanged) {
        bumped = true;
        assert.ok(res.prevStage && res.newStage);
        assert.notEqual(res.prevStage.key, res.newStage.key);
        break;
      }
    }
    assert.equal(bumped, true, `Expected affinity stage upgrade starting from ${startStage.key} (24)`);
    assert.ok(chat.memory.milestones.length >= 1, 'Expected milestone recorded on stageChanged');
    assert.ok(chat.memory.moodHistory.length >= 1, 'Expected moodHistory populated');
  });
});

describe('Tier 2 — Boundary, Disambiguation & Zero-DOM Guards', () => {
  it('"em nhớ anh quá đi" is miss-you, NOT memory recall', () => {
    assert.equal(nlp.isMissYou('em nhớ anh quá đi'), true);
    const r = mem.detectMemoryRecall('em nhớ anh quá đi');
    assert.equal(r.isRecall, false);
  });

  it('"hôm nay chẳng thích gì cả" is NOT memory recall', () => {
    const r = mem.detectMemoryRecall('hôm nay chẳng thích gì cả');
    assert.equal(r.isRecall, false);
  });

  it('"tặng gì cho bạn bây giờ nhỉ?" is suggestion question, NOT memory recall', () => {
    assert.equal(nlp.isSuggestionQuestion('tặng gì cho bạn bây giờ nhỉ?'), true);
    const r = mem.detectMemoryRecall('tặng gì cho bạn bây giờ nhỉ?');
    assert.equal(r.isRecall, false);
  });

  it('"mình không buồn đâu, chỉ hơi mệt thôi" is NOT teasing', () => {
    const chat = makeChat(ELLEN);
    const res = mem.updateChatMemory(chat, ELLEN, 'mình không buồn đâu, chỉ hơi mệt thôi', { role: 'user' });
    assert.notEqual(res.memory.mood, 'teasing', 'Negated sadness with fatigue must never become teasing');
  });

  it('food dislike does NOT trigger anger', () => {
    const chat = makeChat(ELLEN);
    assert.equal(nlp.isPreferenceDislike('em thích ăn bún bò Huế với uống matcha latte, ghét hành lá'), true);
    const res = mem.updateChatMemory(chat, ELLEN, 'em thích ăn bún bò Huế với uống matcha latte, ghét hành lá', { role: 'user' });
    assert.notEqual(res.memory.mood, 'angry', 'Food dislike must never trigger angry mood');
  });

  it('"vui phát khóc" resolves to happy with positive affinity, NOT sad/worried', () => {
    assert.equal(nlp.isJoyTears('Trời ơi mình vui phát khóc luôn á!'), true);
    const chat = makeChat(ELLEN);
    const res = mem.updateChatMemory(chat, ELLEN, 'Trời ơi mình vui phát khóc luôn á!', { role: 'user' });
    assert.equal(res.memory.mood, 'happy');
    assert.ok(res.affinityDelta >= 0, `Expected non-negative affinityDelta for joy tears, got ${res.affinityDelta}`);
  });

  it('"bị bơ đẹp" and "trời đẹp" do NOT trigger compliment/shy', () => {
    for (const s of ['Hôm nay mình bị bơ đẹp luôn buồn ghê', 'Hôm nay trời đẹp quá']) {
      const chat = makeChat(MIFUYU);
      const res = mem.updateChatMemory(chat, MIFUYU, s, { role: 'user' });
      assert.notEqual(res.memory.mood, 'shy', `"${s}" must NOT trigger shy mood`);
    }
  });

  it('"bạn bè hứa rồi bùng kèo" is third-party vent (no -3 conflict, not saved as promise)', () => {
    const tp = nlp.isThirdPartyContext('bạn bè hứa rồi bùng kèo làm mình bực quá');
    assert.equal(tp.isThirdParty, true);
    const chat = makeChat(ELLEN);
    const res = mem.updateChatMemory(chat, ELLEN, 'bạn bè hứa rồi bùng kèo làm mình bực quá', { role: 'user' });
    assert.ok(res.affinityDelta > -3, `Third-party broken promise must NOT incur -3 conflict penalty (got ${res.affinityDelta})`);
    assert.equal(chat.memory.facts.filter((f) => f.category === 'promise').length, 0);
  });

  it('"crush một bạn cùng lớp" is detected as third-party crush', () => {
    const tp = nlp.isThirdPartyContext('mình đang crush một bạn cùng lớp');
    assert.equal(tp.isThirdParty, true);
    assert.equal(tp.subject, 'crush');
  });

  it('gibberish, pause, slash commands, and OOC yield affinityDelta === 0', () => {
    for (const s of ['asdfghjkl 123456 !!! ???', '...', '/help', '(OOC: test)']) {
      const chat = makeChat(ELLEN);
      const res = mem.updateChatMemory(chat, ELLEN, s, { role: 'user' });
      assert.equal(res.affinityDelta, 0, `Expected affinityDelta 0 for "${s}", got ${res.affinityDelta}`);
    }
  });

  it('English words & proper names are NOT corrupted by teencode expansion', () => {
    const words = [
      'ok', 'think', 'back', 'ask', 'milk', 'cake', 'Hong Kong', 'Dr. Smith',
      'deadline', 'overthinking', 'matcha', 'latte', 'guitar', 'the UK', 'a bit', "don't", 't-shirt',
    ];
    for (const w of words) {
      const out = nlp.normalizeVietnamese(w);
      assert.equal(
        out.expanded.toLowerCase(),
        w.toLowerCase(),
        `English/proper word "${w}" was corrupted to "${out.expanded}"`,
      );
    }
  });

  it('vietnameseNlp.js and memoryEngine.js contain ZERO DOM references', () => {
    for (const rel of ['client/js/core/vietnameseNlp.js', 'client/js/core/memoryEngine.js']) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      assert.equal(
        /\b(?:window|document|localStorage)\b/.test(src),
        false,
        `Found forbidden DOM reference in ${rel}`,
      );
    }
  });
});
