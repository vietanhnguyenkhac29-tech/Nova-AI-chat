# Project: Nova-AI-chat — Deep Vietnamese Soul, Anti-Repetition & In-Chat Experience Overhaul (v3.3)

## Overview
Transform Nova-AI-chat from v3.2 into an extraordinarily natural, soulful, deeply Vietnamese-aware AI chat companion — both in **Nova Free Mode v2.5** (zero-API offline engine) and **External LLM Mode** (Gemini, OpenRouter, Groq, Ollama/LM Studio, OpenAI, Claude, proxy) — accompanied by thoughtful, clutter-free in-chat features, while strictly preserving Nova's 3-color design system, CSP safety, zero-build ES module architecture, and static GitHub Pages deployment from `./client/`.

## Code Layout
```
.github/workflows/pages.yml        # Static deploy from ./client/
.gitignore                         # Must ignore .agents/, .env*, node_modules/, server/data/
package.json                       # check (server + client/js), test scripts
server/
  index.js                         # Express static ./client/ + Helmet CSP (no inline scripts)
  routes/ai.js                     # AI proxy (/status, /chat, /test) — parity with client/js/core/api.js
client/
  index.html                       # Zero-build ES module entry, CSP-clean
  manifest.json                    # PWA manifest
  sw.js                            # Service worker (CACHE_NAME='nova-v3.3.0', explicit STATIC_ASSETS)
  .nojekyll
  css/
    tokens.css                     # 3-color system (Obsidian/Alabaster, Crimson, Champagne) + --ok
    layout.css
    components.css
    chat.css                       # Chat layout, novel mode, slash menu, smart chips, search, reactions
  js/
    core/
      vietnameseNlp.js             # [NEW] Pure ES module (zero DOM): Vietnamese normalization, teencode, no-diacritics, negation, slang, pronouns, disambiguation, OOC/slash, gibberish, time-of-day
      memoryEngine.js              # [UPDATE] Shared NLP integration, strict scene, expanded facts, accurate recall, pronoun/vibe/topic/milestone tracking
      novaFreeEngine.js            # [UPDATE] Zero-echo soulful replies, dynamic pronouns, anti-repetition, mood-matched actions, OOC, Smart Replies
      api.js                       # [UPDATE] Stale-memory fix, mood blend, isError filter, Vietnamese LLM soul prompt, penalties, retry, finishReason
      state.js                     # [UPDATE] theme-color sync, saveState error toast, optional UX settings, backward-compatible defaults
      pwa.js
    data/
      seed.js
      novaDialogueBanks.js         # [NEW] Pure ES module (zero DOM): 24+ intents, 6 seed voices + 7 custom flavors, mood-filtered props/atmo, smart reply templates
    ui/
      modal.js                     # [UPDATE] Richer XSS-safe RP formatter (multiline *action*, "dialogue", ((OOC)), >quote, ~~strike~~, ***bold italic***)
      discover.js                  # [UPDATE] Fix recent-strip callback bug (line 285)
      chats.js                     # [UPDATE] Subtle mood + affinity badge on chat rows
      chatExtras.js                # [NEW] Pure UI helpers: slash command definitions/popover, smart reply strip, in-chat search bar, TTS helper, reaction picker
      chatRoom.js                  # [UPDATE] Integrate chatExtras, isError+saveState, 8 fact categories, pronoun/vibe switcher, stage-up toast, recalled-fact chip, typewriter reveal, quote-reply, pin/star, relationship timeline, enhanced .md/.json export
      settings.js                  # [UPDATE] Sync presets with api.js, add typewriter / smartReplies / defaultPronoun / repetitionPenalty controls
    main.js
tests/                             # [NEW] Automated verification suite (Node + Playwright E2E)
  vietnamese-chat.test.mjs         # Multi-turn Vietnamese NLP, anti-repetition, voice separation, recall, OOC, smart replies
  memory-engine.test.mjs           # Fact extraction, scene guards, negation, affinity, pronoun state, summary sync
  api-prompt.test.mjs              # System prompt quality, proxy parity, isError filter, stale memory regression
  browser-e2e.py                   # Real headless Chrome Playwright E2E + live Vietnamese chat walkthrough (static client/ & Express server)
```

