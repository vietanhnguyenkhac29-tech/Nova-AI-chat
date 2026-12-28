/* ═══════════════════════════════════════════════════
   NOVA AI v3.3 — Pure Vietnamese NLP & Discourse Core
   Zero DOM dependency so Node tests & browser ES modules share one engine.
   ═══════════════════════════════════════════════════ */

const VI_DIACRITIC_RE = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

const COMBINING_MARKS_RE = /[\u0300-\u036f]/g;

/* Unambiguous unaccented Vietnamese words, pronouns, particles & teencode.
   Deliberately excludes English collisions such as: an, to, in, no, do, be, he, me, my, a, o, u, i, co, ha, ok, hi. */
const VI_UNACCENTED_TOKENS = new Set([
  'em', 'anh', 'chi', 'cau', 'minh', 'tao', 'may', 'ban', 'chao', 'xin',
  'oi', 'nha', 'nhe', 'nhi', 'vay', 'nua', 'chu', 'day', 'nay', 'kia',
  'khong', 'ko', 'kh', 'hk', 'hok', 'khum', 'chx', 'chua', 'roi', 'dc', 'duoc',
  'mik', 'mk', 'mh', 'mn', 'mng', 'cx', 'ntn', 'trc', 'bik', 'ny', 'nyc', 'ck', 'vk',
  'vl', 'vcl', 'vkl', 'dr', 'mun', 'lm', 'dg', 'nt', 'bn', 'ngta', 'dth', 'bth',
  'buon', 'vui', 'met', 'yeu', 'ghet', 'thuong', 'nho', 'ngai', 'doi', 'ghen',
  'xiu', 'coc', 'quao', 'xam', 'cay', 'chui', 'ngu', 'com', 'qua', 'lam',
  'gi', 'sao', 'dau', 'hom', 'mai', 'muon', 'thay', 'biet', 'noi', 'nghe',
  'ngon', 'dep', 'xinh', 'xau', 'hoai', 'cung', 'rat', 'hoi', 'thoi', 'het',
  'tam', 'su', 'nguoi', 'chuyen', 'nhieu', 'it', 'tuyet', 'dinh', 'chua',
  'hoc', 'choi', 'uong', 'trai', 'gai', 'meo', 'cho', 'ten', 'tuoi', 'ngay',
  'thang', 'nam', 'tuan', 'sang', 'trua', 'chieu', 'toi', 'dem', 'khuya',
  'troi', 'mua', 'nang', 'gio', 'lanh', 'nong', 'nhac', 'phim', 'truyen',
  'banh', 'pho', 'bun', 'sua', 'tra', 'phe', 'kem', 'nuong', 'lau',
  'di', 've', 'den', 'tai', 'vi', 'nhung', 'ma', 'thi', 'voi', 'cho',
  'cua', 'tren', 'duoi', 'trong', 'ngoai', 'truoc', 'sau', 'giua',
  'huhu', 'uhm', 'zui', 'pun', 'bun', 'iu', 'thuog', 'thoy', 'thui', 'hiu',
]);

const VI_UNACCENTED_PHRASES = [
  /\ban\s+com\b/i,
  /\bdi\s+ngu\b/i,
  /\bdi\s+an\b/i,
  /\bdi\s+choi\b/i,
  /\bdi\s+hoc\b/i,
  /\bdi\s+lam\b/i,
  /\bten\s+gi\b/i,
  /\bco\s+nho\b/i,
  /\bcon\s+nho\b/i,
  /\bnho\s+ko\b/i,
  /\bnho\s+khong\b/i,
  /\bnho\s+qua\b/i,
  /\bcam\s+on\b/i,
  /\bngu\s+ngon\b/i,
  /\btam\s+biet\b/i,
  /\bxin\s+chao\b/i,
  /\btut\s+mood\b/i,
  /\bchua\s+lanh\b/i,
  /\bbo\s+dep\b/i,
  /\bbi\s+bo\b/i,
  /\bim\s+re\b/i,
  /\bsao\s+z\b/i,
  /\bnhu\s+z\b/i,
  /\bcx\s+bt\b/i,
  /\bko\s+rep\b/i,
  /\bchua\s+rep\b/i,
  /\bsinh\s+nhat\b/i,
  /\bnuoi\s+(?:con|be)\b/i,
  /\bqua\s+troi\b/i,
  /\bmet\s+qua\b/i,
  /\bbuon\s+qua\b/i,
  /\bvui\s+qua\b/i,
  /\ban\s+j\b/i,
  /\blam\s+j\b/i,
];

const EN_STRONG_TOKENS = new Set([
  'the', 'and', 'is', 'are', 'was', 'were', 'have', 'has', 'had', 'been',
  'you', 'your', 'yours', 'my', 'mine', 'we', 'our', 'they', 'their', 'she', 'her', 'his', 'him', 'its',
  'with', 'that', 'this', 'these', 'those', 'what', 'where', 'when', 'why', 'how', 'who', 'which',
  'doing', 'today', 'tomorrow', 'yesterday', 'morning', 'evening', 'night', 'good', 'bad',
  'feel', 'feeling', 'think', 'know', 'want', 'need', 'like', 'love', 'hate',
  'really', 'very', 'much', 'just', 'about', 'from', 'for', 'into', 'out', 'over',
  'please', 'sorry', 'thanks', 'thank', 'going', 'coming', 'will', 'would', 'could', 'should',
  'cant', 'dont', 'didnt', 'isnt', 'arent', 'wont', 'im', 'youre', 'thats', 'whats',
  'hello', 'hey', 'hi', 'bye', 'goodbye', 'okay', 'sure', 'yeah', 'yes', 'nope',
  'am', 'not', 'but', 'because', 'if', 'there', 'here', 'always', 'never', 'maybe',
]);

/* Direct, unambiguous teencode substitutions (applied with Unicode word boundaries). */
const TEENCODE_MAP = [
  ['khong', 'không'],
  ['khg', 'không'],
  ['khum', 'không'],
  ['hok', 'không'],
  ['hong', 'không'],
  ['hông', 'không'],
  ['hổng', 'không'],
  ['hem', 'không'],
  ['ko', 'không'],
  ['kh', 'không'],
  ['hk', 'không'],
  ['dc', 'được'],
  ['đc', 'được'],
  ['duoc', 'được'],
  ['ntn', 'như thế nào'],
  ['mik', 'mình'],
  ['mink', 'mình'],
  ['mjh', 'mình'],
  ['mk', 'mình'],
  ['mh', 'mình'],
  ['mng', 'mọi người'],
  ['mn', 'mọi người'],
  ['cx', 'cũng'],
  ['cg', 'cũng'],
  ['trc', 'trước'],
  ['bik', 'biết'],
  ['bjk', 'biết'],
  ['bít', 'biết'],
  ['bíc', 'biết'],
  ['nyc', 'người yêu cũ'],
  ['ny', 'người yêu'],
  ['ck', 'chồng'],
  ['vk', 'vợ'],
  ['chx', 'chưa'],
  ['đr', 'đúng rồi'],
  ['vl', 'vãi'],
  ['vcl', 'vãi'],
  ['vkl', 'vãi'],
  ['vđ', 'vãi'],
  ['vler', 'vãi'],
  ['mun', 'muốn'],
  ['đg', 'đang'],
  ['dg', 'đang'],
  ['đag', 'đang'],
  ['lm', 'làm'],
  ['lmj', 'làm gì'],
  ['ngta', 'người ta'],
  ['sn', 'sinh nhật'],
  ['sv', 'sinh viên'],
  ['hs', 'học sinh'],
  ['gv', 'giáo viên'],
  ['cty', 'công ty'],
  ['gdinh', 'gia đình'],
  ['bthg', 'bình thường'],
  ['bth', 'bình thường'],
  ['nch', 'nói chuyện'],
  ['dthw', 'dễ thương'],
  ['dth', 'dễ thương'],
  ['dtrai', 'đẹp trai'],
  ['đtrai', 'đẹp trai'],
  ['xink', 'xinh'],
  ['zui', 'vui'],
  ['zậy', 'vậy'],
  ['zì', 'gì'],
  ['pun', 'buồn'],
  ['pùn', 'buồn'],
  ['bùn', 'buồn'],
  ['mẹt', 'mệt'],
  ['iu', 'yêu'],
  ['thuog', 'thương'],
  ['nhìu', 'nhiều'],
  ['lém', 'lắm'],
  ['thoy', 'thôi'],
  ['thui', 'thôi'],
  ['ngok', 'ngốc'],
  ['hpbd', 'chúc mừng sinh nhật'],
  ['helo', 'chào'],
  ['hlo', 'chào'],
  ['g9', 'ngủ ngon'],
  ['tks', 'cảm ơn'],
  ['thx', 'cảm ơn'],
  ['ak', 'à'],
  ['àk', 'à'],
  ['đt', 'điện thoại'],
  ['clg', 'cái gì'],
  ['uhm', 'ừ'],
  ['ừm', 'ừ'],
  ['ờm', 'ờ'],
  ['qúa', 'quá'],
  ['trùi', 'trời'],
];

const TEENCODE_RE = new RegExp(
  `(?<![\\p{L}\\d'’@#-])(${TEENCODE_MAP.map(([k]) => k).join('|')})(?![\\p{L}\\d'’@#-])`,
  'giu',
);
const TEENCODE_LOOKUP = new Map(TEENCODE_MAP);

