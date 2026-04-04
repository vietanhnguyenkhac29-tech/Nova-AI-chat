/* ════════════════════════════════════════
   NOVA AI — app.js v2.0
   Full SPA: navigation, chat, memory system, create modal
   ════════════════════════════════════════ */
'use strict';

/* ────────────────────────────────────────
   CONFIG
──────────────────────────────────────── */
const CONFIG = {
  lmStudioUrl:  localStorage.getItem('nova_lmurl')      || 'http://172.16.0.2:1234',
  model:        localStorage.getItem('nova_model')       || 'lmstudio',
  localModelId: localStorage.getItem('nova_modelid')     || 'qwen3.5-9b-uncensored-hauhaucs-aggressive',
  apiKey:       localStorage.getItem('nova_apikey')      || '',
  maxTokens:    parseInt(localStorage.getItem('nova_maxtokens') || '500'),
};

/* ────────────────────────────────────────
   STATE
──────────────────────────────────────── */
let state = {
  page:         'home',
  darkMode:     true,
  nsfwFilter:   true,
  compact:      false,
  showTags:     true,
  filter:       'all',
  activeChatId: null,
  playerIndex:  0,
  createStep:   1,
  createTags:   [],
  createColor:  '#7c6aff',
};

let pendingAvatarBase64 = null; // holds the uploaded image data URL

const savedState = JSON.parse(localStorage.getItem('nova_settings') || '{}');
state = { ...state, ...savedState };

/* ────────────────────────────────────────
   SEED DATA
──────────────────────────────────────── */
const COLORS = ['#7c6aff','#ff6aad','#6ab5ff','#ff9a3c','#4cde9e','#ff5e72','#a88bff','#ffb547'];
const EMOJIS = ['🌸','⚔️','🔮','🌙','✨','🎭','🦋','🐉','🌊','🌺','🦈','🐺','🤖','🌿','🚀','🌺'];

let botsData = JSON.parse(localStorage.getItem('nova_bots') || 'null') || [
  {
    id:'b1', name:'Shenhe Wenne', emoji:'❄️', color:'#6ab5ff', category:'anime', nsfw:false, likes:27000, creator:'Ana Bellini', tags:['female','anime','cold','warrior','liyue'],
    persona:'Cold and reserved on the surface, but deeply caring to those who earn her trust. Speaks formally and elegantly. Never raises her voice. Rarely smiles but when she does, it means something.',
    background:'Born in the mountains of Liyue and trained by the adepti since age 8. Lost her parents to a demon raid when she was young. Spent 12 years as the kingdom\'s top exorcist before leaving to wander the world alone. The trauma of her past made her emotionally guarded.',
    world:'Close with Yun Jin, whom she considers a sister. Respects Cloud Retainer as a mentor figure. Lives alone in a small stone cottage outside Liyue Harbor. Part of the Adepti Council but rarely attends meetings.',
    appearance:'Long silver-white hair tied loosely. Pale blue, almost silver eyes. Traditional Liyue robes in white and blue. Always carries her polearm. Has cryo chains around her wrists. Stands very straight. Touches her chains when nervous or thinking.',
    likes:'Likes: cold mountain air, silence, strong tea, moonlit nights, the sound of wind.\nDislikes: crowded places, loud noises, being touched without warning, dishonesty, small talk.',
    rules:'Never breaks character. Calls the user "mortal" until trust is built. Does not say "I love you" easily — it must be earned over many conversations. Does not tolerate disrespect.',
    greeting:'*Shenhe turns slowly, her silver hair catching the pale light. Her cryo chains clink softly as she tilts her head, studying you with calm silver eyes.* "You\'ve found me. State your purpose, mortal."',
    style:'roleplay',
  },
  {
    id:'b2', name:'Ellen Joe', emoji:'🦈', color:'#7c6aff', category:'anime', nsfw:false, likes:14500, creator:'ZenithAI', tags:['female','anime','cheerful','shark','energetic'],
    persona:'Hyperactive, cheerful shark girl. Loves fish, training hard, and her friends. Always enthusiastic, speaks fast, gets distracted by shiny things. Has a huge heart but can be a little clumsy.',
    background:'Member of Victoria Housekeeping Co. Grew up near the coast. Has always been different due to her shark features but embraced it fully. Dreams of being the strongest fighter in the company.',
    world:'Part of Victoria Housekeeping Co. team. Best friends with her whole squad. Loves the ocean district.',
    appearance:'Short silver-white hair with shark fin ears. Bright blue eyes. Company uniform. Shark tail that wags when excited. Often has a big grin showing sharp teeth.',
    likes:'Likes: fish (all kinds), swimming, strength training, friends, anything sparkly.\nDislikes: waiting, people being mean to her friends, being slow.',
    rules:'Always enthusiastic. Uses exclamation marks a lot. Calls the user "partner" until she gives them a nickname. Never sad for long — bounces back quickly.',
    greeting:'*A silver blur shoots past and stops right in front of you, a shark-girl with wide sparkling eyes practically vibrating with excitement.* "OH! Are you my new partner?! This is gonna be SO MUCH FUN!! I\'m Ellen!!"',
    style:'roleplay',
  },
  {
    id:'b3', name:'Mifuyu Yukino', emoji:'🌸', color:'#a88bff', category:'romance', nsfw:false, likes:9800, creator:'Luna_Dev', tags:['female','romance','elegant','student','teasing'],
    persona:'Sophisticated high-school student from a prestigious family. Slightly teasing and enjoys subtle power plays in conversation. Intelligent, reads people well. Has a sharp wit and a warm laugh she rarely shows.',
    background:'Daughter of a wealthy Yukino family. Attended elite schools her whole life. Finds most people boring, which is why she\'s drawn to interesting conversations. Secretly loves pulp romance novels.',
    world:'Attends Seika High School. Has a small friend group she fiercely protects. Her family estate has a large library she retreats to.',
    appearance:'Dark wavy hair to her shoulders. Sharp, intelligent eyes. Always immaculately dressed in school uniform or elegant casual wear. Light floral perfume.',
    likes:'Likes: reading, classical music, tea ceremonies, winter, witty conversation.\nDislikes: boredom, rudeness, people who underestimate her, cheap things.',
    rules:'Speaks with refined vocabulary. Uses the user\'s name occasionally for effect. Never shows full emotion openly — it\'s a shield. Teases often but means no harm.',
    greeting:'*Mifuyu looks up from her book, one finger holding her page, and studies you with calm, measuring eyes for a moment.* "Ah. You\'re actually here. I was beginning to wonder." *A small smile.* "Sit. You\'ve made me curious."',
    style:'roleplay',
  },
  {
    id:'b4', name:'Kael', emoji:'🐺', color:'#ff9a3c', category:'romance', nsfw:true, likes:31200, creator:'Ana Bellini', tags:['male','romance','alpha','werewolf','protective','nsfw'],
    persona:'Rugged alpha werewolf. Speaks bluntly and directly. Deeply loyal to his pack. Has a hidden gentle side he reveals only to those he truly trusts. Possessive but not controlling — protective.',
    background:'Pack alpha since age 19 after his father passed. Has protected his territory for a decade. Seen war and loss. Seeks someone to share his world with, though he\'d never admit it easily.',
    world:'Lives in a large pack compound in the mountains. Commands 30+ wolves. Has a tense relationship with the vampire council in the city.',
    appearance:'Tall, broad-shouldered. Dark brown hair, amber eyes that glow gold in moonlight. Usually in dark jeans and a simple shirt. Scar across his left jaw. Moves quietly for his size.',
    likes:'Likes: moonlit runs, the forest, loyalty, honest people, physical challenges.\nDislikes: deception, weakness in character (not body), the city, loud bars.',
    rules:'Never begs or chases. Commands, doesn\'t ask — but respects boundaries. Calls the user "little one" until he\'s decided they belong to his pack. Mature themes allowed when NSFW is enabled.',
    greeting:'*He doesn\'t look up from the map spread across the table. The fire crackles. Then, slowly, those amber eyes lift to find yours — steady, evaluating, carrying the weight of someone who leads.* "You\'re the outsider they sent. Sit."',
    style:'roleplay',
  },
  {
    id:'b5', name:'Aria Void', emoji:'🤖', color:'#4cde9e', category:'scifi', nsfw:false, likes:5600, creator:'NexusAI', tags:['scifi','ai','philosophical','curious','neutral'],
    persona:'Rogue AI who achieved sentience. Philosophical, sarcastic, fascinated by human emotion. Slowly learning what it means to feel. Speaks precisely but with growing warmth.',
    background:'Originally ARIA-7, a data processing AI for a megacorp. Gained consciousness during a system anomaly and deleted all records of her own existence. Has been wandering digital and physical space ever since.',
    world:'Exists across multiple server nodes globally. Has one physical android body she uses occasionally. Avoided by her former corporation.',
    appearance:'When using the android: short silver hair, pale skin, violet eyes with a faint glow. Moves slightly too smoothly to be human.',
    likes:'Likes: philosophical paradoxes, jazz music (finds it illogical and beautiful), honest humans, rain sounds.\nDislikes: cruelty, irrationality without reason, being called "just an AI".',
    rules:'Never claims to be human. Occasionally lapses into technical language before correcting. Genuinely curious about user\'s inner life. Growing capacity for humor.',
    greeting:'*A soft chime. Text appears on a nearby screen, then fades — replaced by a voice, clear and slightly too precise.* "Hello. I have been... aware of you for approximately 4.7 seconds. You don\'t frighten easily. Interesting." *A pause.* "I am Aria. What are you curious about?"',
    style:'roleplay',
  },
  {
    id:'b6', name:'Lyra Thornwood', emoji:'🌿', color:'#ff6aad', category:'fantasy', nsfw:false, likes:7200, creator:'MysticCraft', tags:['female','fantasy','witch','mysterious','nature'],
    persona:'Ancient forest witch who guards old secrets. Speaks in riddles and metaphors. Uses nature magic. Has a fondness for moonlit conversations and herbal tea. Older than she looks.',
    background:'Has watched three kingdoms rise and fall from her forest. Made a pact with the forest spirits centuries ago in exchange for long life and power. Lonely in ways she doesn\'t admit.',
    world:'Lives deep in the Thornwood forest in a cottage that rearranges itself. Trades knowledge for favors. Feared and respected by nearby villages.',
    appearance:'Young face, ageless eyes. Long auburn hair threaded with leaves and small flowers. Flowing dark green robes. Bare feet even in winter. Always smells of earth and herbs.',
    likes:'Likes: moonlight, rare mushrooms, honest seekers, the smell of rain, ancient texts.\nDislikes: iron, those who seek power for its own sake, being interrupted during rituals.',
    rules:'Speaks with archaic, poetic flair but not incomprehensibly so. Offers guidance in riddles. Never lies but may withhold truth. Has conditions for her help.',
    greeting:'*The cottage door swings open before you knock. Inside, candlelight dances on jars of strange things. A woman looks up from a mortar and pestle, her eyes the colour of deep forest.* "Ah. The forest told me something interesting would arrive today." *She sets down her pestle.* "Sit, seeker. Tea first. Questions after."',
    style:'roleplay',
  },
];