## Architecture & Principles
1. **Zero-build ES modules** under `client/js/` — works directly on GitHub Pages (`./client/`), Express (`server/index.js`), and Node v22 tests without bundlers.
2. **Pure Core Modules** (`vietnameseNlp.js`, `novaDialogueBanks.js`, `memoryEngine.js`, `novaFreeEngine.js`): ZERO DOM access so Node test suites import and verify them directly.
3. **Strict 3-Color Aesthetic**: Obsidian `#0E1116` / Alabaster `#F5F2EC`, Crimson `#E84855` / `#CF3241`, Champagne `#E6B873` / `#A87624` (+ `--ok #68C9A6`). Light mode, novel mode, reduced motion, and mobile `< 768px` safe-area MUST all stay spotless.
4. **CSP & Privacy Safety**: External JS only (no inline `<script>` / `onclick=`). NEVER commit API keys or `.agents/` metadata.
5. **Backward Compatibility**: All new fields on `chat`, `message`, `chat.memory`, and `store.ai`/`store.settings` are optional with safe defaults so existing `localStorage['nova_v3_state']` data migrates seamlessly.
6. **Service Worker Sync**: Every new JS/CSS file under `client/` MUST be listed in `client/sw.js` `STATIC_ASSETS` and `CACHE_NAME` bumped to `'nova-v3.3.0'`.

