/* ═══════════════════════════════════════════════════
   NOVA AI v3.2 — Pure Story Memory & Emotion Engine
   Zero DOM dependency so Node can import & unit-test directly.
   ═══════════════════════════════════════════════════ */

export const MAX_FACTS = 40;
export const MAX_USED_REPLY_KEYS = 40;

export const MOOD_META = {
  neutral: {
    labelVi: 'Bình thường',
    labelEn: 'Neutral',
    emoji: '🙂',
    tone: 'balanced, natural, attentive',
  },
  calm: {
    labelVi: 'Điềm tĩnh',
    labelEn: 'Calm',
    emoji: '🌙',
    tone: 'composed, steady, grounded',
  },
  happy: {
    labelVi: 'Vui vẻ',
    labelEn: 'Happy',
    emoji: '✨',
    tone: 'bright, upbeat, expressive',
  },
  curious: {
    labelVi: 'Tò mò',
    labelEn: 'Curious',
    emoji: '🔍',
    tone: 'inquisitive, observant, engaged',
  },
  shy: {
    labelVi: 'Ngại ngùng',
    labelEn: 'Shy',
    emoji: '🌸',
    tone: 'flustered, hesitant, softly blushing',
  },
  warm: {
    labelVi: 'Ấm áp',
    labelEn: 'Warm',
    emoji: '💛',
    tone: 'affectionate, gentle, comforting',
  },
  worried: {
    labelVi: 'Lo lắng',
    labelEn: 'Worried',
    emoji: '😟',
    tone: 'concerned, careful, protective',
  },
  angry: {
    labelVi: 'Tức giận',
    labelEn: 'Angry',
    emoji: '🔥',
    tone: 'sharp, guarded, tense',
  },
  sad: {
    labelVi: 'Buồn bã',
    labelEn: 'Sad',
    emoji: '🌧️',
    tone: 'soft, melancholic, empathetic',
  },
  teasing: {
    labelVi: 'Trêu chọc',
    labelEn: 'Teasing',
    emoji: '😏',
    tone: 'playful, witty, slightly mischievous',
  },
  intense: {
    labelVi: 'Sâu sắc',
    labelEn: 'Intense',
    emoji: '⚡',
    tone: 'focused, dramatic, deeply present',
  },
};

const VALID_MOODS = new Set(Object.keys(MOOD_META));

const RELATIONSHIP_STAGES = [
  { key: 'stranger', labelVi: 'Xa lạ', labelEn: 'Stranger', minAt: 0, nextAt: 20 },
  { key: 'acquaintance', labelVi: 'Quen biết', labelEn: 'Acquaintance', minAt: 20, nextAt: 40 },
  { key: 'trusted', labelVi: 'Tin tưởng', labelEn: 'Trusted', minAt: 40, nextAt: 60 },
  { key: 'close', labelVi: 'Thân thiết', labelEn: 'Close', minAt: 60, nextAt: 80 },
  { key: 'soulmate', labelVi: 'Tri kỷ', labelEn: 'Soulmate', minAt: 80, nextAt: 100 },
];

const SEED_DEFAULT_SCENES = {
  b_shenhe: 'Căn nhà đá tĩnh lặng ngoài rìa Cảng Liyue',
  b_ellen: 'Khu phố cảng sôi động về đêm',
  b_mifuyu: 'Thư viện cổ nhà Yukino ngập ánh nến',
  b_kael: 'Trại sói sâu trong rừng thông bên đống lửa',
  b_aria: 'Căn phòng cyberpunk bên khung kính đẫm mưa',
  b_lyra: 'Căn chòi gỗ giữa rừng Thornwood đầy đom đóm',
};

const FACT_PRIORITY = {
  name: 100,
  promise: 90,
  secret: 88,
  gift: 85,
  note: 82,
  preference: 76,
  event: 65,
  location: 60,
};

const VALID_FACT_CATEGORIES = new Set(Object.keys(FACT_PRIORITY));

const SCENE_STOP_WORDS = new Set([
  'đây', 'đó', 'kia', 'đâu', 'đấy', 'này', 'nọ', 'nhà', 'cạnh', 'gần', 'xa',
  'lúc', 'khi', 'giờ', 'nữa', 'thôi', 'nhau', 'bên', 'trong', 'ngoài', 'trên',
  'dưới', 'trước', 'sau', 'giữa', 'mình', 'bạn', 'anh', 'em', 'tôi', 'tớ',
  'ta', 'cậu', 'ngươi', 'hắn', 'cô', 'ấy', 'vậy', 'thế', 'sao', 'gì', 'ai',
  'nếu', 'mà', 'thì', 'để', 'cho', 'với', 'rồi', 'luôn', 'lắm', 'quá', 'nhiều',
  'buổi', 'sáng', 'trưa', 'chiều', 'tối', 'đêm', 'hôm', 'ngày', 'tuần', 'tháng',
  'năm', 'nay', 'mai', 'qua', 'đời', 'lòng', 'tim', 'đầu', 'mắt', 'tay', 'giấc',
  'here', 'there', 'now', 'then', 'all', 'least', 'first', 'last', 'once',
  'time', 'mind', 'heart', 'love', 'pain', 'trouble', 'fact', 'general',
  'front', 'back', 'side', 'case', 'order', 'short', 'long', 'vain', 'public',
  'mind', 'hand', 'sight', 'wait', 'need', 'mood', 'touch', 'bed', 'sleep',
  'the', 'a', 'an', 'my', 'your', 'our', 'his', 'her', 'their', 'this', 'that',
  'me', 'you', 'us', 'him', 'her', 'them', 'it', 'what', 'where', 'when',
]);

const NAME_STOP_WORDS = new Set([
  'gi', 'la', 'ai', 'day', 'do', 'khong', 'chua', 'roi', 'nhe', 'nha', 'a', 'sao', 'nao', 'dau',
  'mot', 'nguoi', 'ban', 'vui', 'buon', 'met', 'doi', 'khoe', 'on', 'duoc', 'lam', 'nho', 'biet',
  'cung', 'rat', 'dang', 'se', 'da', 'moi', 'hoi', 'kha', 'van', 'can', 'muon', 'nhu', 'the',
  'what', 'who', 'where', 'when', 'why', 'how', 'which', 'whose',
  'tired', 'happy', 'sad', 'angry', 'hungry', 'bored', 'fine', 'good', 'great',
  'okay', 'ok', 'sorry', 'ready', 'back', 'here', 'there', 'going', 'coming',
  'leaving', 'sure', 'not', 'just', 'very', 'really', 'so', 'too', 'still',
  'afraid', 'scared', 'worried', 'excited', 'curious', 'shy', 'sleepy', 'lost',
  'done', 'busy', 'free', 'new', 'late', 'early', 'home', 'alone', 'glad',
  'confused', 'serious', 'kidding', 'joking', 'listening', 'looking',
  'an', 'your', 'my', 'his', 'her', 'someone', 'nobody', 'nothing',
]);

