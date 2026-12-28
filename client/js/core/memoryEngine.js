/* ═══════════════════════════════════════════════════
   NOVA AI v3.3 — Pure Story Memory & Emotion Engine
   Zero DOM dependency so Node can import & unit-test directly.
   Integrates shared Vietnamese NLP core (vietnameseNlp.js).
   ═══════════════════════════════════════════════════ */

import {
  stripDiacritics,
  normalizeVietnamese,
  detectLanguage,
  isNegatedBefore,
  detectPronounPair,
  resolvePronounConfig,
  parseStructuredInput,
  isMissYou,
  isSuggestionQuestion,
  isRecallQuery,
  isPreferenceDislike,
  isThirdPartyContext,
  isSarcasm,
  isJoyTears,
  isBackchannel,
  isGibberish,
  detectTopics,
  getTimeOfDayVi,
  normalizeRepeatKey,
} from './vietnameseNlp.js';

export const MAX_FACTS = 40;
export const MAX_USED_REPLY_KEYS = 100;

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

export const VIBE_OPTIONS = [
  { key: 'natural', label: 'Tự nhiên', labelEn: 'Natural', desc: 'Đời thường, có nhịp thở và cảm xúc thật' },
  { key: 'deep_rp', label: 'Nhập vai sâu', labelEn: 'Deep RP', desc: 'Giàu chi tiết giác quan, miêu tả hành động và bối cảnh' },
  { key: 'playful', label: 'Vui nhộn', labelEn: 'Playful', desc: 'Lém lỉnh, trêu đùa nhẹ, năng lượng tích cực' },
  { key: 'healing', label: 'Chữa lành', labelEn: 'Healing', desc: 'Nhẹ nhàng, dịu dàng, lắng nghe không phán xét' },
  { key: 'storyteller', label: 'Kể chuyện', labelEn: 'Storyteller', desc: 'Giàu chất thơ và nhịp văn tiểu thuyết' },
];

export const FACT_CATEGORIES = [
  { key: 'name', label: 'Tên gọi', vi: 'Tên gọi', en: 'Name', icon: '👤', priority: 100 },
  { key: 'age', label: 'Tuổi', vi: 'Tuổi', en: 'Age', icon: '🎂', priority: 92 },
  { key: 'pet', label: 'Thú cưng', vi: 'Thú cưng', en: 'Pet', icon: '🐾', priority: 91 },
  { key: 'promise', label: 'Lời hứa', vi: 'Lời hứa', en: 'Promise', icon: '🤝', priority: 90 },
  { key: 'secret', label: 'Bí mật', vi: 'Bí mật', en: 'Secret', icon: '🤫', priority: 88 },
  { key: 'gift', label: 'Quà tặng', vi: 'Quà tặng', en: 'Gift', icon: '🎁', priority: 85 },
  { key: 'birthday', label: 'Sinh nhật', vi: 'Sinh nhật', en: 'Birthday', icon: '🎉', priority: 84 },
  { key: 'job', label: 'Nghề / Học', vi: 'Nghề / Học', en: 'Job / Study', icon: '💼', priority: 83 },
  { key: 'note', label: 'Ghi chú', vi: 'Ghi chú', en: 'Note', icon: '📌', priority: 82 },
  { key: 'hobby', label: 'Đam mê', vi: 'Đam mê', en: 'Hobby', icon: '🎯', priority: 78 },
  { key: 'preference', label: 'Gu / Ăn uống', vi: 'Gu / Ăn uống', en: 'Preference', icon: '🍜', priority: 76 },
  { key: 'event', label: 'Sự kiện / Thi', vi: 'Sự kiện / Thi', en: 'Event / Exam', icon: '📅', priority: 68 },
  { key: 'location', label: 'Địa điểm', vi: 'Địa điểm', en: 'Location', icon: '📍', priority: 60 },
];

const VALID_MOODS = new Set(Object.keys(MOOD_META));
const VALID_VIBES = new Set(VIBE_OPTIONS.map((v) => v.key));
const FACT_PRIORITY = Object.fromEntries(FACT_CATEGORIES.map((c) => [c.key, c.priority]));
const VALID_FACT_CATEGORIES = new Set(FACT_CATEGORIES.map((c) => c.key));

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

const NAME_STOP_WORDS = new Set([
  'gi', 'la', 'ai', 'day', 'do', 'khong', 'chua', 'roi', 'nhe', 'nha', 'a', 'sao', 'nao', 'dau',
  'mot', 'nguoi', 'ban', 'vui', 'buon', 'met', 'doi', 'khoe', 'on', 'duoc', 'lam', 'nho', 'biet',
  'cung', 'rat', 'dang', 'se', 'da', 'moi', 'hoi', 'kha', 'van', 'can', 'muon', 'nhu', 'the',
  'nam', 'nay', 'tuoi', 'dang', 'hoc', 'o', 'meo', 'cho', 'be', 'con',
  'what', 'who', 'where', 'when', 'why', 'how', 'which', 'whose',
  'tired', 'happy', 'sad', 'angry', 'hungry', 'bored', 'fine', 'good', 'great',
  'okay', 'ok', 'sorry', 'ready', 'back', 'here', 'there', 'going', 'coming',
  'leaving', 'sure', 'not', 'just', 'very', 'really', 'so', 'too', 'still',
  'afraid', 'scared', 'worried', 'excited', 'curious', 'shy', 'sleepy', 'lost',
  'done', 'busy', 'free', 'new', 'late', 'early', 'home', 'alone', 'glad',
  'confused', 'serious', 'kidding', 'joking', 'listening', 'looking',
  'an', 'your', 'my', 'his', 'her', 'someone', 'nobody', 'nothing',
]);

/* ── Strict Real-Place Lexicon for extractScene ── */
const SCENE_PLACE_NOUN_RE = /(?<!\p{L})(?:quán(?:\s+ăn|\s+nước|\s+cà\s+phê|\s+cafe|\s+trà\s+sữa)?|tiệm|rừng|biển|bờ\s+biển|bãi\s+biển|núi|sông|hồ|phòng|căn\s+phòng|căn\s+nhà|ngôi\s+nhà|căn\s+chòi|nhà\s+hàng|lớp|trường|học\s+viện|đại\s+học|công\s+ty|văn\s+phòng|công\s+viên|con\s+phố|phố|chợ|bệnh\s+viện|sân\s+bay|bến\s+tàu|ga|cầu|đường|thư\s+viện|trại|cảng|lâu\s+đài|cung\s+điện|dinh\s+thự|đền|chùa|đảo|bờ|sân\s+thượng|ban\s+công|bếp|giường|xe|tàu|rạp|cafe|cà\s+phê|trà\s+sữa|khách\s+sạn|vườn|hang|thung\s+lũng|làng|thị\s+trấn|thành\s+phố|đồi|tháp|đại\s+sảnh|kí\s+túc\s+xá|ktx|bar|club|shop|mall|park|room|bedroom|kitchen|forest|woods|beach|shore|castle|palace|mansion|temple|shrine|library|school|academy|office|home|house|station|city|town|village|cafe|coffee\s+shop|rooftop|street|alley|harbor|port|mountain|peak|valley|garden|lake|river|hall|tower|restaurant|tavern|inn|balcony|cabin|camp|bridge|market|plaza|square|cliff|cave|meadow|store|bookstore|museum|theater|cinema|quan|tiem|rung|bien|nui|song|ho|phong|lop|truong|cong\s+ty|van\s+phong|cong\s+vien|pho|cho|benh\s+vien|san\s+bay|cau|duong|thu\s+vien|trai|cang|lau\s+dai|den|chua|dao|san\s+thuong|ban\s+cong|bep|giuong|rap|ca\s+phe|tra\s+sua|khach\s+san|vuon|thung\s+lung|lang|thi\s+tran|thanh\s+pho|dai\s+sanh|nha\s+hang)(?!\p{L})/iu;

const SCENE_REJECT_RE = /(?<!\p{L})(?:người\s+khác|nguoi\s+khac|overthinking|chân|chan|mức|muc|lúc|luc|khi|nơi\s+nào|noi\s+nao|chỗ\s+nào|cho\s+nao|đỉnh\s+nóc|dinh\s+noc|kịch\s+trần|kich\s+tran|bay\s+phấp\s+phới|với\s+nhau|kịp|chết|bước\s+đường\s+cùng|tuyệt\s+vọng|nỗi\s+buồn|những\s+ngày|đây|đó|này|kia|đâu|ai|gì|sao|thế|vậy|hoài)(?!\p{L})/iu;

