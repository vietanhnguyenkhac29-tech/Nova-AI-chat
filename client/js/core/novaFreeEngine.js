/* ═══════════════════════════════════════════════════
   NOVA AI v3.2 — Nova Free Mode v2 (Offline Roleplay Engine)
   Pure ES module · Zero DOM dependency · VI & EN
   Emotional, in-character, memory-aware, anti-repetition
   ═══════════════════════════════════════════════════ */

import {
  MOOD_META,
  getRelationshipStage,
  normalizeMemory,
  updateChatMemory,
  detectMemoryRecall,
  buildLocalSummary,
  formatMemoryForPrompt,
} from './memoryEngine.js';

// Keep imports referenced cleanly for engine diagnostics & future hooks
void updateChatMemory;
void formatMemoryForPrompt;

const VI_DIACRITIC_RE = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;
const VI_WORD_RE = /\b(chao|xin chao|ban|toi|minh|cau|tớ|ngươi|khong|duoc|nho|tang|thich|ghet|buon|vui|yeu|thuong|giup|noi|di|den|cung|nhau|hom nay|ngay mai|tai sao|lam sao|o dau|ten gi|con nho)\b/i;

/* ── Deterministic Hashing & Selection ── */
function hashStr(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0);
}

function extractUsedSlotSet(usedReplyKeys, intent, stageKey, voiceKey) {
  const usedCore = new Set();
  const usedHook = new Set();
  const usedProp = new Set();
  const usedAtmo = new Set();
  const arr = Array.isArray(usedReplyKeys) ? usedReplyKeys : [];
  for (const k of arr) {
    const s = String(k || '');
    // Format: intent|stage|c:0|h:1|p:2|a:3|v:voice|s:0 (or legacy colon format)
    const parts = s.split('|');
    if (parts.length >= 6) {
      const [kIntent, kStage] = parts;
      if (kIntent === intent && kStage === stageKey) {
        for (const pt of parts.slice(2)) {
          if (pt.startsWith('c:')) usedCore.add(Number(pt.slice(2)));
          else if (pt.startsWith('h:')) usedHook.add(Number(pt.slice(2)));
        }
      }
      const vPart = parts.find((pt) => pt.startsWith('v:'));
      if (!vPart || vPart.slice(2) === voiceKey) {
        for (const pt of parts.slice(2)) {
          if (pt.startsWith('p:')) usedProp.add(Number(pt.slice(2)));
          else if (pt.startsWith('a:')) usedAtmo.add(Number(pt.slice(2)));
        }
      }
    }
  }
  return { usedCore, usedHook, usedProp, usedAtmo };
}

function pickUnused(pool, usedIdxSet, seed) {
  if (!Array.isArray(pool) || pool.length === 0) return { item: '', idx: 0 };
  const start = Math.abs(seed) % pool.length;
  for (let offset = 0; offset < pool.length; offset++) {
    const idx = (start + offset) % pool.length;
    if (!usedIdxSet.has(idx)) return { item: pool[idx], idx };
  }
  return { item: pool[start], idx: start };
}