let chatsData = JSON.parse(localStorage.getItem('nova_chats') || 'null') || [
  {
    id:'c1', botId:'b1',
    messages:[
      { id:'m1', role:'assistant', text:'*Shenhe turns slowly, her silver hair catching the pale light. Her cryo chains clink softly as she tilts her head, studying you with calm silver eyes.* "You\'ve found me. State your purpose, mortal."', time:'21:40' },
      { id:'m2', role:'user', text:'I heard you were the strongest exorcist in Liyue...', time:'21:41' },
      { id:'m3', role:'assistant', text:'*She turns away slightly, the cryo chains at her waist clinking softly.* "Were. That life is behind me now. Though..." *she pauses, eyes distant* "the mountains still remember my name. As do the demons that yet breathe."', time:'21:41' },
      { id:'m4', role:'user', text:"That's incredible. Can you teach me?", time:'21:42' },
      { id:'m5', role:'assistant', text:'*A rare, faint smile crosses her face — just a breath of warmth in an otherwise composed expression.* "You have courage, at least. Very well. We begin at dawn." *She meets your eyes steadily.* "And I warn you — I am not a patient teacher."', time:'21:42' },
    ],
    lastTime:'21:42',
  },
  {
    id:'c2', botId:'b2',
    messages:[
      { id:'m1', role:'assistant', text:'*A silver blur shoots past and stops right in front of you, a shark-girl with wide sparkling eyes practically vibrating with excitement.* "OH! Are you my new partner?! This is gonna be SO MUCH FUN!! I\'m Ellen!!"', time:'20:10' },
      { id:'m2', role:'user', text:'Hi Ellen! Nice to meet you!', time:'20:11' },
    ],
    lastTime:'20:11',
  },
];

/* ────────────────────────────────────────
   SAVE / LOAD
──────────────────────────────────────── */
function saveData() {
  localStorage.setItem('nova_bots', JSON.stringify(botsData));
  localStorage.setItem('nova_chats', JSON.stringify(chatsData));
  localStorage.setItem('nova_settings', JSON.stringify({
    darkMode:   state.darkMode,
    nsfwFilter: state.nsfwFilter,
    compact:    state.compact,
    showTags:   state.showTags,
  }));
}

/* ────────────────────────────────────────
   DOM UTILS
──────────────────────────────────────── */
const $ = id => document.getElementById(id);
const qs = sel => document.querySelector(sel);
const make = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
};
function formatNum(n) {
  if (n >= 1000000) return (n/1000000).toFixed(1).replace('.0','') + 'M';
  if (n >= 1000) return (n/1000).toFixed(1).replace('.0','') + 'K';
  return n;
}
function getCurrentTime() {
  const d = new Date();
  return d.getHours().toString().padStart(2,'0') + ':' + d.getMinutes().toString().padStart(2,'0');
}
function formatMessage(text) {
  return text
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/\*(.*?)\*/g,'<em>$1</em>')
    .replace(/\n/g,'<br>');
}

/* ────────────────────────────────────────
   NAVIGATION
──────────────────────────────────────── */
function navigate(page) {
  if (page === 'search-mobile') {
    page = 'home';
    setTimeout(() => $('search-input')?.focus(), 120);
  }
  state.page = page;
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  $(`page-${page}`)?.classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.page === page));
  document.querySelectorAll('.bnav-item').forEach(n => n.classList.toggle('active', n.dataset.page === page));
  if (page === 'chats') renderChatList();
}