## Feature Inventory (Every Survey Item Assigned)
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Teencode & no-diacritics normalizer | Context-safe expansion (`ko/dc/ntn/j/mik/mn/cx/r/trc/bik/ny/chx/đr/uk/vl/z/v` etc.) + diacritic-folded view | M1 | Survey 1, 3 |
| 2 | Shared negation & Vietnamese language detector | Fix `k\b` bug (`ok yêu em`), unify `memoryEngine`/`novaFreeEngine`, fix `"hi em"` switching to English | M1 | Survey 1 |
| 3 | Polysemy & target disambiguation | `"nhớ"` miss vs remember, `"tặng gì"` suggestion vs recall, food dislike vs anger, negated sadness + fatigue, `"vui phát khóc"`, `"bị bơ đẹp"`, `"trời đẹp"`, third-party crush/broken promise | M1 | Survey 1, 3 |
| 4 | Slang, Gen-Z, idioms, sarcasm, jealousy, deadline, backchannel & gibberish | `xỉu`, `tụt mood`, `overthinking`, `bị bơ`, `chữa lành`, `cọc`, `dỗi`, `ghen`, `đỉnh nóc`, `nước đến chân`, `deadline/stress`, `ổn lắm mà`, `uh/ừ/ok`, `asdfghjkl` | M1 | Survey 1, 3 |
| 5 | Pronoun detection, mirroring & OOC/slash parser | Detect `anh/em`, `chị/em`, `mình/cậu`, `tớ/cậu`, `tao/mày`, `tôi/bạn`, `cháu/chú`, `ta/ngươi`; parse `(OOC: ...)`, `((...))`, `[OOC: ...]`, `/commands` | M1 | Survey 1, 3 |
| 6 | Strict `extractScene` & expanded `extractFacts` | Stop false scenes (`Người khác hoài`, `Overthinking nhiều quá`, `Chân`); extract `age`, `job/school`, `pet`, `birthday`, `exam/deadline`, `crush`, `hobby`, `food/drink` prefs | M1 | Survey 1, 3 |
| 7 | Accurate `detectMemoryRecall` & synced memory state | Topics `name`/`pet`/`age`/`exam`/`secret`/`hobby`/`preference`/`gift`/`promise`/`location`; stop `+1` affinity on gibberish/negative/OOC; add `pronounPref`, `vibe`, `recentTopics`, `moodHistory`, `milestones`; sync `summary` affinity & msg count | M1 | Survey 1, 3 |
| 8 | Repo hygiene (`.gitignore` + `package.json` checks) | Ignore `.agents/`, extend `npm run check` to cover ALL `client/js/**/*.js`, add `npm test` script | M1 | Survey 3 |
| 9 | Rich dialogue banks (`novaDialogueBanks.js`) | 24+ intents, 6 distinct seed bot voices + 7 custom flavors, mood-partitioned props/atmo (no laughing during comfort!), 10–15+ cores & 8+ hooks, zero verbatim quoting, vibe modifiers, time-of-day cues | M2 | Survey 1, 3 |
| 10 | Anti-repetition & multi-turn continuity | Persist `organicWeave.key`, raise `MAX_USED_REPLY_KEYS` to 100, track recent core/hook/beat/opening/bigram, vary `laughBeat`, semantic repeat-input response, no turn-1 `"lúc trước"` weave | M2 | Survey 1, 3 |
| 11 | Dynamic pronouns, capitalization & category-strict recall | Apply `pronounPref` > auto-detected > stage default consistently (fix `call`/`other` mixing & `"bạn"` in story mode); fix lowercase after period; filter recall strictly by category, strip prefixes, flip 1st-person pronouns | M2 | Survey 1, 3 |
| 12 | Smart Reply Suggestions engine | `generateSmartReplies()` returning 3 contextual Vietnamese quick-reply chips (RP action, conversational follow-up, playful/emotional) | M2 | Survey 2 |
| 13 | `api.js` stale-memory, mood blend & `isError` fixes | Pass fresh `chat.memory` post-update, blend emotion mood, filter `isError` bubbles from AI history | M2 | Survey 1, 2, 3 |
| 14 | External LLM Vietnamese soul prompt & resilience | Pronouns lock, natural particles, anti-translationese/anti-slop, teencode comprehension, relationship-stage voice, vibe, time-of-day, OOC, name precedence, few-shot anchors, quote-reply context, `frequencyPenalty`/`presencePenalty`, retry/backoff, `finishReason`/`blockReason` | M2 | Survey 1 |
| 15 | `server/routes/ai.js` parity | Forward `topP`, raise `.slice(-30)` → `.slice(-60)`, forward penalties for OpenAI-compatible providers, align `temperature`/`maxTokens` bounds | M2 | Survey 1, 2 |
| 16 | UI P0 bug fixes & preset sync | `discover.js:285`, `tokens.css:132` (`html[data-theme="light"]`), `state.js` `theme-color` + `saveState()` quota toast, `chatRoom.js` `isError` + `saveState()` + all 8 `FACT_CATEGORIES` + send/stop `aria-label`, `settings.js` preset numbers sync | M3 | Survey 2 |
| 17 | Slash commands popover & Quick RP insert `✦` | `/me`, `/ooc`, `/scene`, `/mood`, `/remember`, `/pronoun`, `/vibe`, `/summary`, `/search`, `/reset`, `/help` with keyboard nav + `✦` mobile syntax wrapper | M3 | Survey 1, 2 |
| 18 | Smart Reply chip bar & Quick Pronoun/Vibe switcher | Slim toggleable 3-chip bar above composer + `Xưng hô` & `Vibe` pills in `Trí nhớ` tab / header | M3 | Survey 1, 2 |
| 19 | Live emotional presence, stage-up toast, recalled chip & typewriter | Header mood label, Champagne-Gold affinity stage-up toast, character-flavored typing indicator, `Đã nhớ lại` mini-chip, skippable smooth typewriter reveal | M3 | Survey 2 |
| 20 | Richer RP formatter, reactions, star, quote-reply, search & TTS | Multiline `*action*`, `"dialogue"` tint, `((OOC))`, `> quote`, `~~strike~~`, emoji reactions, star/pin, quote-reply strip, in-chat search bar, Web Speech API Vietnamese TTS (graceful fallback) | M3 | Survey 2 |
| 21 | Relationship Card, Moment Timeline, chats badges, Settings & Export | Timeline of starred quotes + milestones + mood chips + stats in `Trí nhớ`; mood/affinity badge in `chats.js`; settings toggles; enriched `.md`/`.json` export; `sw.js` `nova-v3.3.0` | M3 | Survey 2 |
| 22 | Automated Tests, Live Multi-Turn Vietnamese Chats & Browser E2E | Tiers 1–4 Node tests + real headless Chrome Playwright E2E on both static `client/` and Express server, verbatim transcripts across all 6 seed bots + custom bot, visual inspection, forensic audit | M4 | Original Request, Survey 3 |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Vietnamese NLP Core & Memory Engine | `vietnameseNlp.js`, `memoryEngine.js`, `.gitignore`, `package.json` | none | DONE (`worker_m1` + `worker_m1b`, 40/40 probes) |
| M2 | Soulful Dialogue Banks, Free Engine v2.5, API & Proxy Parity | `novaDialogueBanks.js`, `novaFreeEngine.js`, `api.js`, `server/routes/ai.js` | M1 | DONE (`worker_m2`, `npm run check` exit 0, 14/14 probes) |
| M3 | In-Chat UX Enhancements, UI Fixes & PWA Sync | `state.js`, `modal.js`, `discover.js`, `chats.js`, `chatExtras.js`, `chatRoom.js`, `settings.js`, `css/*`, `index.html`, `manifest.json`, `sw.js` | M2 | DONE (`worker_m3`, Playwright smoke + visual polish, `nova-v3.3.0`) |
| M4 | Comprehensive Automated Suite, Live Vietnamese Chats & Browser E2E | `tests/*`, full multi-turn transcripts, Playwright screenshots/checks, Final Forensic Audit | M3 | IN_PROGRESS |