export function stripDiacritics(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(COMBINING_MARKS_RE, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

function collapseElongations(text) {
  // Collapse 3+ consecutive identical letters (e.g. buồn->buồnn->buồn, vuiii->vui),
  // keeping punctuation (... / !!!), digits, and double letters in English words intact.
  return String(text || '').replace(/(\p{L})\1{2,}/gu, (full, ch) => {
    // Preserve laughter tokens like kkk
    if (ch.toLowerCase() === 'k') return full;
    return ch;
  });
}

function hasVietnameseContext(raw) {
  const s = String(raw || '');
  if (VI_DIACRITIC_RE.test(s)) return true;
  const low = stripDiacritics(s.toLowerCase());
  if (VI_UNACCENTED_PHRASES.some((re) => re.test(low))) return true;
  const words = low.split(/[^a-z0-9]+/).filter(Boolean);
  let viHits = 0;
  let enHits = 0;
  for (const w of words) {
    if (VI_UNACCENTED_TOKENS.has(w)) viHits += 1;
    if (EN_STRONG_TOKENS.has(w)) enHits += 1;
  }
  return viHits >= 1 && viHits >= enHits;
}

export function normalizeVietnamese(text) {
  const original = String(text || '');
  const lower = original.toLowerCase().trim();
  if (!lower) {
    return {
      original,
      lower: '',
      expanded: '',
      folded: '',
      tokens: [],
      foldedTokens: [],
    };
  }

  let working = collapseElongations(lower);
  // Protect multi-word Vietnamese greetings/phrases before token pass
  working = working
    .replace(/(?<!\p{L})(?:hế\s*lô|hê\s*lô)(?!\p{L})/giu, 'chào')
    .replace(/(?<!\p{L})tr\s+oi(?!\p{L})/giu, 'trời ơi')
    .replace(/(?<!\p{L})tr\s+ơi(?!\p{L})/giu, 'trời ơi')
    .replace(/(?<!\p{L})tại\s+s(?!\p{L})/giu, 'tại sao')
    .replace(/(?<!\p{L})vì\s+s(?!\p{L})/giu, 'vì sao')
    .replace(/(?<!\p{L})mấy\s+h(?!\p{L})/giu, 'mấy giờ')
    .replace(/(?<!\p{L})bây\s+h(?!\p{L})/giu, 'bây giờ')
    .replace(/(?<!\p{L})đc\s+ko(?!\p{L})/giu, 'được không')
    .replace(/(?<!\p{L})dc\s+ko(?!\p{L})/giu, 'được không');

  const vnContext = hasVietnameseContext(original) || TEENCODE_RE.test(working);
  TEENCODE_RE.lastIndex = 0;

  // Apply core unambiguous teencode map (skip `hong` when clearly English name/place like "hong kong")
  working = working.replace(TEENCODE_RE, (match, word, offset, src) => {
    const key = word.toLowerCase();
    // Never turn "Hong Kong" into "không Kong"
    if (key === 'hong' && /^\s+kong\b/i.test(src.slice(offset + match.length))) {
      return match;
    }
    // Only expand `kh`, `hk`, `dg`, `lm`, `nt`, `ck`, `vk`, `dr`, `mk`, `mh`, `mn`, `bn`, `bt` safely
    if (key === 'dr' && /\.\s*[A-ZÀ-Ỹ]/.test(original.slice(offset + match.length - 1, offset + match.length + 4))) {
      return match;
    }
    if (['kh', 'hk', 'dg', 'lm', 'nt', 'ck', 'vk', 'mk', 'mh', 'mn', 'ak', 'sg', 'gn'].includes(key) && !vnContext) {
      return match;
    }
    return TEENCODE_LOOKUP.get(key) || match;
  });

  if (vnContext) {
    // dr -> đúng rồi (only when NOT "Dr. Name" / "dr. name")
    working = working.replace(/(?<![\p{L}\d.])dr(?![\p{L}\d.])/giu, 'đúng rồi');

    // bt -> bình thường vs biết based on context
    working = working.replace(/(?<![\p{L}\d])bt(?![\p{L}\d])/giu, (_m, offset, src) => {
      const before = src.slice(Math.max(0, offset - 16), offset);
      const after = src.slice(offset + 2, offset + 12);
      if (/(?:cũng|vẫn|thấy|hơi|rất|khá|cx|nói)\s+$/i.test(before) || /^\s*(?:mà|thôi|nhỉ|lắm|thật)/i.test(after)) {
        return 'bình thường';
      }
      if (/(?:không|chưa|đâu|có|ai|sao|sao mà|tôi|tớ|mình|em|anh|t|m|cậu|bạn)\s+$/i.test(before)) {
        return 'biết';
      }
      return 'biết';
    });

    // bit -> biết ONLY in Vietnamese negation/pronoun context (never English "a bit")
    working = working.replace(/(?<![\p{L}\d])bit(?![\p{L}\d])/giu, (match, offset, src) => {
      const before = src.slice(Math.max(0, offset - 18), offset);
      if (/(?:^|\s)(?:a|little|tiny|every|one)\s+$/i.test(before)) return match;
      if (/(?:không|chưa|đâu|có|ai|mình|tôi|tớ|em|anh|t|m|cậu|bạn|để|cho)\s+$/i.test(before)) {
        return 'biết';
      }
      return match;
    });

    // bn -> bao nhiêu (after qty words / before question mark) vs bạn
    working = working.replace(/(?<![\p{L}\d])bn(?![\p{L}\d])/giu, (_m, offset, src) => {
      const before = src.slice(Math.max(0, offset - 16), offset);
      const after = src.slice(offset + 2, offset + 16);
      if (/(?:mất|là|tới|đến|giá|còn|cỡ|khoảng|được|hết|tầm|bao)\s+$/i.test(before)
        || /^\s*(?:tuổi|tiền|lâu|lần|ngày|tháng|năm|giờ|phút|người|cái|món|đồng|k|trăm|nghìn|triệu)/i.test(after)) {
        return 'bao nhiêu';
      }
      return 'bạn';
    });

    // rep -> trả lời ONLY in Vietnamese messaging context
    working = working.replace(/(?<![\p{L}\d])rep(?![\p{L}\d])/giu, (match, offset, src) => {
      const before = src.slice(Math.max(0, offset - 16), offset);
      const after = src.slice(offset + 3, offset + 18);
      if (/(?:không|chưa|lâu|chậm|quên|chịu|biết|nhớ|muốn|ngại|lười|cần)\s+$/i.test(before)
        || /^\s*(?:tin|ib|inbox|nhanh|chậm|đi|nha|nhé|lại|giúp|em|anh|mình|tớ|cậu|bạn|tao|mày)/i.test(after)) {
        return 'trả lời';
      }
      return match;
    });

    // vs -> với (not English sports "A vs B" when English dominates — we're inside vnContext)
    working = working.replace(/(?<![\p{L}\d.])vs(?![\p{L}\d.])/giu, 'với');

    // ms -> mới (skip numeric units like "100 ms" or "Ms. Anna")
    working = working.replace(/(?<!\d\s)(?<![\p{L}\d])ms(?![\p{L}\d.])/giu, 'mới');

    // nc -> nói chuyện (in VN context)
    working = working.replace(/(?<![\p{L}\d])nc(?![\p{L}\d])/giu, 'nói chuyện');

    // uk -> ừ (only when not English "the uk" / "in uk")
    working = working.replace(/(?<![\p{L}\d])uk(?![\p{L}\d])/giu, (match, offset, src) => {
      const before = src.slice(Math.max(0, offset - 10), offset);
      if (/(?:the|in|from|to|of)\s+$/i.test(before)) return match;
      return 'ừ';
    });

    // wa -> quá (in VN context)
    working = working.replace(/(?<![\p{L}\d])wa(?![\p{L}\d])/giu, 'quá');

    // Single-letter Vietnamese teencode — carefully context-guarded
    // j -> gì
    working = working.replace(/(?<![\p{L}\d'’@#/.-])j(?![\p{L}\d'’@#/.-])/giu, 'gì');

    // k -> không (never inside 4k, ok, k-pop)
    working = working.replace(/(?<![\p{L}\d'’@#-])k(?![\p{L}\d'’@#-])/giu, 'không');

    // r -> rồi (standalone after a Vietnamese word or at clause end, never after Mr./Dr.)
    working = working.replace(/(?<![\p{L}\d'’@#-])r(?![\p{L}\d'’@#-])/giu, (match, offset, src) => {
      const after = src.slice(offset + 1, offset + 4);
      if (/^[&.]/.test(after)) return match;
      return 'rồi';
    });

    // z -> vậy (in VN context)
    working = working.replace(/(?<![\p{L}\d'’@#-])z(?![\p{L}\d'’@#-])/giu, 'vậy');

    // v -> vậy (strictly after interrogative/clause cues or before final particles)
    working = working.replace(/(?<![\p{L}\d'’@#-])v(?![\p{L}\d'’@#-])/giu, (match, offset, src) => {
      const before = src.slice(Math.max(0, offset - 18), offset);
      const after = src.slice(offset + 1, offset + 12);
      if (/(?:sao|thế|như|gì|đó|đâu|chưa|rồi|lắm|quá|ai|mà|đúng|thật|buồn|vui|mệt|im\s+re)\s+$/i.test(before)
        || /^\s*(?:à|hả|nhỉ|nha|nhé|ạ|thì|là|mà|thôi|[\s.,!?…]|$)/i.test(after)) {
        if (/^\s*\./.test(after) && /\bv\.v\b/i.test(src.slice(offset, offset + 4))) return match;
        if (/(?:gta|gen|model|version|type|class|plan|vitamin)\s+$/i.test(before)) return match;
        return 'vậy';
      }
      return match;
    });

    // t -> tôi (only clearly pronoun slot, never t-shirt / don't / acronyms)
    working = working.replace(/(?<![\p{L}\d'’@#-])t(?![\p{L}\d'’@#-])/gu, (match, offset, src) => {
      const before = src.slice(Math.max(0, offset - 18), offset);
      const after = src.slice(offset + 1, offset + 18);
      if (/(?:don|can|won|isn|aren|didn|doesn|haven|hasn|wasn|weren|shouldn|wouldn|couldn|it|that|what|who|let)\s*['’]?$/i.test(before)) {
        return match;
      }
      if (/^(?:shirt|rex|bone)\b/i.test(after.trim())) return match;
      if (offset === 0
        || /(?:^|[\s.,!?;:(*"“])(?:với|cho|của|nhớ|mà|nếu|khi|tại|vì|nhưng|và|còn|chỉ|giúp|biết|hỏi|thấy|nghe|yêu|thương|ghét|cùng|gọi|này|ơi|mày|m)\s*$/i.test(before)
        || /^\s*(?:tên|đang|tặng|có|không|chưa|cũng|mới|đã|sẽ|muốn|thấy|buồn|vui|mệt|yêu|ghét|thích|nhớ|biết|nói|làm|ăn|ngủ|đi|về|ở|bị|là|rất|hơi|chỉ|cần|sợ|lo|nhắn|hứa|gửi|với|và|ơi|à|nhỉ|nhé|nha|đâu|đây|rồi|nè|mà)(?!\p{L})/iu.test(after)
        || /(?:^|[,.;:!?]\s*)$/i.test(before)) {
        return 'tôi';
      }
      return match;
    });

    // m -> mày (only when paired with t/tôi/tao or clearly VN pronoun slot, never units like 5m)
    working = working.replace(/(?<![\p{L}\d'’@#-])m(?![\p{L}\d'’@#-])/gu, (match, offset, src) => {
      const before = src.slice(Math.max(0, offset - 18), offset);
      const after = src.slice(offset + 1, offset + 18);
      if (/(?:\d|a\.|p\.|i['’])\s*$/i.test(before)) return match;
      const hasPeer = /(?<!\p{L})(?:tao|tôi|mày|ơi|với|cho|của|nhớ)(?!\p{L})/iu.test(src);
      if (hasPeer
        || /^\s*(?:ơi|đang|có|không|chưa|cũng|mới|đã|sẽ|muốn|thấy|buồn|vui|mệt|yêu|ghét|thích|nhớ|biết|nói|làm|ăn|ngủ|đi|về|ở|bị|là|tên|sao|đâu|này|thì|mà|đấy|nhé|nha|à)(?!\p{L})/iu.test(after)
        || /(?:với|cho|của|nhớ|bảo|nói|hỏi|nhìn|đợi|chờ|gọi|tặng|giúp|về)\s+$/i.test(before)) {
        return 'mày';
      }
      return match;
    });

    // Also normalize unaccented `nguoi`? No, ambiguous; rely on folded matching!
    // Normalize `ko` remnants that appeared inside multi-word patterns
    working = working.replace(/\s+/g, ' ').trim();
  } else {
    working = working.replace(/\s+/g, ' ').trim();
  }

  const folded = stripDiacritics(working)
    .replace(/[^\p{L}\p{N}\s']/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const tokens = working
    .replace(/[^\p{L}\p{N}\s']/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const foldedTokens = folded ? folded.split(' ') : [];

  return {
    original,
    lower,
    expanded: working,
    folded,
    tokens,
    foldedTokens,
  };
}

export function detectLanguage(text, fallback = 'vi') {
  const sample = String(text || '').trim();
  if (!sample) return fallback;

  // Strip *actions* or check whole string — either carrying VN diacritics means Vietnamese
  if (VI_DIACRITIC_RE.test(sample)) return 'vi';

  const low = stripDiacritics(sample.toLowerCase());
  const words = low.split(/[^a-z0-9]+/).filter(Boolean);
  if (words.length === 0) return fallback;

  let vnHits = 0;
  let enHits = 0;
  const seenVn = new Set();

  for (const re of VI_UNACCENTED_PHRASES) {
    if (re.test(low)) vnHits += 2;
  }
  for (const w of words) {
    if (VI_UNACCENTED_TOKENS.has(w)) {
      if (!seenVn.has(w)) {
        seenVn.add(w);
        vnHits += 1;
      }
    }
    if (EN_STRONG_TOKENS.has(w)) enHits += 1;
  }

  // Catch short mixed greetings like "hi em", "bye anh", "hello cau", "hey ban oi"
  if (vnHits >= 1 && words.length <= 5 && enHits <= 2) return 'vi';
  if (vnHits >= 2 && vnHits >= enHits * 0.6) return 'vi';
  if (enHits >= 2 && vnHits === 0) return 'en';
  if (enHits >= 4 && vnHits <= 1) return 'en';
  if (enHits === 1 && vnHits === 0) {
    // Lone greeting like "hi", "hello", "hey", "ok", "bye" stays fallback unless clear sentence
    if (/^(?:ok|oke|okay|oki|hi|hey|hello|bye|hmm|uh|um|haha|hihi|hehe|lol|wow|cool|nice)$/i.test(words[0]) && words.length === 1) {
      return fallback;
    }
    return 'en';
  }
  return vnHits > 0 ? 'vi' : fallback;
}

/* ── Shared Unicode-safe Negation Engine ── */
export const NEGATION_RE = /(?<!\p{L})(?:không|ko|k|kh|hk|hok|khong|khum|chẳng|chang|chả|cha|chưa|chx|chua|đừng|đéo|deo|not|don't|dont|never|no|hardly|barely|isn't|aren't|won't|can't|didn't|doesn't|haven't)(?!\p{L})/giu;

const CLAUSE_SPLIT_RE = /[,;.!?\n]+|(?<!\p{L})(?:nhưng|mà|tuy nhiên|nhưng mà|chỉ|but|however|though)(?!\p{L})/iu;
const NEGATION_NON_ADVERB_RE = /(?<!\p{L})(?:đúng|dùng|vui|buồn|thích|yêu|ghét|lắm|quá|rồi|chưa)(?!\p{L})/iu;

export function isNegatedBefore(text, index) {
  const src = String(text || '');
  if (!src || index <= 0) return false;
  const rawBefore = src.slice(Math.max(0, index - 40), index);
  // Stop at the nearest clause boundary so negation in clause 1 never leaks into clause 2
  const parts = rawBefore.split(CLAUSE_SPLIT_RE);
  const clauseBefore = parts[parts.length - 1] || '';
  if (!clauseBefore.trim()) return false;

  // Check for negation tokens with at most 2 short intervening words
  const tokens = clauseBefore.trim().split(/\s+/).filter(Boolean);
  const windowTokens = tokens.slice(-4);
  const windowText = windowTokens.join(' ');

  let negCount = 0;
  NEGATION_RE.lastIndex = 0;
  let m;
  while ((m = NEGATION_RE.exec(windowText)) !== null) {
    const tok = m[0].toLowerCase();
    // Skip "k" inside English/numeric contexts already excluded by lookbehind/lookahead
    // Skip "no" when it's clearly Vietnamese "nó" in accented text (already distinct: "no" vs "nó")
    // Skip "cha" when followed by "mẹ" (father & mother!)
    if (tok === 'cha') {
      const rest = windowText.slice(m.index + m[0].length).trim();
      if (/^(?:mẹ|me)(?!\p{L})/iu.test(rest)) continue;
    }
    // Skip "no" in Vietnamese "ăn no" / "no nê" / "lo no"
    if (tok === 'no') {
      const prev = windowText.slice(0, m.index).trim();
      const rest = windowText.slice(m.index + m[0].length).trim();
      if (/(?:ăn|uống|bụng|an|bung)\s*$/iu.test(prev) || /^(?:nê|ne|bụng|bung)(?!\p{L})/iu.test(rest)) continue;
    }
    // Skip "k" if text is clearly English (e.g. "k fine")
    if (tok === 'k' && !hasVietnameseContext(src)) continue;
    // Count only if within 2 words of the keyword OR preceded by a short modal/adverb
    const afterNeg = windowText.slice(m.index + m[0].length).trim();
    const gapWords = afterNeg ? afterNeg.split(/\s+/).filter(Boolean) : [];
    if (gapWords.length <= 2) {
      negCount += 1;
    }
  }

  // Handle unaccented "dung" as negation ONLY when not "đúng rồi/lắm/quá" or "dùng"
  if (!VI_DIACRITIC_RE.test(src) && /(?<![\p{L}\d])dung(?![\p{L}\d])/i.test(windowText)) {
    const after = src.slice(index, index + 12).trim();
    if (!/^(?:roi|lam|qua|la|nhi|nha|chu|ko|khong)\b/i.test(after)
      && !NEGATION_NON_ADVERB_RE.test(after)) {
      const idx = windowText.toLowerCase().lastIndexOf('dung');
      const gap = windowText.slice(idx + 4).trim();
      const gapWords = gap ? gap.split(/\s+/).filter(Boolean) : [];
      if (gapWords.length <= 2) negCount += 1;
    }
  }

  return negCount % 2 === 1;
}

export function isClauseNegated(text, keywordRe) {
  const src = String(text || '');
  if (!src || !keywordRe) return false;
  const re = keywordRe instanceof RegExp
    ? new RegExp(keywordRe.source, keywordRe.flags.replace('g', ''))
    : new RegExp(String(keywordRe), 'iu');

  const norm = normalizeVietnamese(src);
  const candidates = [norm.expanded, norm.folded];
  for (const cand of candidates) {
    if (!cand) continue;
    const clauses = cand.split(/[,;.!?\n]+/).filter(Boolean);
    for (const clause of clauses) {
      const m = re.exec(clause);
      if (!m) continue;
      if (isNegatedBefore(clause, m.index)) return true;
      // Circumfix negation: "không ... đâu", "chẳng ... tí nào", "không ... lắm"
      if (/(?<!\p{L})(?:không|ko|chẳng|chang|chả|chưa|chx)(?!\p{L})/iu.test(clause.slice(0, m.index))
        && /(?<!\p{L})(?:đâu|dau|tí nào|ti nao|chút nào|chut nao|lắm|lam|hề|he|gì cả|gi ca)(?!\p{L})/iu.test(clause.slice(m.index))) {
        return true;
      }
      return false;
    }
  }
  return false;
}

/* ── Pronoun Presets & Dynamic Mirroring ── */
export const PRONOUN_PRESETS = [
  { key: 'auto', label: 'Tự động (theo bạn)', botSelf: null, botCallsUser: null, userSelf: null, register: 'auto' },
  { key: 'anh_em', label: 'Anh – Em (bot: em)', botSelf: 'em', botCallsUser: 'anh', userSelf: 'anh', register: 'romantic_warm' },
  { key: 'em_anh', label: 'Em – Anh (bot: anh)', botSelf: 'anh', botCallsUser: 'em', userSelf: 'em', register: 'romantic_warm' },
  { key: 'chi_em', label: 'Chị – Em (bot: em)', botSelf: 'em', botCallsUser: 'chị', userSelf: 'chị', register: 'gentle_respect' },
  { key: 'em_chi', label: 'Em – Chị (bot: chị)', botSelf: 'chị', botCallsUser: 'em', userSelf: 'em', register: 'gentle_respect' },
  { key: 'minh_cau', label: 'Mình – Cậu', botSelf: 'mình', botCallsUser: 'cậu', userSelf: 'mình', register: 'friendly_warm' },
  { key: 'to_cau', label: 'Tớ – Cậu', botSelf: 'tớ', botCallsUser: 'cậu', userSelf: 'tớ', register: 'friendly_soft' },
  { key: 'toi_ban', label: 'Tôi – Bạn', botSelf: 'tôi', botCallsUser: 'bạn', userSelf: 'tôi', register: 'polite_neutral' },
  { key: 'tao_may', label: 'Tao – Mày', botSelf: 'tao', botCallsUser: 'mày', userSelf: 'tao', register: 'casual_banter' },
  { key: 'ta_nguoi', label: 'Ta – Ngươi (cổ phong)', botSelf: 'ta', botCallsUser: 'ngươi', userSelf: 'ta', register: 'archaic_rp' },
];

const PRONOUN_PRESET_MAP = new Map(PRONOUN_PRESETS.map((p) => [p.key, p]));

const THIRD_PARTY_PRONOUN_MASK_RE = /(?<!\p{L})(?:bạn\s+(?:bè|cùng\s+lớp|thân|trai|gái|cũ|học|mới|nhỏ|đồng\s+nghiệp|này|kia|ấy|đó)|(?:đứa|nhóm|bọn|tụi|mấy|các|một|người)\s+bạn|anh\s+(?:ấy|ta|trai|họ|chàng|rể|cả|hai|ba)|chị\s+(?:ấy|gái|họ|dâu|cả|hai)|em\s+(?:ấy|trai|gái|bé|út|họ)|(?:thằng|con|đứa)\s+em|cô\s+(?:ấy|giáo)|chú\s+(?:mèo|chó|cún|chim|cá|ấy|bác)|ban\s+(?:be|cung\s+lop|than|trai|gai|cu|hoc|dong\s+nghiep)|(?:dua|nhom|bon|tui|may|cac|mot|nguoi)\s+ban|anh\s+(?:ay|ta|trai|ho|chang)|chi\s+(?:ay|gai|ho|dau)|em\s+(?:ay|trai|gai|be|ut|ho)|chu\s+(?:meo|cho|cun|ay))(?!\p{L})/giu;

const COMPOUND_NOUN_MASK_RE = /(?<!\p{L})(?:hoa\s+anh\s+đào|tiếng\s+anh|nước\s+anh|anh\s+quốc|anh\s+hùng|anh\s+minh|tinh\s+anh|em\s+bé|em\s+gái|em\s+trai|em\s+út|chị\s+gái|anh\s+trai|anh\s+em|chị\s+em|cậu\s+bé|cô\s+bé|bạn\s+bè|bạn\s+thân|bạn\s+học|bạn\s+cùng\s+lớp|tôi\s+luyện|chú\s+ý|chú\s+thích|mày\s+mò|mình\s+mẩy|một\s+mình|bản\s+thân\s+mình|hoa\s+anh\s+dao|tieng\s+anh|nuoc\s+anh|anh\s+quoc|anh\s+hung|anh\s+minh|tinh\s+anh|em\s+be|em\s+gai|em\s+trai|em\s+ut|chi\s+gai|anh\s+trai|cau\s+be|co\s+be|ban\s+be|ban\s+than|ban\s+hoc|ban\s+cung\s+lop|toi\s+luyen|chu\s+y|chu\s+thich|may\s+mo|minh\s+may|mot\s+minh|ban\s+than\s+minh)(?!\p{L})/giu;

const PAIR_PATTERNS = [
  // Explicit pronoun switch commands in Vietnamese ("xưng chị/em", "đổi sang mình - cậu")
  {
    regex: /(?:xưng\s*hô|xưng|đổi\s+(?:xưng\s*hô|cách\s+xưng\s*hô)?(?:\s+sang)?|gọi\s+nhau\s+là)\s*[:\-]?\s*chị\s*[-–/,\s]+\s*em/i,
    pair: { userSelf: 'em', userCallsBot: 'chị', botSelf: 'chị', botCallsUser: 'em', register: 'gentle_respect', label: 'chị – em', confidence: 1.0 },
  },
  {
    regex: /(?:xưng\s*hô|xưng|đổi\s+(?:xưng\s*hô|cách\s+xưng\s*hô)?(?:\s+sang)?|gọi\s+nhau\s+là)\s*[:\-]?\s*anh\s*[-–/,\s]+\s*em/i,
    pair: { userSelf: 'em', userCallsBot: 'anh', botSelf: 'anh', botCallsUser: 'em', register: 'romantic_warm', label: 'anh – em', confidence: 1.0 },
  },
  {
    regex: /(?:xưng\s*hô|xưng|đổi\s+(?:xưng\s*hô|cách\s+xưng\s*hô)?(?:\s+sang)?|gọi\s+nhau\s+là)\s*[:\-]?\s*em\s*[-–/,\s]+\s*anh/i,
    pair: { userSelf: 'anh', userCallsBot: 'em', botSelf: 'em', botCallsUser: 'anh', register: 'romantic_warm', label: 'em – anh', confidence: 1.0 },
  },
  {
    regex: /(?:xưng\s*hô|xưng|đổi\s+(?:xưng\s*hô|cách\s+xưng\s*hô)?(?:\s+sang)?|gọi\s+nhau\s+là)\s*[:\-]?\s*mình\s*[-–/,\s]+\s*cậu/i,
    pair: { userSelf: 'mình', userCallsBot: 'cậu', botSelf: 'mình', botCallsUser: 'cậu', register: 'friendly_warm', label: 'mình – cậu', confidence: 1.0 },
  },
  {
    regex: /(?:xưng\s*hô|xưng|đổi\s+(?:xưng\s*hô|cách\s+xưng\s*hô)?(?:\s+sang)?|gọi\s+nhau\s+là)\s*[:\-]?\s*tớ\s*[-–/,\s]+\s*cậu/i,
    pair: { userSelf: 'tớ', userCallsBot: 'cậu', botSelf: 'tớ', botCallsUser: 'cậu', register: 'friendly_soft', label: 'tớ – cậu', confidence: 1.0 },
  },
  {
    regex: /(?:xưng\s*hô|xưng|đổi\s+(?:xưng\s*hô|cách\s+xưng\s*hô)?(?:\s+sang)?|gọi\s+nhau\s+là)\s*[:\-]?\s*tao\s*[-–/,\s]+\s*mày/i,
    pair: { userSelf: 'tao', userCallsBot: 'mày', botSelf: 'tao', botCallsUser: 'mày', register: 'casual_banter', label: 'tao – mày', confidence: 1.0 },
  },
  {
    regex: /(?:xưng\s*hô|xưng|đổi\s+(?:xưng\s*hô|cách\s+xưng\s*hô)?(?:\s+sang)?|gọi\s+nhau\s+là)\s*[:\-]?\s*tôi\s*[-–/,\s]+\s*bạn/i,
    pair: { userSelf: 'tôi', userCallsBot: 'bạn', botSelf: 'tôi', botCallsUser: 'bạn', register: 'polite_neutral', label: 'tôi – bạn', confidence: 1.0 },
  },
  {
    regex: /(?:xưng\s*hô|xưng|đổi\s+(?:xưng\s*hô|cách\s+xưng\s*hô)?(?:\s+sang)?|gọi\s+nhau\s+là)\s*[:\-]?\s*ta\s*[-–/,\s]+\s*ngươi/i,
    pair: { userSelf: 'ta', userCallsBot: 'ngươi', botSelf: 'ta', botCallsUser: 'ngươi', register: 'archaic_rp', label: 'ta – ngươi', confidence: 1.0 },
  },
];

export function detectPronounPair(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;

  // Check explicit request first (works inside OOC or regular chat)
  for (const entry of PAIR_PATTERNS) {
    if (entry.regex.test(raw)) return { ...entry.pair };
  }

  // Mask out third-party mentions & compound nouns so "bạn cùng lớp", "anh ấy", "chị gái", "hoa anh đào" don't misfire
  const hasDiacritics = VI_DIACRITIC_RE.test(raw);
  const norm = normalizeVietnamese(raw);
  const masked = norm.expanded
    .replace(COMPOUND_NOUN_MASK_RE, ' ')
    .replace(THIRD_PARTY_PRONOUN_MASK_RE, ' ');
  const maskedFold = stripDiacritics(masked);

  // When text contains Vietnamese diacritics, match diacritic-distinguished pronouns on ACCENTED text
  // so "chỉ" (only) never collides with "chị", "tối" with "tôi", "máy"/"may" with "mày", etc.
  const hasAccented = (re) => re.test(masked);
  const hasFolded = (re) => re.test(maskedFold);
  const has = (re) => hasAccented(re) || (!hasDiacritics && hasFolded(re));

  const hasAnh = has(/(?<!\p{L})anh(?!\p{L})/iu);
  const hasEm = has(/(?<!\p{L})em(?!\p{L})/iu);
  const hasChi = hasDiacritics
    ? hasAccented(/(?<!\p{L})chị(?!\p{L})/iu)
    : hasFolded(/(?<!\p{L})chi(?!\p{L})/iu);
  const hasMinh = hasDiacritics
    ? hasAccented(/(?<!\p{L})mình(?!\p{L})/iu)
    : hasFolded(/(?<!\p{L})minh(?!\p{L})/iu);
  const hasTo = hasAccented(/(?<!\p{L})tớ(?!\p{L})/iu)
    || (!hasDiacritics && /(?<!\p{L})to\s+(?:thich|buon|vui|met|nghi|muon|nho|se|dang|biet|hieu)(?!\p{L})/iu.test(maskedFold));
  const hasCau = hasDiacritics
    ? hasAccented(/(?<!\p{L})cậu(?!\p{L})/iu)
    : hasFolded(/(?<!\p{L})cau(?!\p{L})/iu);
  const hasTao = has(/(?<!\p{L})tao(?!\p{L})/iu);
  const hasMay = hasDiacritics
    ? hasAccented(/(?<!\p{L})mày(?!\p{L})/iu)
    : hasFolded(/(?<!\p{L})may(?!\p{L})/iu);
  const hasToi = hasDiacritics
    ? hasAccented(/(?<!\p{L})tôi(?!\p{L})/iu)
    : hasFolded(/(?<!\p{L})toi(?!\p{L})/iu);
  const hasBan = hasDiacritics
    ? hasAccented(/(?<!\p{L})bạn(?!\p{L})/iu)
    : hasFolded(/(?<!\p{L})ban(?!\p{L})/iu);
  const hasChau = hasDiacritics
    ? hasAccented(/(?<!\p{L})cháu(?!\p{L})/iu)
    : hasFolded(/(?<!\p{L})chau(?!\p{L})/iu);
  const hasChu = hasDiacritics
    ? hasAccented(/(?<!\p{L})chú(?!\p{L})/iu)
    : false;
  const hasTa = has(/(?<!\p{L})ta(?!\p{L})/iu);
  const hasNguoi = hasDiacritics
    ? hasAccented(/(?<!\p{L})ngươi(?!\p{L})/iu)
    : hasFolded(/(?<!\p{L})nguoi(?!\p{L})/iu);

  // Unaccented-only homograph guards ("toi qua/nay", "chi hoi/can/muon", "may tinh/bay/man")
  const isToiTimeOnly = !hasDiacritics
    && hasToi
    && (/(?<!\p{L})toi\s+(?:qua|nay|mai|hom|gio|thu|cuoi|an|di|ngu)(?!\p{L})/i.test(maskedFold)
      || (!/(?<!\p{L})toi\s+(?:la|ten|buon|vui|met|yeu|ghet|thich|muon|nho|dang|se|da|biet|nghi|thay|bi|co|khong|chua|hoi|rat|cung|can|so|lo|xin|hua)(?!\p{L})/i.test(maskedFold)
        && !/(?<!\p{L})(?:cua|cho|voi|giup|nho|bao|goi|yeu|ghet|thuong)\s+toi(?!\p{L})/i.test(maskedFold)));
  const realToi = hasToi && !isToiTimeOnly;

  const isChiNonPronoun = !hasDiacritics
    && hasChi
    && (/(?<!\p{L})chi\s+(?:hoi|can|muon|thay|la|vi|buon|met|co\s+chut|la\s+muon)(?!\p{L})/i.test(maskedFold)
      || !/(?<!\p{L})(?:chi\s+oi|chi\s+a|em\s+.*chi|chi\s+.*em|chi\s+nghi|chi\s+thay|chi\s+biet|cho\s+chi|hoi\s+chi)(?!\p{L})/i.test(maskedFold));
  const realChi = hasChi && !isChiNonPronoun;

  const isMayNonPronoun = !hasDiacritics
    && hasMay
    && /(?<!\p{L})(?:may\s+man|may\s+qua|may\s+ma|may\s+thay|may\s+tinh|may\s+bay|may\s+anh|may\s+giat|may\s+lanh|hom\s+may|xe\s+may|ao\s+may)(?!\p{L})/i.test(maskedFold)
    && !hasTao;
  const realMay = hasMay && !isMayNonPronoun;

  // 1) Paired pronouns (high confidence)
  if (hasAnh && hasEm) {
    // Check explicit vocatives first ("em ơi ..." => user=anh, bot=em; "anh ơi ..." => user=em, bot=anh)
    const vocAnh = /(?:^|[,.;:!?\s])(?:anh\s+ơi|anh\s+oi|anh\s+à|anh\s+nhé|anh\s+nha|anh\s+hỡi)(?!\p{L})/iu.test(masked);
    const vocEm = /(?:^|[,.;:!?\s])(?:em\s+ơi|em\s+oi|em\s+à|em\s+nhé|em\s+nha)(?!\p{L})/iu.test(masked);
    if (vocEm && !vocAnh) {
      return { userSelf: 'anh', userCallsBot: 'em', botSelf: 'em', botCallsUser: 'anh', register: 'romantic_warm', label: 'em – anh', confidence: 0.95 };
    }
    if (vocAnh && !vocEm) {
      return { userSelf: 'em', userCallsBot: 'anh', botSelf: 'anh', botCallsUser: 'em', register: 'romantic_warm', label: 'anh – em', confidence: 0.95 };
    }

    const subjVerbs = 'chào|chao|mới|ms|đi\\s+học|yêu|thương|nhớ|mệt|buồn|vui|ghen|giận|dỗi|sợ|lo|cần|muốn|thích|ghét|ngại|xin|hứa|đang|sẽ|đã|làm|ăn|đi|về|ngủ|nghe|gửi|cho|hỏi|thấy|kể|nói|bị|không|ko|chưa|chx|chờ|đợi|ôm|tin|cảm\\s+ơn|ạ';
    const userIsEm = new RegExp(`(?<!\\p{L})em\\s+(?:${subjVerbs})(?!\\p{L})`, 'iu').test(masked)
      || /(?:anh\s+(?:dỗ|ôm|giúp|bảo|nghe|cho|đưa|có\s+nhớ|có\s+yêu|có\s+thương)\s+em(?:\s+(?:đi|chút|với|nha|nhé|không|ko))?)/iu.test(masked);
    const userIsAnh = new RegExp(`(?<!\\p{L})anh\\s+(?:${subjVerbs})(?!\\p{L})`, 'iu').test(masked)
      && !/(?:anh\s+(?:dỗ|ôm|giúp|bảo|nghe|cho)\s+em\s+(?:đi|chút|với|nha|nhé))/iu.test(masked)
      && !/(?<!\p{L})em\s+(?:chào|chao|hỏi|kể|nói|gửi|cảm\s+ơn|xin)\s+anh(?!\p{L})/iu.test(masked);

    if (userIsAnh && !userIsEm) {
      return { userSelf: 'anh', userCallsBot: 'em', botSelf: 'em', botCallsUser: 'anh', register: 'romantic_warm', label: 'em – anh', confidence: 0.92 };
    }
    if (userIsEm && !userIsAnh) {
      return { userSelf: 'em', userCallsBot: 'anh', botSelf: 'anh', botCallsUser: 'em', register: 'romantic_warm', label: 'anh – em', confidence: 0.92 };
    }
    if (userIsEm) {
      // Check leading subject ("Em chào anh..." => userSelf='em'; "Anh chào em..." => userSelf='anh')
      if (/^\s*em\s+/iu.test(masked)) {
        return { userSelf: 'em', userCallsBot: 'anh', botSelf: 'anh', botCallsUser: 'em', register: 'romantic_warm', label: 'anh – em', confidence: 0.92 };
      }
      if (/^\s*anh\s+/iu.test(masked)) {
        return { userSelf: 'anh', userCallsBot: 'em', botSelf: 'em', botCallsUser: 'anh', register: 'romantic_warm', label: 'em – anh', confidence: 0.92 };
      }
      return { userSelf: 'em', userCallsBot: 'anh', botSelf: 'anh', botCallsUser: 'em', register: 'romantic_warm', label: 'anh – em', confidence: 0.88 };
    }
    if (/^\s*em\s+/iu.test(masked)) {
      return { userSelf: 'em', userCallsBot: 'anh', botSelf: 'anh', botCallsUser: 'em', register: 'romantic_warm', label: 'anh – em', confidence: 0.82 };
    }
    // Tie-break by which comes first as vocative or default em-anh when user says "anh ... em"
    return { userSelf: 'anh', userCallsBot: 'em', botSelf: 'em', botCallsUser: 'anh', register: 'romantic_warm', label: 'em – anh', confidence: 0.78 };
  }

  if (realChi && hasEm) {
    const userIsEm = /(?:chị\s+ơi|chi\s+oi|chị\s+à|cho\s+em\s+hỏi|em\s+(?:chào|chao|mới|đi\s+học|buồn|mệt|vui|muốn|hỏi|cần|thấy|nghĩ|kể|xin|cảm\s+ơn|đang|sẽ|không|ko))/iu.test(masked);
    if (userIsEm) {
      return { userSelf: 'em', userCallsBot: 'chị', botSelf: 'chị', botCallsUser: 'em', register: 'gentle_respect', label: 'chị – em', confidence: 0.92 };
    }
    return { userSelf: 'chị', userCallsBot: 'em', botSelf: 'em', botCallsUser: 'chị', register: 'gentle_respect', label: 'em – chị', confidence: 0.88 };
  }

  if (hasChau && hasChu) {
    return { userSelf: 'cháu', userCallsBot: 'chú', botSelf: 'chú', botCallsUser: 'cháu', register: 'respectful_family', label: 'chú – cháu', confidence: 0.9 };
  }

  if (hasTa && hasNguoi) {
    return { userSelf: 'ta', userCallsBot: 'ngươi', botSelf: 'ta', botCallsUser: 'ngươi', register: 'archaic_rp', label: 'ta – ngươi', confidence: 0.92 };
  }

  if (hasTao && realMay) {
    return { userSelf: 'tao', userCallsBot: 'mày', botSelf: 'tao', botCallsUser: 'mày', register: 'casual_banter', label: 'tao – mày', confidence: 0.95 };
  }

  if (hasTo && hasCau) {
    return { userSelf: 'tớ', userCallsBot: 'cậu', botSelf: 'tớ', botCallsUser: 'cậu', register: 'friendly_soft', label: 'tớ – cậu', confidence: 0.95 };
  }

  if (hasMinh && hasCau) {
    return { userSelf: 'mình', userCallsBot: 'cậu', botSelf: 'mình', botCallsUser: 'cậu', register: 'friendly_warm', label: 'mình – cậu', confidence: 0.95 };
  }

  if (realToi && hasBan) {
    return { userSelf: 'tôi', userCallsBot: 'bạn', botSelf: 'tôi', botCallsUser: 'bạn', register: 'polite_neutral', label: 'tôi – bạn', confidence: 0.92 };
  }

  // 2) Single clear vocative or unambiguous self-reference (moderate confidence)
  const vocMay = hasDiacritics
    ? /(?<!\p{L})mày\s+(?:ơi|à|đâu|sao|bảo|nghe)(?!\p{L})/iu.test(masked)
    : /(?<!\p{L})may\s+(?:oi|a|dau|sao|bao|nghe)(?!\p{L})/iu.test(maskedFold);
  if ((vocMay && realMay) || (hasTao && !hasCau && !hasBan)) {
    return { userSelf: 'tao', userCallsBot: 'mày', botSelf: 'tao', botCallsUser: 'mày', register: 'casual_banter', label: 'tao – mày', confidence: 0.72 };
  }
  const vocCau = hasDiacritics
    ? /(?<!\p{L})cậu\s+(?:ơi|à|nhỉ|nha|nhé)(?!\p{L})/iu.test(masked)
    : /(?<!\p{L})cau\s+(?:oi|a|nhi|nha|nhe)(?!\p{L})/iu.test(maskedFold);
  if (vocCau || (hasTo && !hasBan)) {
    return { userSelf: 'tớ', userCallsBot: 'cậu', botSelf: 'tớ', botCallsUser: 'cậu', register: 'friendly_soft', label: 'tớ – cậu', confidence: 0.7 };
  }
  const vocChi = hasDiacritics
    ? /(?<!\p{L})chị\s+(?:ơi|à|ạ)(?!\p{L})/iu.test(masked)
    : /(?<!\p{L})chi\s+(?:oi|a)(?!\p{L})/iu.test(maskedFold);
  if (vocChi && realChi) {
    return { userSelf: 'em', userCallsBot: 'chị', botSelf: 'chị', botCallsUser: 'em', register: 'gentle_respect', label: 'chị – em', confidence: 0.7 };
  }
  if (/(?<!\p{L})anh\s+(?:ơi|oi|à|ạ)(?!\p{L})/iu.test(masked)) {
    return { userSelf: 'em', userCallsBot: 'anh', botSelf: 'anh', botCallsUser: 'em', register: 'romantic_warm', label: 'anh – em', confidence: 0.7 };
  }
  if (/(?<!\p{L})em\s+(?:ơi|oi|à)(?!\p{L})/iu.test(masked) || /^(?:hi|hey|hello|chào|chao|bye)\s+em(?![\p{L}])/iu.test(masked)) {
    return { userSelf: 'anh', userCallsBot: 'em', botSelf: 'em', botCallsUser: 'anh', register: 'romantic_warm', label: 'em – anh', confidence: 0.65 };
  }
  const vocBan = hasDiacritics
    ? /(?<!\p{L})bạn\s+(?:ơi)(?!\p{L})/iu.test(masked)
    : /(?<!\p{L})ban\s+(?:oi)(?!\p{L})/iu.test(maskedFold);
  if (vocBan || (realToi && !hasCau && !hasEm && !hasAnh && !realChi)) {
    return { userSelf: 'tôi', userCallsBot: 'bạn', botSelf: 'tôi', botCallsUser: 'bạn', register: 'polite_neutral', label: 'tôi – bạn', confidence: 0.62 };
  }

  return null;
}

export function resolvePronounConfig(pref, autoPair, stageDefault) {
  const fallback = {
    self: stageDefault?.self || 'mình',
    other: stageDefault?.other || 'bạn',
    call: stageDefault?.call || stageDefault?.other || 'bạn',
    register: stageDefault?.register || 'friendly_warm',
    label: stageDefault?.label || `${stageDefault?.self || 'mình'} – ${stageDefault?.other || 'bạn'}`,
  };

  if (pref && pref !== 'auto' && PRONOUN_PRESET_MAP.has(pref)) {
    const preset = PRONOUN_PRESET_MAP.get(pref);
    if (preset.botSelf && preset.botCallsUser) {
      return {
        self: preset.botSelf,
        other: preset.botCallsUser,
        call: preset.botCallsUser,
        register: preset.register,
        label: `${preset.botSelf} – ${preset.botCallsUser}`,
      };
    }
  }

  if (autoPair && typeof autoPair === 'object' && autoPair.botSelf && autoPair.botCallsUser) {
    return {
      self: autoPair.botSelf,
      other: autoPair.botCallsUser,
      call: autoPair.botCallsUser,
      register: autoPair.register || fallback.register,
      label: autoPair.label || `${autoPair.botSelf} – ${autoPair.botCallsUser}`,
    };
  }

  return fallback;
}

/* ── Perspective Flipper & Prefix Cleaner ── */
const STORAGE_PREFIX_RE = /^(?:đã\s+tặng\/đưa|user\s+gave|người\s+dùng\s+tên\s+là|user(?:'s|\s+is)?\s+name\s+is|chuyển\s+cảnh\s+tới|moved\s+to|tuổi|thú\s+cưng|nghề\/học\s+tập|sinh\s+nhật|sự\s+kiện\/lịch\s+thi|bí\s+mật|hẹn\/lời\s+hứa|sở\s+thích|nơi\s+ở|pet|age|job|birthday|exam|hobby)\s*[:：]?\s*/i;

export function flipPerspectiveVi(text, { botSelf = 'mình', botCallsUser = 'bạn' } = {}) {
  let out = String(text || '').trim();
  if (!out) return '';

  // Strip internal storage prefixes cleanly
  out = out.replace(STORAGE_PREFIX_RE, '').trim();
  // Remove leading filler like "Nói nhỏ bí mật này nhé, "
  out = out.replace(/^(?:nói\s+nhỏ\s+bí\s+mật\s+này\s+nhé|bí\s+mật\s+nhé|à\s+mà|à\s+này|này|nghe\s+này)[,:\s]+/i, '').trim();
  // Strip trailing dangling gift filler ("... này nhé", "... nhé")
  out = out.replace(/\s+(?:nhé|nha|ạ)$/i, '').trim();

  // Temporarily protect proper names after "tên (là)? " and third-party phrases so they are NOT flipped
  const protectedChunks = [];
  const maskChunk = (m) => {
    const idx = protectedChunks.length;
    protectedChunks.push(m);
    return `__TP${idx}__`;
  };
  out = out.replace(
    /(?<!\p{L})([tT][eê]n(?:[ \t]+[lL][aà])?[ \t]+)(\p{Lu}[\p{L}\d'’-]*(?:[ \t]+\p{Lu}[\p{L}\d'’-]*){0,3})/gu,
    (_m, prefix, properName) => `${prefix}${maskChunk(properName)}`,
  );
  out = out.replace(COMPOUND_NOUN_MASK_RE, maskChunk);
  out = out.replace(THIRD_PARTY_PRONOUN_MASK_RE, maskChunk);

  // Single-pass swap: user's 1st-person -> botCallsUser; user's 2nd-person (bot) -> botSelf
  const toUser = botCallsUser || 'bạn';
  const toBot = botSelf || 'mình';
  out = out.replace(
    /(?<!\p{L})(tôi|mình|tớ|tao|mik|mk|em|bạn|cậu|anh|chị|mày|ngươi)(?!\p{L})/giu,
    (match, word, offset, src) => {
      const low = word.toLowerCase();
      // Preserve capitalized proper names? Vietnamese pronouns mid-sentence are lowercase;
      // at sentence start they can be capitalized -> preserve capitalization if start of string.
      const isCapStart = offset === 0 && match[0] === match[0].toUpperCase() && match[0] !== match[0].toLowerCase();
      const prev = src.slice(Math.max(0, offset - 10), offset);

      let mapped = match;
      if (['tôi', 'mình', 'tớ', 'tao', 'mik', 'mk'].includes(low)) {
        mapped = toUser;
      } else if (['bạn', 'cậu', 'mày', 'ngươi'].includes(low)) {
        mapped = toBot;
      } else if (low === 'em') {
        // Flip "em" -> toUser when user speaks in em/anh or em/chị, else if botSelf is 'em' keep context
        mapped = toBot === 'em' ? toBot : toUser;
      } else if (low === 'anh' || low === 'chị') {
        // "dẫn anh đi" -> toBot; "anh tên là" -> toUser
        const next = src.slice(offset + match.length, offset + match.length + 14);
        if (/(?:tặng|đưa|gửi|dẫn|cùng|với|cho|yêu|nhớ|thương|hứa|hẹn)\s*$/i.test(prev)
          || /^\s*(?:ơi|à|nhé|nha)(?!\p{L})/iu.test(next)) {
          mapped = toBot;
        } else if (toBot === low) {
          mapped = toBot;
        } else {
          mapped = toUser;
        }
      }

      if (isCapStart && mapped.length > 0 && offset === 0) {
        return mapped[0].toUpperCase() + mapped.slice(1);
      }
      return mapped;
    },
  );

  // Restore third-party phrases
  out = out.replace(/__TP(\d+)__/g, (_m, i) => protectedChunks[Number(i)] || '');
  return out.replace(/\s+/g, ' ').trim();
}

/* ── Sentence Capitalization Helper ── */
const ABBREV_RE = /(?:^|[\s(])(?:mr|mrs|ms|dr|prof|st|tp|p|q|vs|eg|ie|etc|v\.v)$/i;
const ELLIPSIS_CONT_RE = /^(?:nhưng|mà|và|hay|hoặc|nên|vì|rồi|chỉ|như|bởi|nếu|dù|tuy|song|để|mặc\s+dù|thế\s+nhưng|nhưng\s+mà)(?!\p{L})/iu;

export function capitalizeViSentences(text) {
  const src = String(text || '');
  if (!src) return '';

  let result = '';
  let capNext = true;
  let afterEllipsis = false;

  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    const prev = i > 0 ? src[i - 1] : '';

    if (capNext && /\p{L}/u.test(ch)) {
      if (afterEllipsis) {
        const upcoming = src.slice(i, i + 16);
        if (ELLIPSIS_CONT_RE.test(upcoming)) {
          result += ch;
          capNext = false;
          afterEllipsis = false;
          continue;
        }
      }
      result += ch.toLocaleUpperCase('vi-VN');
      capNext = false;
      afterEllipsis = false;
      continue;
    }

    result += ch;

    if (ch === '\n') {
      capNext = true;
      afterEllipsis = false;
    } else if (ch === '!' || ch === '?') {
      // Only trigger capitalization after the end of a run like "!!" or "?!"
      if (i + 1 < src.length && (src[i + 1] === ' ' || src[i + 1] === '"' || src[i + 1] === '”' || src[i + 1] === '*')) {
        capNext = true;
        afterEllipsis = false;
      }
    } else if (ch === '…') {
      if (i + 1 < src.length && (src[i + 1] === ' ' || src[i + 1] === '"' || src[i + 1] === '”' || src[i + 1] === '*')) {
        capNext = true;
        afterEllipsis = true;
      }
    } else if (ch === '.') {
      const next = i + 1 < src.length ? src[i + 1] : '';
      // Detect "..." ellipsis vs single sentence period
      if (next === '.') {
        capNext = false;
      } else if (prev === '.') {
        // End of ASCII ellipsis "..."
        if (next === ' ' || next === '"' || next === '”' || next === '*') {
          capNext = true;
          afterEllipsis = true;
        }
      } else if (next === ' ' || next === '"' || next === '”' || next === '*') {
        const beforePeriod = result.slice(0, -1);
        if (!ABBREV_RE.test(beforePeriod)) {
          capNext = true;
          afterEllipsis = false;
        }
      }
    } else if (ch === '*' && /^\s*["“]/.test(src.slice(i + 1, i + 4))) {
      // Capitalize opening dialogue quote right after a closing *action* block
      capNext = true;
      afterEllipsis = false;
    } else if (capNext && /[\s"'“”‘’*()]/.test(ch)) {
      // Keep capNext armed through opening quotes, parens, whitespace, and markdown asterisks
      continue;
    } else if (capNext && /\d/.test(ch)) {
      capNext = false;
      afterEllipsis = false;
    }
  }

  return result;
}

/* ── Structured Input Parser (OOC / Slash Commands / *Actions*) ── */
export function parseStructuredInput(text) {
  const raw = String(text || '');
  const trimmed = raw.trim();

  let isCommand = false;
  let command = '';
  let commandArg = '';

  const cmdMatch = trimmed.match(/^\/([a-zA-Z][a-zA-Z0-9_-]*)(?:\s+([\s\S]*))?$/);
  if (cmdMatch) {
    isCommand = true;
    command = cmdMatch[1].toLowerCase();
    commandArg = (cmdMatch[2] || '').trim();
    return {
      raw,
      spoken: '',
      actions: [],
      isOoc: command === 'ooc',
      oocText: command === 'ooc' ? commandArg : '',
      isCommand: true,
      command,
      commandArg,
    };
  }

  let isOoc = false;
  const oocParts = [];
  let remainder = trimmed;

  // Match ((...)), (OOC: ...), [OOC: ...]
  remainder = remainder.replace(/\(\(\s*([\s\S]*?)\s*\)\)/g, (_m, inner) => {
    if (inner.trim()) {
      isOoc = true;
      oocParts.push(inner.trim());
    }
    return ' ';
  });
  remainder = remainder.replace(/\(\s*ooc\s*[:：\-]?\s*([\s\S]*?)\s*\)/gi, (_m, inner) => {
    if (inner.trim()) {
      isOoc = true;
      oocParts.push(inner.trim());
    }
    return ' ';
  });
  remainder = remainder.replace(/\[\s*ooc\s*[:：\-]?\s*([\s\S]*?)\s*\]/gi, (_m, inner) => {
    if (inner.trim()) {
      isOoc = true;
      oocParts.push(inner.trim());
    }
    return ' ';
  });

  // Prefix form: "OOC: ..."
  const oocPrefixMatch = remainder.trim().match(/^ooc\s*[:：]\s*([\s\S]+)$/i);
  if (oocPrefixMatch) {
    isOoc = true;
    oocParts.push(oocPrefixMatch[1].trim());
    remainder = '';
  }

  // Parse *action* segments
  const actions = [];
  remainder = remainder.replace(/\*([^*\n]{1,300})\*/g, (_m, act) => {
    const cleaned = act.trim();
    if (cleaned) actions.push(cleaned);
    return ' ';
  });

  const spoken = remainder.replace(/\s+/g, ' ').trim();

  return {
    raw,
    spoken,
    actions,
    isOoc,
    oocText: oocParts.join(' | '),
    isCommand: false,
    command: '',
    commandArg: '',
  };
}

/* ── Semantic Disambiguation Helpers ── */
export function isMissYou(text) {
  const norm = normalizeVietnamese(text);
  const f = norm.folded;
  if (!f) return false;
  // Never confuse with explicit recall query
  if (/(?:co nho|con nho|nho khong|nho ko|nho chu|ten gi|noi gi|hua gi|tang gi|do you remember|remember when|remember what|remember my)/.test(f)) {
    return false;
  }
  if (/\b(?:miss(?:ing)?\s+you|missed\s+you)\b/.test(f)) {
    return !isNegatedBefore(f, f.search(/\bmiss/));
  }
  // Vietnamese "nhớ [người] quá/nhiều/lắm/ghê/chết" or "đang nhớ [người]"
  const re = /\b(?:(?:em|anh|chi|minh|to|tao|toi|t)\s+(?:dang\s+|cung\s+|rat\s+|hoi\s+|chot\s+)?nho\s+(?:em|anh|chi|cau|ban|may|nguoi)(?:\s+(?:qua|nhieu|lam|ghe|chet|vai|luon|di|ma|nhat|that|khong))*|nho\s+(?:em|anh|chi|cau|ban|may|nguoi)\s+(?:qua|nhieu|lam|ghe|chet|vai|luon|di|qua troi|xiu))\b/;
  const m = re.exec(f);
  if (!m) return false;
  if (isNegatedBefore(f, m.index)) return false;
  if (/\?\s*$/.test(norm.original.trim()) && !/(?:nho\s+(?:em|anh|chi|cau|ban)\s+khong)/.test(f)) return false;
  return true;
}

export function isSuggestionQuestion(text) {
  const norm = normalizeVietnamese(text);
  const f = norm.folded;
  if (!f) return false;
  // Past-memory markers mean recall, NOT suggestion
  if (/\b(?:luc nay|vua nay|hoi nay|truoc do|da tang|da dua|con nho|co nho|nho khong|nhac lai|earlier|did i give)\b/.test(f)) {
    return false;
  }
  return /\b(?:tang gi.*(?:bay gio|nhi|ha|nhe|nha|ko|khong|day|gio)|(?:bay gio|toi nay|trua nay|chieu nay|hom nay|gio)\s+(?:di\s+)?(?:an|uong|choi|mua|lam|tang|xem|di dau)\s+gi|nen\s+(?:tang|mua|an|uong|lam|di|noi|nghi|chon|hoc|choi)\s+(?:gi|nao|hay)|goi y|de xuat|tu van|what should i (?:buy|eat|do|give|get|wear|watch))\b/.test(f)
    || /\b(?:tang|mua|an|uong|lam)\s+gi\s+cho\s+(?:ban|cau|em|anh|chi|minh|to|do\s+buon|bot\s+buon|vui|khoe)\b/.test(f);
}

export function isRecallQuery(text) {
  const norm = normalizeVietnamese(text);
  const f = norm.folded;
  if (!f) return false;

  if (isMissYou(text)) return false;
  if (isSuggestionQuestion(text)) return false;

  // Plain declarative name introduction is NOT a recall query
  const isPlainIntro = /\b(?:ten toi la|toi ten la|minh ten la|t ten la|t ten|em ten la|anh ten la|goi toi la|my name is|call me)\b/.test(f)
    && !/\b(?:la gi|ten gi|khong|chu|nho|biet)\b/.test(f)
    && !norm.original.includes('?');
  if (isPlainIntro) return false;

  // Guard negated non-question statements like "hôm nay chẳng thích gì cả"
  if (!norm.original.includes('?') && /\b(?:chang|khong|cha|chua)\s+thich\s+gi\b/.test(f)) {
    return false;
  }

  // Strong explicit recall cues (works accented & folded & teencode)
  if (/\b(?:con nho|co nho|ban nho|cau nho|anh nho|em nho|chi nho|nguoi nho|may nho|nho khong|nho chu|nho duoc|nhac lai|tom tat|ke lai|nho toi khong|nho minh khong|quen mat|do you remember|remember when|remember what|remember my|remember our|did you forget|recall|recap|remind me)\b/.test(f)) {
    return true;
  }

  // Specific attribute questions
  if (/\b(?:(?:toi|minh|em|anh|chi|t|tao)\s+(?:ten|bao nhieu tuoi|lam nghe gi|hoc truong gi|sinh nhat ngay nao|thich gi|thich an gi|ghet gi|thich lam gi|hua gi|da hua|hen gi|da tang|tang gi|dua gi|da ke gi|noi gi|bi mat)|ten\s+(?:toi|minh|em|anh|chi|t)\s+la\s+gi|(?:con|be)\s+(?:meo|cho|cun|thun?)\s+.*ten\s+(?:la\s+)?gi|bao nhieu tuoi|nha\s+minh\s+.*ten\s+gi|dang\s+thich\s+ai|tuan\s+sau\s+(?:minh|toi|t)\s+phai\s+lam\s+gi|what is my name|whats my name|who am i|what did i give|what did i promise|what do i like|my pets? name|how old am i|when is my birthday)\b/.test(f)) {
    return true;
  }

  // Remember X? with trailing question mark or "nho ko"
  if (/\b(?:nho\s+.{2,35}\s+(?:khong|chu))\b/.test(f)) {
    return true;
  }

  return false;
}

const FOOD_TOPIC_RE = /(?<!\p{L})(?:bún|phở|cơm|mì|miến|bánh|xôi|cháo|lẩu|nướng|ốc|hải sản|cá|thịt|gà|bò|heo|tôm|cua|trứng|đậu|rau|hành|hành lá|tỏi|ớt|tiêu|mắm|nước mắm|mướp đắng|khổ qua|sầu riêng|ngò|rau mùi|rau răm|chua|cay|mặn|ngọt|đắng|món|đồ ăn|matcha|latte|trà sữa|cà phê|cafe|nước ngọt|bia|rượu|sữa|trà|nước ép|sinh tố|kem|mưa|nắng|nóng|lạnh|gió|mùa đông|mùa hè|dậy sớm|thức khuya|tiếng ồn|ồn|mùi|thuốc lá|khói|gián|chuột|sâu|bọ|nhện|bóng tối|độ cao|màu|nhạc|phim|sách|bun|pho|com|banh|lau|nuong|hanh|toi|ot|mam|rau|ca phe|tra sua|thit|hai san|sau rieng|mua|nang|lanh|nong|day som|on|thuoc la|gian|chuot)(?!\p{L})/iu;

export function isPreferenceDislike(text) {
  const norm = normalizeVietnamese(text);
  const s = norm.expanded;
  const f = norm.folded;
  if (!f) return false;

  // Split by comma/semicolon/conjunction and inspect the dislike clause directly
  const clauses = s.split(/[,;.\n]+|(?<!\p{L})(?:nhưng|còn|và)(?!\p{L})/iu).map((c) => c.trim()).filter(Boolean);
  for (const clause of clauses) {
    const cf = stripDiacritics(clause.toLowerCase());
    if (/(?:^|\s)(?:ghet|khong thich|chang thich|di ung|khong an duoc|khong uong duoc|chan an|ngan|so an|hate|dislike|allergic to|can't eat|cant eat)(?:\s|$)/.test(cf)) {
      // Must NOT be directed at the bot ("ghét bạn", "ghét cậu", "ghét anh", "tao ghét mày")
      if (/\b(?:ghet|khong thich|dislike|hate)\s+(?:ban|cau|em|anh|chi|may|nguoi|you)(?:\s|$)/.test(cf)) {
        continue;
      }
      if (FOOD_TOPIC_RE.test(clause) || FOOD_TOPIC_RE.test(cf)
        || /\b(?:di ung|khong an duoc|khong uong duoc|chan an|allergic to|cant eat|can't eat)\b/.test(cf)) {
        return true;
      }
    }
  }
  return false;
}

export function isThirdPartyContext(text) {
  const norm = normalizeVietnamese(text);
  const f = norm.folded;
  if (!f) return { isThirdParty: false, subject: null };

  const checks = [
    { subject: 'crush', re: /\b(?:crush|nguoi ay|nguoi minh thich|nguoi toi thich|doi phuong)\b/ },
    { subject: 'ex', re: /\b(?:nguoi yeu cu|nyc|my ex)\b/ },
    { subject: 'friends', re: /\b(?:ban be|dua ban|ban than|ban cung lop|mot ban|nhom ban|bon ban|tui ban|ban cu|nguoi ban|thang ban|con ban|lu ban|my friends?|a friend|classmates?)\b/ },
    { subject: 'boss_work', re: /\b(?:sep|dong nghiep|khach hang|quan ly|giam doc|cong ty|truong phong|boss|coworker|manager|client)\b/ },
    { subject: 'family', re: /\b(?:bo me|ba me|cha me|gia dinh|anh trai|chi gai|em trai|em gai|ho hang|ong ba|parents?|mom|dad|family|sibling)\b|(?<!\p{L})(?:bo|ba|me|ma)\s+(?:mang|noi|la|chui|ep|cam|khong cho|cu|hay|bat)(?!\p{L})/ },
    { subject: 'school', re: /\b(?:thay giao|co giao|giao vien|giang vien|lop truong|nha truong|teacher|professor)\b/ },
    { subject: 'other_person', re: /\b(?:han ta|co ay|anh ay|bon no|tui no|may dua|nguoi ta|khach|nhan tin cho no|nhan no)\b/ },
  ];

  for (const { subject, re } of checks) {
    if (re.test(f)) return { isThirdParty: true, subject };
  }
  return { isThirdParty: false, subject: null };
}

export function isJoyTears(text) {
  const norm = normalizeVietnamese(text);
  const f = norm.folded;
  if (!f) return false;
  // Irony guard: "ổn lắm mà... cười muốn rơi nước mắt" is sarcasm, NOT joy-tears
  if (/(?:on lam ma|tho dai|met moi|cay that|buon lam|nhu vay ma)/.test(f)) return false;
  return /\b(?:vui phat khoc|hanh phuc roi nuoc mat|mung muon khoc|mung phat khoc|cam dong muon khoc|vui den roi nuoc mat|vui muon khoc|hanh phuc den bat khoc|happy tears|tears of joy|crying happy)\b/.test(f)
    || (/\b(?:vui|hanh phuc|mung|diem 10|dau roi|thang roi|do roi|thanh cong)\b/.test(f) && /\b(?:phat khoc|muon khoc|roi nuoc mat|chay nuoc mat|bat khoc)\b/.test(f));
}

export function isSarcasm(text) {
  const raw = String(text || '');
  const norm = normalizeVietnamese(raw);
  const f = norm.folded;
  if (!f) return false;
  if (isJoyTears(raw)) return false;

  const hasPositive = /\b(?:on lam|on ap|vui ghe|vui qua|tuyet voi|hay lam|gioi qua|ngon ghe|hanh phuc qua|tuyet lam|tot qua|cham chi qua|fine|great|wonderful|amazing|awesome)\b/.test(f);
  const hasIronyCue = /(?:\.{2,}|…|\*\s*(?:tho dai|cuoi khay|luom|dao mat|nhun vai|sigh|rolls?\s+eyes)\s*\*|\b(?:tho dai|cuoi muon roi nuoc mat|roi nuoc mat|lam ma|ghe co|qua nhi|co day|chac vay|lam sao ma|yeah right|sure jan)\b)/.test(stripDiacritics(raw.toLowerCase()));

  if (hasPositive && hasIronyCue) return true;
  if (/\b(?:on lam ma|vui ghe co|tuyet voi qua nhi|hay lam co|gioi qua ha|cuoi muon roi nuoc mat)\b/.test(f)) return true;
  return false;
}

export function isBackchannel(text) {
  const raw = String(text || '').trim();
  if (!raw) return { isBackchannel: false, kind: null };

  // Pure pauses / ellipses
  if (/^[.…\-–—\s]{1,12}$/.test(raw) && raw.length >= 1) {
    return { isBackchannel: true, kind: 'pause' };
  }

  const parsed = parseStructuredInput(raw);
  if (parsed.isCommand || parsed.isOoc || parsed.actions.length > 0) {
    return { isBackchannel: false, kind: null };
  }
  const clean = stripDiacritics(parsed.spoken.toLowerCase())
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return { isBackchannel: false, kind: null };
  const words = clean.split(' ').filter(Boolean);
  if (words.length > 3) return { isBackchannel: false, kind: null };

  if (words.every((w) => /^(?:ha+h?a*|hi+h?i*|he+h?e*|k{2,}|ka+k?a*|lo+l+|lmao|hehe+|hihi+)$/.test(w))) {
    return { isBackchannel: true, kind: 'laugh' };
  }
  if (words.every((w) => /^(?:hmm+|hm+|uhm+|um+|om+|hum+|erm+|a+)$/.test(w)) && raw.length <= 12) {
    return { isBackchannel: true, kind: 'hmm' };
  }
  const ackSet = new Set([
    'u', 'uh', 'o', 'ok', 'oke', 'okay', 'oki', 'k', 'ko', 'dc', 'uk',
    'vang', 'da', 'r', 'roi', 'duoc', 'biet', 'nhi', 'nha', 'a', 'yep', 'yup', 'yes', 'sure', 'fine', 'k', 'kk',
  ]);
  if (words.length <= 2 && words.every((w) => ackSet.has(w)) && !raw.includes('?')) {
    // Wait: "kk" is laugh, handled above
    return { isBackchannel: true, kind: 'ack' };
  }
  if (clean === 'biet roi' || clean === 'duoc roi' || clean === 'ok roi' || clean === 'u nhi') {
    return { isBackchannel: true, kind: 'ack' };
  }

  return { isBackchannel: false, kind: null };
}

const KEYBOARD_MASH_RE = /(?:asdf|sdfg|dfgh|fghj|ghjk|hjkl|qwer|wert|erty|rtyu|tyui|yuio|uiop|zxcv|xcvb|cvbn|vbnm)/i;

export function isGibberish(text) {
  const raw = String(text || '').trim();
  if (!raw) return false;
  const parsed = parseStructuredInput(raw);
  if (parsed.isCommand || parsed.isOoc) return false;
  if (isBackchannel(raw).isBackchannel) return false;

  // Preserve emojis and short valid expressions
  const withoutEmoji = raw.replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '').trim();
  if (!withoutEmoji) return false;

  const letters = withoutEmoji.match(/\p{L}/gu) || [];
  const digits = withoutEmoji.match(/\d/gu) || [];
  const symbols = withoutEmoji.match(/[^\p{L}\p{N}\s]/gu) || [];

  // Pure symbols or numbers (excluding "..." pause handled by isBackchannel)
  if (letters.length === 0 && (symbols.length > 0 || digits.length > 0)) return true;

  const folded = stripDiacritics(withoutEmoji.toLowerCase());
  // Keyboard mash sequences
  if (KEYBOARD_MASH_RE.test(folded)) return true;

  // Repeated same non-laugh character spam (e.g. aaaaaa, zzzzz, 111111)
  if (/(.)\1{4,}/u.test(folded.replace(/\s/g, ''))) {
    const compact = folded.replace(/\s/g, '');
    if (!/^(?:h+a+)+$|^(?:h+i+)+$|^(?:h+e+)+$|^(?:h+u+)+$|^k+$/.test(compact)) {
      return true;
    }
  }

  // Heavy symbol+digit soup (like "asdf 123456 !!! ???")
  if (withoutEmoji.length >= 8 && symbols.length + digits.length >= letters.length && digits.length >= 3) {
    return true;
  }

  // Long vowelless latin token (e.g. "xkqzwjrt", skipping known abbreviations/VN words)
  const tokens = folded.split(/[^a-z]+/).filter(Boolean);
  if (tokens.length > 0) {
    const vowellessLong = tokens.filter((t) => t.length >= 6 && !/[aeiouy]/.test(t));
    if (vowellessLong.length >= 1 && vowellessLong.length === tokens.length) return true;
  }

  return false;
}

/* ── Topic Detector ── */
const TOPIC_PATTERNS = [
  ['deadline', /\b(?:deadline|tre han|nop bai|chay bai|chay du an|nuoc den chan|di sat mong|kp|kpi|overtime|tang ca|due tomorrow|late submission)\b/],
  ['stress', /\b(?:stress|ap luc|cang thang|no tung|qua tai|kiet suc|burnout|overwhelmed|pressure|met xiu|met moi|met la|met qua|met lam|met roi|met|duoi suc)\b/],
  ['overthinking', /\b(?:overthinking|nghi nhieu|suy nghi nhieu|dau dau|roi ren|lo au|khong ngung nghi|tu ki|nghi linh tinh|nghi lung tung)\b/],
  ['low_mood', /\b(?:tut mood|buon|chan|chan pheo|nan|tuyet vong|khoc|nuoc mat|tui than|ton thuong|mat dong luc|buon vai|sad|depressed|down)\b/],
  ['healing', /\b(?:chua lanh|healing|yen binh|binh yen|thu gian|nghi ngoi|chill|thay nhe nhang|giai toa|xa stress)\b/],
  ['pout', /\b(?:hon doi|gian doi|gian hon|coc|quao|kho chiu|cay cu|bi bo|bo dep|im re|lanh nhat|lam ngo|ghost|ignore)\b/],
  ['jealousy', /\b(?:ghen|ganh ti|nhac toi nguoi khac|nguoi khac hoai|hen voi ai|di voi ai|jealous)\b/],
  ['loneliness', /\b(?:co don|mot minh|le loi|khong co ai|ai cung ban|trong vang|alone|lonely)\b/],
  ['sleep', /\b(?:mat ngu|kho ngu|di ngu|ngu ngon|buon ngu|thuc khuya|day som|mo|ac mong|insomnia|sleep|sleepy|tired)\b/],
  ['food', /\b(?:an com|com chua|do an|mon ngon|an gi|bun|an pho|to pho|bat pho|quan pho|pho bo|pho ga|banh mi|banh ngot|banh trang|banh cuon|an lau|noi lau|lau thai|lau bo|thit nuong|do nuong|an oc|oc luoc|mi tom|mi goi|mi y|mi cay|an mi|xoi|an chao|chao long|chao ga|chao suon|doi bung|an vat|hanh la|food|eat|hungry|dinner|lunch|breakfast)\b/],
  ['drink', /\b(?:tra sua|ca phe|cafe|matcha|latte|uong|nuoc ep|sinh to|tra dao|tra hoa cuc|tach tra|pha tra|uong tra|tea|coffee|drink|boba)\b/],
  ['weather', /\b(?:troi dep|troi mua|con mua|mua roi|troi nang|nang gat|nang am|anh nang|con gio|gio lanh|lanh qua|ret|nong nuc|mua dong|mua he|mua thu|mua xuan|con bao|sao troi|hoang hon|binh minh|weather|rain|sunny|cold|hot)\b/],
  ['music', /\b(?:nhac|bai hat|ca si|nghe nhac|hat|guitar|piano|violin|melody|playlist|concert|lo fi|lofi|jazz|music|song|sing)\b/],
  ['school', /\b(?:truong hoc|lop hoc|thay giao|co giao|bai tap|bai giang|sinh vien|hoc sinh|dai hoc|do an|luan van|thuyet trinh|diem 10|school|class|study|homework)\b/],
  ['work', /\b(?:cong ty|van phong|sep|dong nghiep|dev|code|lap trinh|di lam|luong|du an|hop|meeting|job|work|office|boss|project)\b/],
  ['exam', /\b(?:thi cu|on thi|bai thi|ky thi|lich thi|thi mon|thi giua ky|thi cuoi ky|thi dai hoc|thi tot nghiep|sap thi|phai thi|di thi|kiem tra|giai tich|mon toan|mon ly|mon hoa|mon van|mon anh|tieng anh|exam|test|quiz|midterm|final)\b/],
  ['pet', /\b(?:meo|cho|cun|thuc cung|thu cung|nuoi|be bong|con meo|con cho|boss|sen|hamster|tho|chim|pet|cat|dog|puppy|kitten)\b/],
  ['family', /\b(?:bo me|ba me|cha me|gia dinh|anh trai|chi gai|em trai|em gai|ong ba|ve que|family|mom|dad|parents)\b/],
  ['friends', /\b(?:ban be|ban than|dua ban|ban cung lop|nhom ban|di choi voi ban|bung keo|friends?|classmate|hangout)\b/],
  ['crush', /\b(?:crush|thich ai|cam nang|red flag|green flag|tha thinh|tinh yeu|tinh cam|nguoi yeu|ny|nyc|mat tinh|that tinh|don phuong)\b/],
  ['love', /\b(?:yeu|thuong|nho nhung|om chat|hon|hen ho|nam tay|am ap|tri ky|ngot ngao|de thuong|dang yeu|ngai ngung|do mat|tim dap|love|miss|hug|kiss|flirt|blush)\b/],
  ['gaming', /\b(?:game|choi game|leo rank|rank|lien minh|valorant|genshin|steam|ps5|nintendo|minecraft|gaming|play)\b/],
  ['anime', /\b(?:anime|manga|manhwa|light novel|waifu|cosplay|otaku|hoat hinh|phim)\b/],
  ['night', /\b(?:dem nay|dem khuya|nua dem|khuya|toi nay|mat trang|anh trang|ngoi sao|thuc dem|midnight|tonight|late night|moon|stars)\b/],
  ['travel', /\b(?:du lich|di choi|phuot|bien|nui|da lat|ha noi|sai gon|phu quoc|san bay|chuyen di|travel|trip|beach|vacation)\b/],
  ['health', /\b(?:bi om|om yeu|sot|bi ho|bi cam|cam cum|uong thuoc|benh|khoe|di kham|dau bung|dau dau|di ung|sick|health|headache|fever)\b/],
  ['money', /\b(?:tien|luong|het tien|vi mong|mua sam|tiet kiem|chot don|order|sale|money|budget|salary)\b/],
  ['celebration', /\b(?:sinh nhat|chuc mung|diem 10|dau dai hoc|vui phat khoc|dinh noc|kich tran|dinh chop|thanh cong|tot nghiep|birthday|congrats|celebrate)\b/],
  ['beauty_nature', /\b(?:hoa anh dao|bong hoa|canh hoa|cay coi|rung cay|rung thong|suoi|hoang hon|binh minh|trang tron|phong canh|canh dep|troi dep|thien nhien|flower|sunset|nature|forest)\b/],
  ['gift', /\b(?:tang qua|tang cho|mon qua|dua cho|gui tang|mua cho|gift|present)\b/],
  ['promise', /\b(?:hua|hen|cam ket|chot keo|cuoi tuan|lan sau|promise|deal|plan)\b/],
  ['secret', /\b(?:bi mat|giu kin|noi nho|dung noi ai|chua tung ke|secret|confess)\b/],
  ['hobby', /\b(?:so thich|me choi|dam me|doc sach|ve tranh|mau nuoc|chup anh|nau an|guitar|piano|boi loi|chay bo|gym|hobby|reading|drawing|cooking)\b/],
];

export function detectTopics(text) {
  const norm = normalizeVietnamese(text);
  const f = norm.folded;
  if (!f) return [];
  const rawFolded = stripDiacritics(String(text || '').toLowerCase());
  const hay = `${f} ${rawFolded}`;
  const out = [];
  for (const [topic, re] of TOPIC_PATTERNS) {
    if (re.test(hay) && !out.includes(topic)) {
      out.push(topic);
    }
  }
  return out;
}

/* ── Time of Day (Vietnamese) ── */
export function getTimeOfDayVi(date = new Date()) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const h = d.getHours();
  if (h >= 5 && h < 11) {
    return { key: 'morning', label: 'Buổi sáng', hint: 'Sáng sớm trong trẻo — hỏi nhẹ xem đã dậy, ăn sáng hay bắt đầu ngày mới thế nào.' };
  }
  if (h >= 11 && h < 14) {
    return { key: 'noon', label: 'Buổi trưa', hint: 'Giữa trưa — nhắc nghỉ mắt, ăn trưa hoặc chợp mắt một chút.' };
  }
  if (h >= 14 && h < 18) {
    return { key: 'afternoon', label: 'Buổi chiều', hint: 'Chiều muộn dịu lại — hợp trò chuyện thư thả, hỏi về một ngày đang trôi.' };
  }
  if (h >= 18 && h < 22) {
    return { key: 'evening', label: 'Buổi tối', hint: 'Tối ấm áp — thời điểm dễ mở lòng, tâm sự chuyện trong ngày.' };
  }
  return { key: 'late_night', label: 'Đêm khuya', hint: 'Đêm đã muộn — giọng trầm dịu, quan tâm nhẹ xem có nên ngủ sớm hay không.' };
}

/* ── Repeat-Input Semantic Key ── */
const REPEAT_FILLER_TOKENS = new Set([
  'qua', 'lam', 'that', 'day', 'luon', 'nhi', 'nha', 'nhe', 'a', 'co', 'ghe',
  'roi', 'ne', 'ha', 'oi', 'chu', 'do', 'vay', 'the', 'vai', 'thoi', 'di', 'nua',
  'hoi', 'rat', 'cuc', 'ky', 'sieu', 'luon', 'troi', 'nhieu', 'chut', 'ti', 'xiu',
  'dinh', 'ma', 'thi', 'ne', 'hen', 'henn', 'ok', 'uh', 'u', 'o',
]);

export function normalizeRepeatKey(text) {
  const norm = normalizeVietnamese(text);
  const tokens = norm.foldedTokens.filter((tok) => tok && !REPEAT_FILLER_TOKENS.has(tok));
  if (tokens.length === 0) return norm.folded.slice(0, 80);
  return tokens.join(' ').slice(0, 100);
}