/* ── Emotion Rules (applied on expanded + folded forms) ── */
const EMOTION_RULES = [
  {
    mood: 'shy',
    affinity: 2.0,
    weight: 3.1,
    patterns: [
      /(?<!\p{L})(?:đỏ mặt|ngại quá|ngại lắm|ngại ngùng|xấu hổ|bối rối|tim đập|ngượng|lúng túng|ngại muốn xỉu|ngại xỉu)(?!\p{L})/iu,
      /\b(do mat|ngai qua|ngai lam|ngai ngung|xau ho|boi roi|tim dap|nguong|lung tung|ngai xiu|blush(?:ing|ed)?|flustered|embarrassed|shy|heart racing|butterflies)\b/i,
    ],
  },
  {
    mood: 'warm',
    affinity: 2.6,
    weight: 3.2,
    patterns: [
      /(?<!\p{L})(?:yêu\s+(?:em|anh|chị|cậu|bạn|ngươi|tớ|mình)|thương\s+(?:em|anh|chị|cậu|bạn|ngươi)|trân trọng|ôm\s*(?:chặt|lấy|em|anh|cậu|bạn|mình)?|dịu dàng|ấm áp|quan tâm|cảm ơn(?:\s+rất)?\s+nhiều|biết ơn|ở bên\s+(?:em|anh|chị|cậu|bạn|ngươi|tôi)|chữa lành)(?!\p{L})/iu,
      /\b(yeu (?:em|anh|chi|cau|ban|nguoi|to|minh)|thuong (?:em|anh|chi|cau|ban|nguoi)|tran trong|diu dang|am ap|quan tam|cam on nhieu|biet on|o ben (?:em|anh|chi|cau|ban|nguoi|toi)|love you|care about you|miss you|hold your hand|hug(?:s|ged|ging)?|gentle|warmth|cherish|thank you so much|grateful|stay with me|by your side|sweet of you|precious)\b/i,
    ],
  },
  {
    mood: 'happy',
    affinity: 1.8,
    weight: 2.5,
    patterns: [
      /(?<!\p{L})(?:vui quá|vui vẻ|vui vãi|vui thật|hạnh phúc|tuyệt vời|tuyệt quá|phấn khích|mừng quá|mỉm cười|rạng rỡ|thích quá|hay quá|đỉnh quá|đỉnh chóp|đỉnh nóc|điểm 10|đậu rồi|đỗ rồi|thắng rồi|haha+|hihi+|hehe+|kkk+|mlem)(?!\p{L})/iu,
      /\b(vui qua|vui ve|vui vai|hanh phuc|tuyet voi|tuyet qua|phan khich|mung qua|mim cuoi|rang ro|thich qua|hay qua|dinh qua|dinh chop|dinh noc|diem 10|dau roi|thang roi|happy|glad|excited|wonderful|amazing|awesome|joyful|smiling|laughing|cheerful|delighted|yay|haha+|hehe+|hihi+|kkk+)\b/i,
    ],
  },
  {
    mood: 'teasing',
    affinity: 1.3,
    weight: 2.4,
    patterns: [
      /(?<!\p{L})(?:trêu|chọc|nháy mắt|cười khẩy|tinh nghịch|đùa chút|đùa thôi|dễ thương ghê|đáng yêu ghê|dễ thương lắm|ngốc nghếch|ngốc ạ|khờ quá|hửm|ghen đấy|dỗi rồi|dỗi luôn|dỗi thật)(?!\p{L})/iu,
      /\b(treu|choc|nhay mat|tinh nghich|dua chut|dua thoi|de thuong ghe|dang yeu ghe|de thuong lam|ngoc nghech|ghen day|doi roi|doi luon|teas(?:e|ing|ed)|wink(?:s|ed|ing)?|playful|silly|cheeky|flirt(?:y|ing)?|cute though|you wish)\b/i,
    ],
  },
  {
    mood: 'curious',
    affinity: 0.7,
    weight: 1.8,
    patterns: [
      /(?<!\p{L})(?:tò mò|thú vị|tại sao|vì sao|làm sao|thật không|kể thêm|nghĩ sao|bí ẩn|lạ nhỉ|hiểu thêm|sao vậy|im re vậy|như thế nào)(?!\p{L})/iu,
      /\b(to mo|thu vi|tai sao|vi sao|lam sao|that khong|ke them|nghi sao|bi an|la nhi|sao vay|nhu the nao|curious|interesting|wonder(?:ing)?|tell me more|how come|what happened|why did|mystery|fascinat(?:ing|ed))\b/i,
    ],
  },
  {
    mood: 'worried',
    affinity: 0.4,
    weight: 2.7,
    patterns: [
      /(?<!\p{L})(?:lo lắng|lo quá|sợ quá|sợ hãi|nguy hiểm|cẩn thận|đau không|bị thương|mệt mỏi|mệt quá|mệt lắm|mệt rồi|mệt xỉu|hơi mệt|kiệt sức|hoảng|bất an|áp lực|deadline|stress|overthinking|nghĩ nhiều|lo âu|mất ngủ|nước đến chân|nổ tung)(?!\p{L})/iu,
      /\b(lo lang|lo qua|so qua|so hai|nguy hiem|can than|dau khong|bi thuong|met moi|met qua|met lam|met roi|met xiu|hoi met|kiet suc|hoang|bat an|ap luc|deadline|stress|overthinking|nghi nhieu|lo au|mat ngu|nuoc den chan|worried|anxious|scared|afraid|dangerous|careful|are you okay|hurt|injured|sick|exhausted|panic|nervous|uneasy)\b/i,
    ],
  },
  {
    mood: 'sad',
    affinity: -0.1,
    weight: 2.9,
    patterns: [
      /(?<!\p{L})(?:buồn quá|buồn bã|buồn vãi|buồn lắm|hơi buồn|buồn|khóc|nước mắt|cô đơn|một mình|đau lòng|tuyệt vọng|chán nản|chán phèo|thất vọng|mất mát|tủi thân|tổn thương|tụt mood|bị bơ|bơ đẹp|im re|cay thật|huhu+)(?!\p{L})/iu,
      /\b(buon qua|buon ba|buon vai|buon lam|hoi buon|buon|khoc|nuoc mat|co don|mot minh|dau long|tuyet vong|chan nan|chan pheo|that vong|mat mat|tui than|ton thuong|tut mood|bi bo|bo dep|im re|cay that|huhu+|sad|crying|tears?|lonely|heartbroken|depressed|hopeless|disappointed|grief|miserable|feel down|empty)\b/i,
    ],
  },
  {
    mood: 'angry',
    affinity: -3.0,
    weight: 3.4,
    patterns: [
      /(?<!\p{L})(?:tức giận|giận quá|bực mình|bực quá|căm ghét|ghét\s+(?:cậu|bạn|ngươi|em|anh|chị|mày)|biến đi|im đi|đồ ngốc|tệ hại|bỏ đi|cút đi|nổi điên|đừng chạm|ngu vãi|ngu thế|xàm xí|đồ xàm|nói chuyện ngu|quạo)(?!\p{L})/iu,
      /\b(tuc gian|gian qua|buc minh|buc qua|cam ghet|ghet (?:cau|ban|nguoi|em|anh|chi|may)|bien di|im di|do ngoc|te hai|bo di|cut di|noi dien|ngu vai|ngu the|xam xi|do xam|quao|angry|furious|mad at|pissed|hate you|shut up|go away|leave me alone|idiot|stupid|terrible|betrayed|annoying|screw off)\b/i,
    ],
  },
  {
    mood: 'intense',
    affinity: 1.4,
    weight: 2.5,
    patterns: [
      /(?<!\p{L})(?:thề|định mệnh|nghiêm túc|không thể rời|mãi mãi|cả đời|ánh mắt sâu|lặng người|chiến đấu|quyết tâm|hứa danh dự|bí mật sâu)(?!\p{L})/iu,
      /\b(the danh du|dinh menh|nghiem tuc|mai mai|ca doi|quyet tam|swear|destiny|fate|forever|never let go|seriously|intense|determined|fight for|protect you|with my life)\b/i,
    ],
  },
  {
    mood: 'calm',
    affinity: 0.6,
    weight: 1.6,
    patterns: [
      /(?<!\p{L})(?:bình yên|yên tĩnh|bình tĩnh|thư giãn|uống trà|nhẹ nhàng|dễ chịu|nghỉ ngơi|thở phào|êm đềm|chill|trời đẹp|gió mát|nắng đẹp)(?!\p{L})/iu,
      /\b(binh yen|yen tinh|binh tinh|thu gian|uong tra|nhe nhang|de chiu|nghi ngoi|tho phao|em dem|chill|troi dep|gio mat|nang dep|calm|peaceful|quiet|relaxed|relaxing|serene|breathe|rest|tranquil|soft silence)\b/i,
    ],
  },
];

/* Direct insult / hostility patterns for strict zero/negative affinity gating */
const DIRECT_INSULT_RE = /(?<!\p{L})(?:ngu\s+(?:vãi|thế|quá|lắm|học|si)|đồ\s+(?:ngu|xàm|điên|khùng|ngốc|rác|tệ)|xàm\s*xí|cút\s+đi|biến\s+đi|im\s+mồm|im\s+đi|ghét\s+(?:mày|bạn|cậu|anh|em|chị|ngươi)|chết\s+đi|bố\s+láo|vô\s+dụng|stupid|idiot|shut\s+up|hate\s+you|fuck\s+off|asshole|trash|useless)(?!\p{L})/iu;

function clamp(num, min, max) {
  return Math.max(min, Math.min(max, num));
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

function sanitizeStringArray(arr, maxLen) {
  if (!Array.isArray(arr)) return [];
  return arr.filter((x) => typeof x === 'string' && x.trim()).slice(-maxLen);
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
    // v3.3 backward-compatible additions
    pronounPref: 'auto',
    pronounAuto: null,
    vibe: 'natural',
    recentTopics: [],
    lastIntent: '',
    lastBotQuestion: '',
    moodHistory: [],
    milestones: [],
    recentUserNorms: [],
    recentOpenings: [],
    recentCoreIds: [],
    recentHookIds: [],
    recentBeatIds: [],
    recentWeaveKeys: [],
  };
}

export function normalizeMemory(mem, bot = null) {
  const base = createDefaultMemory(bot);
  if (!mem || typeof mem !== 'object') return base;

  const mood = VALID_MOODS.has(mem.mood) ? mem.mood : base.mood;
  const affinityNum = Number(mem.affinity);
  const affinity = Number.isFinite(affinityNum) ? Math.round(clamp(affinityNum, 0, 100)) : base.affinity;
  const lastSummarizedCount = Math.max(0, Math.floor(Number(mem.lastSummarizedCount) || 0));
  const usedReplyKeys = sanitizeStringArray(mem.usedReplyKeys, MAX_USED_REPLY_KEYS);
  const vibe = VALID_VIBES.has(mem.vibe) ? mem.vibe : 'natural';
  const pronounPref = typeof mem.pronounPref === 'string' && mem.pronounPref.trim()
    ? mem.pronounPref.trim()
    : 'auto';
  const pronounAuto = (mem.pronounAuto && typeof mem.pronounAuto === 'object'
    && mem.pronounAuto.botSelf && mem.pronounAuto.botCallsUser)
    ? {
        userSelf: String(mem.pronounAuto.userSelf || ''),
        userCallsBot: String(mem.pronounAuto.userCallsBot || ''),
        botSelf: String(mem.pronounAuto.botSelf),
        botCallsUser: String(mem.pronounAuto.botCallsUser),
        register: String(mem.pronounAuto.register || 'friendly_warm'),
        label: String(mem.pronounAuto.label || `${mem.pronounAuto.botSelf} – ${mem.pronounAuto.botCallsUser}`),
        confidence: Number.isFinite(Number(mem.pronounAuto.confidence)) ? Number(mem.pronounAuto.confidence) : 0.8,
      }
    : null;

  const moodHistory = Array.isArray(mem.moodHistory)
    ? mem.moodHistory
        .filter((e) => e && typeof e === 'object' && VALID_MOODS.has(e.mood))
        .map((e) => ({ mood: e.mood, at: Number.isFinite(Number(e.at)) ? Number(e.at) : Date.now() }))
        .slice(-12)
    : [];

  const milestones = Array.isArray(mem.milestones)
    ? mem.milestones
        .filter((e) => e && typeof e === 'object' && typeof e.label === 'string' && e.label.trim())
        .map((e) => ({
          type: String(e.type || 'moment'),
          label: cleanSnippet(e.label, 120),
          affinity: Number.isFinite(Number(e.affinity)) ? Math.round(clamp(Number(e.affinity), 0, 100)) : affinity,
          at: Number.isFinite(Number(e.at)) ? Number(e.at) : Date.now(),
        }))
        .slice(-20)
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
    pronounPref,
    pronounAuto,
    vibe,
    recentTopics: sanitizeStringArray(mem.recentTopics, 8),
    lastIntent: typeof mem.lastIntent === 'string' ? mem.lastIntent.trim().slice(0, 48) : '',
    lastBotQuestion: typeof mem.lastBotQuestion === 'string' ? cleanSnippet(mem.lastBotQuestion, 180) : '',
    moodHistory,
    milestones,
    recentUserNorms: sanitizeStringArray(mem.recentUserNorms, 12),
    recentOpenings: sanitizeStringArray(mem.recentOpenings, 12),
    recentCoreIds: sanitizeStringArray(mem.recentCoreIds, 16),
    recentHookIds: sanitizeStringArray(mem.recentHookIds, 16),
    recentBeatIds: sanitizeStringArray(mem.recentBeatIds, 16),
    recentWeaveKeys: sanitizeStringArray(mem.recentWeaveKeys, 16),
  };
}