## Interface Contracts

### `client/js/core/vietnameseNlp.js` (Zero DOM)
Exports:
- `stripDiacritics(text)` → `string` (handles `đ/Đ -> d/D` cleanly)
- `normalizeVietnamese(text)` → `{ original, lower, expanded, folded, tokens, foldedTokens }` (context-safe teencode expansion — never corrupts English words like `ok`, `think`, `back` or names)
- `detectLanguage(text, fallback = 'vi')` → `'vi' | 'en'`
- `NEGATION_RE` & `isNegatedBefore(text, index)` / `isClauseNegated(text, keywordRe)` → `boolean` (fixes `k\b` with Unicode lookbehind/boundary; handles `không...đâu`, `chẳng...tí nào`)
- `detectPronounPair(text)` → `{ userSelf, userCallsBot, botSelf, botCallsUser, register, label, confidence } | null`
- `PRONOUN_PRESETS` → array of `{ key, label, botSelf, botCallsUser, userSelf }` (`auto`, `anh_em`, `em_anh`, `chi_em`, `minh_cau`, `to_cau`, `toi_ban`, `tao_may`, `ta_nguoi`)
- `resolvePronounConfig(pref, autoPair, stageDefault)` → `{ self, other, call, register, label }`
- `flipPerspectiveVi(text, { botSelf, botCallsUser })` → `string` (strips prefixes like `Đã tặng/đưa: `, `Người dùng tên là `, `Chuyển cảnh tới: ` and flips `tôi/mình/em/tớ` → `bạn/cậu/anh/em` accurately)
- `capitalizeViSentences(text)` → `string` (capitalizes start of string, after `. ! ? … ` and inside opening quote `"`)
- `parseStructuredInput(text)` → `{ raw, spoken, actions, isOoc, oocText, isCommand, command, commandArg }`
- `isMissYou(text)` → `boolean` vs `isRecallQuery(text)` → `boolean`
- `isSuggestionQuestion(text)` → `boolean`
- `isPreferenceDislike(text)` → `boolean`
- `isThirdPartyContext(text)` → `{ isThirdParty, subject }` (detects `"bạn bè hứa rồi bùng kèo"`, `"crush bạn cùng lớp"`, `"sếp mắng"`, etc.)
- `isSarcasm(text)` → `boolean`
- `isJoyTears(text)` → `boolean` (`"vui phát khóc"`, `"cười ra nước mắt"`, `"hạnh phúc rơi nước mắt"`)
- `isBackchannel(text)` → `{ isBackchannel, kind }` (`ack`, `laugh`, `pause`, `hmm`)
- `isGibberish(text)` → `boolean` (`asdfghjkl 123456 !!! ???`, repeated random chars, symbol-only)
- `detectTopics(text)` → `string[]` (e.g. `['deadline','stress']`, `['food','drink']`, `['pet']`, `['sleep']`, `['weather']`, `['music']`, `['loneliness']`, `['love']`, `['school']`, `['work']`, `['family']`, `['friends']`, `['gaming']`, `['night']`, `['healing']`, `['jealousy']`, `['pout']`)
- `getTimeOfDayVi(date = new Date())` → `{ key: 'morning'|'noon'|'afternoon'|'evening'|'late_night', label, hint }`
- `normalizeRepeatKey(text)` → `string` (for detecting repeated user messages)