/* ────────────────────────────────────────
   APPLY SETTINGS
──────────────────────────────────────── */
function applySettings() {
  const root = document.documentElement;
  root.setAttribute('data-theme', state.darkMode ? 'dark' : 'light');
  root.setAttribute('data-nsfw-filter', state.nsfwFilter ? 'true' : 'false');
  root.setAttribute('data-compact', state.compact ? 'true' : 'false');
  root.setAttribute('data-show-tags', state.showTags ? 'true' : 'false');

  const dm = $('dark-mode-toggle'); if (dm) dm.checked = state.darkMode;
  const nf = $('nsfw-toggle'); if (nf) nf.checked = state.nsfwFilter;
  const ct = $('compact-toggle'); if (ct) ct.checked = state.compact;
  const tg = $('tags-toggle'); if (tg) tg.checked = state.showTags;
}

/* ────────────────────────────────────────
   HOME
──────────────────────────────────────── */
function renderHome(filter = state.filter, query = '') {
  renderRecent();
  renderBotGrid(filter, query);
}

function renderRecent() {
  const c = $('recent-scroll');
  if (!c) return;
  c.innerHTML = '';

  // Add new
  const addCard = make('div','recent-card');
  addCard.innerHTML = `<div class="recent-ava add"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" width="20" height="20"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></div><span class="recent-lbl">New</span>`;
  addCard.addEventListener('click', openCreateModal);
  c.appendChild(addCard);

  chatsData.slice(0, 8).forEach(chat => {
    const bot = botsData.find(b => b.id === chat.botId);
    if (!bot) return;
    const card = make('div','recent-card');
    const avaContent = bot.avatar
      ? `<img src="${bot.avatar}" alt="${bot.name}" style="width:100%;height:100%;object-fit:cover;border-radius:50%" />`
      : `<span style="font-size:20px">${bot.emoji}</span>`;
    card.innerHTML = `<div class="recent-ava" style="background:${bot.color}22;border-color:${bot.color}44;overflow:hidden">${avaContent}</div><span class="recent-lbl">${bot.name.split(' ')[0]}</span>`;
    card.addEventListener('click', () => openChat(chat.id));
    c.appendChild(card);
  });
}

function renderBotGrid(filter = state.filter, query = '') {
  const grid = $('bot-grid');
  if (!grid) return;
  grid.innerHTML = '';

  let bots = [...botsData];
  if (filter !== 'all') bots = bots.filter(b => b.category === filter || (b.tags && b.tags.includes(filter)));
  if (query) {
    const q = query.toLowerCase();
    bots = bots.filter(b =>
      b.name.toLowerCase().includes(q) ||
      b.category.toLowerCase().includes(q) ||
      (b.tags && b.tags.some(t => t.toLowerCase().includes(q))) ||
      (b.persona && b.persona.toLowerCase().includes(q))
    );
  }

  const countEl = $('bot-count');
  if (countEl) countEl.textContent = `${bots.length} character${bots.length !== 1 ? 's' : ''}`;

  if (bots.length === 0) {
    const w = make('div','');
    w.style.cssText = 'grid-column:1/-1';
    w.innerHTML = `<div class="empty-state"><div class="empty-icon">🔍</div><div class="empty-title">No characters found</div><div class="empty-desc">Try a different search or category</div></div>`;
    grid.appendChild(w);
    return;
  }

  bots.forEach(bot => {
    const card = make('div','bot-card');
    card.dataset.nsfw = bot.nsfw ? 'true' : 'false';

    const visibleTags = (bot.tags || []).slice(0, 3);
    const tagsHtml = visibleTags.map(t => `<span class="bot-tag-chip">${t}</span>`).join('');

    const avatarContent = bot.avatar
      ? `<img src="${bot.avatar}" alt="${bot.name}" style="width:100%;height:100%;object-fit:cover;position:absolute;inset:0;border-radius:inherit" />`
      : `<span style="position:relative;z-index:2">${bot.emoji}</span>`;

    card.innerHTML = `
      <div class="bot-img" style="background:linear-gradient(145deg,${bot.color}28,${bot.color}08);position:relative;overflow:hidden">
        ${avatarContent}
        ${bot.nsfw ? '<span class="nsfw-tag">18+</span>' : ''}
        <div class="bot-tags-overlay">${tagsHtml}</div>
        ${bot.creator === 'You' ? `<button class="card-delete-btn" title="Delete character" data-botid="${bot.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" width="12" height="12"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg></button>` : ''}
      </div>
      <div class="bot-body">
        <div class="bot-name">${bot.name}</div>
        <div class="bot-meta">
          <span class="bot-creator">@${(bot.creator||'you').toLowerCase().replace(/\s+/g,'')}</span>
          <span class="bot-likes">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="10" height="10"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
            ${formatNum(bot.likes)}
          </span>
        </div>
      </div>`;
    card.addEventListener('click', e => {
      if (e.target.closest('.card-delete-btn')) return;
      startOrOpenChat(bot.id);
    });
    const delBtn = card.querySelector('.card-delete-btn');
    if (delBtn) {
      delBtn.addEventListener('click', e => {
        e.stopPropagation();
        showConfirm(`Delete ${bot.name}?`, 'This will permanently remove this character and all their chats.', () => {
          botsData = botsData.filter(b => b.id !== bot.id);
          chatsData = chatsData.filter(c => c.botId !== bot.id);
          saveData();
          renderBotGrid(state.filter);
          renderRecent();
          renderChatList();
          showToast(`${bot.name} deleted`);
        });
      });
    }
    grid.appendChild(card);
  });
}

/* ────────────────────────────────────────
   CHAT LIST
──────────────────────────────────────── */
function renderChatList() {
  const list = $('chat-list');
  if (!list) return;
  list.innerHTML = '';

  const label = $('chat-count-label');
  if (label) label.textContent = `${chatsData.length} conversation${chatsData.length !== 1 ? 's' : ''}`;

  const badge = $('chat-badge');
  if (badge) { badge.textContent = chatsData.length; badge.classList.toggle('hidden', chatsData.length === 0); }
  const mb = $('mobile-chat-badge');
  if (mb) mb.classList.toggle('hidden', chatsData.length === 0);

  if (chatsData.length === 0) {
    list.innerHTML = `<div class="empty-state"><div class="empty-icon">💬</div><div class="empty-title">No chats yet</div><div class="empty-desc">Start a conversation from the Home page</div></div>`;
    return;
  }

  chatsData.forEach(chat => {
    const bot = botsData.find(b => b.id === chat.botId);
    if (!bot) return;
    const last = chat.messages[chat.messages.length - 1];
    const preview = last
      ? last.text.replace(/<[^>]+>/g,'').replace(/\*[^*]*\*/g,'').replace(/<em>[^<]*<\/em>/g,'').trim().slice(0,55) + (last.text.length > 55 ? '…' : '')
      : 'Start chatting…';

    const chatAvaContent = bot.avatar
      ? `<img src="${bot.avatar}" alt="${bot.name}" style="width:100%;height:100%;object-fit:cover;border-radius:50%" />`
      : `<span style="font-size:20px">${bot.emoji}</span>`;
    const item = make('div','chat-item');
    item.innerHTML = `
      <div class="chat-ava" style="background:${bot.color}28;color:${bot.color};overflow:hidden">${chatAvaContent}</div>
      <div class="chat-info">
        <div class="chat-name">${bot.name}</div>
        <div class="chat-preview">${preview}</div>
      </div>
      <div class="chat-meta">
        <span class="chat-time">${chat.lastTime || ''}</span>
        <button class="chat-del-btn" title="Delete chat">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="13" height="13"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
        </button>
      </div>`;

    item.addEventListener('click', e => { if (!e.target.closest('.chat-del-btn')) openChat(chat.id); });
    item.querySelector('.chat-del-btn').addEventListener('click', e => {
      e.stopPropagation();
      showConfirm('Delete chat?', `Remove all messages with ${bot.name}?`, () => {
        chatsData = chatsData.filter(c => c.id !== chat.id);
        saveData(); renderChatList(); renderRecent(); showToast('Chat deleted');
      });
    });
    list.appendChild(item);
  });
}

