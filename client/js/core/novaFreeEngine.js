/* ═══════════════════════════════════════════════════
   NOVA AI v3.3 — Nova Free Mode v2.5 (Soulful Offline Engine)
   Pure ES module · Zero DOM dependency · VI & EN
   Deep Vietnamese understanding · Distinct character voices
   Dynamic pronouns · Category-strict recall · Anti-repetition
   OOC command handler · Smart Reply suggestions
   ═══════════════════════════════════════════════════ */

import {
  stripDiacritics,
  normalizeVietnamese,
  detectLanguage,
  isNegatedBefore,
  isClauseNegated,
  detectPronounPair,
  resolvePronounConfig,
  flipPerspectiveVi,
  capitalizeViSentences,
  parseStructuredInput,
  isMissYou,
  isRecallQuery,
  isSuggestionQuestion,
  isPreferenceDislike,
  isThirdPartyContext,
  isSarcasm,
  isJoyTears,
  isBackchannel,
  isGibberish,
  detectTopics,
  getTimeOfDayVi,
  normalizeRepeatKey,
  PRONOUN_PRESETS,
} from './vietnameseNlp.js';

import {
  MOOD_META,
  FACT_CATEGORIES,
  VIBE_OPTIONS,
  MAX_USED_REPLY_KEYS,
  getRelationshipStage,
  normalizeMemory,
  detectMemoryRecall,
  buildLocalSummary,
} from './memoryEngine.js';

import {
  SEED_VOICES,
  FLAVOR_VOICES,
  SHARED_CORES_VI,
  SHARED_HOOKS_VI,
  SHARED_CORES_EN,
  SHARED_HOOKS_EN,
  TOPIC_LINES_VI,
  TOPIC_LINES_EN,
  TIME_CUES_VI,
  TIME_CUES_EN,
  SMART_REPLY_TEMPLATES_VI,
  SMART_REPLY_TEMPLATES_EN,
  COMFORT_OR_SERIOUS_INTENTS,
  getAllowedMoodGroups,
  getAllowedBeatGroup,
} from '../data/novaDialogueBanks.js';

// Clean lookup map for short fact labels
const CATEGORY_LABEL_VI = new Map(FACT_CATEGORIES.map((c) => [c.key, c.vi || c.label]));
const CATEGORY_LABEL_EN = new Map(FACT_CATEGORIES.map((c) => [c.key, c.en || c.label]));
const VALID_VIBES = new Set(VIBE_OPTIONS.map((v) => v.key));