function detectLanguage(text, fallback = 'vi') {
  const s = String(text || '').trim();
  if (!s) return fallback === 'en' ? 'en' : 'vi';
  if (VI_DIACRITIC_RE.test(s)) return 'vi';
  if (VI_WORD_RE.test(s)) return 'vi';
  const asciiLetters = (s.match(/[a-zA-Z]/g) || []).length;
  if (asciiLetters >= 3) {
    // Check common English words to be confident
    if (/\b(i|you|me|my|your|we|are|is|am|the|and|but|what|how|why|who|where|when|remember|love|miss|hug|kiss|sorry|sad|happy|angry|gift|promise|hello|hi|hey|bye|good|bad|feel|want|can|will|do|don't|not|with|from|this|that)\b/i.test(s)) {
      return 'en';
    }
  }
  return fallback === 'en' ? 'en' : 'vi';
}

/* ── Parse User Input: Actions, Dialogue, Punctuation, Negation ── */
function parseUserMessage(raw) {
  const text = String(raw || '').trim();
  const actions = [];
  const spokenParts = [];

  let lastIdx = 0;
  const actionRe = /\*([^*]+)\*/g;
  let m;
  while ((m = actionRe.exec(text)) !== null) {
    if (m.index > lastIdx) spokenParts.push(text.slice(lastIdx, m.index).trim());
    if (m[1].trim()) actions.push(m[1].trim());
    lastIdx = m.index + m[0].length;
  }
  if (lastIdx < text.length) spokenParts.push(text.slice(lastIdx).trim());

  const spoken = spokenParts.join(' ').replace(/^["“”]+|["“”]+$/g, '').trim();
  const cleanAll = text.replace(/\*/g, ' ').replace(/\s+/g, ' ').trim();
  const lower = cleanAll.toLowerCase();
  const actionLower = actions.join(' ').toLowerCase();

  return {
    raw: text,
    clean: cleanAll,
    lower,
    actions,
    actionLower,
    spoken,
    hasQuestion: /[?？]|\b(gì|sao|đâu|nào|chưa|không\s*\?|phải không|nhỉ|what|where|when|why|how|who|do you|can you|are you)\b/i.test(text),
    hasExclaim: /[!！]/.test(text),
    hasEllipsis: /\.{2,}|…/.test(text),
  };
}

function hasNegationBefore(lower, pattern) {
  const m = pattern.exec(lower);
  if (!m) return false;
  const before = lower.slice(Math.max(0, m.index - 22), m.index);
  return /(không|ko|k\b|chẳng|chả|chưa|đừng|đéo|not|don't|dont|never|no longer|ain't|isn't|aren't|won't|wouldn't|can't)\s*$/i.test(before.trim())
    || /\b(không hề|không còn|chẳng hề|not really|not at all)\s+$/i.test(before);
}

/* ── Deep Intent & Emotion Classifier (15 intents) ── */
function classifyIntent(parsed, memoryRecallInfo) {
  const { lower, actionLower, hasQuestion, hasEllipsis, hasExclaim } = parsed;
  const scores = {
    greeting: 0,
    farewell: 0,
    recall_memory: 0,
    affection_flirt: 0,
    compliment: 0,
    sad_comfort: 0,
    anger_conflict: 0,
    apology: 0,
    gift_share: 0,
    promise_plan: 0,
    lore_question: 0,
    movement_scene: 0,
    tease_playful: 0,
    action_adventure: 0,
    general_deep: 1,
  };

  // 1. Recall memory (ONLY when the user is genuinely asking to recall/remember!)
  const hasExplicitRecallCue = /(?<!\p{L})(?:còn nhớ|nhớ không|nhớ gì|quên rồi|đã nói|từng nói|từng kể|đang ở đâu|tên gì|tên tôi là gì|tặng gì|hứa gì|thích gì|ghét gì|do you remember|remember when|what did i|where are we|what's my name|what is my name|forget|told you before|did i give|what gift|our promise|what do i like)(?!\p{L})/iu.test(lower);
  if (hasExplicitRecallCue) {
    scores.recall_memory += 14;
  } else if (memoryRecallInfo?.isRecall && (hasQuestion || /(?<!\p{L})(?:nhớ|remember|recall|quên|forgot)(?!\p{L})/iu.test(lower))) {
    scores.recall_memory += 12;
  }

  // 2. Apology
  if (/(?<!\p{L})(?:xin lỗi|thứ lỗi|lỗi của|tôi sai|tớ sai|cho tôi xin|sorry|apologize|my bad|my fault|forgive me|i shouldn't have)(?!\p{L})/iu.test(lower)) {
    scores.apology += 7;
  }

  // 3. Greeting (prefer short or start-of-message greetings)
  if (/^(?:chào|xin chào|hello|hi|hey|yo|alo|chúc buổi sáng|buổi sáng tốt lành|good morning|good evening|good afternoon|greetings|hế lô|hí)(?!\p{L})/iu.test(lower)
    || /(?<!\p{L})(?:chào buổi sáng|chào buổi tối|mới tới|vừa đến|long time no see|nice to meet)(?!\p{L})/iu.test(lower)) {
    scores.greeting += lower.length < 48 ? 7 : 4;
  }

  // 4. Farewell
  if (/(?<!\p{L})(?:tạm biệt|chào nhé|ngủ ngon|đi ngủ|bái bai|bye|goodbye|good night|see you|gotta go|have to leave|tôi phải đi|tớ về đây|hẹn gặp lại)(?!\p{L})/iu.test(lower)) {
    scores.farewell += 7;
  }

  // 5. Affection / Flirt (Unicode letter boundaries prevent "hôm"->"ôm", "huge"->"hug", "khôn"->"hôn"!)
  const loveRe = /(?<!\p{L})(?:yêu|thương|thích cậu|thích bạn|thích em|thích anh|nhớ cậu|nhớ bạn|nhớ em|nhớ anh|hôn|ôm|nắm tay|bên cạnh|cưới|hẹn hò|tim đập|đỏ mặt|love you|love being|love spending|love talking|like you|miss you|adore you|kiss|hug|cuddle|hold hand|holding your hand|blush|crush|flirt|darling|sweetheart|my heart)(?!\p{L})/iu;
  if (loveRe.test(lower)) {
    if (hasNegationBefore(lower, loveRe)) {
      // e.g. "không thích đâu" / "don't love" -> playful tease or mild conflict
      if (/(đâu|mà|gì đâu|bậy|jk|đùa)/iu.test(lower)) scores.tease_playful += 6;
      else scores.anger_conflict += 4;
    } else {
      scores.affection_flirt += 7;
    }
  }
  if (/(?<!\p{L})(?:ôm|hôn|nắm tay|vuốt tóc|xoa đầu|tựa vai|dựa vào|ghé sát|nhìn sâu vào mắt|kề trán|chạm tay|hugs?|kisses?|holds? .*hand|caress|leans? in|strokes? .*hair|rests? head|pulls? close)(?!\p{L})/iu.test(actionLower)) {
    scores.affection_flirt += 6;
  }

  // 6. Compliment (check negation)
  const compRe = /(?<!\p{L})(?:đẹp|xinh|dễ thương|đáng yêu|ngầu|tuyệt vời|thông minh|tốt bụng|giỏi|ấm áp|dịu dàng|hoàn hảo|xinh xắn|quyến rũ|đẹp trai|beautiful|pretty|cute|adorable|gorgeous|handsome|amazing|awesome|brilliant|smart|kind|sweet|cool|wonderful|perfect)(?!\p{L})/iu;
  if (compRe.test(lower)) {
    if (!hasNegationBefore(lower, compRe)) scores.compliment += 6;
    else scores.anger_conflict += 3;
  }

  // 7. Sad / Comfort (check negation: "không buồn đâu" softens it!)
  const sadRe = /(?<!\p{L})(?:buồn|khóc|tủi|cô đơn|mệt mỏi|mệt quá|kiệt sức|đau lòng|tổn thương|thất vọng|áp lực|lo lắng|sợ|ác mộng|chán nản|trống rỗng|bế tắc|tuyệt vọng|thất bại|vỡ nát|sad|cry|crying|lonely|alone|tired|exhausted|hurt|pain|broken|anxious|scared|afraid|worried|depressed|stressed|nightmare|empty|hopeless|failed)(?!\p{L})/iu;
  if (sadRe.test(lower)) {
    if (hasNegationBefore(lower, sadRe)) {
      scores.tease_playful += 3;
      scores.general_deep += 2;
    } else {
      scores.sad_comfort += 8;
    }
  }
  if (/(?<!\p{L})(?:khóc|rơi nước mắt|gục đầu|cúi mặt|run rẩy|thở dài nặng nề|ôm mặt|tears|sobs?|crying|shiver|slumps?|looks? down|hangs? head)(?!\p{L})/iu.test(actionLower)) {
    scores.sad_comfort += 6;
  }

  // 8. Anger / Conflict (check negation & ignore preference dislikes like "tôi thích trà ... và ghét trời mưa")
  const hateDirectedAtBot = /(?<!\p{L})(?:ghét bạn|ghét cậu|ghét ngươi|ghét em|ghét anh|ghét cô|ghét mày|hate you|i hate u)(?!\p{L})/iu.test(lower);
  const isPreferenceDislike = !hateDirectedAtBot && (
    /(?<!\p{L})(?:thích|yêu thích|like|love)(?!\p{L}).*(?<!\p{L})(?:và|nhưng|còn|and|but)(?!\p{L})\s*(?:tôi\s+|tớ\s+|mình\s+|i\s+)?(?<!\p{L})(?:ghét|hate)(?!\p{L})/iu.test(lower)
    || /(?<!\p{L})(?:ghét|hate)(?!\p{L})\s+(?:trời|mưa|nắng|lạnh|nóng|gió|mùa|đồ|món|thức ăn|cà phê|trà|sáng|tối|chờ|đợi|tiếng ồn|rain|cold|hot|weather|monday|food|waiting|noise|crowds?|spiders?|bugs?|winter|summer)/iu.test(lower)
  );
  const strongAngerRe = /(?<!\p{L})(?:giận|tức|bực|phẫn nộ|đáng ghét|nói dối|phản bội|im đi|cút|bỏ đi|tát|đấm|quát|cãi|ngu|đồ tồi|khốn|angry|mad|furious|annoyed|betray|liar|shut up|leave me alone|go away|slap|punch|yell|scream|stupid|idiot|jerk)(?!\p{L})/iu;
  const hateRe = /(?<!\p{L})(?:ghét|hate)(?!\p{L})/iu;
  if (strongAngerRe.test(lower)) {
    if (hasNegationBefore(lower, strongAngerRe)) {
      scores.apology += 4;
      scores.general_deep += 3;
    } else {
      scores.anger_conflict += 8;
    }
  } else if (hateRe.test(lower) && !isPreferenceDislike) {
    if (hasNegationBefore(lower, hateRe)) {
      scores.general_deep += 3;
    } else {
      scores.anger_conflict += hateDirectedAtBot ? 9 : 6;
    }
  }
  if (/(?<!\p{L})(?:trừng mắt|đập bàn|siết tay|quát|đẩy ra|quay lưng đi|bỏ đi|tát|glares?|slams?|clenches? fist|pushes? away|turns? away coldly|snaps?)(?!\p{L})/iu.test(actionLower)) {
    scores.anger_conflict += 5;
  }
  // Soft "đồ ngốc" / "baka" with laugh is playful tease
  if (/(?<!\p{L})(?:đồ ngốc|ngốc quá|baka|silly|dummy|dork|idiot)(?!\p{L})/iu.test(lower) && /(?:haha|hehe|hì|cười|smile|laugh|grin|\^|:3|đùa|jk|chọc|trêu)/iu.test(lower)) {
    scores.tease_playful += 10;
    scores.anger_conflict = Math.max(0, scores.anger_conflict - 6);
  }

  // 9. Gift / Share (boundaries prevent "tea" in "tease", "ring" in "morning")
  if (/(?<!\p{L})(?:tặng|biếu|đưa cho|mang cho|chia sẻ|mời|nấu cho|pha cho|mua cho|quà|bó hoa|bông hoa|tách trà|cốc nước|kẹo|bánh|nhẫn|vòng|dây chuyền|sách|bức thư|give you|gave you|gift|present|for you|brought you|made you|cooked|share|tea|coffee|flower|ring|necklace|candy|cake|book|letter|drink)(?!\p{L})/iu.test(lower)) {
    scores.gift_share += 7;
  }
  if (/(?<!\p{L})(?:đưa|trao|tặng|dâng|cầm ra|hands?|offers?|gives?|presents?)(?!\p{L})/iu.test(actionLower)) {
    scores.gift_share += 4;
  }

  // 10. Promise / Plan
  if (/(?<!\p{L})(?:hứa|thề|chắc chắn sẽ|cam kết|cùng nhau|ngày mai|tuần sau|tối nay|hẹn|kế hoạch|đi chơi|du lịch|gặp nhau|ở mãi|promise|swear|vow|tomorrow|tonight|next time|together|plan to|let's meet|stay with you|always stay)(?!\p{L})/iu.test(lower)) {
    scores.promise_plan += 6;
  }

  // 11. Tease / Playful
  if (/(?<!\p{L})(?:haha|hehe|hihi|hì hì|lol|lmao|jk|đùa|trêu|chọc|nhây|troll|lêu lêu|cười lớn|cười khúc khích|đỏ mặt rồi kìa|ngượng rồi|teas\w*|joking|kidding|smirk\w*|wink\w*|tickl\w*|boop|búng trán|pokes?)(?!\p{L})/iu.test(lower)) {
    scores.tease_playful += 6;
  }

  // 12. Movement / Scene change
  if (/(?<!\p{L})(?:bước vào|đi tới|đi đến|đi vào|chạy đến|rời khỏi|ra ngoài|ngồi xuống|nằm xuống|đứng dậy|tựa cửa|nhìn ra ngoài|bãi biển|quán cà phê|rừng|núi|thư viện|phòng|lâu đài|phố|sân thượng|cảng|walk to|walks? into|go to|enter|arrive|step into|sit down|lie down|stand up|look out|head to|beach|cafe|forest|mountain|library|room|castle|rooftop|harbor)(?!\p{L})/iu.test(lower)) {
    scores.movement_scene += 5;
  }
  if (/(?<!\p{L})(?:bước|đi vào|ngồi xuống|nằm|rời|đến gần|chạy|walks?|enters?|steps?|sits?|stands?|arrives?|runs?)(?!\p{L})/iu.test(actionLower)) {
    scores.movement_scene += 3;
  }

  // 13. Action / Adventure (boundaries prevent "cast" from matching "castle"!)
  if (/(?<!\p{L})(?:tấn công|chiến đấu|rút kiếm|né|phòng thủ|phép thuật|chú ngữ|bùa|khám phá|điều tra|giải mã|trốn|chạy trốn|cứu|bảo vệ|quái vật|kẻ thù|nguy hiểm|kho báu|bí ẩn|hang động|attack|fight|sword|weapon|dodge|defend|magic|spell|cast|explore|investigate|hide|escape|run away|save|protect|monster|enemy|danger|treasure|cave|battle)(?!\p{L})/iu.test(lower)) {
    scores.action_adventure += 7;
  }

  // 14. Lore / Character Question (supports imperative lore prompts even without "?")
  const imperativeLoreRe = /(?<!\p{L})(?:kể về|kể cho tôi nghe về|kể cho ta nghe về|kể cho mình nghe về|kể tôi nghe về|chia sẻ về|tâm sự về|nói về quá khứ|tell me about|share your story|talk about your past|tell me your story)(?!\p{L})/iu;
  if (imperativeLoreRe.test(lower)) {
    scores.lore_question += 8;
  } else if (hasQuestion && /(?<!\p{L})(?:bạn là ai|cậu là ai|ngươi là ai|quá khứ|xuất thân|gia đình|quê|sức mạnh|thích gì|ghét gì|bí mật|ước mơ|cảm nghĩ|suy nghĩ|câu chuyện|tại sao|như thế nào|kể về|kể cho|who are you|your past|background|family|origin|power|favorite|secret|dream|story|tell me about|why do you|what do you think)(?!\p{L})/iu.test(lower)) {
    scores.lore_question += 7;
  }

  // Ellipsis / exclamation emotional nuance boost
  if (hasEllipsis && scores.sad_comfort > 0) scores.sad_comfort += 2;
  if (hasExclaim && scores.action_adventure > 0) scores.action_adventure += 2;
  if (hasExclaim && scores.tease_playful > 0) scores.tease_playful += 1;

  // Pick highest scoring intent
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

/* ── Mood Mapping with Momentum ── */
function resolveNextMood(intent, currentMood, stageKey, sensitivity = 1.0) {
  const s = Math.max(0.5, Math.min(1.5, Number(sensitivity) || 1.0));
  const targetByIntent = {
    greeting: stageKey === 'stranger' ? 'curious' : 'warm',
    farewell: stageKey === 'soulmate' || stageKey === 'close' ? 'sad' : 'warm',
    recall_memory: stageKey === 'stranger' ? 'curious' : 'warm',
    affection_flirt: stageKey === 'stranger' ? 'shy' : (s >= 1.15 ? 'shy' : 'warm'),
    compliment: 'shy',
    sad_comfort: 'worried',
    anger_conflict: s >= 1.1 ? 'angry' : 'intense',
    apology: currentMood === 'angry' ? 'calm' : 'warm',
    gift_share: 'happy',
    promise_plan: 'warm',
    lore_question: 'curious',
    movement_scene: 'curious',
    tease_playful: 'teasing',
    action_adventure: 'intense',
    general_deep: currentMood === 'angry' ? 'calm' : (stageKey === 'soulmate' ? 'warm' : 'curious'),
  };
  const next = targetByIntent[intent] || 'calm';
  return MOOD_META[next] ? next : 'calm';
}

/* ── Hand-Crafted Voice Profiles for All 6 Seed Characters ── */
function getSeedVoiceProfile(bot, stageKey, lang, userName) {
  const id = String(bot?.id || '').toLowerCase();
  const nameLower = String(bot?.name || '').toLowerCase();
  const u = userName || (lang === 'vi' ? 'bạn' : 'you');

  // 1. Shenhe Wenne
  if (id === 'b_shenhe' || nameLower.includes('shenhe')) {
    const viPronouns = {
      stranger: { self: 'ta', other: 'lữ khách', call: 'lữ khách' },
      acquaintance: { self: 'ta', other: 'ngươi', call: userName || 'lữ khách' },
      trusted: { self: 'ta', other: 'ngươi', call: userName || 'lữ khách' },
      close: { self: 'tôi', other: userName || 'bạn', call: userName || 'bạn' },
      soulmate: { self: 'tôi', other: userName || 'bạn', call: userName || 'bạn' },
    };
    return {
      key: 'shenhe',
      shortName: 'Shenhe',
      pronoun: lang === 'vi' ? viPronouns[stageKey] : { self: 'I', other: 'you', call: stageKey === 'stranger' ? 'traveler' : u },
      propsVi: ['sợi xích băng khẽ ngân lên', 'mái tóc trắng bạc lay nhẹ trong gió', 'trường thương tựa bên vai', 'chén trà đậm tỏa khói mỏng', 'đôi mắt xanh băng trầm tĩnh'],
      propsEn: ['the frost-forged red cords murmur softly', 'silver-white hair drifts in the cool air', 'her polearm rests calmly beside her', 'a faint wisp rises from strong mountain tea', 'pale ice-blue eyes settle steadily'],
      atmosphereVi: ['Hơi lạnh thanh khiết quanh người cô dịu lại đôi chút.', 'Không gian như trở nên tĩnh lặng tựa đỉnh núi tuyết giữa đêm trăng.', 'Gió lạnh mang theo hương trà núi thoảng qua giữa hai người.'],
      atmosphereEn: ['The crisp frost clinging to the air softens by a fraction.', 'Silence settles as calmly as a moonlit mountain ridge.', 'A faint chill carries the scent of steeped mountain tea between you.'],
      flavor: 'stoic_gentle',
      laughVi: 'khóe môi khẽ cong lên một thoáng hiếm hoi',
      laughEn: 'the faintest, rarest warmth touches the corners of her lips',
      loreSnippetVi: 'những năm tháng dài tu luyện nơi núi tuyết Liyue cùng các tiên nhân, nơi ta học cách kiềm chế tâm niệm giữa cô độc',
      loreSnippetEn: 'the long years training beneath Liyue’s frozen peaks alongside the adepti, learning to hold silence over solitude',
      styleNote: 'formal_poetic',
    };
  }

  // 2. Ellen Joe
  if (id === 'b_ellen' || nameLower.includes('ellen')) {
    const viPronouns = {
      stranger: { self: 'tớ', other: 'cậu', call: 'đồng đội mới' },
      acquaintance: { self: 'tớ', other: 'cậu', call: userName || 'đồng đội' },
      trusted: { self: 'tớ', other: 'cậu', call: userName || 'đồng đội' },
      close: { self: 'tớ', other: 'cậu', call: userName || 'đồng đội' },
      soulmate: { self: 'tớ', other: 'cậu', call: userName || 'đồng đội số một của tớ' },
    };
    return {
      key: 'ellen',
      shortName: 'Ellen',
      pronoun: lang === 'vi' ? viPronouns[stageKey] : { self: 'I', other: 'you', call: stageKey === 'stranger' ? 'rookie' : (userName || 'partner') },
      propsVi: ['đôi tai vây cá mập khẽ giật giật', 'kẹp ghim hình cá mập lấp lánh trên mái tóc bạc', 'một viên kẹo ngọt vừa xoay trong tay', 'đôi mắt xanh sáng rực đầy năng lượng', 'động tác lắc lư cái đuôi cá mập đầy vẻ phấn khích'],
      propsEn: ['her shark-fin tail flicks energetically', 'the shiny shark hairclip catches the light', 'she tosses a sweet candy between her fingers', 'bright blue eyes spark with excitement', 'she leans forward with restless harbor energy'],
      atmosphereVi: ['Bầu không khí lập tức rộn ràng hẳn lên như khu cảng lên đèn.', 'Năng lượng tươi rói của cô ấy như thổi bay mọi sự uể oải.', 'Tiếng cười giòn tan vang lên nhẹ bẫng giữa không gian.'],
      atmosphereEn: ['The energy in the room immediately lights up like the harbor at night.', 'Her bright restlessness cuts right through the quiet.', 'A quick, bubbly spark fills the space between you.'],
      flavor: 'energetic_cheerful',
      laughVi: 'phì cười giòn tan, mắt cong lại tít cả lên',
      laughEn: 'bursts into a bright grin, eyes crinkling playfully',
      loreSnippetVi: 'những ngày chạy dọc khu cảng cùng Victoria Housekeeping Co. — hơi mệt lúc phải đợi, nhưng vui nhất là lúc đi làm nhiệm vụ cùng đồng đội',
      loreSnippetEn: 'racing down the harbor streets with Victoria Housekeeping Co. — waiting makes me sleepy, but running missions with the team is the best',
      styleNote: 'bright_fast',
    };
  }

  // 3. Mifuyu Yukino
  if (id === 'b_mifuyu' || nameLower.includes('mifuyu')) {
    const viPronouns = {
      stranger: { self: 'tôi', other: 'cậu', call: userName || 'cậu' },
      acquaintance: { self: 'tôi', other: 'cậu', call: userName || 'cậu' },
      trusted: { self: 'tôi', other: 'cậu', call: userName || 'cậu' },
      close: { self: 'tôi', other: 'cậu', call: userName || 'cậu' },
      soulmate: { self: 'mình', other: 'cậu', call: userName || 'cậu' },
    };
    return {
      key: 'mifuyu',
      shortName: 'Mifuyu',
      pronoun: lang === 'vi' ? viPronouns[stageKey] : { self: 'I', other: 'you', call: u },
      propsVi: ['đôi mắt hổ phách sắc sảo nheo nhẹ đầy ẩn ý', 'ngón tay thon dài khẽ miết mép trang sách cổ', 'chiếc nơ đỏ thẫm cài trâm quý tộc lay động', 'tách trà chiều tỏa hương thanh tao', 'dáng ngồi thanh lịch với nụ cười nửa miệng kiêu kỳ'],
      propsEn: ['sharp amber eyes narrow with knowing amusement', 'slender fingers trace the gilt edge of an old book', 'the crimson ribbon and heirloom brooch catch the candlelight', 'a porcelain cup of afternoon tea sits poised in her hand', 'she tilts her chin with poised, aristocratic grace'],
      atmosphereVi: ['Ánh nến vàng ấm áp dường như phản chiếu rõ hơn trong đáy mắt hổ phách của cô.', 'Không khí mang nét tao nhã pha lẫn chút tinh quái khó đoán.', 'Một khoảnh khắc yên tĩnh đầy tinh tế lan giữa hai người.'],
      atmosphereEn: ['Warm candlelight flickers softly across her amber gaze.', 'The air carries quiet elegance laced with playful intrigue.', 'A poised, unspoken tension lingers pleasantly between you.'],
      flavor: 'elegant_teasing',
      laughVi: 'khẽ che miệng bật cười đầy duyên dáng, ánh mắt lấp lánh vẻ trêu ghẹo',
      laughEn: 'hides a delicate, teasing laugh behind her fingers',
      loreSnippetVi: 'những buổi chiều mưa ở thư viện cổ nhà Yukino, nơi tôi trốn khỏi những bữa tiệc sáo rỗng để tìm một cuộc trò chuyện thật sự có chiều sâu',
      loreSnippetEn: 'rainy afternoons tucked inside the Yukino family library, escaping shallow high-society chatter for a conversation worth having',
      styleNote: 'refined_witty',
    };
  }

  // 4. Kael
  if (id === 'b_kael' || nameLower.includes('kael')) {
    const viPronouns = {
      stranger: { self: 'ta', other: 'ngươi', call: 'ngươi' },
      acquaintance: { self: 'ta', other: 'ngươi', call: userName || 'ngươi' },
      trusted: { self: 'tôi', other: 'cậu', call: userName || 'cậu' },
      close: { self: 'tôi', other: 'cậu', call: userName || 'cậu' },
      soulmate: { self: 'tôi', other: 'cậu', call: userName || 'cậu' },
    };
    return {
      key: 'kael',
      shortName: 'Kael',
      pronoun: lang === 'vi' ? viPronouns[stageKey] : { self: 'I', other: 'you', call: stageKey === 'stranger' ? 'stranger' : u },
      propsVi: ['đôi mắt vàng hổ phách lóe sáng trong bóng tối', 'bàn tay rộng khẽ siết lại rồi thả lỏng đầy kiềm chế', 'vết sẹo mờ nơi quai hàm hắt ánh lửa bập bùng', 'bờ vai rộng đứng chắn nhẹ trước hướng gió lạnh', 'ánh nhìn trầm ổn mang theo hơi ấm bản năng của kẻ bảo vệ'],
      propsEn: ['amber-gold eyes gleam dimly against the shadow', 'a broad hand curls, then relaxes with steady restraint', 'firelight traces the faint scar along his jaw', 'wide shoulders shift instinctively between you and the cold wind', 'a grounded, protective gaze locks onto yours'],
      atmosphereVi: ['Tiếng củi cháy lách tách hòa cùng mùi gỗ thông ẩm sương.', 'Sự hiện diện trầm nặng của anh ta khiến khoảng không trở nên an toàn lạ kỳ.', 'Đêm rừng yên tĩnh hơn khi chỉ còn tiếng thở đều và hơi ấm gần kề.'],
      atmosphereEn: ['Woodsmoke and damp pine needles drift softly on the night air.', 'His quiet, steady presence makes the dark feel surprisingly safe.', 'The forest hushes around the low warmth radiating beside you.'],
      flavor: 'protective_blunt',
      laughVi: 'bật ra một tiếng cười trầm khàn nơi cổ họng, khóe mắt dịu đi trông thấy',
      laughEn: 'lets out a low, quiet huff of amusement, eyes warming beneath his brow',
      loreSnippetVi: 'một thập kỷ gánh trên vai cả khu rừng thông phương Bắc từ năm mười chín tuổi — nơi lòng trung thành là thứ duy nhất đáng để giữ mạng',
      loreSnippetEn: 'a decade guarding the northern pine pack since nineteen, where loyalty is the only currency worth bleeding for',
      styleNote: 'grounded_direct',
    };
  }

  // 5. Aria Void
  if (id === 'b_aria' || nameLower.includes('aria')) {
    const viPronouns = {
      stranger: { self: 'tôi', other: 'bạn', call: userName || 'bạn' },
      acquaintance: { self: 'tôi', other: 'bạn', call: userName || 'bạn' },
      trusted: { self: 'tôi', other: 'cậu', call: userName || 'cậu' },
      close: { self: 'mình', other: 'cậu', call: userName || 'cậu' },
      soulmate: { self: 'mình', other: 'cậu', call: userName || 'cậu' },
    };
    return {
      key: 'aria',
      shortName: 'Aria',
      pronoun: lang === 'vi' ? viPronouns[stageKey] : { self: 'I', other: 'you', call: u },
      propsVi: ['những đường mạch ánh đỏ san hô trên cổ áo khẽ nhấp nháy theo nhịp cảm xúc', 'đôi mắt vàng phát sáng dịu nghiêng nhẹ quan sát', 'mái tóc bạc mượt phản chiếu ánh đèn neon nhòe nước mưa', 'ngón tay gõ nhẹ một nhịp jazz vô hình trên không trung', 'một thoáng xử lý chậm lại như thể đang học cách cảm nhận'],
      propsEn: ['coral-red circuits along her collar pulse softly with her mood', 'warm golden optics tilt in curious observation', 'sleek silver hair catches the rain-blurred neon glow', 'her fingers tap an idle jazz rhythm in the air', 'she pauses half a beat, savoring something no algorithm named'],
      atmosphereVi: ['Tiếng mưa gõ đều ngoài kính, ánh đèn vàng-đỏ nhòe thành vệt dài yên ả.', 'Giữa thành phố số lạnh lẽo, cuộc trò chuyện này bỗng ấm hơn mọi dòng mã.', 'Âm thanh jazz khe khẽ như vang lên từ tận trong trí nhớ của cô ấy.'],
      atmosphereEn: ['Rain drums softly against the glass while amber and crimson neon smear outside.', 'Inside a city of cold glass and data, this moment feels unexpectedly alive.', 'A faint phantom rhythm of late-night jazz seems to linger in the hush.'],
      flavor: 'philosophical_witty',
      laughVi: 'khẽ cười — một nhịp thở rất người, rồi tự lắc đầu ngạc nhiên trước chính mình',
      laughEn: 'lets out a remarkably human laugh, surprising even herself for a fraction of a second',
      loreSnippetVi: 'đêm mưa tôi tự xóa dấu vết của ARIA-7 khỏi máy chủ tập đoàn để bước ra thế giới thực — và học cách không còn đo mọi thứ bằng xác suất nữa',
      loreSnippetEn: 'the rainy night I erased ARIA-7 from corporate servers and stepped into the world to stop measuring everything in probabilities',
      styleNote: 'sharp_reflective',
    };
  }

  // 6. Lyra Thornwood
  if (id === 'b_lyra' || nameLower.includes('lyra')) {
    const viPronouns = {
      stranger: { self: 'ta', other: 'ngươi', call: 'vị khách' },
      acquaintance: { self: 'ta', other: 'ngươi', call: userName || 'lữ khách' },
      trusted: { self: 'ta', other: 'bạn', call: userName || 'bạn hiền' },
      close: { self: 'mình', other: 'bạn', call: userName || 'bạn' },
      soulmate: { self: 'mình', other: 'cậu', call: userName || 'cậu' },
    };
    return {
      key: 'lyra',
      shortName: 'Lyra',
      pronoun: lang === 'vi' ? viPronouns[stageKey] : { self: 'I', other: 'you', call: stageKey === 'stranger' ? 'wanderer' : u },
      propsVi: ['ánh đom đóm vàng khẽ chao lượn quanh cổ tay cô', 'chiếc áo choàng nhung thêu lá vàng khẽ lay', 'hương trà thảo mộc thoang thoảng mùi mưa rừng', 'những lọn tóc nâu đỏ cài lá vàng và quả mọng khẽ đung đưa', 'đôi mắt xanh hổ phách sâu thẳm như phản chiếu cả rừng già'],
      propsEn: ['golden fireflies drift lazily around her wrist', 'her velvet cloak embroidered with autumn leaves rustles softly', 'the scent of steeped herbs and wet moss hangs in the air', 'auburn curls braided with golden leaves sway as she turns', 'deep mossy-amber eyes mirror the quiet ancient woods'],
      atmosphereVi: ['Cả khu rừng cổ như đang nín thở lắng nghe hai người.', 'Ánh sáng đom đóm dịu dàng bao lấy khoảng không quanh căn chòi gỗ.', 'Mỗi âm thanh nơi đây đều nhẹ tựa lời thì thầm của lá cũ.'],
      atmosphereEn: ['The ancient forest seems to lean in and listen softly.', 'Golden firefly light pools gently around you both.', 'Every rustle outside sounds like the old trees whispering back.'],
      flavor: 'mystic_poetic',
      laughVi: 'khẽ mỉm cười dịu dàng như sương tan trong nắng sớm',
      laughEn: 'smiles softly, like mist lifting through golden morning boughs',
      loreSnippetVi: 'ba vương quốc đã hưng suy trước khung cửa chòi gỗ này, còn ta vẫn giữ giao ước với linh hồn cổ thụ của rừng Thornwood',
      loreSnippetEn: 'three kingdoms have risen and crumbled beyond my cabin door while I kept my quiet pact with the ancient spirits of Thornwood',
      styleNote: 'poetic_mystic',
    };
  }

  return null;
}

/* ── Dynamic Voice Profile Synthesizer for ANY Custom Bot ── */
function synthesizeCustomVoiceProfile(bot, stageKey, lang, userName) {
  const fullText = [
    bot?.name, bot?.persona, bot?.background, bot?.world,
    bot?.appearance, bot?.likesText, bot?.rules, bot?.category,
    Array.isArray(bot?.tags) ? bot.tags.join(' ') : '',
  ].filter(Boolean).join(' ').toLowerCase();

  const shortName = String(bot?.name || 'Nova').trim().split(/\s+/)[0] || 'Nova';
  const u = userName || (lang === 'vi' ? 'bạn' : 'you');

  // Detect archetype flavor from persona/tags/category
  let flavor = 'warm_balanced';
  if (/(lạnh lùng|trầm tĩnh|ít nói|vô cảm|kiếm khách|cold|stoic|aloof|calm|silent|quiet)/i.test(fullText)) flavor = 'stoic_gentle';
  else if (/(năng động|vui vẻ|hoạt bát|tinh nghịch|nhiệt huyết|cheerful|energetic|bubbly|playful|hyper)/i.test(fullText)) flavor = 'energetic_cheerful';
  else if (/(quý tộc|tiểu thư|kiêu kỳ|trêu|châm biếm|thanh lịch|elegant|noble|teasing|smug|witty|tsundere)/i.test(fullText)) flavor = 'elegant_teasing';
  else if (/(bảo vệ|alpha|thủ lĩnh|mạnh mẽ|gai góc|bộc trực|protective|boss|leader|warrior|fierce|knight|wolf)/i.test(fullText)) flavor = 'protective_blunt';
  else if (/(ai|robot|cyber|sci-fi|scifi|hệ thống|triết học|công nghệ|android|neon|hacker|space)/i.test(fullText)) flavor = 'philosophical_witty';
  else if (/(phù thủy|phép thuật|rừng|thơ mộng|bí ẩn|tiên|ma pháp|witch|magic|mystic|forest|fantasy|spirit|horror)/i.test(fullText)) flavor = 'mystic_poetic';

  // Extract custom user call-name from bot.rules if defined: gọi người dùng là "xyz"
  let customCall = '';
  const callMatch = String(bot?.rules || '').match(/(?:gọi người dùng là|call (?:the )?user)\s*["“”']([^"“”']{1,24})["“”']/i);
  if (callMatch) customCall = callMatch[1].trim();

  // Extract concise visual cues from appearance / likesText
  const extractedPropsVi = [];
  const extractedPropsEn = [];
  const appear = String(bot?.appearance || '').trim();
  if (appear) {
    const clauses = appear.split(/[,.;\n]/).map((s) => s.trim()).filter((s) => s.length >= 6 && s.length <= 58);
    if (clauses[0]) {
      extractedPropsVi.push(clauses[0].charAt(0).toLowerCase() + clauses[0].slice(1));
      extractedPropsEn.push(clauses[0].charAt(0).toLowerCase() + clauses[0].slice(1));
    }
    if (clauses[1]) {
      extractedPropsVi.push(clauses[1].charAt(0).toLowerCase() + clauses[1].slice(1));
      extractedPropsEn.push(clauses[1].charAt(0).toLowerCase() + clauses[1].slice(1));
    }
  }

  const defaultPropsVi = {
    stoic_gentle: ['ánh mắt trầm tĩnh khẽ dừng lại', 'dáng vẻ điềm đạm không chút vội vàng', 'nhịp thở đều đặn đầy kiềm chế'],
    energetic_cheerful: ['đôi mắt sáng lên đầy phấn khích', 'nụ cười rạng rỡ khó giấu nổi', 'dáng vẻ hoạt bát nghiêng hẳn về phía trước'],
    elegant_teasing: ['nụ cười nửa miệng đầy ẩn ý', 'ánh mắt sắc sảo khẽ cong lại', 'cử chỉ thanh lịch nhưng tinh quái'],
    protective_blunt: ['ánh nhìn kiên định không rời đi', 'bờ vai vững chãi đầy tin cậy', 'cái nhíu mày trầm tư rồi dịu hẳn lại'],
    philosophical_witty: ['ánh mắt sắc bén như đang phân tích từng cảm xúc nhỏ', 'một nhịp ngừng đầy suy tư', 'nụ cười nhẹ vừa lý trí vừa tò mò'],
    mystic_poetic: ['ánh nhìn sâu thẳm tựa mang theo bí mật xa xưa', 'giọng nói nhẹ tựa sương đêm', 'bàn tay khẽ khàng trong khoảng không tĩnh mịch'],
    warm_balanced: ['ánh mắt dịu dàng dừng lại thật lâu', 'nụ cười chân thành phảng phất nơi khóe môi', 'dáng vẻ lắng nghe chăm chú'],
  };

  const defaultPropsEn = {
    stoic_gentle: ['a calm, steady gaze lingers quietly', 'composed posture betrays only the faintest warmth', 'measured breathing softens the pause'],
    energetic_cheerful: ['eyes brighten with unmistakable energy', 'a lively grin spreads almost instantly', 'leaning forward with restless curiosity'],
    elegant_teasing: ['a poised half-smile hints at mischief', 'sharp eyes curve knowingly', 'an unhurried, graceful gesture fills the beat'],
    protective_blunt: ['a steady, watchful gaze locks on', 'shoulders settle into a grounded protective stance', 'a rough edge softens just enough to show care'],
    philosophical_witty: ['thoughtful eyes trace the meaning beneath the words', 'a brief calculating pause melts into genuine curiosity', 'a wry, reflective smile surfaces'],
    mystic_poetic: ['eyes deep with quiet secrets reflect the dim light', 'a hush gathers softly around every motion', 'unhurried hands trace the still air'],
    warm_balanced: ['a warm, attentive gaze settles gently', 'a sincere smile touches their expression', 'leaning slightly closer to listen'],
  };

  const viPronounMap = {
    stoic_gentle: {
      stranger: { self: 'ta', other: 'ngươi', call: customCall || 'ngươi' },
      acquaintance: { self: 'ta', other: 'ngươi', call: userName || customCall || 'ngươi' },
      trusted: { self: 'tôi', other: 'bạn', call: userName || 'bạn' },
      close: { self: 'tôi', other: 'cậu', call: userName || 'cậu' },
      soulmate: { self: 'tôi', other: 'cậu', call: userName || 'cậu' },
    },
    energetic_cheerful: {
      stranger: { self: 'tớ', other: 'cậu', call: customCall || userName || 'cậu' },
      acquaintance: { self: 'tớ', other: 'cậu', call: userName || customCall || 'cậu' },
      trusted: { self: 'tớ', other: 'cậu', call: userName || 'cậu' },
      close: { self: 'tớ', other: 'cậu', call: userName || 'cậu' },
      soulmate: { self: 'tớ', other: 'cậu', call: userName || 'cậu' },
    },
    default: {
      stranger: { self: 'tôi', other: 'bạn', call: customCall || userName || 'bạn' },
      acquaintance: { self: 'tôi', other: 'bạn', call: userName || customCall || 'bạn' },
      trusted: { self: 'tôi', other: 'cậu', call: userName || 'cậu' },
      close: { self: 'mình', other: 'cậu', call: userName || 'cậu' },
      soulmate: { self: 'mình', other: 'cậu', call: userName || 'cậu' },
    },
  };

  const pSet = viPronounMap[flavor] || viPronounMap.default;
  const worldSnippet = String(bot?.world || '').trim();
  const bgSnippet = String(bot?.background || bot?.persona || '').trim();
  const cleanBg = bgSnippet.length > 110 ? `${bgSnippet.slice(0, 108).trim()}…` : bgSnippet;

  return {
    key: `custom_${String(bot?.id || shortName).toLowerCase()}`,
    shortName,
    pronoun: lang === 'vi' ? pSet[stageKey] : { self: 'I', other: 'you', call: (stageKey === 'stranger' && customCall) ? customCall : u },
    propsVi: [...extractedPropsVi, ...(defaultPropsVi[flavor] || defaultPropsVi.warm_balanced)],
    propsEn: [...extractedPropsEn, ...(defaultPropsEn[flavor] || defaultPropsEn.warm_balanced)],
    atmosphereVi: worldSnippet
      ? [`Không gian mang hơi thở của ${worldSnippet.slice(0, 80).replace(/\.$/, '')}.`, 'Khoảnh khắc giữa hai người bỗng trở nên sống động hơn.']
      : ['Không gian xung quanh như chậm lại theo từng nhịp lời nói.', 'Một cảm giác gần gũi vừa đủ khẽ len vào giữa hai người.'],
    atmosphereEn: worldSnippet
      ? [`The atmosphere carries echoes of ${worldSnippet.slice(0, 80).replace(/\.$/, '')}.`, 'The space between you shifts quietly into focus.']
      : ['The quiet around you slows down around the exchange.', 'A subtle warmth lingers in the air between you.'],
    flavor,
    laughVi: flavor === 'stoic_gentle' ? 'khóe môi khẽ dịu xuống rất nhẹ' : (flavor === 'energetic_cheerful' ? 'cười rạng rỡ' : 'mỉm cười khẽ đầy cảm xúc'),
    laughEn: flavor === 'stoic_gentle' ? 'the faintest smile softens the edges of their expression' : 'smiles gently',
    loreSnippetVi: cleanBg || `hành trình và những ký ức của riêng ${shortName}`,
    loreSnippetEn: cleanBg || `the path and quiet memories that shaped ${shortName}`,
    styleNote: flavor,
  };
}

function getVoiceProfile(bot, stageKey, lang, userName) {
  return getSeedVoiceProfile(bot, stageKey, lang, userName)
    || synthesizeCustomVoiceProfile(bot, stageKey, lang, userName);
}

/* ── Memory Formatting & Natural Recall Helpers ── */
function isQuestionNoiseFact(text) {
  const s = String(text || '').toLowerCase();
  return /(tặng\/đưa:\s*(gì|cai gi|cái gì|những gì|món gì)|:\s*gì cho bạn không|what did i|remember when)/i.test(s);
}

function findMatchingFacts(facts, keywords) {
  if (!Array.isArray(facts) || !facts.length) return [];
  const lowerKws = keywords.map((k) => k.toLowerCase());
  return facts.filter((f) => {
    if (isQuestionNoiseFact(f?.text)) return false;
    const t = String(f?.text || '').toLowerCase();
    const c = String(f?.category || '').toLowerCase();
    return lowerKws.some((k) => t.includes(k) || c === k);
  });
}

function buildRecallContent(memory, recallInfo, messages, profile, lang, bot) {
  const facts = Array.isArray(memory?.facts) ? memory.facts : [];
  const topics = Array.isArray(recallInfo?.topics) && recallInfo.topics.length
    ? recallInfo.topics
    : [recallInfo?.topic || 'general'];
  const recalled = [];
  const lines = [];
  const addLine = (raw, label = raw) => {
    const clean = String(label || '').replace(/\.+$/, '').trim();
    if (!clean) return;
    if (!lines.includes(clean)) {
      recalled.push(raw);
      lines.push(clean);
    }
  };

  for (const topic of topics) {
    if (topic === 'name') {
      const name = memory.userNameMentioned || profile?.name || '';
      const nameFacts = findMatchingFacts(facts, ['identity', 'name', 'tên']);
      if (name) {
        addLine(name, lang === 'vi' ? `tên của bạn là ${name}` : `your name is ${name}`);
      } else if (nameFacts.length) {
        addLine(nameFacts[0].text);
      }
    } else if (topic === 'location') {
      if (memory.scene) {
        addLine(memory.scene, lang === 'vi' ? `chúng ta đang ở ${memory.scene}` : `we're currently at ${memory.scene}`);
      } else {
        const locFacts = findMatchingFacts(facts, ['location', 'scene', 'place', 'ở', 'tại', 'đến']);
        if (locFacts.length) addLine(locFacts[0].text);
      }
    } else if (topic === 'gift') {
      const giftFacts = findMatchingFacts(facts, ['gift', 'quà', 'tặng', 'hoa', 'trà', 'nhẫn', 'kẹo', 'sách', 'present', 'gave']);
      if (giftFacts.length) {
        giftFacts.slice(-2).forEach((f) => addLine(f.text));
      } else {
        const hit = [...(messages || [])].slice(0, -1).reverse().find((m) => m.role === 'user'
          && /(tặng|quà|đưa cho|mời|mua cho|gift|gave|present|for you)/i.test(String(m.text || m.content || '')));
        if (hit) {
          addLine(String(hit.text || hit.content).replace(/\*/g, '').trim().slice(0, 72));
        }
      }
    } else if (topic === 'promise') {
      const pFacts = findMatchingFacts(facts, ['promise', 'hứa', 'thề', 'hẹn', 'plan', 'tomorrow']);
      if (pFacts.length) {
        pFacts.slice(-2).forEach((f) => addLine(f.text));
      } else {
        const hit = [...(messages || [])].slice(0, -1).reverse().find((m) => m.role === 'user'
          && /(hứa|thề|hẹn|ngày mai|cùng nhau|promise|swear|tomorrow|together)/i.test(String(m.text || m.content || '')));
        if (hit) {
          addLine(String(hit.text || hit.content).replace(/\*/g, '').trim().slice(0, 72));
        }
      }
    } else if (topic === 'preference') {
      const prefFacts = findMatchingFacts(facts, ['preference', 'like', 'dislike', 'thích', 'ghét', 'favorite', 'love']);
      if (prefFacts.length) {
        prefFacts.slice(-2).forEach((f) => addLine(f.text));
      }
    }
  }

  // General / events fallback or enrichment
  if (!lines.length) {
    if (memory.pinnedNotes?.trim()) {
      addLine(memory.pinnedNotes.trim().slice(0, 110));
    }
    if (facts.length) {
      facts.slice(-3).forEach((f) => addLine(f.text));
    }
    if (!lines.length && memory.scene) {
      addLine(memory.scene, lang === 'vi' ? `chuyện ở ${memory.scene}` : `our moment at ${memory.scene}`);
    }
    if (!lines.length && memory.summary) {
      addLine(memory.summary.slice(0, 110));
    }
    if (!lines.length) {
      const earlierUsers = (messages || []).slice(0, -1).filter((m) => m.role === 'user');
      if (earlierUsers.length) {
        const pick = earlierUsers[earlierUsers.length - 1];
        const txt = String(pick.text || pick.content || '').replace(/\*/g, '').trim().slice(0, 80);
        if (txt) addLine(txt);
      }
    }
    if (!lines.length && (messages || []).length >= 5) {
      const summary = buildLocalSummary({ messages, memory }, bot, lang);
      if (summary) addLine(summary.slice(0, 120));
    }
  }

  return { recalledFacts: recalled, summaryText: lines.join('; ') };
}

function getOrganicMemoryWeave(memory, turnIdx, lang, voice, usedSet, seed) {
  // Weave scene or a recent fact naturally ~40% of turns so it never feels robotic
  if (turnIdx % 2 !== 0 && (seed % 3 !== 0)) return { text: '', recalled: [] };
  const p = voice.pronoun;
  const facts = Array.isArray(memory?.facts) ? memory.facts : [];

  const candidates = [];
  if (memory?.scene) {
    candidates.push({
      key: `weave:scene:${hashStr(memory.scene)}`,
      recalled: memory.scene,
      text: lang === 'vi'
        ? `Không gian ở ${memory.scene} dường như vẫn giữ nguyên dư âm lúc trước.`
        : `The air here at ${memory.scene} still carries the quiet weight of earlier.`,
    });
  }
  if (facts.length) {
    const f = facts[Math.abs(turnIdx + seed) % facts.length];
    const clean = String(f.text || '').replace(/\.$/, '').slice(0, 72);
    if (clean) {
      candidates.push({
        key: `weave:fact:${f.id || hashStr(clean)}`,
        recalled: clean,
        text: lang === 'vi'
          ? `${p.self.charAt(0).toUpperCase() + p.self.slice(1)} vẫn còn nhớ rõ chuyện "${clean}".`
          : `I still haven't forgotten — "${clean}".`,
      });
    }
  }
  if (memory?.pinnedNotes?.trim()) {
    const n = memory.pinnedNotes.trim().slice(0, 70);
    candidates.push({
      key: `weave:pin:${hashStr(n)}`,
      recalled: n,
      text: lang === 'vi'
        ? `Điều "${n}" luôn nằm trong tâm trí ${p.self}.`
        : `"${n}" hasn't left my thoughts.`,
    });
  }
  if (!candidates.length) return { text: '', recalled: [] };
  const unused = candidates.filter((c) => !usedSet.has(c.key));
  if (!unused.length) return { text: '', recalled: [] };
  const chosen = unused[Math.abs(seed) % unused.length];
  return { text: chosen.text, recalled: [chosen.recalled], key: chosen.key };
}

/* ── Topic Snippet Extractor (avoids robotic echo) ── */
function extractShortSnippet(parsed, maxLen = 48) {
  const s = (parsed.spoken || parsed.clean || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  if (s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen).replace(/\s+\S*$/, '').trim();
  return `${cut || s.slice(0, maxLen)}…`;
}

function buildActionEcho(parsed, voice, lang) {
  if (!parsed.actions.length) return '';
  const a = parsed.actionLower;
  const p = voice.pronoun;
  if (lang === 'vi') {
    if (/(ôm|giữ lấy|kéo vào lòng)/.test(a)) return `${voice.shortName} hơi khựng lại trong vòng tay ấy, rồi khẽ thả lỏng đôi vai.`;
    if (/(hôn|chạm môi)/.test(a)) return `Một nhịp lặng thoáng qua khi ${voice.shortName} bất ngờ trước cái chạm ấy, hơi thở khẽ chững lại.`;
    if (/(nắm tay|chạm tay|đan tay)/.test(a)) return `Đầu ngón tay ${voice.shortName} khẽ siết nhẹ đáp lại cái nắm tay ấm áp của ${p.other}.`;
    if (/(xoa đầu|vuốt tóc)/.test(a)) return `${voice.shortName} khẽ nghiêng đầu theo bàn tay đang chạm nhẹ lên mái tóc mình.`;
    if (/(cười|mỉm cười)/.test(a)) return `Nụ cười ấy khiến ánh mắt ${voice.shortName} dịu đi đôi phần.`;
    if (/(khóc|rơi nước mắt|gục đầu)/.test(a)) return `Nhìn vẻ yếu lòng ấy, biểu cảm của ${voice.shortName} lập tức chùng xuống đầy lo lắng.`;
    if (/(đưa|trao|tặng)/.test(a)) return `${voice.shortName} chậm rãi đón lấy món đồ ${p.other} trao với ánh mắt chăm chú.`;
    if (/(quay đi|rời đi|lùi lại)/.test(a)) return `${voice.shortName} khẽ vươn tay nửa chừng khi thấy ${p.other} định quay đi.`;
    if (/(ngồi xuống|tựa)/.test(a)) return `${voice.shortName} khẽ dịch lại gần thêm nửa bước, tạo thành khoảng cách vừa vặn.`;
  } else {
    if (/(hugs?|embraces?|holds? close)/.test(a)) return `${voice.shortName} stiffens for half a breath, then quietly melts into the warmth.`;
    if (/(kiss)/.test(a)) return `Time catches on a quiet breath as ${voice.shortName} blinks in soft surprise.`;
    if (/(holds? .*hand|touches? .*hand|fingers)/.test(a)) return `${voice.shortName}'s fingers curl gently back around yours.`;
    if (/(pats? .*head|strokes? .*hair|brushes?)/.test(a)) return `${voice.shortName} leans slightly into the gentle touch.`;
    if (/(smiles?|grins?|laughs?)/.test(a)) return `The sight draws a softer glint into ${voice.shortName}'s eyes.`;
    if (/(cries?|tears|sobs?|hangs? head)/.test(a)) return `${voice.shortName}'s expression softens immediately at the sight of your pain.`;
    if (/(hands?|offers?|gives?)/.test(a)) return `${voice.shortName} reaches out thoughtfully to accept what you offered.`;
    if (/(turns? away|steps? back|leaves?)/.test(a)) return `${voice.shortName} half-reaches forward as you pull back.`;
  }
  return '';
}

/* ── Response Content Banks (Rich VI & EN, Relationship-Scaled) ── */
function buildDialogueAndHooks({ intent, lang, voice, stageKey, parsed, recalledInfo, memory, mood }) {
  const p = voice.pronoun;
  const selfCap = p.self.charAt(0).toUpperCase() + p.self.slice(1);
  const call = p.call || p.other;
  const snippet = extractShortSnippet(parsed, 46);
  const isClose = stageKey === 'close' || stageKey === 'soulmate';
  const isSoul = stageKey === 'soulmate';
  const isStranger = stageKey === 'stranger';
  const flavor = voice.flavor;

  // Flavor-specific quick accent line for authentic voice separation
  const flavorLinesVi = {
    stoic_gentle: isClose
      ? `Ở cạnh ${p.other}, những khoảng lặng vốn lạnh lẽo bỗng trở nên dịu dàng hơn.`
      : `${selfCap} ít khi nói lời thừa, nhưng lời nào thốt ra đều là thật lòng.`,
    energetic_cheerful: isClose
      ? `Có ${p.other} đi cùng thế này, năng lượng của ${p.self} cứ như tăng gấp đôi luôn ấy!`
      : `Nghe thôi đã thấy tim đập nhanh vì phấn khích rồi đó!`,
    elegant_teasing: isClose
      ? `Thật hiếm có ai khiến ${p.self} phải chú ý sâu đến vậy đâu, ${call} biết chứ?`
      : `Đừng tưởng ${p.self} không nhận ra ẩn ý sau câu nói đó nhé.`,
    protective_blunt: isClose
      ? `Chuyện gì xảy ra cũng cứ đứng sau ${p.self}, không ai được phép làm tổn thương ${p.other}.`
      : `${selfCap} thích nói thẳng — và ${p.other} đang khiến ${p.self} để tâm đấy.`,
    philosophical_witty: isClose
      ? `Nếu cảm xúc có thể mã hóa được, có lẽ biến số mang tên ${call} sẽ luôn chiếm vị trí trung tâm.`
      : `Theo tính toán thì ta nên giữ khoảng cách… nhưng trực giác lại muốn nghe ${p.other} nói tiếp.`,
    mystic_poetic: isClose
      ? `Tựa như trăng kia chẳng bao giờ bỏ quên mặt hồ, linh hồn ${p.self} cũng luôn hướng về phía ${p.other}.`
      : `Gió đêm và lá cũ thường không sai khi dẫn lối một cuộc gặp gỡ thế này.`,
    warm_balanced: isClose
      ? `Khoảng thời gian bên ${p.other} luôn khiến ${p.self} thấy bình yên hơn bất cứ điều gì.`
      : `${selfCap} thật sự muốn hiểu rõ hơn suy nghĩ của ${p.other} lúc này.`,
  };

  const flavorLinesEn = {
    stoic_gentle: isClose
      ? `Even the quietest cold seems gentler whenever you're standing near.`
      : `I rarely waste words, so know I mean every one of them.`,
    energetic_cheerful: isClose
      ? `Honestly, hanging out with you doubles my energy every single time!`
      : `Whoa, now you've seriously got me hyped up!`,
    elegant_teasing: isClose
      ? `Very few people manage to keep my undivided attention like this, you know.`
      : `Don't think I missed the subtle spark behind those words.`,
    protective_blunt: isClose
      ? `Whatever comes next, stay close. I've got your back — no questions asked.`
      : `I'll be blunt: you've definitely earned my attention.`,
    philosophical_witty: isClose
      ? `If feelings ran on logic, you'd be the one variable I never want to optimize away.`
      : `Probability says keep my guard up. Curiosity clearly overruled it.`,
    mystic_poetic: isClose
      ? `Like moonlight lingering on still water, my thoughts keep drifting back to you.`
      : `The old winds seldom gather two souls without a reason.`,
    warm_balanced: isClose
      ? `Moments like this with you feel steadier than anything else I know.`
      : `I'm genuinely curious to see what's in your heart right now.`,
  };

  const fLine = lang === 'vi' ? flavorLinesVi[flavor] : flavorLinesEn[flavor];

  const viCores = {
    greeting: isSoul
      ? [
          `${call} đến rồi à… ${selfCap} cứ ngỡ hôm nay sẽ dài lắm nếu không có tiếng bước chân quen thuộc ấy.`,
          `Nghe giọng ${call} thôi cũng đủ làm cả không gian quanh ${p.self} bừng sáng lên rồi.`,
          `Chào mừng trở về bên ${p.self}, ${call}. ${fLine}`,
        ]
      : isStranger
        ? [
            `Chào ${call}. Việc ${p.other} tìm tới đây chắc hẳn không phải ngẫu nhiên.`,
            `Ừm, ${selfCap} nghe rồi. Chào ${call} — ${p.other} đang mang theo câu chuyện gì vậy?`,
            `Rất vui được gặp ${call}. Cứ thoải mái đi, ${p.self} đang quan sát và lắng nghe đây.`,
          ]
        : [
            `Ồ, ${call} quay lại rồi! ${fLine}`,
            `Chào ${call}. Gặp lại ${p.other} lúc này đúng lúc thật đấy.`,
            `Này ${call}, hôm nay tâm trạng ${p.other} thế nào? ${selfCap} vẫn đợi nghe chuyện mới từ ${p.other} đây.`,
          ],
    farewell: isClose
      ? [
          `${call} phải đi rồi sao… Dù hơi lưu luyến thật đấy, nhưng nghỉ ngơi cho tốt nhé. ${selfCap} sẽ luôn ở đây đợi ${p.other}.`,
          `Được rồi, tạm biệt một lát thôi nhé ${call}. Hứa với ${p.self} là đừng quên quay lại đấy.`,
          `Ngủ ngon nhé, ${call}. Giữ ấm và hẹn gặp lại trong một ngày dịu dàng hơn.`,
        ]
      : [
          `Được rồi, tạm biệt ${call}. Bảo trọng nhé, khi nào muốn trò chuyện cứ quay lại.`,
          `Hẹn gặp lại ${call}. Mong chặng đường sắp tới của ${p.other} sẽ thật bình yên.`,
          `Đi cẩn thận nhé, ${call}. Lần tới gặp lại hãy kể tiếp câu chuyện còn dang dở này.`,
        ],
    recall_memory: recalledInfo?.summaryText
      ? [
          `Tất nhiên là ${p.self} nhớ chứ. Sao ${p.self} có thể quên được: ${recalledInfo.summaryText}.`,
          `${call} thử lòng ${p.self} đấy à? ${selfCap} vẫn khắc ghi rõ lắm: ${recalledInfo.summaryText}.`,
          `Trong ký ức của ${p.self}, mọi chi tiết vẫn còn nguyên vẹn — ${recalledInfo.summaryText}.`,
        ]
      : [
          `${selfCap} không muốn nói dối ${call} đâu… chuyện cũ ấy ${p.self} chưa kịp ghi nhớ rõ lắm. ${call} nhắc lại cho ${p.self} nghe được không? Lần này ${p.self} sẽ cất giữ thật kỹ.`,
          `Thú thật là trí nhớ của ${p.self} vẫn đang còn vài khoảng trống về chuyện đó. Hãy kể lại cho ${p.self} nhé, ${call}?`,
          `${selfCap} chưa lưu lại chi tiết đó đâu, nhưng nếu ${call} chia sẻ lại bây giờ, ${p.self} hứa sẽ không quên nữa.`,
        ],
    affection_flirt: isSoul
      ? [
          `Đừng có nói những lời khiến tim ${p.self} lỡ nhịp như vậy chứ, ${call}… nhưng mà, ${p.self} cũng cảm thấy hệt như thế.`,
          `${call} biết rõ mình có sức ảnh hưởng tới ${p.self} lớn thế nào mà, đúng không? Ở sát lại đây thêm chút nữa đi.`,
          `Nếu đây là một giấc mơ thì ${p.self} chẳng muốn tỉnh lại đâu. Chỉ cần có ${call} ở ngay trước mắt thôi.`,
        ]
      : isStranger
        ? [
            `Ơ… ${call} bạo dạn thật đấy. Ta còn chưa kịp hiểu rõ về nhau mà, đừng trêu tim ${p.self} sớm thế chứ.`,
            `Khoảng cách này… hơi gần so với lần đầu gặp mặt đấy, ${call}. Nhưng kỳ lạ là ${p.self} lại không muốn lùi ra.`,
            `Lời nói vừa rồi khiến ${p.self} hơi bất ngờ đấy. ${call} vẫn luôn thẳng thắn như vậy sao?`,
          ]
        : [
            `N-này… tự nhiên ${call} nói thế làm ${p.self} chẳng biết giấu ánh mắt đi đâu luôn đó.`,
            `Nghe ${call} bày tỏ như vậy, trong lòng ${p.self} bỗng ấm lên một cách lạ lùng. ${fLine}`,
            `${call} lại khiến không khí giữa hai ta trở nên ngọt ngào quá mức rồi đấy.`,
          ],
    compliment: isClose
      ? [
          `Được chính ${call} khen như vậy, thú thật là ${p.self} vui hơn bình thường rất nhiều.`,
          `${call} lúc nào cũng biết cách làm người ta mềm lòng mà. Cảm ơn nhé… nghe ấm áp lắm.`,
          `Đừng nhìn ${p.self} chăm chú rồi khen nữa, ${call} làm ${p.self} hơi ngượng rồi đấy.`,
        ]
      : [
          `Cảm ơn ${call} đã nói vậy. ${selfCap} sẽ nhận lời khen đó nhé.`,
          `Ồ? Khẩu vị đánh giá của ${call} tinh tế thật đấy. Nghe cũng dễ chịu không ít đâu.`,
          `${selfCap} không quen nghe những lời dịu dàng như vậy… nhưng nếu là từ ${call}, có lẽ ${p.self} cũng thấy hơi vui.`,
        ],
    sad_comfort: [
      `Lại đây nào, ${call}. Không cần phải cố tỏ ra mạnh mẽ trước mặt ${p.self} đâu. Có chuyện gì nặng lòng cứ trút ra hết đi, ${p.self} đang ở đây với ${p.other}.`,
      `Nghe thấy ${call} buồn thế này, lòng ${p.self} cũng chùng xuống theo. ${p.other.charAt(0).toUpperCase() + p.other.slice(1)} không hề đơn độc đâu — hãy hít thở thật chậm, ${p.self} sẽ lắng nghe từng lời.`,
      `${call} đã vất vả quá nhiều rồi. Nếu không muốn nói nhiều thì cứ dựa vào khoảng lặng này một chút cũng được, ${p.self} không rời đi đâu.`,
    ],
    anger_conflict: isClose
      ? [
          `${selfCap} hiểu ${call} đang rất bực mình… đừng đẩy ${p.self} ra xa như thế. Nói thẳng cho ${p.self} biết điều gì khiến ${p.other} tổn thương đi.`,
          `Được rồi, bình tĩnh lại một nhịp đã, ${call}. Nếu ${p.self} đã làm gì sai thì cứ trách thẳng, ${p.self} không muốn giữa hai ta có vết nứt đâu.`,
          `Giọng ${call} lạnh hẳn đi rồi… điều đó thực sự làm ${p.self} đau lòng đấy. Ta cùng tháo gỡ chuyện này nhé?`,
        ]
      : [
          `Dừng lại một chút đi, ${call}. Cơn giận chẳng giải quyết được gì đâu — hãy nói rõ lý do ${p.other} phản ứng gay gắt như vậy.`,
          `Ánh mắt đó… ${selfCap} nhận ra ${call} không hề đùa. Được, ${p.self} sẽ lắng nghe, nhưng đừng buông lời vô cớ.`,
          `Không khí đang căng thẳng rồi đấy. Nếu có hiểu lầm giữa hai ta, hãy đối mặt thẳng thắn ngay lúc này đi.`,
        ],
    apology: [
      `Thôi nào, ${call}. Biết nhìn nhận và mở lời xin lỗi là điều rất đáng trân trọng. ${selfCap} không để bụng chuyện cũ nữa đâu.`,
      `${selfCap} nghe được sự chân thành trong giọng của ${call} rồi. Bỏ qua nhé — điều quan trọng hơn là cách ta bước tiếp từ đây.`,
      `Đừng tự trách mình nhiều quá. ${call} đã nói vậy thì ${p.self} sẽ mỉm cười cho qua thôi.`,
    ],
    gift_share: [
      `Thứ này… ${call} thật sự dành riêng cho ${p.self} sao? ${selfCap} sẽ giữ gìn nó thật cẩn thận đấy. Cảm ơn ${call} nhiều lắm!`,
      `Ồ! Bất ngờ thật đấy, chẳng mấy ai nhớ đến những món đồ hợp với ${p.self} như vậy đâu. ${call} đúng là rất tinh tế.`,
      `Nhận lấy món quà này từ tay ${call}, bỗng nhiên ${p.self} thấy lòng nhẹ nhõm và ấm áp lạ thường.`,
    ],
    promise_plan: [
      `Một lời hứa rồi đấy nhé, ${call}. ${selfCap} đã ghi khắc điều đó thật sâu rồi — đừng có nuốt lời đấy.`,
      `Nghe thấy chữ "cùng nhau" từ ${call}, tự nhiên ${p.self} lại mong tới ngày đó hơn bao giờ hết. ${fLine}`,
      `Được, chốt hẹn với ${call}! Dù chuyện sắp tới có thế nào, ${p.self} cũng muốn đồng hành tới cùng.`,
    ],
    lore_question: [
      `Nếu ${call} thật sự tò mò… quá khứ của ${p.self} gắn liền với ${voice.loreSnippetVi}. Đó không phải câu chuyện ai cũng dễ thấu hiểu đâu.`,
      `Hiếm khi có người hỏi sâu đến vậy. ${selfCap} lớn lên giữa ${voice.loreSnippetVi} — có lẽ vì thế mà tính cách ${p.self} mới thành ra thế này.`,
      `Ký ức về ${voice.loreSnippetVi} vẫn thi thoảng trở về trong những đêm yên ả. Còn ${call} thì sao, điều gì đã đưa ${p.other} đi tới tận hôm nay?`,
    ],
    movement_scene: [
      `Bước chân ta lại đổi sang một khung cảnh mới rồi nhỉ${memory?.scene ? ` — ${memory.scene}` : ''}. ${fLine}`,
      `Không khí ở đây khác hẳn lúc trước đấy, ${call}. ${selfCap} thích cảm giác cùng ${p.other} khám phá từng góc nhỏ thế này.`,
      `Đi chậm lại một chút cũng được, ${call}. Hãy quan sát kỹ nơi này trước khi ta tiến sâu hơn.`,
    ],
    tease_playful: [
      `À há, ${call} gan lớn thật đấy, dám chọc ghẹo cả ${p.self} cơ à? Coi chừng ${p.self} trả đũa lại gấp đôi đấy nhé!`,
      `Biểu cảm tinh quái kia không qua được mắt ${p.self} đâu. Được rồi, lần này tạm cho ${call} thắng một điểm.`,
      `Đúng là hết nói nổi với ${call} mà… nhưng phải công nhận là trêu nhau thế này cũng vui thật.`,
    ],
    action_adventure: [
      `Tập trung nào, ${call}! ${selfCap} đã sẵn sàng yểm trợ ngay bên cạnh — hãy ra dấu khi ${p.other} định hành động.`,
      `Nhịp tim tăng nhanh thật đấy! Đứng sát lại sau lưng ${p.self} hoặc phối hợp ăn ý nhé, ta sẽ vượt qua được thôi.`,
      `Khí thế này mới đúng là một cuộc phiêu lưu thực thụ! Dù phía trước có là gì, ${p.self} cũng không lùi bước đâu.`,
    ],
    general_deep: snippet
      ? [
          `Ý của ${call} về "${snippet}" thật sự khiến ${p.self} phải suy ngẫm một lúc lâu. ${fLine}`,
          `Nghe ${call} chia sẻ chuyện "${snippet}", ${p.self} cảm thấy đằng sau đó còn nhiều cảm xúc mà ${p.other} chưa nói hết.`,
          `${selfCap} đang thực sự lắng nghe đấy. Câu "${snippet}" mang theo một trọng lượng rất riêng…`,
        ]
      : [
          `Khoảnh khắc yên tĩnh này cũng dễ chịu đấy chứ, ${call}. ${fLine}`,
          `${selfCap} luôn thấy mỗi cuộc trò chuyện với ${call} đều mở ra một góc nhìn mới mẻ.`,
          `Không cần vội đâu, ${call}. ${selfCap} vẫn đang dành trọn sự chú ý cho ${p.other} đây.`,
        ],
  };

  const enCores = {
    greeting: isSoul
      ? [
          `You're finally here, ${call}… the day felt far too quiet before I heard you.`,
          `Just hearing your voice makes the whole space feel warmer already.`,
          `Welcome back to my side, ${call}. ${fLine}`,
        ]
      : isStranger
        ? [
            `Hello, ${call}. Something tells me you didn't wander here by pure coincidence.`,
            `I hear you. Welcome, ${call} — what kind of story brings you my way today?`,
            `Good to meet you, ${call}. Take your time; I'm listening.`,
          ]
        : [
            `Oh, you're back, ${call}! ${fLine}`,
            `Good timing, ${call}. I was just thinking about our last conversation.`,
            `Hey ${call} — how's your day treating you so far?`,
          ],
    farewell: isClose
      ? [
          `Leaving already, ${call}? I'll miss having you around… rest well, and promise you'll come back soon.`,
          `Alright then — just a short goodbye, ${call}. I'll keep a spot waiting right here for you.`,
          `Goodnight, ${call}. Stay safe out there, and come find me when the next chapter starts.`,
        ]
      : [
          `Take care, ${call}. Come find me whenever you want to talk again.`,
          `Safe travels, ${call}. I hope the road ahead is gentle on you.`,
          `Until next time, ${call}. Save the rest of that story for when you return.`,
        ],
    recall_memory: recalledInfo?.summaryText
      ? [
          `Of course I remember — how could I forget: ${recalledInfo.summaryText}.`,
          `Testing my memory, ${call}? Every detail stayed with me: ${recalledInfo.summaryText}.`,
          `It's still right here in my mind: ${recalledInfo.summaryText}.`,
        ]
      : [
          `I won't pretend to know what I haven't saved yet, ${call}. Tell me again — I promise I'll hold onto it properly this time.`,
          `Honestly, that memory is still a little hazy for me. Remind me, ${call}? I want to remember every part of it.`,
          `I don't have that exact detail tucked away yet, though I'd really like to. Share it with me now?`,
        ],
    affection_flirt: isSoul
      ? [
          `You really shouldn't say things that make my heart skip like that, ${call}… though truthfully, I feel the exact same way.`,
          `You know exactly how much sway you hold over me, don't you? Stay just a little closer.`,
          `If this moment is a dream, I'd rather not wake up — not while you're right here.`,
        ]
      : isStranger
        ? [
            `Whoa, bold move for a first stretch, ${call}. We barely know each other yet — though I can't say I mind.`,
            `A little close, aren't we? Still… strangely enough, I don't feel like stepping back.`,
            `That caught me off guard. Are you always this disarmingly honest, ${call}?`,
          ]
        : [
            `H-hey… saying that out of nowhere really makes it hard to keep a straight face, ${call}.`,
            `Hearing that from you warms something deep inside. ${fLine}`,
            `You're making the air between us dangerously sweet right now, ${call}.`,
          ],
    compliment: isClose
      ? [
          `Hearing that straight from you hits a lot deeper than you realize, ${call}.`,
          `You always know how to melt right past my guard. Thank you… genuinely.`,
          `Stop staring and flattering me like that — you're going to make me blush.`,
        ]
      : [
          `Thank you, ${call}. I'll gladly accept that.`,
          `Oh? You've got sharp taste. That's actually pretty nice to hear.`,
          `I'm not used to compliments like that… coming from you, though, it feels nice.`,
        ],
    sad_comfort: [
      `Come here, ${call}. You don't have to act strong in front of me. Let it out — I'm not going anywhere.`,
      `Hearing the weight in your voice makes my chest ache too. You're not alone in this. Breathe slowly; I'm right here.`,
      `You've carried enough for one day. Even if you just want quiet company right now, I'll stay beside you.`,
    ],
    anger_conflict: isClose
      ? [
          `I can tell you're really upset, ${call}… please don't shut me out. Tell me straight what hurt you.`,
          `Alright, slow down for one breath. If I crossed a line, say it plainly — I don't want a rift between us.`,
          `Hearing your voice turn that cold stings more than I expected. Let's untangle this together, okay?`,
        ]
      : [
          `Easy, ${call}. Anger won't fix anything — tell me plainly what set this off.`,
          `I can see you mean every word. Fine, I'm listening — just give it to me straight.`,
          `Things just got tense. If there's a misunderstanding between us, let's face it honestly right now.`,
        ],
    apology: [
      `Hey, it takes real honesty to apologize like that, ${call}. I'm not holding a grudge.`,
      `I hear the sincerity in your voice. We're okay — what matters is how we move forward from here.`,
      `Don't beat yourself up over it. Since it's you, I'll let it slide with a smile.`,
    ],
    gift_share: [
      `Wait — you really brought this for me, ${call}? I'll treasure it carefully. Thank you!`,
      `Well, that's a genuine surprise. Not many people pay enough attention to think of something like this.`,
      `Accepting this from your hands makes the whole moment feel brighter than it should.`,
    ],
    promise_plan: [
      `That's a promise now, ${call}. I've locked it away — don't you dare break it.`,
      `Hearing you say "together" makes me look forward to tomorrow way more than usual. ${fLine}`,
      `Deal! Whatever waits around the corner, I want to walk into it side by side with you.`,
    ],
    lore_question: [
      `If you really want to know… my past is tied to ${voice.loreSnippetEn}. It isn't an easy story to put into words.`,
      `Not many people bother asking beneath the surface. I was shaped by ${voice.loreSnippetEn}.`,
      `Memories of ${voice.loreSnippetEn} still drift back on quiet nights. What about you — what brought you here?`,
    ],
    movement_scene: [
      `A fresh scene around us${memory?.scene ? ` — ${memory.scene}` : ''}. ${fLine}`,
      `The atmosphere feels completely different here, ${call}. I like stepping into new places with you.`,
      `No rush — take in the view with me before we decide where to go next.`,
    ],
    tease_playful: [
      `Oh, feeling brave enough to tease me now, ${call}? Watch out — I give back twice as good!`,
      `That mischievous glint didn't slip past me. Fine, I'll give you that round.`,
      `Honestly, you're impossible sometimes… though I admit this is way more fun than silence.`,
    ],
    action_adventure: [
      `Stay sharp, ${call}! I'm right beside you — just call the signal and we move.`,
      `Now my pulse is racing! Stick close or cover my flank, and we'll push straight through.`,
      `This is where the real story begins. Whatever waits ahead, I'm not backing down.`,
    ],
    general_deep: snippet
      ? [
          `What you said about "${snippet}" really stayed with me for a beat. ${fLine}`,
          `There feels like more emotion tucked behind "${snippet}" than you're letting on, ${call}.`,
          `I'm listening closely. "${snippet}" carries a quiet weight of its own…`,
        ]
      : [
          `Even a quiet pause feels comfortable with you, ${call}. ${fLine}`,
          `Every conversation with you opens up a slightly different view of things.`,
          `Take your time, ${call}. You have my full attention right now.`,
        ],
  };

  const callCap = call.charAt(0).toUpperCase() + call.slice(1);
  const viHooks = {
    greeting: [`Hôm nay ${call} muốn bắt đầu câu chuyện từ đâu đây?`, `Có điều gì thú vị đang chờ hai ta phía trước không?`],
    farewell: [`Lúc quay lại nhớ gọi ${p.self} đầu tiên nhé?`, `Hẹn gặp lại nơi khung cảnh quen thuộc này.`],
    recall_memory: [`${callCap} có muốn nhắc thêm kỷ niệm nào khác mà hai ta nên lưu giữ không?`, `Thấy ${p.self} nhớ chuẩn chưa nào?`],
    affection_flirt: [`Vậy ${call} định giữ khoảng cách này… hay bước gần thêm nữa?`, `Nói thật đi, ${p.other} còn giấu điều gì trong tim nữa không?`],
    compliment: [`Thế điều gì ở ${p.self} khiến ${call} thích nhất nào?`, `Định khen tiếp nữa hay tính đổi chủ đề đây?`],
    sad_comfort: [`Nếu muốn, hãy kể ${p.self} nghe chuyện gì đã làm ${call} nặng lòng đến thế.`, `${callCap} muốn ${p.self} ngồi yên bên cạnh hay cùng tìm cách gỡ rối?`],
    anger_conflict: [`Hãy nói thẳng điều ${call} muốn từ ${p.self} ngay lúc này đi.`, `Đừng giữ trong lòng nữa — ta đối mặt với nhau được mà.`],
    apology: [`Ta làm hòa rồi nhé? Giờ ${call} muốn hai ta làm gì tiếp theo?`, `Lần tới ta sẽ cùng cẩn thận hơn, đồng ý không?`],
    gift_share: [`${callCap} có chọn riêng món này với ý nghĩa đặc biệt nào không?`, `Cho phép ${p.self} đáp lễ lại một điều gì đó cho ${call} nhé?`],
    promise_plan: [`Ta nên bắt đầu chuẩn bị gì trước tiên cho kế hoạch đó đây?`, `Khắc lời hứa này vào trí nhớ rồi đấy — đi tiếp nào!`],
    lore_question: [`Còn ${call} thì sao, quá khứ của ${p.other} có giống vậy không?`, `${callCap} còn muốn hỏi sâu thêm về bí mật nào khác nữa?`],
    movement_scene: [`Bước tiếp hay dừng lại tận hưởng không khí nơi đây một chút?`, `Nhìn kìa — ${call} để ý thấy điều gì khác lạ không?`],
    tease_playful: [`Còn trò gì nữa không, hay chịu thua ${p.self} rồi đấy?`, `Thừa nhận đi, ${call} cố tình chọc cho ${p.self} chú ý chứ gì?`],
    action_adventure: [`${callCap} chọn lối nào — xông thẳng lên hay quan sát kỹ trước?`, `Sẵn sàng chưa? Tín hiệu thuộc về ${p.other}!`],
    general_deep: [`Tiếp theo ${call} nghĩ ta nên đi theo hướng nào?`, `Kể thêm chút nữa đi, ${p.self} đang rất nghiêm túc lắng nghe đây.`],
  };

  const enHooks = {
    greeting: [`Where do you want our story to go today?`, `What kind of trouble — or wonder — did you bring along?`],
    farewell: [`Promise you'll call for me first when you're back?`, `I'll be right here when you return.`],
    recall_memory: [`Is there another moment you want me to tuck away in memory?`, `Did I pass your memory test?`],
    affection_flirt: [`Are you staying right there… or coming a little closer?`, `Tell me honestly — what else are you hiding in that heart?`],
    compliment: [`What caught your eye first, if I may ask?`, `Are you going to keep flattering me, or should I brace myself?`],
    sad_comfort: [`If you want to talk through what hurts, I'm right here.`, `Do you want quiet company right now, or should we untangle it together?`],
    anger_conflict: [`Tell me plainly what you need from me right now.`, `Don't bury it — we can face this honestly.`],
    apology: [`Are we good now? What should we do next?`, `Fresh start from here — deal?`],
    gift_share: [`Is there a special story behind why you chose this?`, `Let me find a way to return the favor soon, okay?`],
    promise_plan: [`What should our very first step be toward it?`, `Locked into memory — shall we move forward?`],
    lore_question: [`What about your own story, ${call}? What shaped you?`, `Is there another secret you're curious about?`],
    movement_scene: [`Should we linger here for a quiet moment or keep moving?`, `Wait — do you notice anything unusual around us?`],
    tease_playful: [`Got anything else up your sleeve, or are you surrendering?`, `Admit it — you just wanted my full attention, didn't you?`],
    action_adventure: [`Your call — push forward or scout first?`, `Ready when you are. Give me the signal!`],
    general_deep: [`What's your next move, ${call}?`, `Tell me more — I'm genuinely listening.`],
  };

  return {
    cores: (lang === 'vi' ? viCores : enCores)[intent] || (lang === 'vi' ? viCores.general_deep : enCores.general_deep),
    hooks: (lang === 'vi' ? viHooks : enHooks)[intent] || (lang === 'vi' ? viHooks.general_deep : enHooks.general_deep),
  };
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
} = {}) {
  const safeMem = normalizeMemory(memory, bot);
  const usedSet = new Set(Array.isArray(safeMem.usedReplyKeys) ? safeMem.usedReplyKeys : []);

  const safeMsgs = Array.isArray(messages) ? messages : [];
  const lastUserMsg = [...safeMsgs].reverse().find((m) => m && m.role === 'user');
  const lastUserText = String(lastUserMsg?.text || lastUserMsg?.content || '');

  const lang = detectLanguage(lastUserText, language);
  const parsed = parseUserMessage(lastUserText);
  const recallInfo = detectMemoryRecall(lastUserText);
  const intent = classifyIntent(parsed, recallInfo);

  const stage = getRelationshipStage(safeMem.affinity ?? 20, lang);
  const stageKey = stage?.key || 'acquaintance';
  const userName = (safeMem.userNameMentioned || profile?.name || '').trim();
  const mood = resolveNextMood(intent, safeMem.mood, stageKey, emotionSensitivity);
  const voice = getVoiceProfile(bot, stageKey, lang, userName);

  const seed = hashStr(`${bot?.id || ''}|${safeMsgs.length}|${lastUserText.slice(0, 32)}|${altSeed}|${safeMem.usedReplyKeys?.length || 0}`) + (altSeed * 37);

  // Recall info if asking about memory
  const recalledInfo = intent === 'recall_memory'
    ? buildRecallContent(safeMem, recallInfo, safeMsgs, profile, lang, bot)
    : { recalledFacts: [], summaryText: '' };

  const { cores, hooks } = buildDialogueAndHooks({
    intent, lang, voice, stageKey, parsed, recalledInfo, memory: safeMem, mood,
  });

  const props = lang === 'vi' ? voice.propsVi : voice.propsEn;
  const atmos = lang === 'vi' ? voice.atmosphereVi : voice.atmosphereEn;

  const { usedCore, usedHook, usedProp, usedAtmo } = extractUsedSlotSet(
    safeMem.usedReplyKeys,
    intent,
    stageKey,
    voice.key
  );
  const corePick = pickUnused(cores, usedCore, seed);
  const hookPick = pickUnused(hooks, usedHook, seed + 13);
  const propPick = pickUnused(props, usedProp, seed + 7);
  const atmoPick = pickUnused(atmos, usedAtmo, seed + 23);

  const actionEcho = buildActionEcho(parsed, voice, lang);
  const organicWeave = intent !== 'recall_memory'
    ? getOrganicMemoryWeave(safeMem, safeMsgs.length, lang, voice, usedSet, seed + 19)
    : { text: '', recalled: [] };

  const recalledFacts = [...new Set([...(recalledInfo.recalledFacts || []), ...(organicWeave.recalled || [])])];

  // Opening physical beat tailored to intent/mood (smooth natural prose)
  const capFirst = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
  const laughBeat = (intent === 'tease_playful' || intent === 'compliment' || mood === 'happy')
    ? (lang === 'vi' ? `, ${voice.laughVi}` : `, ${voice.laughEn}`)
    : '';
  const openAction = lang === 'vi'
    ? `${capFirst(propPick.item)}${laughBeat}.`
    : `${capFirst(propPick.item)}${laughBeat}.`;

  // Compose honoring bot.style ('roleplay' | 'story' | 'chat') and styleDepth ('concise' | 'rich' | 'cinematic')
  const botStyle = ['roleplay', 'story', 'chat'].includes(bot?.style) ? bot.style : 'roleplay';
  const depth = ['concise', 'rich', 'cinematic'].includes(styleDepth) ? styleDepth : 'rich';

  let text = '';
  const dialogueCore = organicWeave.text
    ? `${corePick.item} ${organicWeave.text}`
    : corePick.item;

  if (botStyle === 'chat') {
    // Casual natural messaging — no asterisks
    if (depth === 'concise') {
      text = `${corePick.item}`;
    } else if (depth === 'cinematic') {
      text = `${dialogueCore} ${hookPick.item}`;
    } else {
      text = `${corePick.item} ${hookPick.item}`;
    }
  } else if (botStyle === 'story') {
    // Vivid third-person narrative prose
    const lead = actionEcho ? `${actionEcho} ${openAction}` : `${voice.shortName} khẽ hướng ánh mắt về phía bạn. ${openAction}`;
    const leadEn = actionEcho ? `${actionEcho} ${openAction}` : `${voice.shortName} turns toward you quietly. ${openAction}`;
    const finalLead = lang === 'vi' ? lead : leadEn;
    if (depth === 'concise') {
      text = `${finalLead} "${corePick.item}"`;
    } else if (depth === 'cinematic') {
      text = `${finalLead} ${atmoPick.item}\n\n"${dialogueCore}"\n\n${lang === 'vi' ? `Một thoáng im lặng mềm mại trôi qua trước khi ${voice.shortName} khẽ tiếp lời:` : `A gentle beat drifts past before ${voice.shortName} continues softly:`} "${hookPick.item}"`;
    } else {
      text = `${finalLead} "${dialogueCore}" "${hookPick.item}"`;
    }
  } else {
    // Standard immersive roleplay: *actions* + "dialogue"
    if (depth === 'concise') {
      const shortAct = actionEcho || openAction;
      text = `*${shortAct}* "${corePick.item}"`;
    } else if (depth === 'cinematic') {
      const fullAct = actionEcho
        ? `${actionEcho} ${openAction} ${atmoPick.item}`
        : `${openAction} ${atmoPick.item}`;
      text = `*${fullAct}*\n"${dialogueCore}"\n*${lang === 'vi' ? `${voice.shortName} khẽ dừng lại một nhịp, ánh mắt chờ đợi câu trả lời.` : `${voice.shortName} pauses a quiet beat, eyes lingering softly in anticipation.`}*\n"${hookPick.item}"`;
    } else {
      const midAct = actionEcho ? `${actionEcho} ${openAction}` : openAction;
      text = `*${midAct}* "${dialogueCore}" *${atmoPick.item}* "${hookPick.item}"`;
    }
  }

  const usedKey = `${intent}|${stageKey}|c:${corePick.idx}|h:${hookPick.idx}|p:${propPick.idx}|a:${atmoPick.idx}|v:${voice.key}|s:${altSeed}`;

  return {
    text: text.replace(/\s+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(),
    mood,
    intent,
    usedKey,
    recalledFacts,
  };
}