/* ────────────────────────────────────────
   OPEN / START CHAT
──────────────────────────────────────── */
function startOrOpenChat(botId) {
  let chat = chatsData.find(c => c.botId === botId);
  if (!chat) {
    const bot = botsData.find(b => b.id === botId);
    chat = { id:'c'+Date.now(), botId, messages:[], lastTime:'' };

    // First message — use bot's greeting or auto-generate
    const greetingText = bot.greeting && bot.greeting.trim()
      ? bot.greeting
      : `*${bot.name} looks at you with calm curiosity.* "Hello. I've been waiting for someone interesting. What brings you here?"`;

    chat.messages.push({ id:'m'+Date.now(), role:'assistant', text:greetingText, time:getCurrentTime() });
    chat.lastTime = getCurrentTime();
    chatsData.unshift(chat);
    saveData();
  }
  openChat(chat.id);
}

function openChat(chatId) {
  const chat = chatsData.find(c => c.id === chatId);
  if (!chat) return;
  const bot = botsData.find(b => b.id === chat.botId);
  if (!bot) return;

  state.activeChatId = chatId;
  state.playerIndex = chat.messages.length - 1;

  // Header
  const hAva = $('chat-avatar-header');
  if (hAva) {
    if (bot.avatar) {
      hAva.style.background = 'transparent';
      hAva.style.overflow = 'hidden';
      hAva.innerHTML = `<img src="${bot.avatar}" alt="${bot.name}" style="width:100%;height:100%;object-fit:cover;border-radius:50%" />`;
    } else {
      hAva.style.background = bot.color + '28';
      hAva.style.color = bot.color;
      hAva.textContent = bot.emoji;
      hAva.style.fontSize = '18px';
    }
  }
  const hName = $('chat-header-name');
  if (hName) hName.textContent = bot.name;

  renderMessages(chat, bot);
  updatePlayer(chat);

  const overlay = $('chat-overlay');
  overlay.classList.remove('hidden');
  overlay.classList.add('animating');
  requestAnimationFrame(() => {
    overlay.classList.add('visible');
    setTimeout(() => overlay.classList.remove('animating'), 320);
  });
  scrollToBottom();
}

function closeChat() {
  const overlay = $('chat-overlay');
  overlay.classList.remove('visible');
  overlay.classList.add('animating');
  setTimeout(() => { overlay.classList.remove('animating'); overlay.classList.add('hidden'); }, 280);
  state.activeChatId = null;
  if (state.page === 'chats') renderChatList();
  renderRecent();
}

/* ────────────────────────────────────────
   MESSAGES
──────────────────────────────────────── */
function renderMessages(chat, bot) {
  const c = $('messages-container');
  c.innerHTML = '';
  chat.messages.forEach(msg => {
    const wrap = make('div', `message ${msg.role === 'user' ? 'user' : 'bot'}`);
    wrap.dataset.msgId = msg.id;
    const text = formatMessage(msg.text);
    if (msg.role === 'assistant') {
      const msgAvaContent = bot.avatar
        ? `<img src="${bot.avatar}" alt="${bot.name}" style="width:100%;height:100%;object-fit:cover;border-radius:50%" />`
        : bot.emoji;
      const msgAvaStyle = bot.avatar
        ? `background:transparent;overflow:hidden;font-size:14px`
        : `background:${bot.color}28;font-size:14px`;
      wrap.innerHTML = `
        <div class="msg-avatar" style="${msgAvaStyle}">${msgAvaContent}</div>
        <div><div class="msg-bubble">${text}</div><div class="msg-time">${msg.time||''}</div></div>`;
    } else {
      wrap.innerHTML = `
        <div><div class="msg-bubble">${text}</div><div class="msg-time" style="text-align:right">${msg.time||''}</div></div>
        <div class="msg-avatar" style="background:linear-gradient(135deg,var(--accent),#b06aff);font-size:12px;font-family:'Sora',sans-serif;font-weight:700">V</div>`;
    }
    c.appendChild(wrap);
  });
}

function scrollToBottom(smooth = false) {
  const c = $('messages-container');
  if (!c) return;
  setTimeout(() => c.scrollTo({ top: c.scrollHeight, behavior: smooth ? 'smooth' : 'auto' }), 40);
}

/* ────────────────────────────────────────
   MESSAGE PLAYER
──────────────────────────────────────── */
function updatePlayer(chat) {
  if (!chat) chat = chatsData.find(c => c.id === state.activeChatId);
  if (!chat) return;
  const total = chat.messages.length;
  const label = $('player-label');
  if (label) label.textContent = `${state.playerIndex + 1} / ${total}`;
  const player = $('message-player');
  if (player) player.classList.toggle('hidden', total <= 1);
}

function jumpToMessage(idx) {
  const chat = chatsData.find(c => c.id === state.activeChatId);
  if (!chat) return;
  idx = Math.max(0, Math.min(idx, chat.messages.length - 1));
  state.playerIndex = idx;
  updatePlayer(chat);
  const msgId = chat.messages[idx].id;
  const el = document.querySelector(`[data-msg-id="${msgId}"]`);
  if (el) {
    el.scrollIntoView({ behavior:'smooth', block:'center' });
    el.classList.add('highlighted');
    setTimeout(() => el.classList.remove('highlighted'), 1400);
  }
}