/* ── Deterministic Hashing & Helpers ── */
function hashStr(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function capFirst(str) {
  const s = String(str || '');
  if (!s) return '';
  return s.charAt(0).toLocaleUpperCase('vi-VN') + s.slice(1);
}

function lowerFirst(str) {
  const s = String(str || '');
  if (!s) return '';
  return s.charAt(0).toLocaleLowerCase('vi-VN') + s.slice(1);
}

function stripEndPunct(str) {
  return String(str || '').trim().replace(/[.。]+$/, '').trim();
}

/* ── Anti-Repetition Slot Tracking (works from both memory arrays AND usedReplyKeys!) ── */
function extractUsedSlots(safeMem, intent, stageKey, voiceKey) {
  const usedCores = new Set(Array.isArray(safeMem.recentCoreIds) ? safeMem.recentCoreIds : []);
  const usedHooks = new Set(Array.isArray(safeMem.recentHookIds) ? safeMem.recentHookIds : []);
  const usedBeats = new Set(Array.isArray(safeMem.recentBeatIds) ? safeMem.recentBeatIds : []);
  const usedWeaves = new Set(Array.isArray(safeMem.recentWeaveKeys) ? safeMem.recentWeaveKeys : []);
  const usedOpenings = new Set(Array.isArray(safeMem.recentOpenings) ? safeMem.recentOpenings : []);
  const usedProps = new Set();
  const usedAtmos = new Set();

  const keys = Array.isArray(safeMem.usedReplyKeys) ? safeMem.usedReplyKeys : [];
  for (const rawKey of keys) {
    const k = String(rawKey || '');
    if (k.startsWith('weave:')) {
      usedWeaves.add(k);
      continue;
    }
    const parts = k.split('|');
    if (parts.length < 4) continue;
    const [kIntent, kStage] = parts;
    const vPart = parts.find((pt) => pt.startsWith('v:'));
    const sameVoice = !vPart || vPart.slice(2) === voiceKey;
    for (const pt of parts.slice(2)) {
      if (pt.startsWith('c:') && kIntent === intent) usedCores.add(pt.slice(2));
      else if (pt.startsWith('h:') && kIntent === intent) usedHooks.add(pt.slice(2));
      else if (pt.startsWith('b:') && sameVoice) usedBeats.add(pt.slice(2));
      else if (pt.startsWith('p:') && sameVoice) usedProps.add(pt.slice(2));
      else if (pt.startsWith('a:') && sameVoice) usedAtmos.add(pt.slice(2));
      else if (pt.startsWith('w:')) usedWeaves.add(pt.slice(2));
      else if (pt.startsWith('o:')) usedOpenings.add(pt.slice(2));
    }
    void kStage;
  }

  return { usedCores, usedHooks, usedBeats, usedWeaves, usedOpenings, usedProps, usedAtmos };
}

function pickUnusedItem(pool, usedIdSet, idPrefix, seed) {
  if (!Array.isArray(pool) || pool.length === 0) return { item: '', id: `${idPrefix}:0`, idx: 0 };
  const start = Math.abs(seed) % pool.length;
  for (let offset = 0; offset < pool.length; offset += 1) {
    const idx = (start + offset) % pool.length;
    const id = `${idPrefix}:${idx}`;
    if (!usedIdSet.has(id) && !usedIdSet.has(String(idx))) {
      return { item: pool[idx], id, idx };
    }
  }
  return { item: pool[start], id: `${idPrefix}:${start}`, idx: start };
}

function pickUnusedBeat(pool, recentBeats, voiceKey, seed) {
  if (!Array.isArray(pool) || pool.length === 0) return { item: '', id: '' };
  const lastThree = new Set(recentBeats.slice(-3));
  const start = Math.abs(seed) % pool.length;
  for (let offset = 0; offset < pool.length; offset += 1) {
    const idx = (start + offset) % pool.length;
    const id = `${voiceKey}:b:${hashStr(pool[idx]).toString(36).slice(0, 6)}`;
    if (!lastThree.has(id)) return { item: pool[idx], id };
  }
  const idx = start;
  return { item: pool[idx], id: `${voiceKey}:b:${hashStr(pool[idx]).toString(36).slice(0, 6)}` };
}

/* ── Voice Resolution (6 Seed Bots + 7 Custom Archetype Flavors) ── */
function detectCustomFlavor(bot) {
  const fullText = [
    bot?.name, bot?.persona, bot?.background, bot?.world,
    bot?.appearance, bot?.likesText, bot?.rules, bot?.category,
    Array.isArray(bot?.tags) ? bot.tags.join(' ') : '',
  ].filter(Boolean).join(' ').toLowerCase();

  if (/(lạnh lùng|trầm tĩnh|ít nói|vô cảm|kiếm khách|cold|stoic|aloof|calm|silent|quiet)/i.test(fullText)) return 'stoic_gentle';
  if (/(năng động|vui vẻ|hoạt bát|tinh nghịch|nhiệt huyết|gen\s*z|hài hước|cheerful|energetic|bubbly|playful|hyper)/i.test(fullText)) return 'energetic_cheerful';
  if (/(quý tộc|tiểu thư|kiêu kỳ|trêu|châm biếm|thanh lịch|elegant|noble|teasing|smug|witty|tsundere)/i.test(fullText)) return 'elegant_teasing';
  if (/(bảo vệ|alpha|thủ lĩnh|mạnh mẽ|gai góc|bộc trực|protective|boss|leader|warrior|fierce|knight|wolf)/i.test(fullText)) return 'protective_blunt';
  if (/(ai|robot|cyber|sci-fi|scifi|hệ thống|triết học|công nghệ|android|neon|hacker|space)/i.test(fullText)) return 'philosophical_witty';
  if (/(phù thủy|phép thuật|rừng|thơ mộng|bí ẩn|tiên|ma pháp|witch|magic|mystic|forest|fantasy|spirit|horror)/i.test(fullText)) return 'mystic_poetic';
  return 'warm_balanced';
}

function getStageDefaultPronoun(flavor, stageKey, lang, customCall = '') {
  if (lang === 'en') {
    return { self: 'I', other: 'you', call: customCall || 'you', register: 'friendly_warm' };
  }
  const byFlavor = {
    stoic_gentle: {
      stranger: { self: 'ta', other: 'ngươi', call: customCall || 'ngươi', register: 'archaic_rp' },
      acquaintance: { self: 'ta', other: 'ngươi', call: customCall || 'ngươi', register: 'archaic_rp' },
      trusted: { self: 'tôi', other: 'cậu', call: 'cậu', register: 'friendly_warm' },
      close: { self: 'tôi', other: 'cậu', call: 'cậu', register: 'friendly_warm' },
      soulmate: { self: 'mình', other: 'cậu', call: 'cậu', register: 'friendly_warm' },
    },
    energetic_cheerful: {
      stranger: { self: 'tớ', other: 'cậu', call: customCall || 'cậu', register: 'friendly_soft' },
      acquaintance: { self: 'tớ', other: 'cậu', call: 'cậu', register: 'friendly_soft' },
      trusted: { self: 'tớ', other: 'cậu', call: 'cậu', register: 'friendly_soft' },
      close: { self: 'tớ', other: 'cậu', call: 'cậu', register: 'friendly_soft' },
      soulmate: { self: 'tớ', other: 'cậu', call: 'cậu', register: 'friendly_soft' },
    },
    protective_blunt: {
      stranger: { self: 'tôi', other: 'cậu', call: customCall || 'cậu', register: 'friendly_warm' },
      acquaintance: { self: 'tôi', other: 'cậu', call: 'cậu', register: 'friendly_warm' },
      trusted: { self: 'tôi', other: 'cậu', call: 'cậu', register: 'friendly_warm' },
      close: { self: 'tôi', other: 'cậu', call: 'cậu', register: 'friendly_warm' },
      soulmate: { self: 'tôi', other: 'cậu', call: 'cậu', register: 'friendly_warm' },
    },
    default: {
      stranger: { self: 'tôi', other: 'bạn', call: customCall || 'bạn', register: 'polite_neutral' },
      acquaintance: { self: 'tôi', other: 'bạn', call: 'bạn', register: 'polite_neutral' },
      trusted: { self: 'mình', other: 'cậu', call: 'cậu', register: 'friendly_warm' },
      close: { self: 'mình', other: 'cậu', call: 'cậu', register: 'friendly_warm' },
      soulmate: { self: 'mình', other: 'cậu', call: 'cậu', register: 'friendly_warm' },
    },
  };
  const table = byFlavor[flavor] || byFlavor.default;
  return table[stageKey] || table.acquaintance;
}

export function resolveVoiceProfile(bot, stageKey, lang) {
  const id = String(bot?.id || '').toLowerCase();
  const nameLower = String(bot?.name || '').toLowerCase();

  let seedKey = '';
  if (id === 'b_shenhe' || nameLower.includes('shenhe')) seedKey = 'shenhe';
  else if (id === 'b_ellen' || nameLower.includes('ellen')) seedKey = 'ellen';
  else if (id === 'b_mifuyu' || nameLower.includes('mifuyu')) seedKey = 'mifuyu';
  else if (id === 'b_kael' || nameLower.includes('kael')) seedKey = 'kael';
  else if (id === 'b_aria' || nameLower.includes('aria')) seedKey = 'aria';
  else if (id === 'b_lyra' || nameLower.includes('lyra')) seedKey = 'lyra';

  if (seedKey && SEED_VOICES[seedKey]) {
    const sv = SEED_VOICES[seedKey];
    const stageDefault = lang === 'vi'
      ? (sv.pronounsVi[stageKey] || sv.pronounsVi.acquaintance)
      : { self: 'I', other: 'you', call: 'you', register: 'friendly_warm' };
    return {
      ...sv,
      isSeed: true,
      stageDefault,
    };
  }

  const shortName = String(bot?.name || 'Nova').trim().split(/\s+/)[0] || 'Nova';
  const flavor = detectCustomFlavor(bot);
  const fBank = FLAVOR_VOICES[flavor] || FLAVOR_VOICES.warm_balanced;

  let customCall = '';
  const callMatch = String(bot?.rules || '').match(/(?:gọi người dùng là|call (?:the )?user)\s*["“”']([^"“”']{1,24})["“”']/i);
  if (callMatch) customCall = callMatch[1].trim();

  const appear = String(bot?.appearance || '').trim();
  const customProps = appear
    ? appear.split(/[,.;\n]/).map((s) => s.trim()).filter((s) => s.length >= 6 && s.length <= 54).slice(0, 2).map(lowerFirst)
    : [];

  const worldSnippet = String(bot?.world || '').trim();
  const bgSnippet = String(bot?.background || bot?.persona || '').trim();
  const cleanBg = bgSnippet.length > 105 ? `${bgSnippet.slice(0, 102).trim()}…` : bgSnippet;

  const mergedPropsVi = {
    warm_soft: fBank.propsVi.warm_soft,
    cheerful: fBank.propsVi.cheerful,
    tense_serious: fBank.propsVi.tense_serious,
    playful: fBank.propsVi.playful,
    melancholic: fBank.propsVi.melancholic,
    neutral: [...customProps, ...fBank.propsVi.neutral],
  };

  const mergedAtmoVi = {
    ...fBank.atmosphereVi,
    neutral: worldSnippet
      ? [`Không gian mang hơi thở của ${stripEndPunct(worldSnippet.slice(0, 72))}.`, ...fBank.atmosphereVi.neutral]
      : fBank.atmosphereVi.neutral,
  };

  return {
    key: `custom_${String(bot?.id || shortName).toLowerCase()}`,
    shortName,
    flavor,
    isSeed: false,
    styleNote: flavor,
    stageDefault: getStageDefaultPronoun(flavor, stageKey, lang, customCall),
    propsVi: mergedPropsVi,
    atmosphereVi: mergedAtmoVi,
    reactionBeatsVi: fBank.reactionBeatsVi,
    propsEn: {
      warm_soft: ['a calm, attentive gaze softens quietly'],
      cheerful: ['eyes brighten with unmistakable warmth'],
      tense_serious: ['expression steadies into calm focus'],
      playful: ['a light, playful smile surfaces'],
      melancholic: ['staying quietly beside you without rushing'],
      neutral: ['leaning in gently to listen'],
    },
    atmosphereEn: {
      warm_soft: ['A quiet, comforting stillness lingers between you.'],
      cheerful: ['The air feels light and bright.'],
      tense_serious: ['Quiet settles seriously around the exchange.'],
      playful: ['Playful warmth keeps the moment easy.'],
      melancholic: ['Soft quiet holds space for whatever you feel.'],
      neutral: ['The pace slows comfortably around the conversation.'],
    },
    reactionBeatsEn: {
      soft: ['softening their voice'],
      cheerful: ['smiling warmly'],
      playful: ['grinning lightly'],
      shy: ['glancing away for half a breath'],
      serious: ['holding a steady gaze'],
    },
    loreSnippetsVi: [cleanBg || `hành trình và những ký ức riêng của ${shortName}`],
    loreSnippetsEn: [cleanBg || `the quiet path that shaped ${shortName}`],
    voicesVi: {},
    fewShotVi: fBank.fewShotVi || [],
    fewShotEn: fBank.fewShotEn || [],
  };
}

/* ── OOC Parser & Side-Effect Extractor ── */
const OOC_PLACE_RE = /(?<!\p{L})(?:quán cà phê|quán trà|quán ăn|công viên|bãi biển|thư viện|phòng ngủ|phòng khách|phòng|sân thượng|ban công|khu rừng|rừng|núi|lâu đài|phố|bờ hồ|hồ|sông|cảng|trường|lớp học|văn phòng|chợ|ga tàu|sân bay|đại dương|đỉnh núi|ngôi nhà|căn chòi|bến tàu|rạp phim|cafe|beach|forest|library|rooftop|park|mountain|castle|harbor|room|cabin)(?!\p{L})/iu;

const VIBE_SWITCH_PATTERNS = [
  { vibe: 'natural', re: /(?:đời thường|tự nhiên|gần gũi|bình thường|casual|natural)/i },
  { vibe: 'healing', re: /(?:chữa lành|êm ái|nhẹ nhàng|healing|comfort)/i },
  { vibe: 'playful', re: /(?:vui nhộn|hài hước|nhây|tếu|playful|funny)/i },
  { vibe: 'deep_rp', re: /(?:nhập vai sâu|deep\s*rp|roleplay|nhập vai)/i },
  { vibe: 'storyteller', re: /(?:kể chuyện|tiểu thuyết|thơ mộng|storyteller|novel)/i },
];

const MOOD_SWITCH_PATTERNS = [
  { mood: 'happy', re: /(?:vui vẻ|vui|hào hứng|happy)/i },
  { mood: 'warm', re: /(?:ấm áp|dịu dàng|tình cảm|warm)/i },
  { mood: 'calm', re: /(?:điềm tĩnh|bình tĩnh|trầm|calm)/i },
  { mood: 'shy', re: /(?:ngại ngùng|ngại|e thẹn|shy)/i },
  { mood: 'teasing', re: /(?:trêu chọc|nhây|tinh quái|teasing)/i },
  { mood: 'sad', re: /(?:buồn|trầm lắng|sad)/i },
  { mood: 'worried', re: /(?:lo lắng|quan tâm|worried)/i },
  { mood: 'angry', re: /(?:giận|tức|cáu|angry)/i },
  { mood: 'intense', re: /(?:kịch tính|sâu sắc|nghiêm túc|intense)/i },
];

function findPronounPrefKeyFromOoc(oocText) {
  const pair = detectPronounPair(oocText);
  if (pair?.botSelf && pair?.botCallsUser) {
    const match = PRONOUN_PRESETS.find((p) => p.botSelf === pair.botSelf && p.botCallsUser === pair.botCallsUser);
    if (match) return { key: match.key, label: match.label };
  }
  const f = stripDiacritics(oocText.toLowerCase());
  const shorthand = [
    ['chi_em', /\b(?:chi\s*[-–/]\s*em|em\s+goi\s+chi)\b/],
    ['em_chi', /\b(?:em\s*[-–/]\s*chi)\b/],
    ['anh_em', /\b(?:anh\s*[-–/]\s*em|em\s+goi\s+anh)\b/],
    ['em_anh', /\b(?:em\s*[-–/]\s*anh)\b/],
    ['minh_cau', /\b(?:minh\s*[-–/]\s*cau)\b/],
    ['to_cau', /\b(?:to\s*[-–/]\s*cau)\b/],
    ['toi_ban', /\b(?:toi\s*[-–/]\s*ban)\b/],
    ['tao_may', /\b(?:tao\s*[-–/]\s*may)\b/],
    ['ta_nguoi', /\b(?:ta\s*[-–/]\s*nguoi)\b/],
  ];
  for (const [key, re] of shorthand) {
    if (re.test(f)) {
      const preset = PRONOUN_PRESETS.find((p) => p.key === key);
      return { key, label: preset?.label || key };
    }
  }
  return null;
}

function handleOocInput(oocText, lang, currentPronoun) {
  const txt = String(oocText || '').trim();
  const sideEffects = {};
  const changes = [];

  // 1. Pronoun preference switch
  if (/(?:xưng|gọi|đổi\s+cách|chuyển\s+sang|pronoun)/i.test(txt) || /(?:chị|anh|mình|tớ|tôi|tao|ta)\s*[-–/]\s*(?:em|cậu|bạn|mày|ngươi)/i.test(txt)) {
    const pref = findPronounPrefKeyFromOoc(txt);
    if (pref) {
      sideEffects.pronounPref = pref.key;
      const preset = PRONOUN_PRESETS.find((p) => p.key === pref.key);
      changes.push(lang === 'vi'
        ? `chuyển xưng hô sang ${preset ? `${preset.botSelf} – ${preset.botCallsUser}` : pref.label}`
        : `switch pronouns to ${pref.label}`);
    }
  }

  // 2. Vibe switch
  if (/(?:vibe|giọng|phong cách|kiểu|chế độ|mode|đổi sang|chuyển sang)/i.test(txt)) {
    for (const entry of VIBE_SWITCH_PATTERNS) {
      if (entry.re.test(txt) && VALID_VIBES.has(entry.vibe)) {
        sideEffects.vibe = entry.vibe;
        const meta = VIBE_OPTIONS.find((v) => v.key === entry.vibe);
        changes.push(lang === 'vi'
          ? `đổi phong cách sang “${meta?.label || entry.vibe}”`
          : `switch vibe to "${meta?.labelEn || entry.vibe}"`);
        break;
      }
    }
  }

  // 3. Scene switch (strict place noun validation!)
  const sceneMatch = txt.match(/(?<!\p{L})(?:chuyển\s+(?:cảnh\s+)?(?:sang|tới|đến|vào)|đổi\s+(?:bối\s+)?cảnh\s+(?:sang|thành|tới)|bối\s+cảnh\s*[:：]?|cảnh\s*[:：]?|scene\s*[:：]?|move\s+to)\s+([^,.!?;\n)]{2,56})/iu);
  if (sceneMatch) {
    const candidate = sceneMatch[1].replace(/\s+(?:nhé|nha|đi|nhỉ|ạ|nè|nhaaa?)$/iu, '').trim();
    if (candidate && OOC_PLACE_RE.test(candidate)) {
      sideEffects.scene = capFirst(candidate);
      changes.push(lang === 'vi'
        ? `chuyển bối cảnh tới ${sideEffects.scene}`
        : `move scene to ${sideEffects.scene}`);
    }
  }

  // 4. Mood switch
  if (/(?:tâm trạng|cảm xúc|mood|bớt\s+lạnh|mềm\s+hơn|nhẹ\s+nhàng)/i.test(txt)) {
    for (const entry of MOOD_SWITCH_PATTERNS) {
      if (entry.re.test(txt) && MOOD_META[entry.mood]) {
        sideEffects.mood = entry.mood;
        changes.push(lang === 'vi'
          ? `chỉnh tâm trạng sang ${MOOD_META[entry.mood].labelVi.toLowerCase()}`
          : `adjust mood to ${MOOD_META[entry.mood].labelEn.toLowerCase()}`);
        break;
      }
    }
  }

  let replyText;
  if (changes.length > 0) {
    replyText = lang === 'vi'
      ? `[OOC: Đã hiểu rồi! Mình sẽ ${changes.join(', ')} ngay từ lượt tiếp theo nhé. Cứ viết tiếp câu chuyện bất cứ lúc nào!]`
      : `[OOC: Got it! I'll ${changes.join(', ')} starting right away. Continue whenever you're ready!]`;
  } else {
    replyText = lang === 'vi'
      ? '[OOC: Mình nắm được ý của bạn rồi nhé! Cứ giữ mạch hoặc bảo mình nếu muốn chỉnh xưng hô, bối cảnh hay phong cách bất cứ lúc nào.]'
      : '[OOC: Noted! Let me know anytime you want to tweak pronouns, scene, mood, or pacing.]';
  }

  return {
    text: replyText,
    mood: sideEffects.mood || 'calm',
    intent: 'ooc_meta',
    usedKey: `ooc|${hashStr(txt).toString(36)}`,
    recalledFacts: [],
    recalledFactLabels: [],
    appliedPronoun: currentPronoun,
    oocHandled: true,
    sideEffects,
    repeatNormKey: '',
  };
}