/* ── Strict Scene Extraction ── */
function isValidSceneCandidate(candidate) {
  const c = cleanSnippet(candidate, 72);
  if (c.length < 3 || c.length > 68) return false;
  if (/^\d+$/.test(c)) return false;
  if (SCENE_REJECT_RE.test(c)) return false;

  const words = normalizeForCompare(c).split(' ').filter(Boolean);
  if (words.length === 0 || words.length > 9) return false;
  // Must contain a genuine place noun
  if (!SCENE_PLACE_NOUN_RE.test(c) && !SCENE_PLACE_NOUN_RE.test(normalizeForCompare(c))) {
    return false;
  }
  // Reject bare single-word generic nouns like "Nhà", "Phòng", "Xe", "Đường" unless preceded by context
  if (words.length === 1 && /^(?:nha|phong|xe|duong|cho|bo|tau|cau|ho|song|dao|lop|quan|tiem|bar|home|room|park|city|town|cafe)$/.test(words[0])) {
    return false;
  }
  // Reject emotion/verb leading fragments
  if (/^(biết|nói|nghe|nghĩ|nhìn|thấy|muốn|cần|làm|ăn|ngủ|chơi|học|yêu|thương|ghét|sợ|vui|buồn|nhắc|chắc|quá|lắm|thật|đang|vừa|sẽ|rồi|chưa)(?!\p{L})/iu.test(c)) {
    return false;
  }
  if (/^(know|say|tell|think|look|see|want|need|make|eat|sleep|play|love|hate|fear|be|have|do|get|just|really|very)\b/i.test(c)) {
    return false;
  }
  return true;
}