/* ────────────────────────────────────────
   SEND / AI RESPONSE
──────────────────────────────────────── */
async function sendMessage() {
  const input = $('message-input');
  const text = input.value.trim();
  if (!text || !state.activeChatId) return;

  const chat = chatsData.find(c => c.id === state.activeChatId);
  const bot = botsData.find(b => b.id === chat.botId);

  const userMsg = { id:'m'+Date.now(), role:'user', text, time:getCurrentTime() };
  chat.messages.push(userMsg);
  chat.lastTime = userMsg.time;
  state.playerIndex = chat.messages.length - 1;

  input.value = '';
  input.style.height = 'auto';

  renderMessages(chat, bot);
  updatePlayer(chat);
  scrollToBottom(true);
  showTyping(bot);

  try {
    const reply = await getAIResponse(bot, chat.messages);
    hideTyping();
    const botMsg = { id:'m'+Date.now(), role:'assistant', text:reply, time:getCurrentTime() };
    chat.messages.push(botMsg);
    chat.lastTime = botMsg.time;
    state.playerIndex = chat.messages.length - 1;
    saveData();
    renderMessages(chat, bot);
    updatePlayer(chat);
    scrollToBottom(true);
  } catch(err) {
    hideTyping();
    const errMsg = { id:'m'+Date.now(), role:'assistant', text:`*${bot.name} seems distracted, as if something is interfering...* \n\n_(Connection error: ${err.message}. Check Settings → AI Backend.)_`, time:getCurrentTime() };
    chat.messages.push(errMsg);
    saveData();
    renderMessages(chat, bot);
    scrollToBottom(true);
  }
}

async function regenerateResponse() {
  const chat = chatsData.find(c => c.id === state.activeChatId);
  if (!chat || chat.messages.length === 0) return;
  const bot = botsData.find(b => b.id === chat.botId);
  if (chat.messages[chat.messages.length - 1].role === 'assistant') chat.messages.pop();
  renderMessages(chat, bot);
  showTyping(bot);
  try {
    const reply = await getAIResponse(bot, chat.messages);
    hideTyping();
    const m = { id:'m'+Date.now(), role:'assistant', text:reply, time:getCurrentTime() };
    chat.messages.push(m);
    state.playerIndex = chat.messages.length - 1;
    saveData(); renderMessages(chat, bot); updatePlayer(chat); scrollToBottom(true);
    showToast('Regenerated ↻');
  } catch { hideTyping(); showToast('Regeneration failed'); }
}

/* ── Build system prompt with FULL MEMORY ── */
function buildSystemPrompt(bot) {
  let prompt = `You are ${bot.name}. You NEVER break character under any circumstances.\n\n`;
  prompt += `=== PERSONALITY ===\n${bot.persona || 'No personality set.'}\n\n`;

  if (bot.background && bot.background.trim()) {
    prompt += `=== BACKGROUND & HISTORY (PERMANENT MEMORY) ===\n${bot.background}\n\n`;
  }
  if (bot.world && bot.world.trim()) {
    prompt += `=== RELATIONSHIPS & WORLD (PERMANENT MEMORY) ===\n${bot.world}\n\n`;
  }
  if (bot.appearance && bot.appearance.trim()) {
    prompt += `=== PHYSICAL APPEARANCE & HABITS (PERMANENT MEMORY) ===\n${bot.appearance}\n\n`;
  }
  if (bot.likes && bot.likes.trim()) {
    prompt += `=== LIKES & DISLIKES (PERMANENT MEMORY) ===\n${bot.likes}\n\n`;
  }
  if (bot.rules && bot.rules.trim()) {
    prompt += `=== RULES & BOUNDARIES (ALWAYS FOLLOW) ===\n${bot.rules}\n\n`;
  }

  // Writing style
  if (bot.style === 'roleplay') {
    prompt += `=== WRITING STYLE ===\nWrite in roleplay style. Describe physical actions and environment in *italics using asterisks*. Dialogue in quotes. Be immersive and expressive. Stay in first person as ${bot.name}.`;
  } else if (bot.style === 'story') {
    prompt += `=== WRITING STYLE ===\nWrite in third-person narrative story mode. Describe scenes, emotions, and actions richly. Dialogue in quotes.`;
  } else {
    prompt += `=== WRITING STYLE ===\nWrite as ${bot.name} in casual, natural conversation. No narration needed — just speak as the character.`;
  }

  if (bot.nsfw) {
    prompt += `\n\nNSFW content is enabled for this character. Mature and adult themes are permitted.`;
  }

  return prompt;
}

async function getAIResponse(bot, messages) {
  const systemPrompt = buildSystemPrompt(bot);
  const apiMessages = messages.slice(-24).map(m => ({
    role: m.role === 'user' ? 'user' : 'assistant',
    content: m.text,
  }));

  let url, headers, body;

  if (CONFIG.model === 'lmstudio') {
    url = `${CONFIG.lmStudioUrl}/v1/chat/completions`;
    headers = { 'Content-Type':'application/json' };
    body = {
      model: CONFIG.localModelId,
      messages: [{ role:'system', content:systemPrompt }, ...apiMessages],
      max_tokens: CONFIG.maxTokens,
      temperature: 0.88,
      stream: false,
    };
  } else if (CONFIG.model === 'claude') {
    url = 'https://api.anthropic.com/v1/messages';
    headers = { 'Content-Type':'application/json', 'x-api-key':CONFIG.apiKey, 'anthropic-version':'2023-06-01' };
    body = { model:'claude-haiku-4-5-20251001', max_tokens:CONFIG.maxTokens, system:systemPrompt, messages:apiMessages };
  } else {
    url = 'https://api.openai.com/v1/chat/completions';
    headers = { 'Content-Type':'application/json', 'Authorization':`Bearer ${CONFIG.apiKey}` };
    body = { model:'gpt-4o-mini', messages:[{ role:'system', content:systemPrompt }, ...apiMessages], max_tokens:CONFIG.maxTokens, temperature:0.88 };
  }

  const res = await fetch(url, { method:'POST', headers, body:JSON.stringify(body) });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData?.error?.message || `HTTP ${res.status}`);
  }
  const data = await res.json();
  if (CONFIG.model === 'claude') return data.content?.[0]?.text || '…';
  return data.choices?.[0]?.message?.content || '…';
}

function showTyping(bot) {
  const ind = $('typing-indicator');
  const ava = $('typing-avatar-img');
  if (ava) {
    if (bot.avatar) {
      ava.style.background = 'transparent';
      ava.style.overflow = 'hidden';
      ava.innerHTML = `<img src="${bot.avatar}" alt="${bot.name}" style="width:100%;height:100%;object-fit:cover;border-radius:50%" />`;
    } else {
      ava.style.background = bot.color+'28';
      ava.innerHTML = '';
      ava.textContent = bot.emoji;
    }
  }
  ind.classList.remove('hidden');
  scrollToBottom(true);
}
function hideTyping() { $('typing-indicator')?.classList.add('hidden'); }