### `client/js/core/memoryEngine.js` (Zero DOM)
Existing exports preserved + enhanced:
- `FACT_CATEGORIES` (all 8+ categories exported cleanly: `name`, `age`, `job`, `pet`, `birthday`, `promise`, `secret`, `gift`, `preference`, `event`, `location`, `note` — wait: keep existing category keys backward-compatible while adding `pet`, `age`, `job`, `birthday` or storing in cleanly labeled categories with priorities!)
- `MOOD_META` (11 moods, Vietnamese labels & emojis)
- `VIBE_OPTIONS` (`natural`, `deep_rp`, `playful`, `healing`, `storyteller`)
- `getRelationshipStage(affinity, lang)`
- `createDefaultMemory(bot)`, `normalizeMemory(mem, bot)` — adds optional defaults: `pronounPref: 'auto'`, `pronounAuto: null`, `vibe: 'natural'`, `recentTopics: []`, `lastIntent: ''`, `lastBotQuestion: ''`, `moodHistory: []`, `milestones: []`, `recentUserNorms: []`, `recentOpenings: []`, `recentCoreIds: []`, `recentHookIds: []`, `recentBeatIds: []`, `recentWeaveKeys: []`
- `addManualFact(memory, text, category)`, `removeFact(memory, factId)`
- `detectMemoryRecall(text)` → `{ isRecall, topic, topics, matches }` (topics: `name`, `age`, `pet`, `job`, `birthday`, `exam`, `secret`, `gift`, `promise`, `preference`, `hobby`, `location`, `general`)
- `buildLocalSummary(chat, bot, lang)`
- `updateChatMemory(chat, bot, latestMessage, opts)` → `{ memory, addedFacts, moodChanged, prevMood, affinityDelta, stageChanged, prevStage, newStage, sceneChanged, pronounDetected }`
- `formatMemoryForPrompt(bot, chat, opts)`

### `client/js/core/novaFreeEngine.js` (Zero DOM)
Exports:
- `generateNovaReply({ bot, messages, memory, profile, styleDepth, emotionSensitivity, language, altSeed, quoteReply, now })` → `{ text, mood, intent, usedKey, recalledFacts, recalledFactLabels, appliedPronoun, oocHandled, sideEffects }` (where `sideEffects` may include `{ scene?, pronounPref?, vibe?, mood? }` for `/ooc` requests)
- `generateSmartReplies({ bot, memory, intent, mood, lastAssistantText, language })` → `Array<{ label, text, kind: 'action'|'reply'|'emotion' }>` (length 3, natural Vietnamese)

### `client/js/core/api.js`
Existing exports preserved + enhanced:
- `ROLEPLAY_PRESETS` & `RESPONSE_LENGTHS` exported as single source of truth for `settings.js`!
- `buildSystemPrompt(bot, chat, opts)` (accepts optional `quoteReply`)
- `generateAIReply(bot, rawMessages, { signal, altSeed, chat, quoteReply })` → returns `{ text, engine, isOffline, mood?, intent?, recalledFacts?, recalledFactLabels?, appliedPronoun?, oocHandled?, sideEffects?, finishReason? }`
- `summarizeChatWithAI(bot, chat, { signal })`
- `testAIConnection()`, `getActiveEngineLabel()`, `fetchServerAiStatus()`

### `client/js/ui/chatExtras.js`
- Slash command registry & popover controller (`SLASH_COMMANDS`)
- Smart Reply strip renderer
- In-chat search bar controller
- Emoji reaction picker helper
- Vietnamese TTS (`speakTextVi`, `stopSpeaking`, `isTtsAvailable`)
- Quick RP syntax wrapper helper