function extractScene(text) {
  const raw = String(text || '');
  if (!raw.trim()) return '';
  const parsed = parseStructuredInput(raw);
  if (parsed.isCommand || parsed.isOoc || isGibberish(raw)) return '';

  // Idiom guards (e.g. "nước đến chân rồi mới nhảy")
  const rawFolded = stripDiacritics(raw.toLowerCase());
  if (/\b(?:nuoc den chan|den noi den chon|di den cung|noi den|nhac den|nhac toi|nghi den|nghi toi|lien quan den|lien quan toi|chac tai|chac do|tai sao)\b/.test(rawFolded)) {
    // Allow explicit *action* scene changes even if dialogue mentions an idiom
    if (parsed.actions.length === 0) return '';
  }

  // Prioritize *asterisk* stage directions, then plain narration
  const segments = [...parsed.actions, parsed.spoken].filter(Boolean);

  const movePatterns = [
    // Explicit Vietnamese movement/setting verbs + place noun phrase
    /(?:bước\s+vào|đi\s+vào|chạy\s+vào|lẻn\s+vào|ghé\s+vào|tiến\s+vào|đặt\s+chân\s+(?:đến|tới)|quay\s+về|trở\s+về|trở\s+lại|chuyển\s+(?:cảnh\s+)?(?:sang|tới|đến)|rời\s+đi\s+(?:đến|tới)|đi\s+(?:đến|tới|ra|lên|xuống)|ghé\s+qua|ghé|đến\s+quán|tới\s+quán|đang\s+ở|ở\s+tại|tại|buoc\s+vao|di\s+vao|quay\s+ve|tro\s+ve|tro\s+lai|chuyen\s+sang|dang\s+o|di\s+den|di\s+toi|ghe\s+vao)\s+([^\n.,;!?"'“”()\[\]*]{3,65})/giu,
    // Explicit "ở <place>"
    /(?<!\p{L})(?:ở|o)\s+((?:quán|tiệm|phòng|căn\s+phòng|căn\s+nhà|ngôi\s+nhà|căn\s+chòi|khu\s+rừng|khu\s+phố|lâu\s+đài|thư\s+viện|rừng|bờ\s+biển|bãi\s+biển|công\s+viên|sân\s+thượng|con\s+phố|phố|đền|chùa|học\s+viện|trường|cảng|núi|thung\s+lũng|làng|thị\s+trấn|thành\s+phố|vườn|hồ|sông|dinh\s+thự|đồi|tháp|đại\s+sảnh|nhà\s+hàng|cà\s+phê|cafe|bến\s+tàu|sân\s+bay|ga|rạp|khách\s+sạn|ban\s+công|trại|quan|phong|rung|bien|cong\s+vien|thu\s+vien|truong|san\s+thuong|ban\s+cong)\s+[^\n.,;!?"'“”()\[\]*]{2,50})/giu,
    // English scene movement/presence
    /\b(?:step(?:s|ped|ping)?\s+into|walk(?:s|ed|ing)?\s+into|enter(?:s|ed|ing)?|arrive(?:s|d)?\s+(?:at|in)|return(?:s|ed|ing)?\s+to|head(?:s|ed|ing)?\s+to|go(?:es|ing)?\s+to|went\s+to|we(?:'re|\s+are)\s+(?:at|in)|i(?:'m|\s+am)\s+(?:at|in)|sitting\s+(?:at|in)|standing\s+(?:at|in)|at\s+the|in\s+the)\s+([^\n.,;!?"'“”()\[\]*]{3,65})/gi,
  ];

  for (const seg of segments) {
    for (const regex of movePatterns) {
      regex.lastIndex = 0;
      let match;
      while ((match = regex.exec(seg)) !== null) {
        let candidate = match[1] || '';
        // Ensure we reject matches preceded immediately by non-scene uses like "chắc tại", "nhắc tới"
        const before = stripDiacritics(seg.slice(Math.max(0, match.index - 14), match.index).toLowerCase());
        if (/(?:chac|nhac|nghi|noi|lien quan|so|lo)\s*$/.test(before)) continue;

        candidate = candidate
          .replace(/\s+(?:để|và|nhưng|rồi|với|khi|nơi|mà|nếu|cùng|ngồi|đứng|chờ|nói|nhìn|uống|ăn|tìm|gặp|trò\s+chuyện|này\s+đỉnh|đỉnh\s+nóc|so|to|and|but|while|where|with|for|because|as|then)(?!\p{L}).*$/iu, '')
          .replace(/^(?:the|một|cái|về)\s+/i, '')
          .trim();
        candidate = cleanSnippet(candidate, 68);
        if (isValidSceneCandidate(candidate)) {
          return candidate.charAt(0).toLocaleUpperCase('vi-VN') + candidate.slice(1);
        }
      }
    }
  }

  return '';
}

/* ── Expanded Fact Extraction ── */
function extractUserName(text) {
  const raw = String(text || '');
  const parsed = parseStructuredInput(raw);
  if (parsed.isCommand || parsed.isOoc) return '';

  const segments = [parsed.spoken, ...parsed.actions]
    .join('\n')
    .split(/\n+|(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4);

  const patterns = [
    // Vietnamese accented & unaccented & teencode ("t ten Minh", "ten toi la Linh")
    /(?:tên(?:\s+thật)?\s+(?:của\s+)?(?:tôi|mình|em|anh|chị|tớ|ta|t|mik|tui)\s+là|(?:tôi|mình|em|anh|chị|tớ|ta|t|mik|tui)\s+tên(?:\s+là)?|hãy\s+gọi\s+(?:tôi|mình|em|anh|chị|tớ|ta|t|tui)\s+là|gọi\s+(?:tôi|mình|em|anh|chị|tớ|ta|t|tui)\s+là|ten(?:\s+that)?\s+(?:cua\s+)?(?:toi|minh|em|anh|chi|to|ta|t|mik|tui)\s+la|(?:toi|minh|em|anh|chi|to|ta|t|mik|tui)\s+ten(?:\s+la)?|goi\s+(?:toi|minh|em|anh|chi|to|ta|t|tui)\s+la)\s+([A-ZÀ-Ỹa-zà-ỹ][A-ZÀ-Ỹa-zà-ỹ0-9'’-]*(?:\s+[A-ZÀ-Ỹa-zà-ỹ][A-ZÀ-Ỹa-zà-ỹ0-9'’-]{0,20}){0,2})/iu,
    /\b(?:my\s+name\s+is|call\s+me|you\s+can\s+call\s+me|i\s+go\s+by)\s+([A-Z][A-Za-z0-9'’-]*(?:\s+[A-Z][A-Za-z0-9'’-]{0,20}){0,2})/i,
    /\b(?:i\s+am|i'm)\s+([A-Z][a-z]{1,18})(?=[,.\s!?]|$)/,
  ];

  const badTokens = new Set(['gi', 'khong', 'ko', 'nao', 'ai', 'sao', 'dau', 'chua', 'what', 'who', 'where', 'when', 'why', 'how']);

  for (const rawSeg of segments) {
    // Strip pet-naming clauses instead of discarding the entire sentence (e.g. "mình tên là Bảo Thy và nuôi con chó tên Cậu Vàng")
    const seg = rawSeg
      .replace(/(?:,\s*|\s+(?:và|với|còn|và\s+nhà\s+(?:mình|tôi|tớ|em|anh|chị|tui)\s+|nhà\s+(?:mình|tôi|tớ|em|anh|chị|tui)\s+)?)?(?:(?:có|đang|mới)\s+)?(?:nuôi\s+)?(?:một\s+|1\s+)?(?:con\s+|bé\s+|chú\s+)?(?:mèo|chó|cún|hamster|thỏ|chim|cá|thú\s+cưng|meo|cho|cun|cat|dog|pet)\b[^.,;!?]*/giu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (seg.length < 4) continue;
    if (seg.includes('?')) continue;
    if (/(?:còn\s+nhớ|có\s+nhớ|nhớ\s+(?:không|ko)|nhắc\s+lại|tên\s+(?:gì|là\s+gì)|ten\s+(?:gi|la\s+gi)|biết\s+tên|remember\s+my\s+name|what(?:'s|\s+is)\s+my\s+name)/iu.test(seg)) continue;
    if (detectMemoryRecall(seg).isRecall) continue;

    for (const re of patterns) {
      const match = seg.match(re);
      if (!match || !match[1]) continue;
      let name = cleanSnippet(match[1], 32)
        .replace(/[,.;:!?].*$/, '')
        .replace(/\s+(?:và|nhưng|rất|đang|sẽ|năm|ở|làm|học|nhé|nha|ạ|nhỉ|không|chưa|va|nhung|nam|lam|hoc|and|but|here|nice|from|pleased)(?!\p{L}).*$/iu, '')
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
  const parsed = parseStructuredInput(raw);
  if (parsed.isCommand || parsed.isOoc || isGibberish(raw) || isBackchannel(raw).isBackchannel) {
    return [];
  }

  const candidates = [];
  const pushFact = (factText, category) => {
    const cleaned = cleanSnippet(factText, 140);
    if (cleaned.length < 3) return;
    candidates.push({ text: cleaned, category });
  };

  const fullNorm = normalizeVietnamese(parsed.spoken || raw);
  const fullFolded = fullNorm.folded;

  // 1) Name
  if (role === 'user') {
    const name = extractUserName(raw);
    if (name) {
      pushFact(lang === 'en' ? `User's name is ${name}` : `Người dùng tên là ${name}`, 'name');
    }
  }

  // Split into sentence-like chunks
  const chunks = [parsed.spoken, ...parsed.actions]
    .join('\n')
    .split(/\n+|(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4);

  for (const chunk of chunks) {
    const chunkNorm = normalizeVietnamese(chunk);
    const cf = chunkNorm.folded;
    const isRecallOrQuestion = chunk.includes('?')
      || isRecallQuery(chunk)
      || isSuggestionQuestion(chunk)
      || /(?:còn\s+nhớ|nhớ\s+không|nhắc\s+lại|remember\s+(?:our|my|what|when|if)|do\s+you\s+remember|did\s+you\s+forget)/i.test(chunk);
    const isFarewell = /(?:tạm\s+biệt|ngủ\s+ngon|hẹn\s+mai\s+gặp\s+lại|hẹn\s+gặp\s+lại|goodbye|good\s+night|see\s+you\s+(?:tomorrow|later|soon)|\bbye\b)/i.test(chunk);

    if (role === 'user' && !isRecallOrQuestion) {
      // 2) Age
      const ageMatch = chunk.match(/(?:^|[\s.,;:])(?:(?:tôi|mình|em|anh|chị|tớ|mik|t)\s+)?(?:năm\s+nay\s+)?(?:(?:tôi|mình|em|anh|chị|tớ|mik|t)\s+)?(\d{1,2})\s*(?:tuổi|tuoi|years?\s+old)(?!\p{L})/iu)
        || chunk.match(/(?:sinh\s+năm|sinh\s+nam|born\s+in)\s*(\d{4})/iu);
      if (ageMatch && ageMatch[1]) {
        const val = Number(ageMatch[1]);
        if (val >= 5 && val <= 110) {
          pushFact(lang === 'en' ? `Age: ${val}` : `Tuổi: ${val}`, 'age');
        } else if (val >= 1920 && val <= 2022) {
          pushFact(lang === 'en' ? `Born in: ${val}` : `Tuổi: sinh năm ${val}`, 'age');
        }
      }

      // 3) Pet (before general preference/name so pet names never get misclassified)
      const petMatch = chunk.match(/(?:nuôi|có|nhà\s+(?:mình|tôi|em|anh|tớ)\s+(?:có\s+)?nuôi)\s+([^.,;!?]{3,70}?(?:mèo|chó|cún|hamster|thỏ|chim|cá|thú\s+cưng|meo|cho|cun|cat|dog|pet)[^.,;!?]{0,40})/iu)
        || chunk.match(/(?:bé|con)\s+(?:mèo|chó|cún|meo|cho|cun)\s+(?:nhà\s+(?:mình|tôi)\s+)?tên\s+(?:là\s+)?([A-ZÀ-Ỹa-zà-ỹ0-9'’-]{2,24})/iu)
        || chunk.match(/\bmy\s+(?:cat|dog|pet|puppy|kitten)\s+(?:is\s+named|named|'s\s+name\s+is)\s+([A-Za-z0-9'-]{2,24})/i);
      if (petMatch) {
        const petText = cleanSnippet((petMatch[0] || petMatch[1]).replace(/^(?:à|à\s+mà|này)\s+/i, ''), 90);
        pushFact(lang === 'en' ? `Pet: ${petText}` : `Thú cưng: ${petText}`, 'pet');
      }

      // 4) Birthday
      const bdayMatch = chunk.match(/(?:sinh\s+nhật|sinh\s+nhat|sn|birthday)(?:\s+(?:của\s+)?(?:mình|tôi|em|anh|tớ|mik|my))?(?:\s+(?:là|vào|ngày|ngay|is|on))*\s*(\d{1,2}\s*[\/\-]\s*\d{1,2}(?:\s*[\/\-]\s*\d{2,4})?|\d{1,2}\s+tháng\s+\d{1,2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2})/iu);
      if (bdayMatch && bdayMatch[1]) {
        pushFact(lang === 'en' ? `Birthday: ${bdayMatch[1].trim()}` : `Sinh nhật: ngày ${bdayMatch[1].trim()}`, 'birthday');
      }

      // 5) Job / School / City
      const isHobbyStatement = /(?:sở\s+thích|đam\s+mê|so\s+thich|dam\s+me)(?:\s+của\s+(?:mình|tôi|em|anh|chị|tớ|mik|tui))?\s+là/iu.test(chunk);
      const jobMatch = !isHobbyStatement
        ? chunk.match(/(?:đang\s+làm|làm\s+nghề|làm\s+việc|mình\s+là|tôi\s+là|là\s+(?:sinh\s+viên|học\s+sinh|dev|lập\s+trình\s+viên|kỹ\s+sư|bác\s+sĩ|giáo\s+viên|designer|freelancer)|học\s+(?:trường|đại\s+học|ngành|ở)|dang\s+lam|lam\s+dev|lam\s+o|sinh\s+vien|hoc\s+truong|work(?:ing)?\s+as|i(?:'m|\s+am)\s+a\s+(?:student|developer|dev|designer|teacher|engineer))\s*([^.,;!?]{2,65})/iu)
        : null;
      if (jobMatch && jobMatch[0]) {
        const jText = jobMatch[0].trim();
        // Exclude "mình là <name>" or "tôi là <emotion>"
        if (!/^(?:mình|tôi)\s+là\s+(?:[A-ZÀ-Ỹ][a-zà-ỹ]{1,14}|người\s+hay|người\s+rất|đứa)$/u.test(jText)) {
          pushFact(lang === 'en' ? `Job/Study: ${cleanSnippet(jText, 85)}` : `Nghề/học tập: ${cleanSnippet(jText, 85)}`, 'job');
        }
      }

      // City / residence fact (only when explicit city/home statement, e.g. "làm dev o Ha Noi", "sống ở Sài Gòn")
      const cityMatch = chunk.match(/(?:sống|ở|làm\s+(?:việc|dev)?\s*ở|quê\s+(?:ở|tại)|song\s+o|que\s+o|o)\s+(hà\s+nội|ha\s+noi|sài\s+gòn|sai\s+gon|tp\.?\s*hcm|hcm|đà\s+nẵng|da\s+nang|huế|hue|hải\s+phòng|hai\s+phong|cần\s+thơ|can\s+tho|đà\s+lạt|da\s+lat|nha\s+trang|vũng\s+tàu|tokyo|seoul|london|paris|new\s+york)/iu);
      if (cityMatch && cityMatch[1]) {
        pushFact(lang === 'en' ? `Location: ${cityMatch[1].trim()}` : `Nơi ở: ${cityMatch[1].trim()}`, 'location');
      }

      // 6) Exam / Deadline / Upcoming Event (exclude third-party events, broken promises, deadline vents & past tense)
      const hasChunkDiacritics = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i.test(chunk);
      const ce = chunkNorm.expanded;
      const isEventPast = /(?<!\p{L})(?:đã\s+thi|thi\s+xong|vừa\s+thi|nộp\s+xong|đã\s+nộp|da\s+thi|vua\s+thi|nop\s+xong|da\s+nop)(?!\p{L})/iu.test(`${ce} ${cf}`);
      const isDeadlineVent = /(?:áp\s+lực|stress|mệt(?:\s+mỏi)?|ngợp|ngán|chán|đuối|quá\s+tải|khổ\s+vì)\s+(?:vì\s+|với\s+|chuyện\s+)?deadline/iu.test(`${ce} ${cf}`)
        && !/(?:nộp|thi|bảo\s+vệ|thuyết\s+trình|phỏng\s+vấn|ngày\s+mai|tuần\s+sau|tuần\s+này|cuối\s+tuần)/iu.test(`${ce} ${cf}`);
      const isEventBrokenPromise = /(?:bùng\s+kèo|bung\s+keo|nuốt\s+lời|quên\s+lời\s+hứa|phá\s+lời|hứa\s+suông|hứa\s+lèo)/iu.test(`${ce} ${cf}`);
      const tpEvent = isThirdPartyContext(chunk);
      const hasFriendPossessive = /(?<!\p{L})(?:bạn\s+(?:mình|tôi|tớ|em|anh|chị)|ban\s+(?:minh|toi|to|em|anh|chi))(?!\p{L})/iu.test(`${ce} ${cf}`);
      const hasOwnEventVerb = (hasChunkDiacritics
        && /(?<!\p{L})(?:mình|tôi|tớ|em|anh|chị|ta|chúng\s+ta)\s+(?:cũng\s+|sắp\s+|phải\s+|sẽ\s+|đang\s+|có\s+(?:lịch|bài|buổi)\s+)?(?:thi|kiểm\s+tra|nộp|phỏng\s+vấn|thuyết\s+trình|bảo\s+vệ|deadline)(?!\p{L})/iu.test(ce))
        || /\b(?:minh|toi|to|em|anh|chi|ta)\s+(?:cung\s+|sap\s+|phai\s+|se\s+|dang\s+|co\s+(?:lich|bai|buoi)\s+)?(?:kiem\s+tra|nop|phong\s+van|thuyet\s+trinh|bao\s+ve|deadline)\b/.test(cf)
        || (!hasChunkDiacritics && /\b(?:minh|toi|to|em|anh|chi|ta)\s+(?:cung\s+|sap\s+|phai\s+|se\s+|dang\s+|co\s+(?:lich|bai|buoi)\s+)?thi\b(?!\s+(?:di|se|khong|ko|chac|chua|sao|thoi|nha|nhe|nhi|cung|moi|cu|het|co|van|dung|hay|vui|buon|met|dau|duoc|lam|nao|ai|gi|thich|muon)\b)/.test(cf));
      const isThirdPartyOnlyEvent = isEventBrokenPromise
        || ((tpEvent.isThirdParty || hasFriendPossessive) && !hasOwnEventVerb);

      const hasEventKeyword = /(?<!\p{L})(?:bài\s+thi|kỳ\s+thi|lịch\s+thi|thi\s+cuối\s+kỳ|thi\s+giữa\s+kỳ|thi\s+học\s+kỳ|thi\s+tốt\s+nghiệp|thi\s+đại\s+học|thi\s+môn|kiểm\s+tra|đồ\s+án|báo\s+cáo|luận\s+văn|bảo\s+vệ|thuyết\s+trình|phỏng\s+vấn|nộp\s+(?:bài|đồ\s+án|báo\s+cáo|luận\s+văn|project|slide|task)|deadline|exam|midterm|final|quiz|interview|presentation|defense|assignment)(?!\p{L})/iu.test(ce)
        || (hasChunkDiacritics && /(?<!\p{L})thi(?!\p{L})(?!\s+(?:đấu|thố|hành|công|nghiệm|đua|ảnh|nhau|dụ|vụ)(?!\p{L}))/iu.test(ce))
        || /\b(?:bai\s+thi|ky\s+thi|lich\s+thi|thi\s+cuoi\s+ky|thi\s+giua\s+ky|thi\s+hoc\s+ky|thi\s+tot\s+nghiep|thi\s+dai\s+hoc|thi\s+mon|kiem\s+tra|do\s+an|bao\s+cao|luan\s+van|thuyet\s+trinh|phong\s+van|nop\s+(?:bai|do\s+an|bao\s+cao|luan\s+van|project|slide|task)|deadline|exam|midterm|final|quiz|interview|presentation|defense|assignment)\b/.test(cf)
        || (!hasChunkDiacritics && /\b(?:minh|toi|em|anh|chi|to|ta|sap|phai|se|co\s+lich)\s+thi\b(?!\s+(?:di|se|khong|ko|chac|chua|sao|thoi|nha|nhe|nhi|cung|moi|cu|het|co|van|dung|hay|vui|buon|met|dau|duoc|lam|nao|ai|gi|thich|muon)\b)/.test(cf));

      const hasEventTime = /(?<!\p{L})(?:tuần\s+sau|tuần\s+này|cuối\s+tuần(?:\s+sau|\s+này)?|sáng\s+mai|chiều\s+mai|tối\s+mai|ngày\s+mai|mai|ngày\s+kia|mốt|thứ\s+(?:[2-7]|hai|ba|tư|năm|sáu|bảy)|chủ\s+nhật|sắp(?:\s+tới)?|tháng\s+sau|hôm\s+nay|tối\s+nay|có\s+bài|tuan\s+sau|tuan\s+nay|cuoi\s+tuan(?:\s+sau|\s+nay)?|sang\s+mai|chieu\s+mai|toi\s+mai|ngay\s+mai|ngay\s+kia|thu\s+(?:[2-7]|hai|ba|tu|nam|sau|bay)|chu\s+nhat|sap(?:\s+toi)?|thang\s+sau|hom\s+nay|toi\s+nay|co\s+bai|tomorrow|next\s+week|this\s+week|this\s+weekend|next\s+month|soon|upcoming|on\s+(?:mon|tue|wed|thu|fri|sat|sun)(?:day|sday|nesday|rsday|rday)?|have\s+(?:an?|my))(?!\p{L})/iu.test(`${ce} ${cf}`);

      if (!isEventPast && !isDeadlineVent && !isThirdPartyOnlyEvent && hasEventKeyword && hasEventTime) {
        pushFact(lang === 'en' ? `Event: ${cleanSnippet(chunk, 100)}` : `Sự kiện/lịch thi: ${cleanSnippet(chunk, 100)}`, 'event');
      }
    }

    // 7) Secrets (skip recall questions)
    if (!isRecallOrQuestion && /(?:bí\s+mật|giữ\s+kín|đừng\s+nói\s+(?:với\s+)?ai|chưa\s+từng\s+kể|nói\s+nhỏ|bi\s+mat|giu\s+kin|secret|don't\s+tell\s+anyone|between\s+us|never\s+told\s+anyone|confess)/iu.test(chunk)) {
      const cleaned = chunk.replace(/^(?:nghe\s+này|này|nói\s+nhỏ(?:\s+bí\s+mật\s+này\s+nhé)?|well|listen|hey)[,.\s:]+/iu, '');
      pushFact(cleaned, 'secret');
      continue;
    }

    // 8) Promises / plans — STRICTLY exclude third-party broken promises ("bạn bè hứa rồi bùng kèo")!
    const tp = isThirdPartyContext(chunk);
    const isThirdPartyBrokenPromise = (tp.isThirdParty && tp.subject === 'friends')
      || /(?:bùng\s+kèo|bung\s+keo|nuốt\s+lời|quên\s+lời\s+hứa|phá\s+lời|hứa\s+suông|hứa\s+lèo)/iu.test(chunk);
    if (!isRecallOrQuestion && !isFarewell && !isThirdPartyBrokenPromise) {
      if (/(?<!\p{L})(?:(?:mình|tôi|em|anh|chị|tớ|ta|t|chúng\s+ta|hai\s+ta)\s+(?:hứa|cam\s+kết|thề)|chốt\s+kèo|hẹn\s+(?:gặp|bạn|cậu|em|anh|chị|ngươi|nhau|cuối\s+tuần|tối|mai|lần\s+sau)|lần\s+sau\s+(?:sẽ|mình|tôi|chúng\s+ta)|ngày\s+mai\s+(?:mình|tôi|chúng\s+ta)\s+sẽ|cuối\s+tuần\s+(?:này\s+)?(?:mình|tôi|chúng\s+ta)\s+sẽ)(?!\p{L})/iu.test(chunk)) {
        pushFact(chunk.replace(/^(?:remember\s+that|remember\s+to|đừng\s+quên|hãy\s+nhớ)\s*[:,]?\s*/i, ''), 'promise');
        continue;
      }
      if (/\b(?:i\s+promise|promise\s+me|we\s+promised|i\s+swear|let's\s+meet|next\s+time\s+(?:i|we)|tomorrow\s+(?:i'll|we'll|i\s+will|we\s+will)|i'll\s+come\s+back|i\s+will\s+come\s+back|i'll\s+take\s+you)\b/i.test(chunk)) {
        pushFact(chunk.replace(/^(?:remember\s+that|remember\s+to|don't\s+forget)\s*[:,]?\s*/i, ''), 'promise');
        continue;
      }
    }

    // 9) Explicit "remember / đừng quên" notes
    if (!isRecallOrQuestion) {
      let m = chunk.match(/(?:đừng\s+quên|hãy\s+nhớ|nhớ\s+rằng|nhớ\s+là|ghi\s+nhớ|nhớ\s+giúp|nhắc\s+lại\s+sau)\s*[:,]?\s*(.{4,110})/iu);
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

    // 10) Gifts / items given
    const isGiftQuestion = chunk.includes('?') || isSuggestionQuestion(chunk)
      || /(?:còn\s+nhớ|có\s+nhớ|nhớ\s+(?:không|ko)|nhắc\s+lại|tặng\s+gì|đưa\s+gì|mua\s+gì|what\s+did\s+i\s+give|did\s+i\s+give)/iu.test(chunk);
    if (role === 'user' && !isGiftQuestion) {
      let m = chunk.match(/(?:tặng|đưa\s+cho|gửi\s+tặng|mua\s+cho|mang\s+cho|trao\s+cho|gửi\s+cho)\s+(?:bạn|cậu|em|anh|chị|ngươi|nàng|chàng|cô|hắn)?\s*([^.,;!?]{3,90})/iu);
      if (m && m[1]) {
        const item = m[1].trim();
        const isNoise = /^(?:gì|cái\s+gì|thứ\s+gì|điều\s+gì|món\s+gì|gì\s+cho|gì\s+nào|bạn|cậu|em|anh|chị|tôi|mình|lời|một\s+câu|cái\s+nhìn)(?!\p{L})/iu.test(item)
          || /(?:^|\s)(?:gì|không|ko|chưa|nhỉ|sao)(?:\s+(?:bạn|cậu|em|anh|chị|ngươi))?$/iu.test(item)
          || /(?:gì\s+cho\s+(?:bạn|cậu|em|anh|chị|ngươi))/iu.test(item);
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

    // 11) Hobbies (can coexist with food preference in same sentence, e.g. "thích ăn bún bò Huế và cực kỳ mê chơi guitar")
    if (role === 'user' && !isRecallOrQuestion) {
      const hobbyMatch = chunk.match(/(?:(?:sở\s+thích|đam\s+mê)(?:\s+của\s+(?:mình|tôi|em|anh|chị|tớ|mik|tui))?\s+là|(?:cực\s+kỳ\s+|rất\s+|khá\s+|siêu\s+)?(?:mê|đam\s+mê|thích\s+(?:chơi|đọc|vẽ|nghe|chụp|nấu|đi|viết|hát|xem|làm|học)|hay\s+(?:chơi|đọc|vẽ|nghe|chụp|nấu)|me\s+choi|dam\s+me))\s+([^.,;!?]{2,65})/iu);
      if (hobbyMatch && hobbyMatch[0]) {
        const hTarget = hobbyMatch[1].trim();
        if (!/(?:^|\s)(?:gì|nào|đâu|ai|em|anh|chị|bạn|cậu|mày)(?:\s|$)/iu.test(hTarget)) {
          pushFact(lang === 'en' ? `Hobby: ${cleanSnippet(hobbyMatch[0], 90)}` : `Sở thích: ${cleanSnippet(hobbyMatch[0], 90)}`, 'hobby');
        }
      }
    }

    // 12) Food/drink/general preferences & dislikes (supports commas & unaccented/teencode)
    if (role === 'user' && !isRecallOrQuestion) {
      const prefMatches = [
        chunk.match(/(?:^|[\s.,;:])((?:tôi|mình|em|anh|chị|tớ|mik|t)\s+(?:rất\s+)?(?:thích|yêu\s+thích|ghiền|thích\s+ăn|thích\s+uống|không\s+thích|ghét|sợ|dị\s+ứng\s+với|không\s+ăn\s+được|không\s+uống\s+được)\s+([^,;.!?]{2,70}))/iu),
        chunk.match(/(?:^|[,;:])\s*((?:ghét|dị\s+ứng\s+(?:với\s+)?|không\s+ăn\s+được|không\s+uống\s+được)\s+([^,;.!?]{2,50}))/iu),
      ];
      for (const m of prefMatches) {
        if (!m || !m[1] || !m[2]) continue;
        const target = m[2].trim();
        const isInterrogativePref = /(?:^|\s)(?:gì|gì\s+không|nào|đâu|ai)(?:\s|$)/iu.test(target);
        const isBotDirected = /^(?:bạn|cậu|em|anh|chị|mày|ngươi|tôi|mình|nó|hắn|cô\s+ấy|chuyện\s+đó|điều\s+đó)(?:$|\s+(?:thật\s+lòng|rất\s+nhiều|nhiều|lắm|quá|vô\s+cùng|mãi|lâu|nhất|nhé|nha|ạ|rồi))/iu.test(target);
        if (!isInterrogativePref && !isBotDirected) {
          pushFact(m[1], 'preference');
        }
      }

      // Unaccented food preference ("minh thich an bun bo", "ghet hanh la")
      if (/\b(?:thich|me|ghet|di ung)\s+(?:an|uong|bun|pho|com|matcha|latte|tra sua|ca phe|hanh|toi|ot|mam|mua|nang|guitar|piano|doc sach)\b/.test(cf)) {
        if (!candidates.some((c) => c.category === 'preference' || c.category === 'hobby')) {
          pushFact(chunk, 'preference');
        }
      }

      const enPref = chunk.match(/\b(i\s+(?:really\s+)?(?:love|like|enjoy|hate|dislike|fear)|i'm\s+(?:scared|afraid)\s+of|i'm\s+allergic\s+to|my\s+favorite\s+[a-z]+\s+is)\s+([^.,;!?]{2,80})/i);
      if (enPref && enPref[0] && enPref[2]) {
        const target = enPref[2].trim();
        const isInterrogativePref = /^(?:what|which|who|anything)\b/i.test(target);
        const isBotDirected = /^(?:you|me|him|her|them|it|this|that|everything)(?:$|\s+(?:so\s+much|a\s+lot|truly|deeply|really|too|forever|already))/i.test(target);
        if (!isInterrogativePref && !isBotDirected) {
          pushFact(enPref[0], 'preference');
        }
      }
    }
  }

  // Deduplicate within this single message while allowing preference + hobby coexistence
  const deduped = [];
  for (const c of candidates) {
    if (!deduped.some((d) => d.category === c.category && isNearDuplicate(d.text, c.text))) {
      deduped.push(c);
    }
  }
  return deduped;
}

/* ── Emotion & Affinity Engine (Shared NLP + Nuance Guards) ── */
function analyzeEmotion(text, currentMood, role, sensitivity) {
  const raw = String(text || '').trim();
  if (!raw) {
    return { mood: currentMood, affinityDelta: 0 };
  }

  const parsed = parseStructuredInput(raw);
  // Zero affinity & neutral mood preservation on slash commands, OOC, gibberish, pure pauses
  if (parsed.isCommand || parsed.isOoc || isGibberish(raw)) {
    return { mood: currentMood, affinityDelta: 0 };
  }
  const bc = isBackchannel(raw);
  if (bc.isBackchannel) {
    if (bc.kind === 'laugh') return { mood: role === 'user' ? 'happy' : currentMood, affinityDelta: role === 'user' ? 1 : 0 };
    return { mood: currentMood, affinityDelta: 0 };
  }

  const sens = clamp(Number.isFinite(Number(sensitivity)) ? Number(sensitivity) : 1.0, 0.2, 2.5);
  const norm = normalizeVietnamese(raw);
  const textExpanded = norm.expanded;
  const textFolded = norm.folded;
  const tp = isThirdPartyContext(raw);

  // Special semantic overrides checked BEFORE generic keyword scoring:
  // 1) Joy-tears ("vui phát khóc", "hạnh phúc rơi nước mắt")
  if (isJoyTears(raw)) {
    const delta = role === 'user' ? Math.max(1, Math.round(2 * sens)) : 0;
    return { mood: 'happy', affinityDelta: delta };
  }

  // 2) Sarcasm ("ổn lắm mà... cười muốn rơi nước mắt", "vui ghê cơ... *thở dài*")
  if (isSarcasm(raw)) {
    return { mood: role === 'user' ? 'worried' : currentMood, affinityDelta: 0 };
  }

  // 3) Third-party conflict / broken promise / scolding / ignored ("bạn bè hứa rồi bùng kèo", "sếp mắng", "bị bơ đẹp")
  const hasFriendConflict = tp.isThirdParty && ['friends', 'boss_work', 'family', 'school', 'other_person', 'ex'].includes(tp.subject)
    && /(?:bùng\s+kèo|bung\s+keo|mắng|mang|chửi|chui|bực|buc|giận|gian|bơ|bo\s+dep|khó\s+chịu|cay|đau\s+lòng|tổn\s+thương|hứa\s+rồi|không\s+trả\s+lời|khong\s+rep|ko\s+rep|red\s+flag)/iu.test(`${textExpanded} ${textFolded}`);
  if (hasFriendConflict) {
    return { mood: 'worried', affinityDelta: role === 'user' ? 0 : 0 };
  }

  // 4) Third-party crush ("đang crush một bạn cùng lớp") — curious/teasing, NOT romantic flirt toward bot
  if (tp.isThirdParty && (tp.subject === 'crush' || tp.subject === 'friends')
    && /\b(?:crush|thich\s+mot\s+ban|thich\s+ai|nguoi\s+minh\s+thich|red\s+flag)\b/.test(textFolded)) {
    return { mood: 'curious', affinityDelta: role === 'user' ? Math.max(1, Math.round(0.6 * sens)) : 0 };
  }

  // 5) "Em nhớ anh quá đi" / miss you
  if (isMissYou(raw)) {
    const delta = role === 'user' ? Math.max(1, Math.round(2 * sens)) : 0;
    return { mood: 'warm', affinityDelta: delta };
  }

  // 6) Food/habit dislike ("thích ăn bún bò Huế, ghét hành lá") — NOT anger!
  if (isPreferenceDislike(raw) && !DIRECT_INSULT_RE.test(raw)) {
    const delta = role === 'user' ? Math.max(1, Math.round(0.6 * sens)) : 0;
    return { mood: currentMood === 'angry' ? 'calm' : 'curious', affinityDelta: delta };
  }

  // 7) Direct insult toward bot — immediate negative affinity & angry/guarded mood
  if (role === 'user' && DIRECT_INSULT_RE.test(raw)) {
    const neg = Math.min(-1, Math.round(-2.8 * sens));
    return { mood: 'angry', affinityDelta: neg };
  }

  // 8) Negated affection directed at bot ("anh ko yêu em à", "chẳng thương gì")
  if (/(?:yêu|thương|thích|yeu|thuong|thich)\s+(?:em|anh|chị|cậu|bạn|mình|tớ|ngươi|mày)/iu.test(textExpanded)) {
    const loveMatch = /(?:yêu|thương|thích|yeu|thuong|thich)\s+(?:em|anh|chị|cậu|bạn|mình|tớ|ngươi|mày)/iu.exec(textExpanded);
    if (loveMatch && isNegatedBefore(textExpanded, loveMatch.index)) {
      return { mood: 'sad', affinityDelta: role === 'user' ? Math.min(-1, Math.round(-1 * sens)) : 0 };
    }
  }

  // 9) Upcoming exam / deadline worry ("tuần sau thi cuối kỳ, lo quá") — worried, NOT warm/promise
  if (/\b(?:thi|kiem tra|deadline|ap luc|stress)\b/.test(textFolded)
    && /\b(?:lo qua|lo lang|so qua|met|run|cang thang|ap luc|hoang)\b/.test(textFolded)) {
    return { mood: 'worried', affinityDelta: 0 };
  }

  // 10) "trời đẹp" / scenic beauty — calm/happy, NOT shy
  const scenicOnly = /\b(?:troi dep|canh dep|hoa dep|trang dep|hoang hon dep|bien dep)\b/.test(textFolded)
    && !/\b(?:em|anh|chi|cau|ban|may)\s+dep\b/.test(textFolded);
  if (scenicOnly) {
    return { mood: 'calm', affinityDelta: role === 'user' ? Math.max(0, Math.round(0.5 * sens)) : 0 };
  }

  // 11) General rule scoring using expanded + folded text & shared Unicode-safe negation
  let bestMood = currentMood;
  let bestScore = 0;
  let rawAffinity = 0;
  let softenedAnger = false;
  let sawNegatedSadness = false;
  let sawFatigue = /\b(?:met|hoi met|met moi|met xiu|buon ngu|kiet suc)\b/.test(textFolded);

  for (const rule of EMOTION_RULES) {
    let hits = 0;
    for (const pat of rule.patterns) {
      const hay = pat.flags.includes('u') ? textExpanded : textFolded;
      const m = pat.exec(hay);
      if (!m) continue;
      if (isNegatedBefore(hay, m.index)) {
        if (rule.mood === 'angry') {
          rawAffinity += 0.4;
          softenedAnger = true;
        }
        if (rule.mood === 'happy' || rule.mood === 'warm') rawAffinity -= 0.7;
        if (rule.mood === 'sad') sawNegatedSadness = true;
        continue;
      }
      hits += 1;
    }
    if (hits > 0) {
      // Avoid penalizing user when expressing third-party frustration or sadness
      const score = rule.weight + (hits - 1) * 0.9;
      if (score > bestScore) {
        bestScore = score;
        bestMood = rule.mood;
      }
      rawAffinity += rule.affinity * Math.min(hits, 2);
    }
  }

  // "mình không buồn đâu, chỉ hơi mệt thôi" -> worried/calm (NOT teasing!)
  if (sawNegatedSadness && sawFatigue) {
    return { mood: 'worried', affinityDelta: 0 };
  }

  // Question / genuine conversational nuance (no blind +1 for neutral/negative long text!)
  if (bestScore === 0 && raw.includes('?') && role === 'user') {
    bestMood = currentMood === 'angry' ? 'angry' : 'curious';
    rawAffinity += 0.5;
  } else if (bestScore === 0 && role === 'user' && raw.length >= 24 && !/\b(?:chan|xam|te|ngu|buc|gian|met|buon|khoc|lo)\b/.test(textFolded)) {
    rawAffinity += 0.45;
  }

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

  const exists = memory.facts.some((f) => f.category === cat && isNearDuplicate(f.text, cleaned));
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

/* ── Accurate Multi-Topic Memory Recall Detection ── */
export function detectMemoryRecall(text) {
  const raw = String(text || '').trim();
  if (!raw) return { isRecall: false, topic: 'general', topics: [], matches: [] };

  // Hard semantic guards first
  if (isMissYou(raw) || isSuggestionQuestion(raw)) {
    return { isRecall: false, topic: 'general', topics: [], matches: [] };
  }

  const norm = normalizeVietnamese(raw);
  const e = norm.expanded;
  const f = norm.folded;
  const hasQuestionMark = raw.includes('?');
  const hasRecallCue = /\b(con nho|ban nho|cau nho|em nho|anh nho|chi nho|nguoi nho|may nho|nho khong|nho chu|co nho|nho duoc|nhac lai|tom tat|ke lai|nho toi khong|nho minh khong|quen mat|do you remember|remember when|remember me|remember what|remember my|remember our|recall|recap|remind me|summarize|summary so far|did you forget|forgot)\b/.test(f);

  // Guard negated non-questions ("hôm nay chẳng thích gì cả")
  if (!hasQuestionMark && /\b(?:chang|khong|cha|chua)\s+thich\s+gi\b/.test(f)) {
    return { isRecall: false, topic: 'general', topics: [], matches: [] };
  }

  // Plain declarative name intro ("tôi tên là Minh", "my name is Alex") is NOT recall
  const isPlainNameIntro = /\b(ten toi la|toi ten la|minh ten la|goi toi la|my name is|call me)\b/.test(f)
    && !/\b(la gi|ten gi|khong|chu|nho|biet)\b/.test(f)
    && !hasQuestionMark
    && !hasRecallCue;
  if (isPlainNameIntro) {
    return { isRecall: false, topic: 'general', topics: [], matches: [] };
  }
  if (!hasQuestionMark && /\b(?:dung quen|hay nho|nho giu|nho lay|remember to|don t forget)\b/.test(f) && !/\b(?:con nho|nho khong|nho chu|gi nhi)\b/.test(f)) {
    return { isRecall: false, topic: 'general', topics: [], matches: [] };
  }

  // Accented pet words prevent folded preposition "cho" from colliding with "chó" (dog).
  // Unaccented matching requires clear pet phrases, never bare "cho" (or non-pet "em cho anh hỏi").
  const petAccentedRe = /(?<!\p{L})(?:chó|cún|mèo|boss|thú\s+cưng|cá|chim|hamster|thỏ)(?!\p{L})/iu;
  const petFoldedPhraseRe = /\b(?:nuoi\s+cho|con\s+cho|be\s+cho|chu\s+cho|em\s+cho(?!\s+(?:anh|em|chi|cau|ban|minh|to|may|toi|hoi|xin|biet|xem|muon|gui|dua|tang)\b)|cho\s+nha|cho\s+ten|nuoi\s+meo|con\s+meo|be\s+meo|chu\s+meo|em\s+meo|meo\s+nha|meo\s+ten|con\s+cun|be\s+cun|thu\s+cung|hamster|pet|cat|dog|puppy|kitten)\b/;
  const hasPetMention = petAccentedRe.test(e) || petFoldedPhraseRe.test(f);

  const checks = [
    {
      topic: 'pet',
      strongAccented: [
        /(?<!\p{L})(?:(?:con|bé|chú|em)\s+)?(?:chó|cún|mèo|boss|thú\s+cưng|cá|chim|hamster|thỏ)(?!\p{L}).*(?:tên\s+(?:là\s+)?gì|tên\s+gì)/iu,
        /(?<!\p{L})nhớ\s+.*(?:chó|cún|mèo|boss|thú\s+cưng|cá|chim|hamster|thỏ)(?!\p{L})/iu,
      ],
      strong: [
        /\b(?:nuoi\s+cho|con\s+cho|be\s+cho|chu\s+cho|em\s+cho(?!\s+(?:anh|em|chi|cau|ban|minh|to|may|toi|hoi|xin|biet|xem|muon|gui|dua|tang)\b)|cho\s+nha|cho\s+ten|nuoi\s+meo|con\s+meo|be\s+meo|chu\s+meo|em\s+meo|meo\s+nha|meo\s+ten|con\s+cun|be\s+cun|thu\s+cung|hamster|pet|cat|dog|puppy|kitten)\b.*\b(?:ten\s+(?:la\s+)?gi|ten\s+gi|what(?:'s|\s+is)\s+.*name)\b/,
        /\b(?:nho\s+.*(?:nuoi\s+cho|con\s+cho|be\s+cho|chu\s+cho|cho\s+nha|cho\s+ten|nuoi\s+meo|con\s+meo|be\s+meo|meo\s+nha|meo\s+ten|con\s+cun|be\s+cun|thu\s+cung|hamster|pet|cat|dog)|my\s+(?:cat|dog|pet)(?:'s)?\s+name)\b/,
      ],
      hintAccented: [petAccentedRe],
      hint: [petFoldedPhraseRe],
    },
    {
      topic: 'name',
      strong: [
        /\b(?:toi ten gi|minh ten gi|em ten gi|anh ten gi|chi ten gi|ten toi la gi|ten minh la gi|ten toi gi|ten minh gi|toi ten la gi|minh ten la gi|goi toi la gi|goi minh la gi|nho ten|biet ten toi|biet ten minh|co nho ten|ten gi|what s my name|what is my name|whats my name|who am i|what do you call me|remember my name|know my name)\b/,
      ],
      hint: [/\b(?:ten toi|toi ten|minh ten|my name)\b/],
    },
    {
      topic: 'age',
      strong: [
        /\b(?:bao nhieu tuoi|may tuoi|nho tuoi|sinh nam bao nhieu|how old am i|my age|when was i born)\b/,
      ],
      hint: [/\b(?:tuoi|sinh nam|age)\b/],
    },
    {
      topic: 'birthday',
      strong: [
        /\b(?:sinh nhat.*(?:ngay nao|khi nao|bao gio|hom nao)|nho sinh nhat|when is my birthday|my birthday)\b/,
      ],
      hint: [/\b(?:sinh nhat|birthday)\b/],
    },
    {
      topic: 'job',
      strong: [
        /\b(?:lam nghe gi|lam gi|hoc truong gi|hoc nganh gi|lam o dau|what do i do|where do i study|where do i work|my job|my major)\b/,
      ],
      hint: [/\b(?:cong viec|nghe nghiep|truong hoc|sinh vien)\b/],
    },
    {
      topic: 'exam',
      strong: [
        /\b(?:(?:tuan sau|cuoi tuan|sap toi|ngay mai)\s+(?:(?:minh|toi|em|anh|chi|to)\s+)?phai\s+lam\s+gi|thi\s+(?:mon\s+)?gi|thi\s+mon\s+nao|kiem\s+tra\s+(?:mon\s+)?gi|lich thi|bai thi|sap thi gi|deadline gi|nho lich thi|what exam|upcoming test|what do i have next week)\b/,
      ],
      hint: [/\b(?:bai thi|ky thi|kiem tra|deadline|exam|test)\b/],
    },
    {
      topic: 'secret',
      strong: [
        /\b(?:bi mat.*(?:ke|la|gi|ai)|dang thich ai|thich ai nhi|da ke bi mat|nho bi mat|my secret|what secret|who do i like|who is my crush)\b/,
      ],
      hint: [/\b(?:bi mat|giu kin|crush|secret)\b/],
    },
    {
      topic: 'gift',
      strong: [
        /\b(?:tang gi|dua gi|qua gi|vat gi|dua ban gi|tang ban gi|tang cau gi|tang em gi|tang anh gi|tang nguoi gi|da tang|da dua|tang.*luc nay|what did i give|remember what i gave|gave you earlier|the item i gave|gift i gave|present i gave)\b/,
      ],
      hint: [/\b(?:mon qua|gift|present)\b/],
    },
    {
      topic: 'promise',
      strong: [
        /\b(?:da hua|hua gi|hen gi|da hen|dinh lam gi|nho loi hua|what did we promise|what did i promise|what did we plan|remember our promise|remember our deal|our promise)\b/,
      ],
      hint: [/\b(?:loi hua|ke hoach|promise|our plan|deal)\b/],
    },
    {
      topic: 'hobby',
      strong: [
        /\b(?:thich lam gi|hay lam gi|me gi|dam me gi|nho so thich|what do i like to do|my hobby|my hobbies)\b/,
      ],
      hint: [/\b(?:dam me|hobby|hobbies)\b/],
    },
    {
      topic: 'preference',
      strong: [
        /\b(?:thich an gi|thich an mon gi|thich uong gi|toi thich gi|minh thich gi|toi ghet gi|thich cai gi|ghet cai gi|mon nao|nho toi thich|nho minh thich|what do i like|what do i hate|what s my favorite|what is my favorite|remember what i like)\b/,
      ],
      hint: [/\b(?:mon toi thich|so thich|my favorite|my preferences?|things i like|things i hate)\b/],
    },
    {
      topic: 'location',
      strong: [
        /\b(?:dang o dau|chung ta o dau|o dau roi|noi nay la dau|den dau roi|cho nao day|song o dau|nha o dau|where are we|what place is this|current location|current scene|where is this|where did we go)\b/,
      ],
      hint: [/\b(?:noi nay|o dau|cho nao|this place|location|scene)\b/],
    },
    {
      topic: 'general',
      strong: [
        /\b(?:con nho|co nho|ban nho|cau nho|em nho|anh nho|chi nho|nguoi nho|nho khong|nho chu|nhac lai|tom tat|ke lai|nho toi khong|nho minh khong|do you remember|remember when|remember me|recall|recap|remind me|summarize|summary so far|did you forget)\b/,
      ],
      hint: [],
    },
  ];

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
    // CRITICAL: when the user asks about their pet's name ("Con mèo nhà mình tên gì?"),
    // NEVER also match user `name`!
    if (check.topic === 'name' && hasPetMention && !/(?<!nha\s)\b(?:ten toi|ten minh|toi ten|my name)\b/.test(f) && !/\b(?:con toi|va minh|va toi)\s+ten\b/.test(f)) {
      continue;
    }
    // Avoid matching `job` ("lam gi") when asking "thich lam gi" (hobby) or "tuan sau phai lam gi" (exam)
    if (check.topic === 'job' && /\b(?:thich lam gi|tuan sau.*lam gi|dinh lam gi|phai lam gi)\b/.test(f)) {
      continue;
    }

    if (check.strongAccented) {
      for (const pat of check.strongAccented) {
        const m = e.match(pat);
        if (m && m[0]) {
          if (!matches.includes(m[0])) matches.push(m[0]);
          pushTopic(check.topic);
        }
      }
    }
    for (const pat of check.strong) {
      const m = f.match(pat);
      if (m && m[0]) {
        if (!matches.includes(m[0])) matches.push(m[0]);
        pushTopic(check.topic);
      }
    }
    if (hasRecallCue || (hasQuestionMark && !isPlainNameIntro)) {
      if (check.hintAccented) {
        for (const pat of check.hintAccented) {
          const m = e.match(pat);
          if (m && m[0] && (hasRecallCue || (check.topic === 'pet' && hasQuestionMark))) {
            if (!matches.includes(m[0])) matches.push(m[0]);
            pushTopic(check.topic);
          }
        }
      }
      if (check.hint) {
        for (const pat of check.hint) {
          const m = f.match(pat);
          if (m && m[0] && (hasRecallCue || (check.topic === 'pet' && hasQuestionMark))) {
            if (!matches.includes(m[0])) matches.push(m[0]);
            pushTopic(check.topic);
          }
        }
      }
    }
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
      .slice(0, 6)
      .map((f) => cleanSnippet(f.text, 70));
    parts.push(isEn
      ? `Key facts: ${topFacts.join('; ')}.`
      : `Chi tiết đáng nhớ: ${topFacts.join('; ')}.`);
  }

  if (messages.length > 0) {
    const recentUser = [...messages].reverse().find((m) => m?.role === 'user' && m?.text && !m.isError);
    const firstUser = messages.find((m) => m?.role === 'user' && m?.text && !m.isError);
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

function appendMilestone(memory, type, label) {
  if (!label) return;
  if (!Array.isArray(memory.milestones)) memory.milestones = [];
  if (memory.milestones.some((m) => m.type === type && m.label === label)) return;
  memory.milestones.push({
    type,
    label: cleanSnippet(label, 120),
    affinity: memory.affinity,
    at: Date.now(),
  });
  if (memory.milestones.length > 20) {
    memory.milestones = memory.milestones.slice(-20);
  }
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
  const lang = detectLanguage(text, 'vi');

  const addedFacts = [];
  const prevMood = memory.mood;
  const prevStage = getRelationshipStage(memory.affinity, lang);
  let sceneChanged = false;
  let moodChanged = false;
  let affinityDelta = 0;
  let pronounDetected = null;

  if (text.trim()) {
    const parsed = parseStructuredInput(text);

    // 1) User name & pronoun detection + topic/repeat tracking
    if (effectiveRole === 'user' && !parsed.isCommand) {
      const pair = detectPronounPair(text);
      if (pair && pair.confidence >= 0.65) {
        pronounDetected = pair;
        // Update auto-detected pronoun pair when confidence is high or none exists yet
        if (!memory.pronounAuto || pair.confidence >= (memory.pronounAuto.confidence || 0) - 0.1) {
          memory.pronounAuto = pair;
        }
      }

      if (!parsed.isOoc) {
        const mentioned = extractUserName(text);
        if (mentioned && mentioned !== memory.userNameMentioned) {
          memory.userNameMentioned = mentioned;
          appendMilestone(memory, 'name', lang === 'en' ? `Learned name: ${mentioned}` : `Biết tên: ${mentioned}`);
        } else if (!memory.userNameMentioned && userName && typeof userName === 'string') {
          const trimmedName = userName.trim();
          if (trimmedName.length >= 2 && text.toLowerCase().includes(trimmedName.toLowerCase())) {
            memory.userNameMentioned = trimmedName;
          }
        }

        // Update recentTopics (deduped, capped 8)
        const topics = detectTopics(text);
        if (topics.length > 0) {
          const merged = [...memory.recentTopics];
          for (const t of topics) {
            const idx = merged.indexOf(t);
            if (idx !== -1) merged.splice(idx, 1);
            merged.push(t);
          }
          memory.recentTopics = merged.slice(-8);
        }

        // Track semantic repeat key for user messages (skip backchannels & gibberish)
        if (!isBackchannel(text).isBackchannel && !isGibberish(text)) {
          const rKey = normalizeRepeatKey(text);
          if (rKey && rKey.length >= 2) {
            memory.recentUserNorms = [...memory.recentUserNorms, rKey].slice(-12);
          }
        }
      }
    }

    // Track last question asked by the bot for multi-turn continuity
    if (effectiveRole === 'assistant' && text.includes('?')) {
      const qMatch = text.match(/[^.!?\n*]*\?/g);
      if (qMatch && qMatch.length > 0) {
        memory.lastBotQuestion = cleanSnippet(qMatch[qMatch.length - 1], 160);
      }
    }

    // 2) Scene / location detection (strict!)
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
      appendMilestone(memory, 'scene', lang === 'en' ? `Moved to ${newScene}` : `Chuyển cảnh: ${newScene}`);
    }

    // 3) Persistent facts
    const extracted = extractFacts(text, effectiveRole, lang);
    for (const item of extracted) {
      const added = appendFactInternal(memory, item.text, item.category);
      if (added) {
        addedFacts.push(added);
        if (['gift', 'promise', 'secret', 'pet', 'birthday'].includes(added.category)) {
          appendMilestone(memory, added.category, added.text);
        }
      }
    }

    // 4) Emotion & affinity transition
    const emo = analyzeEmotion(text, memory.mood, effectiveRole, sensitivity);
    if (emo.mood !== memory.mood) {
      memory.mood = emo.mood;
      moodChanged = true;
    }
    if (moodChanged || (effectiveRole === 'user' && memory.moodHistory.length === 0)) {
      memory.moodHistory = [...memory.moodHistory, { mood: memory.mood, at: Date.now() }].slice(-12);
    }
    const prevAffinity = memory.affinity;
    memory.affinity = Math.round(clamp(memory.affinity + emo.affinityDelta, 0, 100));
    affinityDelta = memory.affinity - prevAffinity;
  }

  const newStage = getRelationshipStage(memory.affinity, lang);
  const stageChanged = newStage.key !== prevStage.key;
  if (stageChanged) {
    appendMilestone(
      memory,
      'stage',
      lang === 'en'
        ? `Relationship reached: ${newStage.label}`
        : `Quan hệ tiến tới: ${newStage.label}`,
    );
  }

  if (chat && typeof chat === 'object') {
    chat.memory = memory;
  }

  // 5) Rolling local summary auto-update so summary stays fresh & never stale on affinity/msg count
  const msgCount = Array.isArray(chat?.messages) ? chat.messages.length : 0;
  const shouldAutoSummarize = !memory.summary
    || addedFacts.length > 0
    || sceneChanged
    || stageChanged
    || moodChanged
    || affinityDelta !== 0
    || (effectiveRole === 'assistant' && msgCount > 0 && msgCount % 4 === 0);

  if (shouldAutoSummarize && msgCount >= 1) {
    memory.summary = buildLocalSummary(chat, bot, lang);
  }

  return {
    memory,
    addedFacts,
    moodChanged,
    prevMood,
    affinityDelta,
    stageChanged,
    prevStage,
    newStage,
    sceneChanged,
    pronounDetected,
  };
}

export function formatMemoryForPrompt(bot, chat, opts = {}) {
  if (!chat || typeof chat !== 'object') return '';
  const mem = normalizeMemory(chat.memory, bot);
  const stage = getRelationshipStage(mem.affinity, 'en');
  const moodInfo = MOOD_META[mem.mood] || MOOD_META.calm;
  const pronoun = resolvePronounConfig(mem.pronounPref, mem.pronounAuto, opts?.stageDefault);
  const vibeObj = VIBE_OPTIONS.find((v) => v.key === mem.vibe) || VIBE_OPTIONS[0];
  const tod = getTimeOfDayVi(opts?.now);
  const msgCount = Array.isArray(chat?.messages) ? chat.messages.length : 0;

  // Keep summary affinity & message count strictly synced with live memory!
  let summaryText = mem.summary ? mem.summary.trim() : '';
  if (summaryText) {
    summaryText = summaryText
      .replace(/\(\d{1,3}\/100\)/g, `(${mem.affinity}/100)`)
      .replace(/Diễn biến \(\d+ tin\)/g, `Diễn biến (${msgCount} tin)`)
      .replace(/Progress \(\d+ msgs\)/g, `Progress (${msgCount} msgs)`);
  }

  const lines = [
    '[STORY MEMORY & STATE]',
    `- Relationship stage: ${stage.label} (${mem.affinity}/100)`,
    `- Current mood: ${moodInfo.emoji} ${moodInfo.labelEn} / ${moodInfo.labelVi} (tone: ${moodInfo.tone})`,
    `- Active Vietnamese pronoun pair (xưng hô): bot calls self "${pronoun.self}", calls user "${pronoun.other}" (source: ${mem.pronounPref !== 'auto' ? mem.pronounPref : (mem.pronounAuto ? 'auto-detected' : 'default')})`,
    `- Conversation vibe: ${vibeObj.labelEn} / ${vibeObj.label} — ${vibeObj.desc}`,
    `- Current time context: ${tod.label} (${tod.key}) — ${tod.hint}`,
  ];

  if (mem.userNameMentioned) {
    lines.push(`- User's in-story name (takes PRECEDENCE over profile name if different): ${mem.userNameMentioned}`);
  }
  if (mem.scene) {
    lines.push(`- Active scene / location: ${mem.scene}`);
  }
  if (mem.recentTopics.length > 0) {
    lines.push(`- Recent conversation topics: ${mem.recentTopics.join(', ')}`);
  }
  if (mem.lastBotQuestion) {
    lines.push(`- Bot's previous open question: ${mem.lastBotQuestion}`);
  }
  if (mem.pinnedNotes && mem.pinnedNotes.trim()) {
    lines.push(`- Pinned notes (HIGHEST PRIORITY, never contradict): ${mem.pinnedNotes.trim()}`);
  }
  if (summaryText) {
    lines.push(`- Rolling plot summary: ${summaryText}`);
  }
  if (mem.facts.length > 0) {
    const ordered = [...mem.facts]
      .sort((a, b) => (FACT_PRIORITY[b.category] || 50) - (FACT_PRIORITY[a.category] || 50))
      .slice(0, 24);
    lines.push('- Remembered facts:');
    for (const f of ordered) {
      lines.push(`  • [${f.category}] ${f.text}`);
    }
  }
  lines.push('Stay consistent with this memory, active Vietnamese pronouns, vibe, current scene, relationship closeness, and emotional tone.');

  return lines.join('\n');
}