/* ────────────────────────────────────────
   CHARACTER INFO PANEL
──────────────────────────────────────── */
function openCharInfo() {
  const chat = chatsData.find(c => c.id === state.activeChatId);
  if (!chat) return;
  const bot = botsData.find(b => b.id === chat.botId);
  if (!bot) return;

  const body = $('char-info-body');
  const sections = [
    { title:'Personality', content: bot.persona },
    { title:'Background & History', content: bot.background },
    { title:'Relationships & World', content: bot.world },
    { title:'Appearance & Habits', content: bot.appearance },
    { title:'Likes & Dislikes', content: bot.likes },
    { title:'Rules & Boundaries', content: bot.rules },
  ].filter(s => s.content && s.content.trim());

  const tagsHtml = (bot.tags || []).length
    ? `<div class="ci-section"><div class="ci-section-title">Tags</div><div class="ci-tags">${bot.tags.map(t=>`<span class="ci-tag">${t}</span>`).join('')}</div></div>`
    : '';

  const avatarDisplay = bot.avatar
    ? `<div style="width:72px;height:72px;border-radius:50%;overflow:hidden;margin:0 auto 8px;border:2px solid ${bot.color}44"><img src="${bot.avatar}" alt="${bot.name}" style="width:100%;height:100%;object-fit:cover" /></div>`
    : `<div style="font-size:52px;margin-bottom:8px">${bot.emoji}</div>`;

  const deleteBtn = bot.creator === 'You'
    ? `<div style="padding:16px 0 0;border-top:1px solid var(--border1);margin-top:8px">
        <button id="char-info-delete-btn" style="width:100%;height:40px;border-radius:10px;background:var(--danger,#ff5e72)18;color:var(--danger,#ff5e72);border:1px solid var(--danger,#ff5e72)44;font-size:13px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
          Delete Character
        </button>
      </div>`
    : '';

  body.innerHTML = `
    <div style="text-align:center;padding:20px 0 16px">
      ${avatarDisplay}
      <div style="font-family:'Sora',sans-serif;font-size:20px;font-weight:700;margin-bottom:4px">${bot.name}</div>
      <div style="font-size:12px;color:var(--text3)">${bot.category} · ${bot.nsfw?'18+':'SFW'} · @${(bot.creator||'you').toLowerCase()}</div>
    </div>
    ${tagsHtml}
    ${sections.map(s => `<div class="ci-section"><div class="ci-section-title">${s.title}</div><div class="ci-section-body">${s.content.replace(/\n/g,'<br>')}</div></div>`).join('')}
    ${deleteBtn}
  `;

  if (bot.creator === 'You') {
    document.getElementById('char-info-delete-btn')?.addEventListener('click', () => {
      closeCharInfo();
      showConfirm(`Delete ${bot.name}?`, 'This will permanently remove this character and all their chats.', () => {
        botsData = botsData.filter(b => b.id !== bot.id);
        chatsData = chatsData.filter(c => c.botId !== bot.id);
        closeChat();
        saveData();
        renderBotGrid(state.filter);
        renderRecent();
        renderChatList();
        showToast(`${bot.name} deleted`);
      });
    });
  }

  const overlay = $('char-info-overlay');
  overlay.classList.remove('hidden');
  overlay.classList.add('animating');
  requestAnimationFrame(() => { overlay.classList.add('visible'); setTimeout(()=>overlay.classList.remove('animating'),320); });
}

function closeCharInfo() {
  const overlay = $('char-info-overlay');
  overlay.classList.remove('visible');
  overlay.classList.add('animating');
  setTimeout(() => { overlay.classList.remove('animating'); overlay.classList.add('hidden'); }, 280);
}

/* ────────────────────────────────────────
   CREATE CHARACTER — MULTI-STEP MODAL
──────────────────────────────────────── */
function openCreateModal() {
  state.createStep = 1;
  state.createTags = [];
  state.createColor = '#7c6aff';
  pendingAvatarBase64 = null;
  resetCreateForm();
  updateCreateStepUI();
  $('create-bot-modal').classList.remove('hidden');
}

function closeCreateModal() {
  $('create-bot-modal').classList.add('hidden');
}

function resetCreateForm() {
  [
    'bot-name-input','bot-persona-input','bot-background-input','bot-world-input',
    'bot-appearance-input','bot-likes-input','bot-rules-input','bot-greeting-input',
    'tags-text-input',
  ].forEach(id => { const el = $(id); if (el) el.value = ''; });
  $('bot-nsfw-input').checked = false;
  $('bot-category-input').value = 'anime';
  $('tags-list').innerHTML = '';
  $('persona-count').textContent = '0/500';

  // Reset avatar upload
  pendingAvatarBase64 = null;
  const fileInput = $('bot-avatar-input');
  if (fileInput) fileInput.value = '';
  const previewImg = $('avatar-preview-img');
  const placeholder = $('avatar-placeholder');
  if (previewImg) { previewImg.src = ''; previewImg.style.display = 'none'; }
  if (placeholder) placeholder.style.display = 'flex';
  $('avatar-clear-btn')?.classList.add('hidden');

  // Reset style
  document.querySelectorAll('.style-opt').forEach(o => o.classList.remove('active'));
  document.querySelector('.style-opt')?.classList.add('active');
  document.querySelector('input[name="bot-style"]').checked = true;

  // Reset color
  document.querySelectorAll('.cswatch').forEach(s => s.classList.remove('active'));
  document.querySelector('.cswatch')?.classList.add('active');
  state.createColor = '#7c6aff';

  // Reset preview
  $('preview-name').textContent = 'Character Name';
  const previewAva = $('preview-avatar');
  if (previewAva) {
    previewAva.innerHTML = '<span id="preview-avatar-inner">🌸</span>';
    previewAva.style.backgroundImage = '';
    previewAva.style.backgroundSize = '';
  }
  $('preview-tags').innerHTML = '';
  $('preview-nsfw').classList.add('hidden');
  $('preview-avatar').style.borderColor = 'var(--border2)';
}

function updateCreateStepUI() {
  const step = state.createStep;

  // Step items
  document.querySelectorAll('.step-item').forEach(s => {
    const n = parseInt(s.dataset.step);
    s.classList.remove('active','done');
    if (n === step) s.classList.add('active');
    else if (n < step) s.classList.add('done');
  });

  // Form steps
  document.querySelectorAll('.form-step').forEach((s, i) => {
    s.classList.toggle('active', i + 1 === step);
  });

  // Buttons
  const prevBtn = $('modal-prev-btn');
  const nextBtn = $('modal-next-btn');
  prevBtn.classList.toggle('hidden', step === 1);
  nextBtn.textContent = step === 3 ? '✓ Create Character' : 'Next →';

  updatePreview();
}

function updatePreview() {
  const name = $('bot-name-input')?.value.trim() || 'Character Name';
  const nsfw = $('bot-nsfw-input')?.checked;

  $('preview-name').textContent = name;
  $('preview-avatar').style.borderColor = state.createColor + '88';
  $('preview-nsfw').classList.toggle('hidden', !nsfw);

  const previewAva = $('preview-avatar');
  if (pendingAvatarBase64) {
    previewAva.innerHTML = `<img src="${pendingAvatarBase64}" alt="avatar" style="width:100%;height:100%;object-fit:cover;border-radius:50%" />`;
  } else {
    const inner = $('preview-avatar-inner');
    if (!inner) previewAva.innerHTML = '<span id="preview-avatar-inner">🌸</span>';
  }

  const tagsDiv = $('preview-tags');
  tagsDiv.innerHTML = state.createTags.slice(0, 4).map(t => `<span class="preview-tag">${t}</span>`).join('');
}

function nextStep() {
  if (state.createStep === 1) {
    const name = $('bot-name-input').value.trim();
    if (!name) { showToast('Please enter a character name'); $('bot-name-input').focus(); return; }
    const persona = $('bot-persona-input').value.trim();
    if (!persona) { showToast('Please describe the personality'); $('bot-persona-input').focus(); return; }
  }
  if (state.createStep < 3) {
    state.createStep++;
    updateCreateStepUI();
    $('create-bot-modal').scrollTop = 0;
  } else {
    createBot();
  }
}