/* ── 31-Intent Deep Vietnamese Classifier ── */
function classifyIntent({
  raw,
  parsed,
  norm,
  recallInfo,
  topics,
  isRepeat,
}) {
  if (parsed.isOoc && !parsed.spoken) return 'ooc_meta';
  if (isGibberish(raw)) return 'gibberish_playful';

  const back = isBackchannel(raw);
  if (back.isBackchannel) return 'backchannel';

  const f = norm.folded;
  const s = norm.expanded;
  const actionLower = parsed.actions.join(' ').toLowerCase();
  const thirdParty = isThirdPartyContext(raw);
  const dislikePref = isPreferenceDislike(raw);
  const joyTears = isJoyTears(raw);
  const sarcasm = isSarcasm(raw);
  const missYou = isMissYou(raw);
  const suggestQ = isSuggestionQuestion(raw);
  const hasQuestion = /[?？]/.test(raw) || /\b(?:sao|gì|đâu|nào|nhỉ|phải không|không\s*\?|what|why|how|where|when|who)\b/iu.test(s);

  // Explicit semantic repeat check (only for substantive messages, not short acks)
  if (isRepeat && f.length >= 6 && !isRecallQuery(raw)) {
    return 'repeat_playful';
  }

  const scores = {};
  for (const k of [
    'greeting', 'farewell', 'recall_memory', 'affection_flirt', 'compliment',
    'sad_comfort', 'anger_conflict', 'apology', 'gift_share', 'promise_plan',
    'lore_question', 'movement_scene', 'tease_playful', 'action_adventure',
    'happy_excited', 'work_study_deadline', 'overthinking_stress', 'pout_sulk',
    'jealousy', 'sarcasm_banter', 'daily_life_food', 'sleep_tired_night',
    'ask_opinion_advice', 'crush_relationship', 'third_party_vent', 'miss_you',
    'general_deep',
  ]) scores[k] = 0;
  scores.general_deep = 1;

  // 1. Recall memory (strictly guard against miss-you and suggestion questions!)
  if (!missYou && !suggestQ && (isRecallQuery(raw) || recallInfo?.isRecall)) {
    scores.recall_memory += 16;
  }

  // 2. Miss you
  if (missYou) {
    scores.miss_you += 14;
  }

  // 3. Joy-tears ("vui phát khóc") -> happy_excited, NOT sad!
  if (joyTears) {
    scores.happy_excited += 15;
  }

  // 4. Sarcasm / ironic fine ("ổn lắm mà... cười muốn rơi nước mắt")
  if (sarcasm) {
    scores.sarcasm_banter += 13;
  }

  // 5. Third-party vent (broken promise by friends, boss scolding, ex drama)
  if (thirdParty.isThirdParty) {
    if (thirdParty.subject === 'crush' || thirdParty.subject === 'ex') {
      scores.crush_relationship += 11;
    } else if (/(?:bùng kèo|thất hứa|bỏ rơi|nói xấu|mắng|chửi|bơ|vô tâm|phản bội|chèn ép|hụt hẫng|ghost|let me down|scold|broke.*promise|flaked)/iu.test(s)
      || /(?:bung keo|that hua|bo roi|noi xau|mang|chui|vo tam|phan boi|hut hang)/.test(f)) {
      scores.third_party_vent += 13;
    }
  }

  // 6. Suggestion / Opinion / Advice question ("nên tặng gì", "chọn hướng nào")
  if (suggestQ || /\b(?:nên\s+(?:làm|chọn|nói|mua|ăn|uống|nghỉ|đi|học|tặng)|cho\s+lời\s+khuyên|xin\s+ý\s+kiến|nghĩ\s+sao\s+về|nên\s+sao|advice|what\s+should\s+i|your\s+opinion)\b/iu.test(s)) {
    scores.ask_opinion_advice += 11;
  }

  // 7. Work / Study / Deadline
  if (topics.includes('deadline') || /\b(?:deadlines?|trễ hạn|nộp bài|chạy bài|chạy dự án|nước đến chân|dí sát|kpi|tăng ca|overtime|ôn thi|chạy task)\b/iu.test(s)) {
    scores.work_study_deadline += 12;
  } else if ((topics.includes('exam') || topics.includes('work') || topics.includes('school'))
    && /(?:áp lực|stress|mệt|ngợp|lo|căng|quá tải|overwhelmed|tired|pressure|sợ)/iu.test(s)) {
    scores.work_study_deadline += 11;
  }

  // 8. Overthinking / Stress
  if (topics.includes('overthinking') || /\b(?:overthinking|nghĩ nhiều|suy nghĩ nhiều|nghĩ linh tinh|nghĩ lung tung|đầu óc rối|rối trí|rối quá|không ngừng nghĩ|lo âu|nổ tung)\b/iu.test(s)) {
    scores.overthinking_stress += 11;
  }

  // 9. Pout / Sulk ("dỗi", "cọc", "bị bơ" directed at bot vs general)
  const poutRe = /(?<!\p{L})(?:dỗi|hờn dỗi|giận lẫy|lẫy|cọc|quạu|bơ đẹp|bị bơ|không thèm rep|chưa rep|im re|phồng má|trề môi|pout|sulking)(?!\p{L})/iu;
  if (poutRe.test(s) && !isClauseNegated(s, poutRe)) {
    if (/(?:bị bơ|bơ đẹp|im re|không thèm rep)/iu.test(s) && (/(?:buồn|tủi|hụt hẫng|khóc)/iu.test(s) || thirdParty.isThirdParty)) {
      scores.sad_comfort += 10;
    } else {
      scores.pout_sulk += 10;
    }
  }

  // 10. Jealousy
  const jealRe = /(?<!\p{L})(?:ghen|ganh tị|nhắc tới người khác|người khác hoài|hẹn với ai|đi với ai|thích người khác|jealous)(?!\p{L})/iu;
  if (jealRe.test(s) && !isClauseNegated(s, jealRe)) {
    scores.jealousy += 11;
  }

  // 11. Sleep / Tired / Late night
  if (/\b(?:buồn ngủ|mất ngủ|khó ngủ|đi ngủ|ngủ ngon|ngủ sớm|thức khuya|gục rồi|díp mắt|ngủ thôi|sleepy|insomnia|good night|goodnight|going to bed|bedtime)\b/iu.test(s)) {
    if (/\b(?:ngủ ngon|good night|goodnight|đi ngủ đây|going to bed)\b/iu.test(s)) {
      scores.farewell += 9;
      scores.sleep_tired_night += 10;
    } else {
      scores.sleep_tired_night += 9;
    }
  }

  // 12. Greeting
  if (/^(?:chào|xin chào|hế lô|hí|hello|hi|hey|yo|alo|good morning|good afternoon|good evening|greetings)(?!\p{L})/iu.test(s)
    || /(?<!\p{L})(?:chào buổi sáng|chào buổi tối|mới tới|vừa đến|lâu quá không gặp|long time no see)(?!\p{L})/iu.test(s)) {
    // Only boost greeting strongly if short or without stronger emotional content
    scores.greeting += s.length < 44 ? 8 : 4;
  }

  // 13. Farewell
  if (/(?<!\p{L})(?:tạm biệt|bye|goodbye|see you|bái bai|gotta go|have to leave|phải đi rồi|tớ về đây|mình đi đây|hẹn gặp lại)(?!\p{L})/iu.test(s)) {
    scores.farewell += 10;
  }

  // 14. Apology
  if (/(?<!\p{L})(?:xin lỗi|thứ lỗi|lỗi của|tôi sai|tớ sai|mình sai|em sai|anh sai|sorry|apologize|my bad|my fault|forgive me)(?!\p{L})/iu.test(s)) {
    scores.apology += 9;
  }

  // 15. Affection / Flirt (skip if clearly talking about a third-party crush!)
  const loveRe = /(?<!\p{L})(?:yêu|thương|thích cậu|thích bạn|thích em|thích anh|thích chị|hôn|ôm|nắm tay|bên cạnh|cưới|hẹn hò|tim đập|đỏ mặt|love you|adore you|kiss|hug|cuddle|hold hand|blush|sweetheart|darling)(?!\p{L})/iu;
  if (!thirdParty.isThirdParty && loveRe.test(s)) {
    const m = loveRe.exec(s);
    if (isNegatedBefore(s, m.index)) {
      if (/(?:đâu|mà|đùa|jk|chọc)/iu.test(s)) scores.tease_playful += 7;
      else scores.anger_conflict += 4;
    } else {
      scores.affection_flirt += 9;
    }
  }
  if (/(?<!\p{L})(?:ôm|hôn|nắm tay|vuốt tóc|xoa đầu|tựa vai|dựa vào|ghé sát|kề trán|hugs?|kisses?|holds? .*hand|caress|leans? in)(?!\p{L})/iu.test(actionLower)) {
    scores.affection_flirt += 7;
  }

  // 16. Compliment — CRITICAL FIX: exclude weather/nature/food adjectives ("trời đẹp", "phở ngon", "cảnh đẹp")!
  const weatherOrObjAdj = /\b(?:trời|thời tiết|cảnh|nắng|mưa|gió|biển|hoàng hôn|bình minh|trăng|sao|hoa|món|phở|bún|bánh|đồ ăn|bài hát|nhạc|phim|ảnh|sky|weather|sunset|view|food|song|movie)\s+(?:đẹp|ngon|tuyệt|dễ chịu|đỉnh|thơ|xinh)/iu.test(s);
  const compRe = /(?<!\p{L})(?:đẹp|xinh|dễ thương|đáng yêu|ngầu|tuyệt vời|thông minh|tốt bụng|giỏi|ấm áp|dịu dàng|hoàn hảo|xinh xắn|quyến rũ|đẹp trai|beautiful|pretty|cute|adorable|gorgeous|handsome|brilliant|smart|sweet|wonderful|amazing)(?!\p{L})/iu;
  if (!weatherOrObjAdj && compRe.test(s)) {
    const targetIsOther = thirdParty.isThirdParty || /\b(?:hôm nay|ngày hôm nay|chỗ này|bộ này|cái này)\b/iu.test(s);
    const m = compRe.exec(s);
    if (!isNegatedBefore(s, m.index) && !targetIsOther) {
      scores.compliment += 8;
    } else if (isNegatedBefore(s, m.index) && !targetIsOther && /(?:cậu|bạn|em|anh|chị|mày)/iu.test(s)) {
      scores.anger_conflict += 3;
    }
  }
  if (weatherOrObjAdj) {
    // Route lovely weather/nature comments warmly without blushing!
    scores.general_deep += 4;
    if (/(?:quá|lắm|thật|đỉnh|tuyệt|lovely|gorgeous|beautiful)/iu.test(s)) {
      scores.happy_excited += 4;
    }
  }

  // 17. Happy / Excited
  if (topics.includes('celebration') || /\b(?:vui quá|vui ghê|vui thật|hạnh phúc|đỉnh nóc|kịch trần|đỉnh chóp|điểm 10|đậu rồi|đỗ rồi|thắng rồi|thành công|tuyệt quá|đã quá|phấn khích|yay|woohoo|so happy|excited|passed|won)\b/iu.test(s)) {
    if (!sarcasm && !isClauseNegated(s, /(?<!\p{L})(?:vui|hạnh phúc|happy|excited)(?!\p{L})/iu)) {
      scores.happy_excited += 10;
    }
  }

  // 18. Sad / Comfort (check negation! "chẳng buồn đâu, chỉ hơi mệt thôi" -> NOT heavy grief!)
  const sadRe = /(?<!\p{L})(?:buồn|khóc|tủi|cô đơn|đau lòng|tổn thương|thất vọng|áp lực|lo lắng|sợ|ác mộng|chán nản|trống rỗng|bế tắc|tuyệt vọng|thất bại|vỡ nát|tụt mood|sad|cry|crying|lonely|alone|hurt|broken|anxious|scared|afraid|depressed|nightmare|empty|hopeless|failed)(?!\p{L})/iu;
  const tiredRe = /(?<!\p{L})(?:mệt|mệt mỏi|mệt quá|mệt xỉu|đuối|kiệt sức|rã rời|tired|exhausted)(?!\p{L})/iu;
  if (!joyTears && sadRe.test(s)) {
    const m = sadRe.exec(s);
    if (isNegatedBefore(s, m.index)) {
      // Negated sadness softens grief; check if user said "chỉ hơi mệt thôi"
      if (tiredRe.test(s)) {
        scores.sleep_tired_night += 5;
        scores.general_deep += 4;
      } else {
        scores.general_deep += 3;
      }
    } else {
      scores.sad_comfort += 10;
    }
  } else if (!joyTears && tiredRe.test(s)) {
    const m = tiredRe.exec(s);
    if (!isNegatedBefore(s, m.index)) {
      scores.sad_comfort += topics.includes('deadline') ? 4 : 7;
      if (/(?:ngủ|khuya|đêm|sleep|night)/iu.test(s)) scores.sleep_tired_night += 5;
    }
  }
  if (!joyTears && /(?<!\p{L})(?:khóc|rơi nước mắt|gục đầu|cúi mặt|run rẩy|ôm mặt|tears|sobs?|crying|slumps?|hangs? head)(?!\p{L})/iu.test(actionLower)) {
    scores.sad_comfort += 6;
  }

  // 19. Anger / Conflict (CRITICAL: ignore food/weather dislikes!)
  const hateBotRe = /(?<!\p{L})(?:ghét bạn|ghét cậu|ghét ngươi|ghét em|ghét anh|ghét chị|ghét mày|hate you)(?!\p{L})/iu;
  const strongAngerRe = /(?<!\p{L})(?:giận|tức|phẫn nộ|đáng ghét|nói dối|im đi|cút|bỏ đi|tát|đấm|quát|cãi|ngu|đồ tồi|khốn|angry|mad|furious|liar|shut up|leave me alone|go away|slap|punch|jerk)(?!\p{L})/iu;
  if (hateBotRe.test(s)) {
    const m = hateBotRe.exec(s);
    if (!isNegatedBefore(s, m.index)) scores.anger_conflict += 12;
  } else if (strongAngerRe.test(s) && !thirdParty.isThirdParty) {
    const m = strongAngerRe.exec(s);
    if (isNegatedBefore(s, m.index)) {
      scores.apology += 4;
      scores.general_deep += 3;
    } else {
      scores.anger_conflict += 9;
    }
  } else if (/(?<!\p{L})(?:ghét|hate)(?!\p{L})/iu.test(s) && !dislikePref && !thirdParty.isThirdParty) {
    const m = /(?<!\p{L})(?:ghét|hate)(?!\p{L})/iu.exec(s);
    if (!isNegatedBefore(s, m.index)) scores.anger_conflict += 6;
  }

  // 20. Daily life / Food / Drink (also handles preference dislikes like "thích bún bò nhưng ghét hành")
  if (dislikePref || (topics.includes('food') || topics.includes('drink')) && !suggestQ) {
    scores.daily_life_food += dislikePref ? 10 : 8;
  }

  // 21. Gift / Share (skip suggestion questions like "nên tặng gì?")
  if (!suggestQ && (/(?<!\p{L})(?:tặng|biếu|đưa cho|mang cho|nấu cho|pha cho|mua cho|bó hoa|bông hoa|món quà|give you|gave you|gift for you|present for you|brought you|made you)(?!\p{L})/iu.test(s)
    || /(?<!\p{L})(?:đưa|trao|tặng|dâng|hands?|offers?|gives?)(?!\p{L})/iu.test(actionLower))) {
    scores.gift_share += 9;
  }

  // 22. Promise / Plan (skip third-party broken promises!)
  if (!thirdParty.isThirdParty && /(?<!\p{L})(?:hứa|thề|cam kết|cùng nhau|ngày mai|tuần sau|hẹn|kế hoạch|đi chơi|chốt kèo|promise|swear|vow|tomorrow|together|plan to|let's meet)(?!\p{L})/iu.test(s)) {
    scores.promise_plan += 8;
  }

  // 23. Tease / Playful
  if (/(?<!\p{L})(?:haha|hehe|hihi|hì hì|lol|lmao|jk|đùa|trêu|chọc|nhây|troll|lêu lêu|cà khịa|ngượng rồi|teas\w*|joking|kidding|smirk\w*|wink\w*|boop|búng trán)(?!\p{L})/iu.test(s) && !sarcasm) {
    scores.tease_playful += 7;
  }
  if (/(?<!\p{L})(?:đồ ngốc|ngốc quá|baka|silly|dummy|dork)(?!\p{L})/iu.test(s) && /(?:haha|hehe|hì|cười|smile|laugh|đùa|chọc|trêu)/iu.test(s)) {
    scores.tease_playful += 10;
    scores.anger_conflict = Math.max(0, scores.anger_conflict - 6);
  }

  // 24. Movement / Scene change
  if (/(?<!\p{L})(?:bước vào|đi tới|đi đến|đi vào|chạy đến|rời khỏi|ra ngoài|ngồi xuống|nằm xuống|đứng dậy|bãi biển|quán cà phê|rừng|núi|thư viện|lâu đài|sân thượng|cảng|walk to|enter|arrive|sit down|beach|cafe|forest|library|rooftop|harbor)(?!\p{L})/iu.test(s)) {
    scores.movement_scene += 6;
  }

  // 25. Action / Adventure
  if (/(?<!\p{L})(?:tấn công|chiến đấu|rút kiếm|né|phòng thủ|phép thuật|chú ngữ|bùa|khám phá|điều tra|trốn thoát|cứu(?!\s+(?:đời|rỗi|tinh))|bảo vệ|quái vật|kẻ thù|nguy hiểm|kho báu|hang động|attack|fight|sword|dodge|defend|magic|spell|explore|monster|enemy|danger|treasure|cave|battle)(?!\p{L})/iu.test(s)) {
    scores.action_adventure += 9;
  }

  // 26. Lore / Character Question
  if (/(?<!\p{L})(?:kể về|kể cho|chia sẻ về|nói về quá khứ|tell me about|your story|your past)(?!\p{L})/iu.test(s)
    || (hasQuestion && /(?<!\p{L})(?:bạn là ai|cậu là ai|ngươi là ai|quá khứ|xuất thân|gia đình|quê|sức mạnh|bí mật của|ước mơ của|who are you|origin|background|power|dream)(?!\p{L})/iu.test(s))) {
    scores.lore_question += 9;
  }

  // Mild nuance boost for crush if topic present without other stronger cue
  if (topics.includes('crush') && !thirdParty.isThirdParty) {
    scores.crush_relationship += 6;
  }

  let best = 'general_deep';
  let bestScore = 0;
  for (const [intent, score] of Object.entries(scores)) {
    if (score > bestScore) {
      bestScore = score;
      best = intent;
    }
  }
  return best;
}

/* ── Mood Resolution ── */
function resolveNextMood(intent, currentMood, stageKey, sensitivity = 1.0, rawText = '') {
  const s = Math.max(0.5, Math.min(1.5, Number(sensitivity) || 1.0));
  if (intent === 'sarcasm_banter') {
    return isSarcasm(rawText) && /(?:buồn|mệt|khóc|nước mắt|thở dài|ổn lắm)/i.test(rawText) ? 'worried' : 'teasing';
  }
  const map = {
    greeting: stageKey === 'stranger' ? 'curious' : 'warm',
    farewell: stageKey === 'soulmate' || stageKey === 'close' ? 'sad' : 'warm',
    recall_memory: stageKey === 'stranger' ? 'curious' : 'warm',
    affection_flirt: stageKey === 'stranger' ? 'shy' : (s >= 1.1 ? 'shy' : 'warm'),
    miss_you: 'warm',
    compliment: 'shy',
    happy_excited: 'happy',
    sad_comfort: 'worried',
    work_study_deadline: 'worried',
    overthinking_stress: 'worried',
    third_party_vent: 'worried',
    anger_conflict: s >= 1.05 ? 'angry' : 'intense',
    apology: currentMood === 'angry' ? 'calm' : 'warm',
    gift_share: 'happy',
    promise_plan: 'warm',
    lore_question: 'curious',
    movement_scene: 'curious',
    tease_playful: 'teasing',
    pout_sulk: 'warm',
    jealousy: 'shy',
    daily_life_food: 'happy',
    sleep_tired_night: 'warm',
    backchannel: currentMood || 'calm',
    gibberish_playful: 'teasing',
    ask_opinion_advice: 'curious',
    crush_relationship: 'curious',
    action_adventure: 'intense',
    repeat_playful: 'teasing',
    ooc_meta: 'calm',
    general_deep: currentMood === 'angry' ? 'calm' : (stageKey === 'soulmate' ? 'warm' : 'curious'),
  };
  const next = map[intent] || 'calm';
  return MOOD_META[next] ? next : 'calm';
}

/* ── Category-Strict & Pronoun-Flipped Memory Recall ── */
const RECALL_TOPIC_TO_CATEGORIES = {
  pet: ['pet'],
  name: ['name'],
  age: ['age'],
  birthday: ['birthday'],
  job: ['job'],
  exam: ['event'], // CRITICAL M1 mapping!
  secret: ['secret'],
  gift: ['gift'],
  promise: ['promise'],
  hobby: ['hobby'],
  preference: ['preference'],
  location: ['location'],
};

function isNoiseFact(text) {
  const s = String(text || '').toLowerCase();
  return /(tặng\/đưa:\s*(gì|cái gì|những gì|món gì)|:\s*gì cho bạn không|what did i|remember when)/i.test(s);
}

function makeShortFactLabel(category, cleanText, lang) {
  const catLabel = (lang === 'vi' ? CATEGORY_LABEL_VI : CATEGORY_LABEL_EN).get(category) || category;
  const trimmed = cleanText.length > 42 ? `${cleanText.slice(0, 40).trim()}…` : cleanText;
  return `${catLabel}: ${trimmed}`;
}

const REAL_PET_CUE_RE = /(?<!\p{L})(?:mèo|chó|cún|thú cưng|hamster|thỏ|chim|cá vàng|boss|meo|con cho|nuoi cho|cun|thu cung|pet|cat|dog|puppy|kitten)(?!\p{L})/iu;

function flipFactSafe(rawText, pronoun) {
  let src = String(rawText || '').trim();
  const protectedNames = [];
  // Protect capitalized proper names after "tên / tên là" so "Cậu Vàng" never flips into "mình Vàng"
  src = src.replace(/((?<!\p{L})tên(?:\s+là)?\s+)([\p{Lu}][\p{L}]*(?:\s+[\p{Lu}][\p{L}]*){0,2})/gu, (_m, prefix, propName) => {
    const idx = protectedNames.length;
    protectedNames.push(propName);
    return `${prefix}__PN${idx}__`;
  });
  let flipped = flipPerspectiveVi(src, { botSelf: pronoun.self, botCallsUser: pronoun.other });
  flipped = flipped.replace(/__PN(\d+)__/g, (_m, i) => protectedNames[Number(i)] || '');
  flipped = flipped.replace(/\s+(?:này|đó|kia)$/iu, '').trim();
  return flipped;
}

function buildStrictRecallContent(safeMem, recallInfo, pronoun, profile, lang, queryText = '', safeMsgs = []) {
  const facts = Array.isArray(safeMem?.facts) ? safeMem.facts : [];
  const rawTopics = Array.isArray(recallInfo?.topics) && recallInfo.topics.length
    ? recallInfo.topics
    : (recallInfo?.topic ? [recallInfo.topic] : ['general']);

  // Defensive guard: folded preposition "cho" ("tặng gì cho cậu") collides with "chó" inside memoryEngine.detectMemoryRecall!
  const filteredTopics = rawTopics.filter((t) => {
    if (t === 'pet' && queryText && !REAL_PET_CUE_RE.test(queryText)) return false;
    return Boolean(t && t !== 'general');
  });

  const specificTopics = filteredTopics;
  const isSpecificQuery = specificTopics.length > 0;

  const recalledFacts = [];
  const recalledFactLabels = [];
  const clauses = [];

  const pushFact = (category, rawText, displayClause) => {
    const clean = stripEndPunct(rawText);
    const clause = stripEndPunct(displayClause || clean);
    if (!clause || recalledFacts.includes(clean)) return;
    recalledFacts.push(clean);
    recalledFactLabels.push(makeShortFactLabel(category, clean, lang));
    clauses.push(clause);
  };

  for (const topic of (isSpecificQuery ? specificTopics : ['general'])) {
    if (topic === 'name') {
      const nameVal = safeMem.userNameMentioned || '';
      const nameFacts = facts.filter((f) => f && f.category === 'name' && !isNoiseFact(f.text));
      if (nameVal) {
        pushFact('name', nameVal, lang === 'vi' ? `tên của ${pronoun.other} là ${nameVal}` : `your name is ${nameVal}`);
      } else if (nameFacts.length) {
        const flipped = flipFactSafe(nameFacts[nameFacts.length - 1].text, pronoun);
        pushFact('name', flipped, lang === 'vi' ? `tên của ${pronoun.other} là ${flipped}` : `your name is ${flipped}`);
      } else if (profile?.name && !/^user$/i.test(profile.name.trim())) {
        pushFact('name', profile.name.trim(), lang === 'vi' ? `tên của ${pronoun.other} là ${profile.name.trim()}` : `your name is ${profile.name.trim()}`);
      }
      continue;
    }

    if (topic === 'location') {
      if (safeMem.scene) {
        pushFact('location', safeMem.scene, lang === 'vi' ? `chúng ta đang ở ${safeMem.scene}` : `we are at ${safeMem.scene}`);
      } else {
        const locFacts = facts.filter((f) => f && f.category === 'location' && !isNoiseFact(f.text));
        if (locFacts.length) {
          const flipped = flipFactSafe(locFacts[locFacts.length - 1].text, pronoun);
          pushFact('location', flipped, flipped);
        }
      }
      continue;
    }

    if (topic === 'general') {
      const priorityPick = facts
        .filter((f) => f && !isNoiseFact(f.text) && f.category !== 'event')
        .slice(-3);
      for (const f of priorityPick) {
        const flipped = flipFactSafe(f.text, pronoun);
        pushFact(f.category || 'note', flipped, flipped);
      }
      if (!clauses.length && safeMem.pinnedNotes?.trim()) {
        const note = flipFactSafe(safeMem.pinnedNotes.trim().slice(0, 90), pronoun);
        pushFact('note', note, note);
      }
      if (!clauses.length && safeMem.scene) {
        pushFact('location', safeMem.scene, lang === 'vi' ? `chúng ta đang ở ${safeMem.scene}` : `we are at ${safeMem.scene}`);
      }
      continue;
    }

    // Strict category-only lookup — ZERO cross-category substring leaks!
    const allowedCats = RECALL_TOPIC_TO_CATEGORIES[topic] || [];
    const matched = facts.filter((f) => f && allowedCats.includes(f.category) && !isNoiseFact(f.text));
    if (matched.length > 0) {
      for (const f of matched.slice(-2)) {
        const flipped = flipFactSafe(f.text, pronoun);
        let formatted = flipped;
        if (lang === 'vi') {
          if (topic === 'gift') formatted = `${pronoun.other} từng tặng ${pronoun.self} ${lowerFirst(flipped)}`;
          else if (topic === 'promise') formatted = `lời hứa ${lowerFirst(flipped)}`;
          else if (topic === 'pet') formatted = `bé thú cưng — ${lowerFirst(flipped)}`;
          else if (topic === 'age') formatted = `${pronoun.other} ${/\d/.test(flipped) && !/tuổi/i.test(flipped) ? `${flipped} tuổi` : flipped}`;
          else if (topic === 'birthday') formatted = `sinh nhật ${lowerFirst(flipped)}`;
          else if (topic === 'exam') formatted = `sự kiện sắp tới: ${flipped}`;
          else if (topic === 'job') formatted = `${lowerFirst(flipped)}`;
          else if (topic === 'secret') formatted = `bí mật ${lowerFirst(flipped)}`;
          else if (topic === 'hobby') formatted = `${lowerFirst(flipped)}`;
        }
        pushFact(f.category, flipped, formatted);
      }
    } else if (topic === 'exam' && Array.isArray(safeMsgs) && safeMsgs.length > 1) {
      // Safe fallback scan for explicit exam/deadline user statements not yet stored as event facts
      const hit = [...safeMsgs].slice(0, -1).reverse().find((m) => m && m.role === 'user' && !m.isError
        && !/[?？]/.test(String(m.text || m.content || ''))
        && /(?<!\p{L})(?:thi môn|kiểm tra|lịch thi|nộp bài|deadline|midterm|final exam|exam)(?!\p{L})/iu.test(String(m.text || m.content || '')));
      if (hit) {
        const rawEvt = String(hit.text || hit.content || '').replace(/\*/g, '').trim().slice(0, 76);
        const flipped = flipFactSafe(rawEvt, pronoun);
        if (flipped) {
          pushFact('event', flipped, lang === 'vi' ? `lịch sắp tới: ${lowerFirst(flipped)}` : `upcoming: ${flipped}`);
        }
      }
    }
  }

  return {
    found: clauses.length > 0,
    isSpecificQuery,
    recalledFacts,
    recalledFactLabels,
    summaryText: clauses.join('; '),
  };
}

/* ── Organic Memory Weave (strictly guarded on Turn >= 4 & never repeats!) ── */
function pickOrganicWeave(safeMem, msgCount, intent, lang, pronoun, usedWeaves, seed) {
  // CRITICAL: NEVER weave "dư âm lúc trước" on Turn 1–3!
  if (msgCount < 4) return { text: '', recalled: [], label: '', key: '' };
  if (intent === 'recall_memory' || intent === 'backchannel' || intent === 'gibberish_playful' || intent === 'repeat_playful') {
    return { text: '', recalled: [], label: '', key: '' };
  }
  // Only weave ~30% of eligible turns so it feels organic, never clingy
  if (seed % 3 !== 0) return { text: '', recalled: [], label: '', key: '' };

  const candidates = [];
  if (safeMem.scene) {
    const key = `weave:scene:${hashStr(safeMem.scene).toString(36)}`;
    if (!usedWeaves.has(key)) {
      candidates.push({
        key,
        recalled: safeMem.scene,
        label: lang === 'vi' ? `Bối cảnh: ${safeMem.scene}` : `Scene: ${safeMem.scene}`,
        text: lang === 'vi'
          ? `Không khí ở ${safeMem.scene} vẫn dễ chịu ghê.`
          : `The atmosphere here at ${safeMem.scene} still feels just right.`,
      });
    }
  }

  const cleanFacts = (Array.isArray(safeMem.facts) ? safeMem.facts : [])
    .filter((f) => f && !isNoiseFact(f.text) && f.category !== 'event');
  if (cleanFacts.length) {
    for (const f of cleanFacts.slice(-4)) {
      const key = `weave:fact:${f.id || hashStr(f.text).toString(36)}`;
      if (usedWeaves.has(key)) continue;
      const flipped = flipPerspectiveVi(f.text, { botSelf: pronoun.self, botCallsUser: pronoun.other });
      if (!flipped || flipped.length > 68) continue;
      candidates.push({
        key,
        recalled: flipped,
        label: makeShortFactLabel(f.category || 'note', flipped, lang),
        text: lang === 'vi'
          ? `Nhân tiện, ${pronoun.self} vẫn còn nhớ chuyện ${lowerFirst(stripEndPunct(flipped))} đấy.`
          : `By the way, I still haven’t forgotten about ${lowerFirst(stripEndPunct(flipped))}.`,
      });
    }
  }

  if (!candidates.length) return { text: '', recalled: [], label: '', key: '' };
  const chosen = candidates[Math.abs(seed) % candidates.length];
  return {
    text: chosen.text,
    recalled: [chosen.recalled],
    label: chosen.label,
    key: chosen.key,
  };
}

/* ── Action Echo (natural physical reaction when user writes *actions*) ── */
function buildActionEcho(parsed, voice, pronoun, lang) {
  if (!parsed.actions.length) return '';
  const a = parsed.actions.join(' ').toLowerCase();
  if (lang === 'vi') {
    if (/(ôm|giữ lấy|kéo vào lòng)/.test(a)) return `${voice.shortName} hơi khựng lại một thoáng trong vòng tay ấy, rồi thả lỏng đôi vai tựa nhẹ lại.`;
    if (/(hôn|chạm môi)/.test(a)) return `Một nhịp lặng thoáng qua khi ${voice.shortName} bất ngờ trước cái chạm nhẹ, hơi thở khẽ chững lại.`;
    if (/(nắm tay|chạm tay|đan tay)/.test(a)) return `Đầu ngón tay ${voice.shortName} khẽ siết lại đáp lấy hơi ấm từ bàn tay ${pronoun.other}.`;
    if (/(xoa đầu|vuốt tóc)/.test(a)) return `${voice.shortName} hơi nghiêng đầu theo bàn tay đang chạm nhẹ lên mái tóc mình.`;
    if (/(khóc|rơi nước mắt|gục đầu)/.test(a)) return `Nhìn vẻ yếu lòng ấy, ánh mắt ${voice.shortName} lập tức chùng hẳn xuống đầy quan tâm.`;
    if (/(đưa|trao|tặng)/.test(a)) return `${voice.shortName} chậm rãi đón lấy món đồ ${pronoun.other} trao với ánh mắt trân trọng.`;
    if (/(cười|mỉm cười)/.test(a)) return `Nụ cười ấy làm ánh mắt ${voice.shortName} dịu đi rõ rệt.`;
    if (/(quay đi|rời đi|lùi lại)/.test(a)) return `${voice.shortName} khẽ vươn tay nửa chừng khi thấy ${pronoun.other} định quay đi.`;
    if (/(tựa|dựa|ngồi xuống)/.test(a)) return `${voice.shortName} dịch lại gần thêm nửa bước, tạo khoảng cách vừa đủ ấm áp.`;
  } else {
    if (/(hugs?|embraces?|holds? close)/.test(a)) return `${voice.shortName} stills for half a breath, then quietly relaxes into the warmth.`;
    if (/(kiss)/.test(a)) return `Time catches for a quiet beat as ${voice.shortName} blinks in soft surprise.`;
    if (/(holds? .*hand|touches? .*hand)/.test(a)) return `${voice.shortName}’s fingers curl gently back around yours.`;
    if (/(pats? .*head|strokes? .*hair)/.test(a)) return `${voice.shortName} leans faintly into the gentle touch.`;
    if (/(cries?|tears|sobs?)/.test(a)) return `${voice.shortName}’s expression softens immediately with quiet care.`;
    if (/(hands?|offers?|gives?)/.test(a)) return `${voice.shortName} accepts what you offered thoughtfully.`;
    if (/(smiles?|grins?)/.test(a)) return `That smile visibly softens ${voice.shortName}’s gaze.`;
  }
  return '';
}

/* ── Template Substitution (ZERO leaked placeholders!) ── */
function applyTemplate(template, vars) {
  return String(template || '')
    .replace(/\{selfCap\}/g, vars.selfCap)
    .replace(/\{self\}/g, vars.self)
    .replace(/\{otherCap\}/g, vars.otherCap)
    .replace(/\{other\}/g, vars.other)
    .replace(/\{callCap\}/g, vars.callCap)
    .replace(/\{call\}/g, vars.call)
    .replace(/\{shortName\}/g, vars.shortName)
    .replace(/\{sceneClause\}/g, vars.sceneClause)
    .replace(/\{scene\}/g, vars.scene)
    .replace(/\{recallText\}/g, vars.recallText)
    .replace(/\{lore\}/g, vars.lore)
    .replace(/\{timeHintCap\}/g, vars.timeHintCap)
    .replace(/\{timeHint\}/g, vars.timeHint)
    .replace(/\{[a-zA-Z0-9_]+\}/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/* ── Pick Mood-Safe Pool Array ── */
function flattenAllowedGroups(partitionedObj, allowedGroups) {
  if (!partitionedObj || typeof partitionedObj !== 'object') return [];
  const out = [];
  for (const g of allowedGroups) {
    if (Array.isArray(partitionedObj[g])) out.push(...partitionedObj[g]);
  }
  if (!out.length && Array.isArray(partitionedObj.neutral)) out.push(...partitionedObj.neutral);
  if (!out.length && Array.isArray(partitionedObj.warm_soft)) out.push(...partitionedObj.warm_soft);
  return out;
}

/* ── Semantic Repeat Input Check ── */
function isSemanticRepeat(repeatKey, safeMem, safeMsgs) {
  if (!repeatKey || repeatKey.length < 4) return false;
  const recent = Array.isArray(safeMem.recentUserNorms) ? safeMem.recentUserNorms : [];
  // Count how many prior messages match (exclude the very last entry if updateChatMemory just appended current message!)
  const priorMsgs = (safeMsgs || []).slice(0, -1).filter((m) => m && m.role === 'user' && !m.isError);
  const priorKeysFromMsgs = priorMsgs.slice(-6).map((m) => normalizeRepeatKey(m.text || m.content || ''));
  if (priorKeysFromMsgs.includes(repeatKey)) return true;
  const matchCountInMem = recent.slice(-6).filter((k) => k === repeatKey).length;
  return matchCountInMem >= 2;
}

/* ── Main Export: generateNovaReply ── */
export function generateNovaReply({
  bot = {},
  messages = [],
  memory = null,
  profile = {},
  styleDepth = 'rich',
  emotionSensitivity = 1.0,
  language = 'vi',
  altSeed = 0,
  quoteReply = null,
  now = new Date(),
} = {}) {
  const safeMem = normalizeMemory(memory, bot);
  const safeMsgs = (Array.isArray(messages) ? messages : []).filter((m) => m && !m.isError);
  const lastUserMsg = [...safeMsgs].reverse().find((m) => m.role === 'user');
  const rawUserText = String(lastUserMsg?.text || lastUserMsg?.content || '').trim();

  const lang = detectLanguage(rawUserText, language === 'en' ? 'en' : 'vi');
  const parsed = parseStructuredInput(rawUserText);
  const stage = getRelationshipStage(safeMem.affinity ?? 20, lang);
  const stageKey = stage?.key || 'acquaintance';
  const voice = resolveVoiceProfile(bot, stageKey, lang);

  // Dynamic pronoun mirroring: locked pronounPref > current turn autoPair > stored pronounAuto > character stage default
  const turnPronounPair = parsed.isOoc ? null : detectPronounPair(rawUserText);
  const appliedPronoun = resolvePronounConfig(
    safeMem.pronounPref || 'auto',
    turnPronounPair || safeMem.pronounAuto || null,
    voice.stageDefault,
  );

  // OOC handling — NEVER echo OOC as in-character story speech!
  if (parsed.isOoc && (!parsed.spoken || parsed.spoken.length < 2)) {
    return handleOocInput(parsed.oocText || rawUserText, lang, appliedPronoun);
  }

  const effectiveText = parsed.spoken || rawUserText;
  const norm = normalizeVietnamese(effectiveText);
  const recallInfo = detectMemoryRecall(effectiveText);
  const topics = detectTopics(effectiveText);
  const repeatKey = normalizeRepeatKey(effectiveText);
  const isRepeat = isSemanticRepeat(repeatKey, safeMem, safeMsgs);

  const intent = classifyIntent({
    raw: effectiveText,
    parsed,
    norm,
    recallInfo,
    topics,
    isRepeat,
  });

  const mood = resolveNextMood(intent, safeMem.mood, stageKey, emotionSensitivity, effectiveText);
  const seedBase = hashStr(`${bot?.id || ''}|${safeMsgs.length}|${effectiveText.slice(0, 40)}|${altSeed}|${safeMem.usedReplyKeys?.length || 0}`);
  const seed = seedBase + (altSeed * 53);

  // Consistent natural Vietnamese call-name (NEVER mix "Vanhleg" with "ngươi" or "mày"!)
  const rawUserName = (safeMem.userNameMentioned || profile?.name || '').trim();
  const hasRealName = rawUserName && !/^(user|bạn|người dùng|khách|guest)$/i.test(rawUserName);
  const canUseNameWithPronoun = hasRealName && !['ngươi', 'mày'].includes(appliedPronoun.other);
  const useNameThisTurn = canUseNameWithPronoun && (
    (intent === 'greeting' && (seed % 2 === 0))
    || (seed % 3 === 0)
  );
  // Keep call consistent with other when archaic/banter, or Shenhe stranger
  const callToken = useNameThisTurn
    ? rawUserName
    : (appliedPronoun.other === 'ngươi' && stageKey === 'stranger' && voice.key === 'shenhe' && !safeMem.pronounAuto && safeMem.pronounPref === 'auto'
      ? 'lữ khách'
      : appliedPronoun.other);
  const otherToken = (callToken === 'lữ khách' && appliedPronoun.other === 'ngươi') ? 'ngươi' : appliedPronoun.other;
  const proseTarget = canUseNameWithPronoun && useNameThisTurn ? rawUserName : (appliedPronoun.other === 'lữ khách' ? 'lữ khách' : appliedPronoun.other);

  // Time-of-day cues
  const timeInfo = getTimeOfDayVi(now);
  const timePool = (lang === 'vi' ? TIME_CUES_VI : TIME_CUES_EN)[timeInfo.key] || [];
  const timeHint = timePool.length ? timePool[Math.abs(seed + 11) % timePool.length] : (lang === 'vi' ? 'hôm nay' : 'today');

  // Strict category recall (passing raw queryText + safeMsgs for defensive guards)
  const recalledInfo = intent === 'recall_memory'
    ? buildStrictRecallContent(safeMem, recallInfo, { self: appliedPronoun.self, other: otherToken }, profile, lang, effectiveText, safeMsgs)
    : { found: false, isSpecificQuery: false, recalledFacts: [], recalledFactLabels: [], summaryText: '' };

  // Slot tracking sets
  const { usedCores, usedHooks, usedBeats, usedWeaves, usedOpenings, usedProps, usedAtmos } = extractUsedSlots(
    safeMem,
    intent,
    stageKey,
    voice.key,
  );

  // Pick lore snippet
  const lorePool = lang === 'vi' ? (voice.loreSnippetsVi || []) : (voice.loreSnippetsEn || []);
  const loreSnippet = lorePool.length ? lorePool[Math.abs(seed + 5) % lorePool.length] : '';

  const templateVars = {
    self: appliedPronoun.self,
    selfCap: capFirst(appliedPronoun.self),
    other: otherToken,
    otherCap: capFirst(otherToken),
    call: callToken,
    callCap: capFirst(callToken),
    shortName: voice.shortName,
    scene: safeMem.scene || '',
    sceneClause: safeMem.scene ? (lang === 'vi' ? ` — ${safeMem.scene}` : ` — ${safeMem.scene}`) : '',
    recallText: recalledInfo.summaryText,
    lore: applyTemplate(loreSnippet, {
      self: appliedPronoun.self,
      selfCap: capFirst(appliedPronoun.self),
      other: otherToken,
      otherCap: capFirst(otherToken),
      call: callToken,
      callCap: capFirst(callToken),
      shortName: voice.shortName,
      scene: '', sceneClause: '', recallText: '', lore: '', timeHint: '', timeHintCap: '',
    }),
    timeHint,
    timeHintCap: capFirst(timeHint),
  };

  // Build core pool: voice-specific lines FIRST + shared fallback bank for deep anti-repetition!
  const isWeatherPraise = intent === 'general_deep'
    && (topics.includes('weather') || topics.includes('beauty_nature'))
    && /(?:đẹp|tuyệt|dễ chịu|trong lành|thơ|mát|nắng đẹp|beautiful|lovely|nice)/iu.test(effectiveText);

  let corePool = [];
  if (intent === 'recall_memory' && !recalledInfo.found) {
    corePool = lang === 'vi' ? SHARED_CORES_VI.recall_missing : SHARED_CORES_EN.recall_missing;
  } else if (isWeatherPraise && lang === 'vi') {
    corePool = [
      ...(TOPIC_LINES_VI.weather || []),
      ...(TOPIC_LINES_VI.beauty_nature || []),
      ...SHARED_CORES_VI.general_deep,
    ];
  } else if (lang === 'vi') {
    const voiceLines = Array.isArray(voice.voicesVi?.[intent]) ? voice.voicesVi[intent] : [];
    const sharedLines = SHARED_CORES_VI[intent] || SHARED_CORES_VI.general_deep;
    corePool = [...voiceLines, ...sharedLines];
  } else {
    corePool = SHARED_CORES_EN[intent] || SHARED_CORES_EN.general_deep;
  }

  // On altSeed > 0, nudge pick offset cleanly so swipes always produce distinct replies
  const corePick = pickUnusedItem(corePool, usedCores, `${intent}:c`, seed + (altSeed * 3));
  let coreText = applyTemplate(corePick.item, templateVars);

  // Subtle topic enrichment (never inject playful topics like pout/jealousy/gaming during comfort!)
  const SERIOUS_BLOCKED_TOPICS = new Set(['pout', 'jealousy', 'gaming', 'anime', 'money', 'food', 'drink', 'celebration', 'travel']);
  let topicLine = '';
  const topicBank = lang === 'vi' ? TOPIC_LINES_VI : TOPIC_LINES_EN;
  const enrichedTopics = topics.filter((t) => {
    if (!topicBank[t]) return false;
    if (COMFORT_OR_SERIOUS_INTENTS.has(intent) && SERIOUS_BLOCKED_TOPICS.has(t)) return false;
    if (isWeatherPraise && (t === 'weather' || t === 'beauty_nature')) return false;
    return true;
  });
  if (enrichedTopics.length && !['recall_memory', 'backchannel', 'gibberish_playful', 'repeat_playful'].includes(intent)) {
    const topTopic = enrichedTopics[Math.abs(seed + 17) % enrichedTopics.length];
    const tPool = topicBank[topTopic];
    if (tPool && tPool.length && (intent === 'general_deep' || intent === 'daily_life_food' || (seed % 2 === 0))) {
      const candidate = applyTemplate(tPool[Math.abs(seed + 29) % tPool.length], templateVars);
      if (candidate && !coreText.toLowerCase().includes(candidate.slice(0, 18).toLowerCase())) {
        topicLine = candidate;
      }
    }
  }

  // Quote-reply context touch (strip OOC framing so raw [OOC: ...] never echoes into dialogue)
  let quoteLine = '';
  if (quoteReply && String(quoteReply.text || '').trim()) {
    const cleanedQuote = String(quoteReply.text)
      .replace(/\[\s*OOC\s*[:：\-]?\s*[\s\S]*?\]/gi, ' ')
      .replace(/\(\s*OOC\s*[:：\-]?\s*[\s\S]*?\)/gi, ' ')
      .replace(/\(\([\s\S]*?\)\)/g, ' ')
      .replace(/\*/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleanedQuote) {
      const qSnippet = cleanedQuote.slice(0, 36);
      quoteLine = lang === 'vi'
        ? `Về chuyện hồi nãy (${qSnippet}${cleanedQuote.length > 36 ? '…' : ''}), `
        : `About that earlier line, `;
    }
  }

  // Pick hook (strictly use recall_missing hooks when memory wasn't found!)
  const effectiveHookKey = (intent === 'recall_memory' && !recalledInfo.found) ? 'recall_missing' : intent;
  const hookPool = lang === 'vi'
    ? (SHARED_HOOKS_VI[effectiveHookKey] || SHARED_HOOKS_VI.general_deep)
    : (SHARED_HOOKS_EN[effectiveHookKey] || SHARED_HOOKS_EN.general_deep);
  const hookPick = pickUnusedItem(hookPool, usedHooks, `${effectiveHookKey}:h`, seed + 13 + (altSeed * 7));
  const hookText = applyTemplate(hookPick.item, templateVars);

  // Mood-partitioned props, atmosphere & reaction beats (STRICT: NO laughing during comfort!)
  const allowedGroups = getAllowedMoodGroups(intent, mood);
  const beatGroup = getAllowedBeatGroup(intent, mood);
  const propsPool = flattenAllowedGroups(lang === 'vi' ? voice.propsVi : voice.propsEn, allowedGroups);
  const atmosPool = flattenAllowedGroups(lang === 'vi' ? voice.atmosphereVi : voice.atmosphereEn, allowedGroups);
  const beatsPool = (lang === 'vi' ? voice.reactionBeatsVi : voice.reactionBeatsEn)?.[beatGroup] || [];

  const propPick = pickUnusedItem(propsPool, usedProps, `${voice.key}:p`, seed + 7 + (altSeed * 5));
  const atmoPick = pickUnusedItem(atmosPool, usedAtmos, `${voice.key}:a`, seed + 23 + (altSeed * 11));
  const beatPick = pickUnusedBeat(beatsPool, Array.isArray(safeMem.recentBeatIds) ? safeMem.recentBeatIds : [], voice.key, seed + 31 + (altSeed * 13));

  // Avoid duplicate wording between prop and beat (e.g. "giọng cô hạ xuống..., hạ giọng...")
  const propLow = String(propPick.item || '').toLowerCase();
  const beatLow = String(beatPick.item || '').toLowerCase();
  const propBeatOverlap = Boolean(beatLow) && (
    (/(?:hạ\s+giọng|giọng.{0,12}hạ)/i.test(propLow) && /hạ\s+giọng/i.test(beatLow))
    || (['lắng nghe', 'mỉm cười', 'dịu xuống', 'nghiêng đầu', 'nhìn thẳng', 'trầm giọng', 'cười khẽ']
      .some((kw) => propLow.includes(kw) && beatLow.includes(kw)))
  );

  const actionEcho = buildActionEcho(parsed, voice, { self: appliedPronoun.self, other: otherToken }, lang);
  const useBeat = !propBeatOverlap && (!COMFORT_OR_SERIOUS_INTENTS.has(intent)
    ? (seed % 3 !== 0 && Boolean(beatPick.item))
    : (seed % 2 === 0 && Boolean(beatPick.item))); // safe soft beat only!
  const propClause = propPick.item
    ? `${capFirst(propPick.item)}${useBeat ? `, ${beatPick.item}` : ''}.`
    : '';
  const leadAction = actionEcho ? `${actionEcho}${propClause ? ` ${propClause}` : ''}` : propClause;

  // Organic memory weave (turn >= 4 only!)
  const weave = pickOrganicWeave(
    safeMem,
    safeMsgs.length,
    intent,
    lang,
    { self: appliedPronoun.self, other: otherToken },
    usedWeaves,
    seed + 41,
  );

  const recalledFacts = [...new Set([...(recalledInfo.recalledFacts || []), ...(weave.recalled || [])])];
  const recalledFactLabels = [...new Set([...(recalledInfo.recalledFactLabels || []), ...(weave.label ? [weave.label] : [])])];

  // Assemble dialogue body cleanly
  const mainDialogueParts = [];
  if (quoteLine) {
    mainDialogueParts.push(`${quoteLine}${lowerFirst(coreText)}`);
  } else {
    mainDialogueParts.push(coreText);
  }
  if (topicLine) mainDialogueParts.push(topicLine);
  if (weave.text) mainDialogueParts.push(weave.text);
  const dialogueCore = mainDialogueParts.join(' ');

  // Variable response rhythm honoring bot.style, styleDepth, and memory.vibe
  const vibe = VALID_VIBES.has(safeMem.vibe) ? safeMem.vibe : 'natural';
  const botStyle = ['roleplay', 'story', 'chat'].includes(bot?.style) ? bot.style : 'roleplay';
  const depth = ['concise', 'rich', 'cinematic'].includes(styleDepth) ? styleDepth : 'rich';
  const effectiveStyle = (vibe === 'deep_rp' || vibe === 'storyteller')
    ? (vibe === 'storyteller' ? 'story' : 'roleplay')
    : (botStyle === 'chat' ? 'chat' : botStyle);

  // Skip heavy hook on backchannel / short replies / ~35% of turns for natural breathing room
  const includeHook = intent === 'backchannel'
    ? false
    : (depth === 'concise'
      ? false
      : (intent === 'sleep_tired_night' || intent === 'farewell' ? (seed % 2 === 0) : (seed % 3 !== 0)));

  let text = '';
  if (intent === 'backchannel' || (effectiveStyle === 'chat' && !parsed.actions.length)) {
    if (depth === 'concise' || intent === 'backchannel') {
      text = dialogueCore;
    } else if (depth === 'cinematic') {
      text = includeHook ? `${dialogueCore} ${hookText}` : `${dialogueCore} ${atmoPick.item}`;
    } else {
      text = includeHook ? `${dialogueCore} ${hookText}` : dialogueCore;
    }
  } else if (effectiveStyle === 'story') {
    const proseLead = actionEcho
      ? `${actionEcho}${propClause ? ` ${propClause}` : ''}`
      : (lang === 'vi'
        ? `${voice.shortName} khẽ hướng ánh mắt về phía ${proseTarget}.${propClause ? ` ${propClause}` : ''}`
        : `${voice.shortName} turns gently toward you.${propClause ? ` ${propClause}` : ''}`);
    if (depth === 'concise') {
      text = `${proseLead} "${dialogueCore}"`;
    } else if (depth === 'cinematic') {
      const bridge = lang === 'vi'
        ? `Một thoáng lặng dịu trôi qua trước khi ${voice.shortName} khẽ nói thêm:`
        : `A quiet beat drifts by before ${voice.shortName} adds softly:`;
      text = includeHook
        ? `${proseLead} ${atmoPick.item}\n\n"${dialogueCore}"\n\n${bridge} "${hookText}"`
        : `${proseLead} ${atmoPick.item}\n\n"${dialogueCore}"`;
    } else {
      text = includeHook
        ? `${proseLead} "${dialogueCore}" "${hookText}"`
        : `${proseLead} ${atmoPick.item} "${dialogueCore}"`;
    }
  } else {
    // Roleplay mode with 4 varied rhythms so replies NEVER feel stamp-copied!
    const rhythm = Math.abs(seed + altSeed) % 4;
    if (depth === 'concise') {
      text = leadAction ? `*${leadAction}* "${dialogueCore}"` : `"${dialogueCore}"`;
    } else if (depth === 'cinematic') {
      const fullAct = `${leadAction}${atmoPick.item ? ` ${atmoPick.item}` : ''}`.trim();
      const pauseLine = lang === 'vi'
        ? (COMFORT_OR_SERIOUS_INTENTS.has(intent)
          ? `${voice.shortName} lẳng lặng ở bên cạnh, không vội giục lời.`
          : `${voice.shortName} dừng lại một nhịp nhẹ, ánh mắt còn vương nét quan tâm.`)
        : `${voice.shortName} pauses a quiet beat, eyes lingering warmly.`;
      text = includeHook
        ? `*${fullAct}*\n"${dialogueCore}"\n*${pauseLine}*\n"${hookText}"`
        : `*${fullAct}*\n"${dialogueCore}"\n*${atmoPick.item || pauseLine}*`;
    } else if (rhythm === 0) {
      // Action + dialogue + atmosphere + hook
      text = includeHook
        ? `*${leadAction}* "${dialogueCore}" *${atmoPick.item}* "${hookText}"`
        : `*${leadAction}* "${dialogueCore}" *${atmoPick.item}*`;
    } else if (rhythm === 1) {
      // Dialogue-first rhythm!
      text = includeHook
        ? `"${dialogueCore}" *${leadAction}* "${hookText}"`
        : `"${dialogueCore}" *${leadAction}${atmoPick.item ? ` ${atmoPick.item}` : ''}*`;
    } else if (rhythm === 2) {
      // Clean action + flowing dialogue (no trailing asterisk clutter)
      text = includeHook
        ? `*${leadAction}* "${dialogueCore} ${hookText}"`
        : `*${leadAction}* "${dialogueCore}"`;
    } else {
      // Intimate warm dialogue + short atmosphere beat
      text = includeHook
        ? `*${propClause || leadAction}* "${dialogueCore}"\n"${hookText}"`
        : `*${leadAction}* "${dialogueCore}"\n*${atmoPick.item}*`;
    }
  }

  // Final capitalization & spacing polish (fixes lowercase after period/quote!)
  text = capitalizeViSentences(
    text
      .replace(/\s+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/\s{2,}/g, ' ')
      .replace(/\*\s*\*/g, '')
      .trim(),
  );

  // Deduplicate opening signature if somehow colliding with recentOpenings on first pick
  const openingSig = hashStr(stripDiacritics(text.slice(0, 28).toLowerCase())).toString(36).slice(0, 6);
  if (usedOpenings.has(openingSig) && corePool.length > 1 && altSeed === 0) {
    // Re-pick next core line deterministically to avoid identical opening
    const nextIdx = (corePick.idx + 1) % corePool.length;
    const altCore = applyTemplate(corePool[nextIdx], templateVars);
    text = capitalizeViSentences(text.replace(coreText, altCore));
    corePick.idx = nextIdx;
    corePick.id = `${intent}:c:${nextIdx}`;
  }

  const parts = [
    intent,
    stageKey,
    `c:${corePick.idx}`,
    `h:${hookPick.idx}`,
    `p:${propPick.idx}`,
    `a:${atmoPick.idx}`,
    `v:${voice.key}`,
    `s:${altSeed}`,
  ];
  if (beatPick.id) parts.push(`b:${beatPick.id}`);
  if (weave.key) parts.push(`w:${weave.key}`);
  const finalOpenSig = hashStr(stripDiacritics(text.slice(0, 28).toLowerCase())).toString(36).slice(0, 6);
  parts.push(`o:${finalOpenSig}`);
  const usedKey = parts.join('|');

  // If this was mixed OOC + spoken text, record side effects alongside natural RP reply
  const sideEffects = parsed.isOoc
    ? handleOocInput(parsed.oocText, lang, appliedPronoun).sideEffects
    : {};

  // Ensure MAX_USED_REPLY_KEYS referenced cleanly
  void MAX_USED_REPLY_KEYS;
  void buildLocalSummary;

  return {
    text,
    mood,
    intent,
    usedKey,
    recalledFacts,
    recalledFactLabels,
    appliedPronoun,
    oocHandled: Boolean(parsed.isOoc),
    sideEffects,
    pickedCoreId: corePick.id,
    pickedHookId: hookPick.id,
    pickedBeatId: beatPick.id || '',
    openingSig: finalOpenSig,
    weaveKey: weave.key || '',
    repeatNormKey: repeatKey,
  };
}

/* ── Smart Reply Suggestions (3 contextual natural Vietnamese/EN chips) ── */
export function generateSmartReplies({
  bot = {},
  memory = null,
  intent = '',
  mood = 'calm',
  lastAssistantText = '',
  language = 'vi',
} = {}) {
  const lang = language === 'en' ? 'en' : 'vi';
  const safeMem = normalizeMemory(memory, bot);
  const effectiveIntent = intent || safeMem.lastIntent || '';
  const bank = lang === 'vi' ? SMART_REPLY_TEMPLATES_VI : SMART_REPLY_TEMPLATES_EN;

  let chosen = bank[effectiveIntent];
  if (!chosen) {
    if (mood === 'worried' || mood === 'sad') chosen = bank.sad_comfort;
    else if (mood === 'happy') chosen = bank.happy_excited;
    else if (mood === 'shy') chosen = bank.affection_flirt;
    else if (mood === 'teasing' && bank.tease_playful) chosen = bank.tease_playful;
    else chosen = bank.default;
  }

  // Fallback for English bank gaps
  if (!Array.isArray(chosen) || chosen.length < 3) {
    chosen = bank.default;
  }

  // Lightly customize using active bot pronoun if locked
  const p = resolvePronounConfig(safeMem.pronounPref || 'auto', safeMem.pronounAuto || null, { self: 'mình', other: 'bạn' });
  const shortName = String(bot?.name || '').trim().split(/\s+/)[0] || '';
  void lastAssistantText;

  return chosen.slice(0, 3).map((item) => {
    let text = String(item.text || '');
    if (lang === 'vi' && p.other && p.other !== 'bạn') {
      // Gently adapt user's self-pronoun inside generic suggestion chips ("mình" -> user's natural self)
      const userSelf = p.other === 'ngươi' ? 'ta' : (p.other === 'mày' ? 'tao' : (p.other === 'anh' ? 'anh' : (p.other === 'em' ? 'em' : (p.other === 'cậu' ? 'mình' : 'mình'))));
      if (userSelf !== 'mình') {
        text = text.replace(/(?<!\p{L})mình(?!\p{L})/giu, userSelf);
      }
      if (shortName && text.includes('bạn,')) {
        text = text.replace('bạn,', `${shortName},`);
      }
    }
    return {
      label: item.label,
      text,
      kind: item.kind || 'reply',
    };
  });
}