const EMOTION_RULES = [
  {
    mood: 'shy',
    affinity: 2.2,
    weight: 3.1,
    patterns: [
      /(?:^|[\s.,!?;:*"'()])(đỏ mặt|ngại quá|ngại ngùng|xấu hổ|bối rối|tim đập|ngượng|lúng túng)(?=$|[\s.,!?;:*"'()])/i,
      /\b(blush(?:ing|ed)?|flustered|embarrassed|shy|nervous smile|heart racing|butterflies)\b/i,
    ],
  },
  {
    mood: 'warm',
    affinity: 2.8,
    weight: 3.2,
    patterns: [
      /(?:^|[\s.,!?;:*"'()])(yêu (?:em|anh|cậu|bạn|ngươi|tớ|mình)|thương (?:em|anh|cậu|bạn|ngươi)|trân trọng|ôm(?: chặt)?|dịu dàng|ấm áp|quan tâm|cảm ơn (?:rất )?nhiều|biết ơn|ở bên (?:em|anh|cậu|bạn|ngươi|tôi)|nhớ (?:em|anh|cậu|bạn))(?=$|[\s.,!?;:*"'()])/i,
      /\b(love you|care about you|miss you|hold your hand|hug(?:s|ged|ging)?|gentle|warm(?:th)?|cherish|thank you so much|grateful|stay with me|by your side|sweet of you|precious)\b/i,
    ],
  },
  {
    mood: 'happy',
    affinity: 1.8,
    weight: 2.4,
    patterns: [
      /(?:^|[\s.,!?;:*"'()])(vui quá|vui vẻ|hạnh phúc|tuyệt vời|tuyệt quá|phấn khích|mừng quá|mỉm cười|rạng rỡ|thích quá|hay quá|đỉnh quá|haha+|hihi+|hehe+)(?=$|[\s.,!?;:*"'()])/i,
      /\b(happy|glad|excited|wonderful|amazing|awesome|joy(?:ful)?|smile[sd]?|smiling|laugh(?:s|ed|ing)?|cheerful|delighted|yay|haha+|hehe+)\b/i,
    ],
  },
  {
    mood: 'teasing',
    affinity: 1.4,
    weight: 2.5,
    patterns: [
      /(?:^|[\s.,!?;:*"'()])(trêu|chọc|nháy mắt|cười khẩy|tinh nghịch|giận hờn|đùa chút|dễ thương ghê|đáng yêu ghê|ngốc nghếch|ngốc ạ|khờ quá|hửm)(?=$|[\s.,!?;:*"'()])/i,
      /\b(teas(?:e|ing|ed)|wink(?:s|ed|ing)?|smirk(?:s|ed|ing)?|playful|silly|goof|mischief|cheeky|flirt(?:y|ing)?|cute though|you wish|oh really\?|hehe)\b/i,
    ],
  },
  {
    mood: 'curious',
    affinity: 0.8,
    weight: 1.8,
    patterns: [
      /(?:^|[\s.,!?;:*"'()])(tò mò|thú vị|tại sao|vì sao|làm sao|thật không|kể thêm|nghĩ sao|bí ẩn|lạ nhỉ|hiểu thêm)(?=$|[\s.,!?;:*"'()])/i,
      /\b(curious|interesting|wonder(?:ing)?|tell me more|how come|really\?|what happened|why did|mystery|fascinat(?:ing|ed))\b/i,
    ],
  },
  {
    mood: 'worried',
    affinity: 0.4,
    weight: 2.7,
    patterns: [
      /(?:^|[\s.,!?;:*"'()])(lo lắng|lo quá|sợ quá|sợ hãi|nguy hiểm|cẩn thận|đau không|bị thương|mệt mỏi|kiệt sức|hoảng|bất an)(?=$|[\s.,!?;:*"'()])/i,
      /\b(worried|anxious|scared|afraid|danger(?:ous)?|careful|are you okay|hurt|injured|sick|exhausted|panic|nervous|uneasy)\b/i,
    ],
  },
  {
    mood: 'sad',
    affinity: -0.2,
    weight: 2.9,
    patterns: [
      /(?:^|[\s.,!?;:*"'()])(buồn quá|buồn bã|khóc|nước mắt|cô đơn|đau lòng|tuyệt vọng|chán nản|thất vọng|mất mát|tủi thân|tổn thương|mệt rồi|hơi buồn)(?=$|[\s.,!?;:*"'()])/i,
      /\b(sad|cry(?:ing)?|tears?|lonely|heartbroken|depressed|hopeless|disappointed|hurt inside|miss them|grief|miserable|feel down|empty)\b/i,
    ],
  },
  {
    mood: 'angry',
    affinity: -3.2,
    weight: 3.4,
    patterns: [
      /(?:^|[\s.,!?;:*"'()])(tức giận|giận quá|giận|bực mình|căm ghét|ghét (?:cậu|bạn|ngươi|em|anh)|biến đi|im đi|đồ ngốc|tệ hại|bỏ đi|cút đi|nổi điên|đừng chạm)(?=$|[\s.,!?;:*"'()])/i,
      /\b(angry|furious|mad at|pissed|hate you|shut up|go away|leave me alone|idiot|stupid|terrible|betray(?:ed|al)?|annoying|don't touch me|screw off)\b/i,
    ],
  },
  {
    mood: 'intense',
    affinity: 1.5,
    weight: 2.6,
    patterns: [
      /(?:^|[\s.,!?;:*"'()])(thề|định mệnh|nghiêm túc|không thể rời|mãi mãi|cả đời|ánh mắt sâu|lặng người|chiến đấu|quyết tâm|hứa danh dự|bí mật sâu)(?=$|[\s.,!?;:*"'()])/i,
      /\b(swear|destiny|fate|forever|never let go|serious(?:ly)?|intense|stare[sd]? deeply|determined|fight for|protect you|with my life|promise me)\b/i,
    ],
  },
  {
    mood: 'calm',
    affinity: 0.6,
    weight: 1.6,
    patterns: [
      /(?:^|[\s.,!?;:*"'()])(bình yên|yên tĩnh|bình tĩnh|thư giãn|uống trà|nhẹ nhàng|dễ chịu|nghỉ ngơi|thở phào|êm đềm)(?=$|[\s.,!?;:*"'()])/i,
      /\b(calm|peaceful|quiet|relax(?:ed|ing)?|sip tea|gentle breeze|serene|breathe|rest|tranquil|soft silence)\b/i,
    ],
  },
];

const NEGATION_PATTERN = /(?:^|\s)(?:không|chẳng|chưa|đừng|not|don't|dont|never|no|hardly|barely|isn't|aren't|won't|can't)\s+$/i;

function clamp(num, min, max) {
  return Math.max(min, Math.min(max, num));
}

function stripDiacritics(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

function normalizeForCompare(str) {
  return stripDiacritics(String(str || '').toLowerCase())
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenSet(str) {
  const norm = normalizeForCompare(str);
  if (!norm) return new Set();
  return new Set(norm.split(' ').filter((w) => w.length > 1));
}

function isNearDuplicate(textA, textB) {
  const normA = normalizeForCompare(textA);
  const normB = normalizeForCompare(textB);
  if (!normA || !normB) return false;
  if (normA === normB) return true;
  if (normA.length >= 16 && normB.includes(normA) && normA.length / normB.length >= 0.78) return true;
  if (normB.length >= 16 && normA.includes(normB) && normB.length / normA.length >= 0.78) return true;

  const setA = tokenSet(textA);
  const setB = tokenSet(textB);
  if (setA.size < 2 || setB.size < 2) return false;
  let intersect = 0;
  for (const w of setA) {
    if (setB.has(w)) intersect += 1;
  }
  const union = setA.size + setB.size - intersect;
  return union > 0 && intersect / union >= 0.8;
}

function cleanSnippet(text, maxLen = 140) {
  const cleaned = String(text || '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s"'“”‘’•\-–—:,;]+/, '')
    .replace(/[\s"'“”‘’•\-–—:,;]+$/, '')
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trim()}…`;
}

function makeFactId() {
  return `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function inferDefaultScene(bot) {
  if (!bot || typeof bot !== 'object') return '';
  if (bot.id && SEED_DEFAULT_SCENES[bot.id]) return SEED_DEFAULT_SCENES[bot.id];
  const world = String(bot.world || '').trim();
  if (world && world.length <= 72 && !world.includes('\n')) {
    return world.replace(/[.。]+$/, '').trim();
  }
  return '';
}

function detectLanguageHint(text, fallback = 'vi') {
  const sample = String(text || '');
  if (!sample.trim()) return fallback;
  if (/[ăâđêôơưàáạảãèéẹẻẽìíịỉĩòóọỏõùúụủũỳýỵỷỹ]/i.test(sample)) return 'vi';
  if (/\b(the|and|you|your|my|with|that|this|have|are|was|were|remember|where|what|promise|love|hate)\b/i.test(sample)) {
    return 'en';
  }
  return fallback;
}

function prioritizeAndTrimFacts(facts) {
  if (!Array.isArray(facts)) return [];
  const valid = [];
  for (const raw of facts) {
    if (!raw || typeof raw !== 'object') continue;
    const text = cleanSnippet(raw.text, 160);
    if (!text) continue;
    const category = VALID_FACT_CATEGORIES.has(raw.category) ? raw.category : 'note';
    const createdAt = Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now();
    const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : makeFactId();
    if (!valid.some((existing) => existing.id === id || isNearDuplicate(existing.text, text))) {
      valid.push({ id, text, category, createdAt });
    }
  }
  if (valid.length <= MAX_FACTS) return valid;

  // Keep highest-priority and newest facts when trimming past MAX_FACTS
  const ranked = [...valid].sort((a, b) => {
    const pa = FACT_PRIORITY[a.category] || 50;
    const pb = FACT_PRIORITY[b.category] || 50;
    if (pb !== pa) return pb - pa;
    return b.createdAt - a.createdAt;
  });
  const keepIds = new Set(ranked.slice(0, MAX_FACTS).map((f) => f.id));
  return valid.filter((f) => keepIds.has(f.id));
}

export function getRelationshipStage(affinity, lang = 'vi') {
  const score = clamp(Number.isFinite(Number(affinity)) ? Number(affinity) : 20, 0, 100);
  const rounded = Math.round(score);
  let stage = RELATIONSHIP_STAGES[0];
  for (const s of RELATIONSHIP_STAGES) {
    if (rounded >= s.minAt) stage = s;
  }
  return {
    key: stage.key,
    label: lang === 'en' ? stage.labelEn : stage.labelVi,
    minAt: stage.minAt,
    nextAt: stage.nextAt,
    percent: rounded,
  };
}

export function createDefaultMemory(bot = null) {
  return {
    summary: '',
    facts: [],
    scene: inferDefaultScene(bot),
    mood: 'calm',
    affinity: 20,
    pinnedNotes: '',
    lastSummarizedCount: 0,
    usedReplyKeys: [],
    userNameMentioned: '',
  };
}

export function normalizeMemory(mem, bot = null) {
  const base = createDefaultMemory(bot);
  if (!mem || typeof mem !== 'object') return base;

  const mood = VALID_MOODS.has(mem.mood) ? mem.mood : base.mood;
  const affinityNum = Number(mem.affinity);
  const affinity = Number.isFinite(affinityNum) ? Math.round(clamp(affinityNum, 0, 100)) : base.affinity;
  const lastSummarizedCount = Math.max(0, Math.floor(Number(mem.lastSummarizedCount) || 0));
  const usedReplyKeys = Array.isArray(mem.usedReplyKeys)
    ? mem.usedReplyKeys.filter((k) => typeof k === 'string' && k.trim()).slice(-MAX_USED_REPLY_KEYS)
    : [];

  return {
    summary: typeof mem.summary === 'string' ? mem.summary.trim() : '',
    facts: prioritizeAndTrimFacts(mem.facts),
    scene: typeof mem.scene === 'string' && mem.scene.trim() ? cleanSnippet(mem.scene, 100) : base.scene,
    mood,
    affinity,
    pinnedNotes: typeof mem.pinnedNotes === 'string' ? mem.pinnedNotes : '',
    lastSummarizedCount,
    usedReplyKeys,
    userNameMentioned: typeof mem.userNameMentioned === 'string' ? cleanSnippet(mem.userNameMentioned, 40) : '',
  };
}

function isValidSceneCandidate(candidate) {
  const c = cleanSnippet(candidate, 80);
  if (c.length < 3 || c.length > 72) return false;
  if (/^\d+$/.test(c)) return false;
  const norm = normalizeForCompare(c);
  if (!norm) return false;
  const words = norm.split(' ');
  if (words.length > 9) return false;
  if (SCENE_STOP_WORDS.has(words[0]) && words.length === 1) return false;
  if (words.length >= 1 && SCENE_STOP_WORDS.has(words[0]) && ['here', 'there', 'now', 'love', 'fact', 'time', 'order', 'case', 'general', 'day', 'luc', 'khi', 'gio', 'day', 'nay', 'do', 'kia'].includes(words[0])) {
    return false;
  }
  const rawFirst = c.toLowerCase().split(/\s+/)[0];
  if (SCENE_STOP_WORDS.has(rawFirst) && ['đây', 'đó', 'kia', 'đâu', 'lúc', 'khi', 'giờ', 'buổi', 'lòng', 'tim', 'nhau', 'mình', 'bạn', 'tôi', 'tớ', 'anh', 'em'].includes(rawFirst)) {
    return false;
  }
  if (/^(biết|nói|nghe|nghĩ|nhìn|thấy|muốn|cần|làm|ăn|ngủ|chơi|học|yêu|thương|ghét|sợ|vui|buồn)\b/i.test(c)) {
    return false;
  }
  if (/^(know|say|tell|think|look|see|want|need|make|eat|sleep|play|love|hate|fear|be|have|do|get)\b/i.test(c)) {
    return false;
  }
  return true;
}

function extractScene(text) {
  const raw = String(text || '');
  if (!raw.trim()) return '';

  // Prioritize *asterisk* stage directions, then check plain narration
  const segments = [];
  const starMatches = raw.match(/\*([^*]{4,180})\*/g) || [];
  for (const m of starMatches) segments.push(m.slice(1, -1));
  segments.push(raw.replace(/\*[^*]*\*/g, ' '));

  const patterns = [
    // Vietnamese scene verbs
    /(?:bước vào|đi vào|chạy vào|lẻn vào|ghé vào|tiến vào|đặt chân đến|đến nơi|tới nơi|quay về|trở về|trở lại|đến|tới|ghé|ở tại|tại|đang ở|ở)\s+(?:một\s+|một cái\s+|căn\s+|ngôi\s+|khu\s+|khu vực\s+|quán\s+|tiệm\s+|phòng\s+|cửa hàng\s+|nhà\s+|lâu đài\s+|thư viện\s+|khu rừng\s+|rừng\s+|bờ biển\s+|bãi biển\s+|công viên\s+|sân thượng\s+|con phố\s+|phố\s+|chợ\s+|đền\s+|chùa\s+|trường\s+|học viện\s+|cảng\s+|bến\s+|núi\s+|đỉnh\s+|thung lũng\s+|làng\s+|thị trấn\s+|thành phố\s+|hang\s+|vườn\s+|hồ\s+|sông\s+)?([^\n.,;!?"'“”()\[\]*]{3,65})/gi,
    // English scene verbs
    /\b(?:step(?:s|ped|ping)?\s+into|walk(?:s|ed|ing)?\s+into|enter(?:s|ed|ing)?|arrive(?:s|d)?\s+(?:at|in)|head(?:s|ed|ing)?\s+to|go(?:es|ing)?\s+to|went\s+to|return(?:s|ed|ing)?\s+to|meet(?:s|ing)?\s+(?:at|in)|sit(?:s|ting)?\s+(?:at|in)|wait(?:s|ing)?\s+(?:at|in)|we(?:'re|\s+are)\s+(?:at|in)|i(?:'m|\s+am)\s+(?:at|in)|at\s+the|in\s+the)\s+([^\n.,;!?"'“”()\[\]*]{3,65})/gi,
  ];

  // Strong prefix matching so location nouns are preserved cleanly
  const strongPatterns = [
    /(?:bước vào|đi vào|chạy vào|lẻn vào|ghé vào|tiến vào|đặt chân đến|quay về|trở về|trở lại|đến|tới|ghé|ở tại|tại|đang ở)\s+((?:(?:căn|ngôi|khu|quán|tiệm|phòng|lâu đài|thư viện|rừng|bờ biển|bãi biển|công viên|sân thượng|con phố|phố|đền|học viện|cảng|núi|đỉnh|thung lũng|làng|thị trấn|thành phố|vườn|hồ|sông|dinh thự|đồi|tháp|đại sảnh|nhà hàng|cà phê|cafe)\s+)?[^\n.,;!?"'“”()\[\]*]{2,55})/gi,
    /\b(?:ở)\s+((?:quán|tiệm|phòng|lâu đài|thư viện|rừng|bờ biển|bãi biển|công viên|sân thượng|con phố|phố|đền|chùa|học viện|trường|cảng|núi|đỉnh|thung lũng|làng|thị trấn|thành phố|vườn|hồ|sông|dinh thự|đồi|tháp|đại sảnh|nhà hàng|cà phê|cafe|bến tàu|sân bay|ga|rạp|khách sạn|ban công|căn nhà|căn phòng|ngôi nhà|khu rừng|khu phố|căn chòi|trại)\s+[^\n.,;!?"'“”()\[\]*]{2,50})/gi,
    /\b(?:step(?:s|ped|ping)?\s+into|walk(?:s|ed|ing)?\s+into|enter(?:s|ed|ing)?|arrive(?:s|d)?\s+(?:at|in)|return(?:s|ed|ing)?\s+to|head(?:s|ed|ing)?\s+to|go(?:es|ing)?\s+to|went\s+to|we(?:'re|\s+are)\s+(?:at|in)|at|in)\s+((?:the\s+)?(?:(?:old|quiet|ancient|dark|warm|cozy|misty|moonlit|abandoned|royal|hidden|secret)\s+)?(?:cafe|coffee\s+shop|library|forest|woods|beach|shore|park|rooftop|street|alley|temple|shrine|academy|school|harbor|port|mountain|peak|valley|village|town|city|garden|lake|river|castle|palace|mansion|hall|tower|restaurant|bar|tavern|inn|station|balcony|room|cabin|camp|bridge|market|plaza|square|cliff|cave|meadow|bedroom|kitchen|shop|store|bookstore|museum|theater|cinema)(?:\s+(?:of|by|near|in)?\s*[A-Za-zÀ-ỹ0-9' -]{0,28})?)/gi,
  ];

  for (const seg of segments) {
    for (const regex of strongPatterns) {
      regex.lastIndex = 0;
      let match;
      while ((match = regex.exec(seg)) !== null) {
        let candidate = match[1] || '';
        // Trim trailing clause connectors
        candidate = candidate
          .replace(/\s+(?:để|và|nhưng|rồi|với|khi|nơi|mà|nếu|cùng|ngồi|đứng|chờ|nói|nhìn|uống|ăn|tìm|gặp|trò chuyện|so|to|and|but|while|where|with|for|because|as|then)(?![\p{L}]).*$/iu, '')
          .replace(/^the\s+/i, '')
          .trim();
        candidate = cleanSnippet(candidate, 70);
        if (isValidSceneCandidate(candidate)) {
          return candidate.charAt(0).toUpperCase() + candidate.slice(1);
        }
      }
    }
  }

  // Soft fallback only inside *asterisks* for custom fantasy place names
  for (const m of starMatches) {
    const seg = m.slice(1, -1);
    const re = patterns[0];
    re.lastIndex = 0;
    const match = re.exec(seg);
    if (match && match[1]) {
      const candidate = match[1]
        .replace(/\s+(?:để|và|nhưng|rồi|với|khi|mà|ngồi|đứng|chờ|nói|nhìn)\b.*$/i, '')
        .trim();
      if (isValidSceneCandidate(candidate) && candidate.split(/\s+/).length >= 2) {
        return candidate.charAt(0).toUpperCase() + candidate.slice(1);
      }
    }
  }

  return '';
}

function extractUserName(text) {
  const raw = String(text || '');
  const segments = raw
    .split(/\*+|\n+|(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4);

  const patterns = [
    /(?:tên(?:\s+thật)?\s+(?:của\s+)?(?:tôi|mình|em|anh|tớ|ta)\s+là|(?:tôi|mình|em|anh|tớ|ta)\s+tên(?:\s+là)?|hãy\s+gọi\s+(?:tôi|mình|em|anh|tớ|ta)\s+là|gọi\s+(?:tôi|mình|em|anh|tớ|ta)\s+là)\s+([A-ZÀ-Ỹa-zà-ỹ][A-ZÀ-Ỹa-zà-ỹ0-9'’-]*(?:\s+[A-ZÀ-Ỹa-zà-ỹ][A-ZÀ-Ỹa-zà-ỹ0-9'’-]{0,20}){0,2})/i,
    /\b(?:my\s+name\s+is|call\s+me|you\s+can\s+call\s+me|i\s+go\s+by)\s+([A-Z][A-Za-z0-9'’-]*(?:\s+[A-Z][A-Za-z0-9'’-]{0,20}){0,2})/i,
    /\b(?:i\s+am|i'm)\s+([A-Z][a-z]{1,18})(?=[,.\s!?]|$)/,
  ];

  const badTokens = new Set(['gi', 'khong', 'nao', 'ai', 'sao', 'dau', 'chua', 'what', 'who', 'where', 'when', 'why', 'how']);

  for (const seg of segments) {
    // Skip recall/interrogative sentences so "Bạn còn nhớ tôi tên gì không?" never overwrites name
    if (seg.includes('?')) continue;
    if (/(?:còn\s+nhớ|nhớ\s+không|nhắc\s+lại|tên\s+(?:gì|là\s+gì)|biết\s+tên|remember\s+my\s+name|what(?:'s|\s+is)\s+my\s+name)/i.test(seg)) continue;
    if (detectMemoryRecall(seg).isRecall) continue;

    for (const re of patterns) {
      const match = seg.match(re);
      if (!match || !match[1]) continue;
      const name = cleanSnippet(match[1], 32)
        .replace(/\s+(?:và|nhưng|rất|đang|sẽ|nhé|nha|ạ|nhỉ|không|chưa|and|but|here|nice|from|pleased)\b.*$/i, '')
        .trim();
      if (!name || name.length < 2 || name.length > 32) continue;
      const words = normalizeForCompare(name).split(/\s+/).filter(Boolean);
      if (words.length === 0) continue;
      if (NAME_STOP_WORDS.has(words[0])) continue;
      if (words.some((w) => badTokens.has(w))) continue;
      return name;
    }
  }
  return '';
}

function extractFacts(text, role = 'user', lang = 'vi') {
  const raw = String(text || '').trim();
  if (!raw) return [];
  const candidates = [];

  const pushFact = (factText, category) => {
    const cleaned = cleanSnippet(factText, 140);
    if (cleaned.length < 4) return;
    candidates.push({ text: cleaned, category });
  };

  // 1) Name mentioned
  if (role === 'user') {
    const name = extractUserName(raw);
    if (name) {
      pushFact(
        lang === 'en' ? `User's name is ${name}` : `Người dùng tên là ${name}`,
        'name',
      );
    }
  }

  // Split into sentence-like chunks AND isolate *asterisk* action blocks
  const chunks = raw
    .split(/\*+|\n+|(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);

  for (const chunk of chunks) {
    const isRecallOrQuestion = chunk.includes('?')
      || /(?:còn\s+nhớ|nhớ\s+không|nhắc\s+lại|nhớ\s+lời\s+hứa|remember\s+(?:our|my|what|when|if)|do\s+you\s+remember|did\s+you\s+forget|forgot)/i.test(chunk)
      || detectMemoryRecall(chunk).isRecall;
    const isFarewell = /(?:tạm\s+biệt|ngủ\s+ngon|hẹn\s+mai\s+gặp\s+lại|hẹn\s+gặp\s+lại|hẹn\s+ngày\s+mai\s+gặp|goodbye|good\s+night|see\s+you\s+tomorrow|see\s+you\s+later|see\s+you\s+soon|\bbye\b)/i.test(chunk);

    // 2) Promises / plans (skip recall questions & farewells)
    if (!isRecallOrQuestion && !isFarewell) {
      if (/(?:^|[\s.,!?;:"'()])(hứa|cam\s+kết|thề|hẹn\s+(?:gặp|bạn|cậu|em|anh|ngươi|nhau|ngày|tối|mai|lần)|lần\s+sau\s+(?:sẽ|mình|tôi|chúng\s+ta)|ngày\s+mai\s+(?:sẽ|mình|tôi|chúng\s+ta)|cuối\s+tuần\s+(?:sẽ|mình|tôi|chúng\s+ta))(?=$|[\s.,!?;:"'()])/i.test(chunk)) {
        pushFact(chunk.replace(/^(?:remember\s+that|remember\s+to|đừng\s+quên|hãy\s+nhớ)\s*[:,]?\s*/i, ''), 'promise');
        continue;
      }
      if (/\b(?:i\s+promise|promise\s+me|we\s+promised|i\s+swear|let's\s+meet|next\s+time\s+(?:i|we)|tomorrow\s+(?:i'll|we'll|i\s+will|we\s+will)|i'll\s+come\s+back|i\s+will\s+come\s+back|i'll\s+take\s+you)\b/i.test(chunk)) {
        pushFact(chunk.replace(/^(?:remember\s+that|remember\s+to|don't\s+forget)\s*[:,]?\s*/i, ''), 'promise');
        continue;
      }
    }

    // 3) Explicit "remember / đừng quên" notes (skip recall questions)
    if (!isRecallOrQuestion) {
      let m = chunk.match(/(?:đừng\s+quên|hãy\s+nhớ|nhớ\s+rằng|nhớ\s+là|ghi\s+nhớ|nhớ\s+giúp|nhắc\s+lại\s+sau)\s*[:,]?\s*(.{4,110})/i);
      if (m && m[1]) {
        pushFact(m[1], 'note');
        continue;
      }
      m = chunk.match(/\b(?:don't\s+forget|do\s+not\s+forget|remember\s+that|remember\s+to|keep\s+in\s+mind|make\s+sure\s+you\s+remember)\s*[:,]?\s*(.{4,110})/i);
      if (m && m[1]) {
        pushFact(m[1], 'note');
        continue;
      }
    }

    // 4) Secrets (skip recall questions)
    if (!isRecallOrQuestion && /(?:bí\s+mật|giữ\s+kín|đừng\s+nói\s+(?:với\s+)?ai|chưa\s+từng\s+kể|secret|don't\s+tell\s+anyone|between\s+us|never\s+told\s+anyone|confess)/i.test(chunk)) {
      const cleaned = chunk.replace(/^(?:nghe này|này|well|listen|hey)[,.\s]+/i, '');
      pushFact(cleaned, 'secret');
      continue;
    }

    // 5) Gifts / items given (skip recall questions & interrogative noise)
    const isGiftQuestion = chunk.includes('?')
      || /(?:còn\s+nhớ|nhớ\s+không|nhắc\s+lại|tặng\s+gì|đưa\s+gì|mua\s+gì|gửi\s+gì|what\s+did\s+i\s+give|did\s+i\s+give|remember\s+what)/i.test(raw)
      && /(?:tặng\s+(?:bạn|cậu|em|anh|ngươi)?\s*gì|đưa\s+(?:bạn|cậu|em|anh|ngươi)?\s*gì|mua\s+(?:bạn|cậu|em|anh|ngươi)?\s*gì|what\s+did\s+i\s+give|did\s+i\s+give|\?)/i.test(chunk);
    if (role === 'user' && !isGiftQuestion) {
      let m = chunk.match(/(?:tặng|đưa\s+cho|gửi\s+tặng|mua\s+cho|mang\s+cho|trao\s+cho|gửi\s+cho)\s+(?:bạn|cậu|em|anh|ngươi|nàng|chàng)?\s*([^.,;!?]{3,90})/i);
      if (m && m[1]) {
        const item = m[1].trim();
        const isNoise = /^(?:gì|cái\s+gì|thứ\s+gì|điều\s+gì|món\s+gì|gì\s+cho|gì\s+nào|bạn|cậu|em|anh|tôi|mình|lời|một câu|cái nhìn)\b/i.test(item)
          || /(?:^|\s)(?:gì|không|chưa|nhỉ|sao)(?:\s+(?:bạn|cậu|em|anh|ngươi))?$/i.test(item)
          || /(?:gì\s+cho\s+(?:bạn|cậu|em|anh|ngươi))/i.test(item);
        if (item.length >= 3 && !isNoise) {
          pushFact(lang === 'en' ? `User gave: ${item}` : `Đã tặng/đưa: ${item}`, 'gift');
          continue;
        }
      }
      m = chunk.match(/\b(?:give(?:s)?\s+you|gave\s+you|hand(?:s|ed)?\s+you|bought\s+you|brought\s+you|here(?:'s|\s+is)\s+(?:a|an|the|my|some))\s+([^.,;!?]{3,90})/i);
      if (m && m[1]) {
        const item = m[1].trim();
        if (!/^(?:what|anything|nothing|something\?)\b/i.test(item)) {
          pushFact(lang === 'en' ? `User gave: ${item}` : `Đã tặng/đưa: ${item}`, 'gift');
          continue;
        }
      }
    }

    // 6) User preferences (skip recall questions & feelings directed at the bot)
    if (role === 'user' && !isRecallOrQuestion) {
      let m = chunk.match(/(?:^|[\s.,;:])((?:tôi|mình|em|anh|tớ)\s+(?:rất\s+)?(?:thích|yêu\s+thích|mê|ghét|không\s+thích|sợ|dị\s+ứng\s+với)\s+([^.,;!?]{2,80}))/i);
      if (m && m[1] && m[2]) {
        const target = m[2].trim();
        const isInterrogativePref = /(?:^|\s)(?:gì|gì\s+không|nào|đâu|ai)(?:\s|$)/i.test(target);
        const isBotDirected = /^(?:bạn|cậu|em|anh|ngươi|tôi|mình|nó|hắn|cô\s+ấy|chuyện\s+đó|điều\s+đó)(?:$|\s+(?:thật\s+lòng|rất\s+nhiều|nhiều|lắm|quá|vô\s+cùng|mãi|lâu|nhất|nhé|nha|ạ|rồi))/i.test(target);
        if (!isInterrogativePref && !isBotDirected) {
          pushFact(m[1], 'preference');
          continue;
        }
      }
      m = chunk.match(/\b(i\s+(?:really\s+)?(?:love|like|enjoy|hate|dislike|fear)|i'm\s+(?:scared|afraid)\s+of|i'm\s+allergic\s+to|my\s+favorite\s+[a-z]+\s+is)\s+([^.,;!?]{2,80})/i);
      if (m && m[0] && m[2]) {
        const target = m[2].trim();
        const isInterrogativePref = /^(?:what|which|who|anything)\b/i.test(target);
        const isBotDirected = /^(?:you|me|him|her|them|it|this|that|everything)(?:$|\s+(?:so\s+much|a\s+lot|truly|deeply|really|too|forever|already))/i.test(target);
        if (!isInterrogativePref && !isBotDirected) {
          pushFact(m[0], 'preference');
          continue;
        }
      }
    }
  }

  return candidates;
}

function isNegated(text, match) {
  if (!match) return false;
  // Advance past any leading delimiter captured by (?:^|[\s.,!?;:*"'()])
  const lead = match[0].match(/^[\s.,!?;:*"'()]+/);
  const start = match.index + (lead ? lead[0].length : 0);
  if (start <= 0) return false;
  const before = text.slice(Math.max(0, start - 20), start);
  return NEGATION_PATTERN.test(before);
}

function analyzeEmotion(text, currentMood, role, sensitivity) {
  const raw = String(text || '');
  if (!raw.trim()) {
    return { mood: currentMood, affinityDelta: 0 };
  }

  const sens = clamp(Number.isFinite(Number(sensitivity)) ? Number(sensitivity) : 1.0, 0.2, 2.5);
  let bestMood = currentMood;
  let bestScore = 0;
  let rawAffinity = 0;
  let softenedAnger = false;

  for (const rule of EMOTION_RULES) {
    let hits = 0;
    for (const pat of rule.patterns) {
      const m = pat.exec(raw);
      if (!m) continue;
      if (isNegated(raw, m)) {
        // Negating anger/hate gently softens; negating happy/warm shifts slightly down
        if (rule.mood === 'angry') {
          rawAffinity += 0.4;
          softenedAnger = true;
        }
        if (rule.mood === 'happy' || rule.mood === 'warm') rawAffinity -= 0.5;
        continue;
      }
      hits += 1;
    }
    if (hits > 0) {
      const score = rule.weight + (hits - 1) * 0.9;
      if (score > bestScore) {
        bestScore = score;
        bestMood = rule.mood;
      }
      rawAffinity += rule.affinity * Math.min(hits, 2);
    }
  }

  // Question / exclamation nuance
  if (bestScore === 0 && raw.includes('?') && role === 'user') {
    bestMood = currentMood === 'angry' ? 'angry' : 'curious';
    rawAffinity += 0.5;
  } else if (bestScore === 0 && role === 'user' && raw.length >= 18) {
    // Gentle conversational bond growth for thoughtful engagement
    rawAffinity += 0.6;
  }

  // Mood momentum: assistant turns only shift mood if signal is strong
  const threshold = role === 'assistant' ? 2.8 : 1.5;
  let nextMood = currentMood;
  if (bestScore >= threshold) {
    nextMood = bestMood;
  } else if (bestScore >= 1.6 && currentMood === 'neutral') {
    nextMood = bestMood;
  } else if (softenedAnger && currentMood === 'angry') {
    nextMood = 'calm';
  }

  const roleScale = role === 'assistant' ? 0.35 : 1.0;
  let affinityDelta = rawAffinity * sens * roleScale;
  affinityDelta = clamp(affinityDelta, -6 * sens, 5 * sens);

  // Round cleanly while preserving small meaningful changes on user turns
  if (Math.abs(affinityDelta) >= 0.45) {
    affinityDelta = affinityDelta > 0 ? Math.max(1, Math.round(affinityDelta)) : Math.min(-1, Math.round(affinityDelta));
  } else {
    affinityDelta = 0;
  }

  return { mood: nextMood, affinityDelta };
}

function appendFactInternal(memory, text, category = 'note') {
  const cleaned = cleanSnippet(text, 160);
  if (!cleaned) return null;
  const cat = VALID_FACT_CATEGORIES.has(category) ? category : 'note';
  if (!Array.isArray(memory.facts)) memory.facts = [];

  const exists = memory.facts.some((f) => isNearDuplicate(f.text, cleaned));
  if (exists) return null;

  const fact = {
    id: makeFactId(),
    text: cleaned,
    category: cat,
    createdAt: Date.now(),
  };
  memory.facts.push(fact);
  memory.facts = prioritizeAndTrimFacts(memory.facts);
  return memory.facts.some((f) => f.id === fact.id) ? fact : null;
}

export function addManualFact(memory, text, category = 'note') {
  if (!memory || typeof memory !== 'object') return null;
  return appendFactInternal(memory, text, category);
}

export function removeFact(memory, factId) {
  if (!memory || !Array.isArray(memory.facts)) return false;
  const before = memory.facts.length;
  memory.facts = memory.facts.filter((f) => f.id !== factId);
  return memory.facts.length !== before;
}

export function detectMemoryRecall(text) {
  const raw = String(text || '').trim();
  if (!raw) return { isRecall: false, topic: 'general', matches: [] };
  const norm = normalizeForCompare(raw);
  const hasQuestionMark = raw.includes('?');
  const hasRecallCue = /\b(con nho|ban nho|cau nho|em nho|anh nho|nguoi nho|nho khong|nho chu|co nho|nho duoc|nhac lai|tom tat|ke lai|nho toi khong|nho minh khong|biet khong|co biet|do you remember|remember when|remember me|remember what|remember my|remember our|recall|recap|remind me|summarize|summary so far|did you forget|forgot)\b/i.test(norm);

  const checks = [
    {
      topic: 'name',
      strong: [
        /\b(toi ten gi|minh ten gi|em ten gi|anh ten gi|ten toi la gi|ten minh la gi|goi toi la gi|goi minh la gi|nho ten|biet ten toi|biet ten minh|co nho ten)\b/i,
        /\b(what s my name|what is my name|whats my name|who am i|what do you call me|remember my name|know my name)\b/i,
      ],
      hint: [
        /\b(ten toi|toi ten|minh ten|my name)\b/i,
      ],
    },
    {
      topic: 'location',
      strong: [
        /\b(dang o dau|chung ta o dau|o dau roi|noi nay la dau|den dau roi|cho nao day)\b/i,
        /\b(where are we|what place is this|current location|current scene|where is this|where did we go)\b/i,
      ],
      hint: [
        /\b(noi nay|o dau|cho nao|this place|location|scene)\b/i,
      ],
    },
    {
      topic: 'gift',
      strong: [
        /\b(tang gi|dua gi|qua gi|vat gi|dua ban gi|tang ban gi|tang cau gi|tang em gi|tang anh gi|tang nguoi gi|da tang|da dua)\b/i,
        /\b(what did i give|remember what i gave|gave you earlier|the item i gave|gift i gave|present i gave)\b/i,
      ],
      hint: [
        /\b(mon qua|gift|present)\b/i,
      ],
    },
    {
      topic: 'promise',
      strong: [
        /\b(da hua|hua gi|hen gi|da hen|dinh lam gi|nho loi hua)\b/i,
        /\b(what did we promise|what did i promise|what did we plan|remember our promise|remember our deal|our promise)\b/i,
      ],
      hint: [
        /\b(loi hua|ke hoach|promise|our plan|deal)\b/i,
      ],
    },
    {
      topic: 'preference',
      strong: [
        /\b(toi thich gi|minh thich gi|toi ghet gi|thich cai gi|ghet cai gi|nho toi thich|nho so thich)\b/i,
        /\b(what do i like|what do i hate|what s my favorite|what is my favorite|remember what i like)\b/i,
      ],
      hint: [
        /\b(mon toi thich|so thich|my favorite|my preferences?|things i like|things i hate)\b/i,
      ],
    },
    {
      topic: 'events',
      strong: [
        /\b(chuyen gi da xay ra|da ke gi|noi gi luc nay|chuyen luc nay|chuyen vua nay)\b/i,
        /\b(what happened|what did we talk about|what did i say|remember earlier)\b/i,
      ],
      hint: [
        /\b(vua nay|luc nay|truoc do|hoi nay|chuyen cu|earlier|last time|before this)\b/i,
      ],
    },
    {
      topic: 'general',
      strong: [
        /\b(con nho|ban nho|cau nho|em nho|anh nho|nguoi nho|nho khong|nho chu|co nho|nhac lai|tom tat|ke lai|nho toi khong|nho minh khong)\b/i,
        /\b(do you remember|remember when|remember me|recall|recap|remind me|summarize|summary so far|did you forget)\b/i,
      ],
      hint: [],
    },
  ];

  const isPlainNameIntro = /\b(ten toi la|toi ten la|minh ten la|goi toi la|my name is|call me)\b/i.test(norm)
    && !/\b(la gi|khong|chu|nho|biet)\b/i.test(norm)
    && !hasQuestionMark
    && !hasRecallCue;

  const matches = [];
  const matchedTopics = [];
  let chosenTopic = 'general';
  let foundSpecific = false;

  const pushTopic = (topic) => {
    if (topic && topic !== 'general' && !matchedTopics.includes(topic)) {
      matchedTopics.push(topic);
    }
    if (!foundSpecific && topic !== 'general') {
      chosenTopic = topic;
      foundSpecific = true;
    }
  };

  for (const check of checks) {
    for (const pat of check.strong) {
      const m = norm.match(pat);
      if (m && m[0]) {
        if (!matches.includes(m[0])) matches.push(m[0]);
        pushTopic(check.topic);
      }
    }
    if ((hasRecallCue || (hasQuestionMark && !isPlainNameIntro)) && check.hint) {
      for (const pat of check.hint) {
        const m = norm.match(pat);
        if (m && m[0] && (hasRecallCue || (check.topic === 'name' && isPlainNameIntro === false))) {
          if (!matches.includes(m[0])) matches.push(m[0]);
          pushTopic(check.topic);
        }
      }
    }
  }

  // Final guard: plain declarative name intro ("tôi tên là Minh", "my name is Alex") is not a recall query
  if (isPlainNameIntro) {
    return { isRecall: false, topic: 'general', topics: [], matches: [] };
  }

  return {
    isRecall: matches.length > 0,
    topic: chosenTopic,
    topics: matchedTopics.length ? matchedTopics : (matches.length ? ['general'] : []),
    matches,
  };
}

export function buildLocalSummary(chat, bot, lang = 'vi') {
  const isEn = lang === 'en';
  const botName = bot?.name || (isEn ? 'Character' : 'Nhân vật');
  const mem = normalizeMemory(chat?.memory, bot);
  const stage = getRelationshipStage(mem.affinity, isEn ? 'en' : 'vi');
  const moodInfo = MOOD_META[mem.mood] || MOOD_META.calm;
  const moodLabel = isEn ? moodInfo.labelEn : moodInfo.labelVi;
  const messages = Array.isArray(chat?.messages) ? chat.messages : [];

  const parts = [];

  if (mem.scene) {
    parts.push(isEn
      ? `Scene: ${mem.scene}.`
      : `Bối cảnh hiện tại: ${mem.scene}.`);
  }

  parts.push(isEn
    ? `Bond with ${botName}: ${stage.label} (${mem.affinity}/100), mood ${moodInfo.emoji} ${moodLabel}.`
    : `Quan hệ với ${botName}: ${stage.label} (${mem.affinity}/100), tâm trạng ${moodInfo.emoji} ${moodLabel}.`);

  if (mem.userNameMentioned) {
    parts.push(isEn
      ? `User introduced themselves as ${mem.userNameMentioned}.`
      : `Người dùng đã xưng tên là ${mem.userNameMentioned}.`);
  }

  if (mem.pinnedNotes && mem.pinnedNotes.trim()) {
    parts.push(isEn
      ? `Pinned note: ${cleanSnippet(mem.pinnedNotes, 120)}.`
      : `Ghi chú ghim: ${cleanSnippet(mem.pinnedNotes, 120)}.`);
  }

  if (mem.facts.length > 0) {
    const topFacts = [...mem.facts]
      .sort((a, b) => (FACT_PRIORITY[b.category] || 50) - (FACT_PRIORITY[a.category] || 50))
      .slice(0, 5)
      .map((f) => cleanSnippet(f.text, 70));
    parts.push(isEn
      ? `Key facts: ${topFacts.join('; ')}.`
      : `Chi tiết đáng nhớ: ${topFacts.join('; ')}.`);
  }

  if (messages.length > 0) {
    const recentUser = [...messages].reverse().find((m) => m?.role === 'user' && m?.text);
    const firstUser = messages.find((m) => m?.role === 'user' && m?.text);
    const milestones = [];
    if (firstUser) milestones.push(cleanSnippet(firstUser.text.replace(/\*/g, ''), 65));
    if (recentUser && recentUser !== firstUser) {
      milestones.push(cleanSnippet(recentUser.text.replace(/\*/g, ''), 75));
    }
    if (milestones.length > 0) {
      parts.push(isEn
        ? `Progress (${messages.length} msgs): ${milestones.join(' → ')}.`
        : `Diễn biến (${messages.length} tin): ${milestones.join(' → ')}.`);
    }
  }

  return parts.join(' ');
}

export function updateChatMemory(
  chat,
  bot,
  latestMessage,
  { role = 'user', sensitivity = 1.0, userName = '' } = {},
) {
  const memory = normalizeMemory(chat?.memory, bot);
  const text = typeof latestMessage === 'string'
    ? latestMessage
    : String(latestMessage?.text || '');
  const effectiveRole = (typeof latestMessage === 'object' && latestMessage?.role)
    ? latestMessage.role
    : role;
  const lang = detectLanguageHint(text, 'vi');

  const addedFacts = [];
  let sceneChanged = false;
  let moodChanged = false;
  let affinityDelta = 0;

  if (text.trim()) {
    // 1) User name detection
    if (effectiveRole === 'user') {
      const mentioned = extractUserName(text);
      if (mentioned && mentioned !== memory.userNameMentioned) {
        memory.userNameMentioned = mentioned;
      } else if (!memory.userNameMentioned && userName && typeof userName === 'string') {
        const trimmedName = userName.trim();
        if (trimmedName.length >= 2 && text.toLowerCase().includes(trimmedName.toLowerCase())) {
          memory.userNameMentioned = trimmedName;
        }
      }
    }

    // 2) Scene / location detection
    const newScene = extractScene(text);
    if (newScene && !isNearDuplicate(newScene, memory.scene)) {
      memory.scene = newScene;
      sceneChanged = true;
      const locFact = appendFactInternal(
        memory,
        lang === 'en' ? `Moved to: ${newScene}` : `Chuyển cảnh tới: ${newScene}`,
        'location',
      );
      if (locFact) addedFacts.push(locFact);
    }

    // 3) Persistent facts
    const extracted = extractFacts(text, effectiveRole, lang);
    for (const item of extracted) {
      const added = appendFactInternal(memory, item.text, item.category);
      if (added) addedFacts.push(added);
    }

    // 4) Emotion & affinity transition
    const emo = analyzeEmotion(text, memory.mood, effectiveRole, sensitivity);
    if (emo.mood !== memory.mood) {
      memory.mood = emo.mood;
      moodChanged = true;
    }
    const prevAffinity = memory.affinity;
    memory.affinity = Math.round(clamp(memory.affinity + emo.affinityDelta, 0, 100));
    affinityDelta = memory.affinity - prevAffinity;
  }

  // Attach back to chat before building summary so summary reflects latest state
  if (chat && typeof chat === 'object') {
    chat.memory = memory;
  }

  // 5) Rolling local summary auto-update (do not prematurely bump lastSummarizedCount)
  const msgCount = Array.isArray(chat?.messages) ? chat.messages.length : 0;
  const shouldAutoSummarize = !memory.summary
    || addedFacts.length > 0
    || sceneChanged
    || (effectiveRole === 'assistant' && msgCount > 0 && msgCount % 6 === 0);

  if (shouldAutoSummarize && msgCount >= 1) {
    memory.summary = buildLocalSummary(chat, bot, lang);
  }

  return {
    memory,
    addedFacts,
    moodChanged,
    affinityDelta,
    sceneChanged,
  };
}

export function formatMemoryForPrompt(bot, chat) {
  if (!chat || typeof chat !== 'object') return '';
  const mem = normalizeMemory(chat.memory, bot);
  const stage = getRelationshipStage(mem.affinity, 'en');
  const moodInfo = MOOD_META[mem.mood] || MOOD_META.calm;

  const lines = [
    '[STORY MEMORY & STATE]',
    `- Relationship stage: ${stage.label} (${mem.affinity}/100)`,
    `- Current mood: ${moodInfo.emoji} ${moodInfo.labelEn} / ${moodInfo.labelVi} (tone: ${moodInfo.tone})`,
  ];

  if (mem.userNameMentioned) {
    lines.push(`- User's in-story name: ${mem.userNameMentioned}`);
  }
  if (mem.scene) {
    lines.push(`- Active scene / location: ${mem.scene}`);
  }
  if (mem.pinnedNotes && mem.pinnedNotes.trim()) {
    lines.push(`- Pinned notes (HIGHEST PRIORITY, never contradict): ${mem.pinnedNotes.trim()}`);
  }
  if (mem.summary && mem.summary.trim()) {
    lines.push(`- Rolling plot summary: ${mem.summary.trim()}`);
  }
  if (mem.facts.length > 0) {
    const ordered = [...mem.facts]
      .sort((a, b) => (FACT_PRIORITY[b.category] || 50) - (FACT_PRIORITY[a.category] || 50))
      .slice(0, 20);
    lines.push('- Remembered facts:');
    for (const f of ordered) {
      lines.push(`  • [${f.category}] ${f.text}`);
    }
  }
  lines.push('Stay consistent with this memory, current scene, relationship closeness, and emotional tone.');

  return lines.join('\n');
}