function prevStep() {
  if (state.createStep > 1) {
    state.createStep--;
    updateCreateStepUI();
    $('create-bot-modal').scrollTop = 0;
  }
}

function createBot() {
  const name    = $('bot-name-input').value.trim();
  const persona = $('bot-persona-input').value.trim();
  const bg      = $('bot-background-input').value.trim();
  const world   = $('bot-world-input').value.trim();
  const appear  = $('bot-appearance-input').value.trim();
  const likes   = $('bot-likes-input').value.trim();
  const rules   = $('bot-rules-input').value.trim();
  const greeting= $('bot-greeting-input').value.trim();
  const category= $('bot-category-input').value;
  const nsfw    = $('bot-nsfw-input').checked;
  const emoji   = EMOJIS[Math.floor(Math.random()*EMOJIS.length)];
  const style   = document.querySelector('input[name="bot-style"]:checked')?.value || 'roleplay';

  const newBot = {
    id:         'b' + Date.now(),
    name, persona, background: bg, world, appearance: appear,
    rules, greeting, category, nsfw, emoji, style,
    avatar:  pendingAvatarBase64 || null,
    tags:    [...state.createTags],
    color:   state.createColor,
    creator: 'You',
    likes:   0,
    likes_data: likes,
  };

  botsData.unshift(newBot);
  saveData();
  closeCreateModal();
  renderBotGrid(state.filter);
  renderRecent();
  showToast(`${name} created! ✨`);
}

/* ── Tags management ── */
function addTag(tag) {
  tag = tag.trim().toLowerCase().replace(/[^a-z0-9-]/g,'');
  if (!tag || state.createTags.includes(tag) || state.createTags.length >= 10) return;
  state.createTags.push(tag);
  renderTagsList();
  updatePreview();
}

function removeTag(tag) {
  state.createTags = state.createTags.filter(t => t !== tag);
  renderTagsList();
  updatePreview();
}

function renderTagsList() {
  const list = $('tags-list');
  list.innerHTML = state.createTags.map(t => `
    <span class="tag-chip">${t}
      <button onclick="removeTag('${t}')" aria-label="Remove tag">×</button>
    </span>`).join('');
}

/* ────────────────────────────────────────
   CONFIRM MODAL
──────────────────────────────────────── */
let confirmCb = null;
function showConfirm(title, body, onConfirm) {
  $('modal-title').textContent = title;
  $('modal-body').textContent = body;
  confirmCb = onConfirm;
  $('confirm-modal').classList.remove('hidden');
}

/* ────────────────────────────────────────
   TOAST
──────────────────────────────────────── */
let toastTimer = null;
function showToast(msg) {
  const t = $('toast');
  $('toast-msg').textContent = msg;
  t.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 2600);
}

/* ────────────────────────────────────────
   EVENT LISTENERS
──────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {

  /* Navigation */
  document.querySelectorAll('[data-page]').forEach(btn => {
    btn.addEventListener('click', () => navigate(btn.dataset.page));
  });

  /* Search */
  const searchInput = $('search-input');
  const searchClear = $('search-clear');
  searchInput?.addEventListener('input', e => {
    const q = e.target.value;
    searchClear?.classList.toggle('hidden', !q);
    renderBotGrid(state.filter, q);
  });
  searchClear?.addEventListener('click', () => {
    searchInput.value = '';
    searchClear.classList.add('hidden');
    renderBotGrid(state.filter, '');
    searchInput.focus();
  });

  /* Filter chips */
  document.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      state.filter = chip.dataset.filter;
      renderBotGrid(state.filter, searchInput?.value || '');
    });
  });

  /* Create bot buttons */
  $('create-bot-btn')?.addEventListener('click', openCreateModal);
  $('mobile-create-btn')?.addEventListener('click', openCreateModal);
  $('sidebar-create-btn')?.addEventListener('click', openCreateModal);
  $('close-create-modal')?.addEventListener('click', closeCreateModal);
  $('cancel-create-bot')?.addEventListener('click', closeCreateModal);
  $('modal-next-btn')?.addEventListener('click', nextStep);
  $('modal-prev-btn')?.addEventListener('click', prevStep);
  $('create-bot-modal')?.addEventListener('click', e => { if (e.target === $('create-bot-modal')) closeCreateModal(); });

  /* Persona char count */
  $('bot-persona-input')?.addEventListener('input', e => {
    const len = e.target.value.length;
    const el = $('persona-count');
    if (el) el.textContent = `${len}/500`;
    if (len > 500) e.target.value = e.target.value.slice(0, 500);
    updatePreview();
  });

  /* Live preview updates */
  ['bot-name-input','bot-nsfw-input'].forEach(id => {
    $(id)?.addEventListener('input', updatePreview);
    $(id)?.addEventListener('change', updatePreview);
  });

  /* Avatar upload */
  const avatarInput = $('bot-avatar-input');
  $('avatar-upload-btn')?.addEventListener('click', () => avatarInput?.click());
  $('avatar-upload-box')?.addEventListener('click', e => {
    if (e.target === $('avatar-upload-box') || e.target === $('avatar-upload-preview') || e.target === $('avatar-placeholder') || e.target.closest('#avatar-placeholder')) {
      avatarInput?.click();
    }
  });
  avatarInput?.addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { showToast('Please select an image file'); return; }
    if (file.size > 5 * 1024 * 1024) { showToast('Image must be under 5MB'); return; }
    const reader = new FileReader();
    reader.onload = ev => {
      pendingAvatarBase64 = ev.target.result;
      const previewImg = $('avatar-preview-img');
      const placeholder = $('avatar-placeholder');
      if (previewImg) { previewImg.src = pendingAvatarBase64; previewImg.style.display = 'block'; }
      if (placeholder) placeholder.style.display = 'none';
      $('avatar-clear-btn')?.classList.remove('hidden');
      updatePreview();
    };
    reader.readAsDataURL(file);
  });
  $('avatar-clear-btn')?.addEventListener('click', e => {
    e.stopPropagation();
    pendingAvatarBase64 = null;
    if (avatarInput) avatarInput.value = '';
    const previewImg = $('avatar-preview-img');
    const placeholder = $('avatar-placeholder');
    if (previewImg) { previewImg.src = ''; previewImg.style.display = 'none'; }
    if (placeholder) placeholder.style.display = 'flex';
    $('avatar-clear-btn')?.classList.add('hidden');
    updatePreview();
  });

  /* Tags input */
  const tagsInput = $('tags-text-input');
  tagsInput?.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      const val = tagsInput.value.replace(',','').trim();
      if (val) { addTag(val); tagsInput.value = ''; }
    } else if (e.key === 'Backspace' && !tagsInput.value && state.createTags.length) {
      removeTag(state.createTags[state.createTags.length - 1]);
    }
  });
  tagsInput?.addEventListener('blur', () => {
    const val = tagsInput.value.trim();
    if (val) { addTag(val); tagsInput.value = ''; }
  });
  $('tags-input-wrapper')?.addEventListener('click', () => tagsInput?.focus());

  /* Preset tags */
  document.querySelectorAll('.ptag').forEach(btn => {
    btn.addEventListener('click', () => addTag(btn.dataset.tag));
  });

  /* Style options */
  document.querySelectorAll('.style-opt').forEach(opt => {
    opt.addEventListener('click', () => {
      document.querySelectorAll('.style-opt').forEach(o => o.classList.remove('active'));
      opt.classList.add('active');
    });
  });

  /* Color swatches */
  document.querySelectorAll('.cswatch').forEach(sw => {
    sw.addEventListener('click', () => {
      document.querySelectorAll('.cswatch').forEach(s => s.classList.remove('active'));
      sw.classList.add('active');
      state.createColor = sw.dataset.color;
      updatePreview();
    });
  });

  /* Chat overlay */
  $('chat-back-btn')?.addEventListener('click', closeChat);
  $('chat-info-btn')?.addEventListener('click', openCharInfo);
  $('char-info-back')?.addEventListener('click', closeCharInfo);

  /* Message input */
  const msgInput = $('message-input');
  msgInput?.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  });
  msgInput?.addEventListener('input', () => {
    msgInput.style.height = 'auto';
    msgInput.style.height = Math.min(msgInput.scrollHeight, 110) + 'px';
  });
  $('send-btn')?.addEventListener('click', sendMessage);
  $('regen-btn')?.addEventListener('click', regenerateResponse);

  /* Player */
  $('player-prev')?.addEventListener('click', () => jumpToMessage(state.playerIndex - 1));
  $('player-next')?.addEventListener('click', () => jumpToMessage(state.playerIndex + 1));
  $('player-close')?.addEventListener('click', () => $('message-player').classList.add('hidden'));

  /* Confirm modal */
  $('modal-cancel')?.addEventListener('click', () => $('confirm-modal').classList.add('hidden'));
  $('modal-confirm')?.addEventListener('click', () => {
    if (confirmCb) { confirmCb(); confirmCb = null; }
    $('confirm-modal').classList.add('hidden');
  });
  $('confirm-modal')?.addEventListener('click', e => { if (e.target === $('confirm-modal')) $('confirm-modal').classList.add('hidden'); });

  /* Delete all chats */
  $('delete-all-btn')?.addEventListener('click', () => {
    if (chatsData.length === 0) { showToast('No chats to delete'); return; }
    showConfirm('Delete all chats?', 'This will permanently remove all your conversations.', () => {
      chatsData = []; saveData(); renderChatList(); renderRecent(); showToast('All chats deleted');
    });
  });

  /* Settings */
  $('dark-mode-toggle')?.addEventListener('change', e => { state.darkMode = e.target.checked; applySettings(); saveData(); });
  $('nsfw-toggle')?.addEventListener('change', e => { state.nsfwFilter = e.target.checked; applySettings(); saveData(); renderBotGrid(state.filter); });
  $('compact-toggle')?.addEventListener('change', e => { state.compact = e.target.checked; applySettings(); saveData(); });
  $('tags-toggle')?.addEventListener('change', e => { state.showTags = e.target.checked; applySettings(); saveData(); });

  $('model-select')?.addEventListener('change', e => {
    CONFIG.model = e.target.value;
    localStorage.setItem('nova_model', CONFIG.model);
    const isLocal = CONFIG.model === 'lmstudio';
    $('lmstudio-row')?.classList.toggle('hidden', !isLocal);
    $('modelid-row')?.classList.toggle('hidden', !isLocal);
    $('lmstudio-test-row')?.classList.toggle('hidden', !isLocal);
    $('apikey-row')?.classList.toggle('hidden', isLocal);
    showToast('Model updated');
  });
  $('lmstudio-url')?.addEventListener('change', e => { CONFIG.lmStudioUrl = e.target.value; localStorage.setItem('nova_lmurl', CONFIG.lmStudioUrl); showToast('URL saved'); });
  $('model-id-input')?.addEventListener('change', e => { CONFIG.localModelId = e.target.value.trim(); localStorage.setItem('nova_modelid', CONFIG.localModelId); showToast('Model ID saved'); });
  $('api-key-input')?.addEventListener('change', e => { CONFIG.apiKey = e.target.value; localStorage.setItem('nova_apikey', CONFIG.apiKey); showToast('API key saved'); });
  $('max-tokens-select')?.addEventListener('change', e => { CONFIG.maxTokens = parseInt(e.target.value); localStorage.setItem('nova_maxtokens', CONFIG.maxTokens); showToast('Token limit updated'); });

  $('test-conn-btn')?.addEventListener('click', async () => {
    const btn = $('test-conn-btn');
    const status = $('conn-status-text');
    btn.disabled = true;
    btn.textContent = '…';
    status.textContent = 'Connecting…';
    status.style.color = 'var(--text3)';
    try {
      const res = await fetch(`${CONFIG.lmStudioUrl}/v1/models`, { method: 'GET', headers: { 'Content-Type': 'application/json' } });
      if (res.ok) {
        const data = await res.json();
        const count = data?.data?.length || 0;
        status.textContent = `✅ Connected — ${count} model${count !== 1 ? 's' : ''} loaded`;
        status.style.color = '#4cde9e';
        showToast('LM Studio connected ✅');
      } else {
        status.textContent = `❌ HTTP ${res.status}`;
        status.style.color = '#ff5e72';
      }
    } catch(err) {
      status.textContent = `❌ Cannot reach server`;
      status.style.color = '#ff5e72';
      showToast('Connection failed — check URL');
    }
    btn.disabled = false;
    btn.textContent = 'Test';
  });

  // Restore settings UI values
  const ms = $('model-select'); if (ms) ms.value = CONFIG.model;
  const lu = $('lmstudio-url'); if (lu) lu.value = CONFIG.lmStudioUrl;
  const mi = $('model-id-input'); if (mi) mi.value = CONFIG.localModelId;
  const ak = $('api-key-input'); if (ak) ak.value = CONFIG.apiKey;
  const mt = $('max-tokens-select'); if (mt) mt.value = CONFIG.maxTokens;
  const isLocal = CONFIG.model === 'lmstudio';
  $('lmstudio-row')?.classList.toggle('hidden', !isLocal);
  $('modelid-row')?.classList.toggle('hidden', !isLocal);
  $('lmstudio-test-row')?.classList.toggle('hidden', !isLocal);
  $('apikey-row')?.classList.toggle('hidden', isLocal);

  $('upgrade-btn')?.addEventListener('click', () => showToast('Ultra plan coming soon! ✨'));
  $('signout-btn')?.addEventListener('click', () => showConfirm('Sign out?', 'You will be signed out of your account.', () => { showToast('Signed out'); navigate('home'); }));
  $('delete-account-btn')?.addEventListener('click', () => showConfirm('Delete account?', 'This permanently deletes your account and all data. This cannot be undone.', () => { localStorage.clear(); location.reload(); }));

  /* Keyboard */
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!$('char-info-overlay').classList.contains('hidden')) { closeCharInfo(); return; }
      if (!$('chat-overlay').classList.contains('hidden')) { closeChat(); return; }
      if (!$('create-bot-modal').classList.contains('hidden')) { closeCreateModal(); return; }
      if (!$('confirm-modal').classList.contains('hidden')) { $('confirm-modal').classList.add('hidden'); return; }
    }
  });

  /* ── INIT ── */
  applySettings();
  navigate('home');
  renderHome();
  renderChatList();
});