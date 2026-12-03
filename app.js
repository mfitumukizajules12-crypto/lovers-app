/* Lover's.app — client app (Vue 3 + Tailwind + Three.js), no build step. */
(() => {
  'use strict';

  if (!window.Vue) {
    document.body.innerHTML = '<div style="font-family:sans-serif;padding:40px;text-align:center">Could not load Vue from the CDN. Check your connection and refresh.</div>';
    return;
  }

  const { createApp, reactive, ref, computed, watch, nextTick, onMounted, onBeforeUnmount } = Vue;

  const MIN = 60 * 1000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;
  const STORE_KEY = 'lovers.app.v1';
  const DEVICE_KEY = 'lovers.device.v1';
  const LONG_SESSION = 7 * DAY;
  const SHORT_SESSION = 24 * HOUR;

  const INTERESTS = [
    'Travel', 'Coffee', 'Music', 'Art', 'Design', 'Books', 'Cooking', 'Fitness', 'Movies',
    'Nature', 'Photography', 'Fashion', 'Dancing', 'Wine', 'Tech', 'Gaming', 'Yoga', 'Pets'
  ];
  const INTEREST_EMOJI = {
    Travel: '✈️', Coffee: '☕', Music: '🎧', Art: '🎨', Design: '🖌️', Books: '📚', Cooking: '🍜',
    Fitness: '🏃', Movies: '🎬', Nature: '🌿', Photography: '📷', Fashion: '👗', Dancing: '💃',
    Wine: '🍷', Tech: '💻', Gaming: '🎮', Yoga: '🧘', Pets: '🐾'
  };
  const PALETTES = [
    ['#2dd4bf', '#22d3ee', '#99f6e4'],
    ['#fbbf24', '#14b8a6', '#a7f3d0'],
    ['#818cf8', '#06b6d4', '#c7d2fe'],
    ['#2dd4bf', '#38bdf8', '#a7f3d0'],
    ['#f59e0b', '#2dd4bf', '#fde68a'],
    ['#6366f1', '#8b5cf6', '#c4b5fd'],
    ['#0ea5e9', '#6366f1', '#bae6fd'],
    ['#10b981', '#84cc16', '#fde68a']
  ];
  const AVATAR_EMOJIS = ['🌸', '🌻', '🦋', '🌙', '✨', '🍒', '🌿', '🔥', '🎧', '📷', '🪩', '🍓', '☕', '🎨'];
  const COMPOSER_EMOJIS = ['🌅', '☕', '🎧', '🌿', '🥂', '🌊', '📷', '🍜', '💃', '🎨', '✈️', '🌙', '✨', '🍓'];
  const CHAT_EMOJIS = ['❤️', '😂', '🥰', '🔥', '😍', '😘', '✨', '🌹', '☕', '🎶', '🙈', '😉', '👀', '💫', '🥂', '💌', '🌙', '🍓', '🤍', '🦋', '😌', '🙌', '💃', '🫶'];
  const TAG_SUGGESTIONS = ['goldenhour', 'coffee', 'love', 'citylights', 'hiking', 'slowmornings', 'music', 'foodie'];
  const PROMPT_QUESTIONS = [
    'A perfect Sunday looks like…',
    'The way to my heart is…',
    'My most controversial opinion is…',
    'I’m looking for someone who…',
    'A green flag I always notice…',
    'My love language in one line…'
  ];
  const DATE_IDEAS = [
    { tag: 'Golden hour', title: 'Rooftop sunset + shared playlist', text: 'Trade one song each on the way up. No skipping allowed.' },
    { tag: 'Slow morning', title: 'Market run, then coffee', text: 'Pick fruit for each other and guess the total price.' },
    { tag: 'Playful', title: 'Two truths and a polaroid', text: 'Bring a camera. Take one photo that captures the whole date.' },
    { tag: 'Cozy', title: 'Cook the same recipe apart', text: 'Video call while cooking, then eat “together” and compare plates.' },
    { tag: 'Adventurous', title: 'Say yes to the next left turn', text: 'Walk for 20 minutes, taking turns choosing the direction.' },
    { tag: 'Artsy', title: 'Gallery speed-run', text: 'Ten minutes, pick the piece you would steal, explain why.' },
    { tag: 'Night owl', title: 'Stargaze with hot chocolate', text: 'One wish each — out loud, no editing.' }
  ];

  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const unique = (arr) => [...new Set(arr)];
  const uid = (prefix = 'id') => prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const clone = (obj) => JSON.parse(JSON.stringify(obj));

  function timeAgo(ts) {
    if (!ts) return 'now';
    const d = Date.now() - ts;
    if (d < 45 * 1000) return 'now';
    if (d < MIN) return Math.floor(d / 1000) + 's';
    if (d < HOUR) return Math.floor(d / MIN) + 'm';
    if (d < DAY) return Math.floor(d / HOUR) + 'h';
    if (d < 7 * DAY) return Math.floor(d / DAY) + 'd';
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function clockTime(ts) {
    return new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }

  function dayKey(ts) {
    const d = new Date(ts);
    return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
  }

  function dayLabel(ts) {
    const d = new Date(ts);
    const today = new Date();
    const yest = new Date(Date.now() - DAY);
    if (dayKey(ts) === dayKey(today.getTime())) return 'Today';
    if (dayKey(ts) === dayKey(yest.getTime())) return 'Yesterday';
    return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  }

  function fmtCount(n) {
    n = Number(n) || 0;
    if (n < 1000) return String(n);
    return (n / 1000).toFixed(n < 10000 ? 1 : 0).replace('.0', '') + 'k';
  }

  function paletteColors(i) {
    return PALETTES[((Number(i) || 0) % PALETTES.length + PALETTES.length) % PALETTES.length];
  }

  function gradientFromPalette(i, variant = 0) {
    const c = paletteColors(i);
    const orders = [[0, 1, 2], [2, 0, 1], [1, 2, 0]];
    const o = orders[((variant % 3) + 3) % 3];
    const angle = 128 + (variant % 3) * 46;
    return 'linear-gradient(' + angle + 'deg, ' + c[o[0]] + ' 0%, ' + c[o[1]] + ' 52%, ' + c[o[2]] + ' 100%)';
  }

  const paletteGradient = (i, variant = 0) => gradientFromPalette(i, variant);
  const paletteCss = (p) => 'linear-gradient(135deg, ' + p[0] + ', ' + p[1] + ')';
  const interestEmoji = (tag) => INTEREST_EMOJI[tag] || '✨';

  function sanitizeRoom(value) {
    return String(value || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 32);
  }

  function generateRoom() {
    return 'spark-' + Math.random().toString(36).slice(2, 8);
  }

  function detectDeviceName() {
    const ua = navigator.userAgent || '';
    let os = 'Web';
    if (/iPhone/i.test(ua)) os = 'iPhone';
    else if (/iPad/i.test(ua)) os = 'iPad';
    else if (/Android/i.test(ua)) os = 'Android';
    else if (/Mac/i.test(ua)) os = 'Mac';
    else if (/Windows/i.test(ua)) os = 'Windows';
    else if (/Linux/i.test(ua)) os = 'Linux';
    let browser = 'Browser';
    if (/Edg\//.test(ua)) browser = 'Edge';
    else if (/Chrome\//.test(ua)) browser = 'Chrome';
    else if (/Safari\//.test(ua)) browser = 'Safari';
    else if (/Firefox\//.test(ua)) browser = 'Firefox';
    return os + ' · ' + browser;
  }

  function getDeviceId() {
    try {
      let id = localStorage.getItem(DEVICE_KEY);
      if (!id) {
        id = uid('dev');
        localStorage.setItem(DEVICE_KEY, id);
      }
      return id;
    } catch (e) {
      return uid('dev');
    }
  }

  function utf8ToB64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function b64ToUtf8(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function compressImage(file, max = 900, quality = 0.72) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//.test(file.type || '')) {
        reject(new Error('Please choose an image file.'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read that image.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Could not decode that image.'));
        img.onload = () => {
          const scale = Math.min(1, max / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          try {
            resolve(canvas.toDataURL('image/jpeg', quality));
          } catch (err) {
            reject(err);
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  let audioCtx = null;
  function audio() {
    if (audioCtx) return audioCtx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try {
      audioCtx = new Ctx();
    } catch (e) {
      audioCtx = null;
    }
    return audioCtx;
  }

  function tone(freq, start, dur, type, gain) {
    const ctx = audio();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
    amp.gain.setValueAtTime(0.0001, ctx.currentTime + start);
    amp.gain.exponentialRampToValueAtTime(gain || 0.05, ctx.currentTime + start + 0.02);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(ctx.currentTime + start);
    osc.stop(ctx.currentTime + start + dur + 0.05);
  }

  function vibrate(pattern) {
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch (e) { /* ignore */ }
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', 'readonly');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
      } catch (err) {
        return false;
      }
    }
  }

  function seedUsers(T) {
    return [
      {
        id: 'u1', name: 'Aline', age: 24, city: 'Kigali, Rwanda', role: 'UX Designer',
        verified: true, online: true, lastSeen: T - 2 * MIN, distance: 2, likesYou: false,
        palette: 0, emoji: '🌻',
        bio: 'Designing calm interfaces by day, chasing golden-hour rooftops by night. Will trade playlists for pastries.',
        interests: ['Design', 'Coffee', 'Travel', 'Art', 'Books'],
        prompts: [
          { q: 'A perfect Sunday looks like…', a: 'Slow coffee, a market wander, and a sunset I don’t have to photograph alone.' },
          { q: 'The way to my heart is…', a: 'Remembering the tiny things I mention once.' }
        ]
      },
      {
        id: 'u2', name: 'Kevin', age: 27, city: 'Kigali, Rwanda', role: 'Software Engineer',
        verified: true, online: true, lastSeen: T - 1 * MIN, distance: 4, likesYou: false,
        palette: 6, emoji: '🎧',
        bio: 'Building apps and playlists. Looking for someone who argues about films and dances in kitchens.',
        interests: ['Tech', 'Music', 'Coffee', 'Fitness', 'Movies'],
        prompts: [
          { q: 'I’m looking for someone who…', a: 'Sends me songs at 2am and means it.' },
          { q: 'My love language in one line…', a: 'Acts of service, with a side of terrible puns.' }
        ]
      },
      {
        id: 'u3', name: 'Clarisse', age: 25, city: 'Huye, Rwanda', role: 'Architect',
        verified: true, online: false, lastSeen: T - 3 * HOUR, distance: 18, likesYou: false,
        palette: 4, emoji: '🌿',
        bio: 'Design lover, weekend bookworm, amateur chef. I will absolutely point out beautiful doorways on our walk.',
        interests: ['Design', 'Books', 'Cooking', 'Nature', 'Yoga', 'Art'],
        prompts: [
          { q: 'A green flag I always notice…', a: 'Being kind to waiters and curious about everything.' },
          { q: 'A perfect Sunday looks like…', a: 'Rain outside, a pot of tea, and a half-finished drawing.' }
        ]
      },
      {
        id: 'u4', name: 'Zara', age: 26, city: 'Nairobi, Kenya', role: 'Photographer',
        verified: true, online: true, lastSeen: T - 1 * MIN, distance: 9, likesYou: false,
        palette: 2, emoji: '📷',
        bio: 'Street light, film grain, and long walks with no destination. Teach me your favorite recipe?',
        interests: ['Photography', 'Travel', 'Art', 'Wine', 'Nature'],
        prompts: [
          { q: 'The way to my heart is…', a: 'Letting me take one more photo. Just one. Okay, five.' }
        ]
      },
      {
        id: 'u5', name: 'Malik', age: 29, city: 'Kigali, Rwanda', role: 'Chef & food writer',
        verified: false, online: false, lastSeen: T - 40 * MIN, distance: 6, likesYou: false,
        palette: 1, emoji: '🔥',
        bio: 'I cook for a living and still burn the garlic. Ask me about the best hole-in-the-wall in town.',
        interests: ['Cooking', 'Wine', 'Music', 'Travel', 'Movies'],
        prompts: [
          { q: 'My most controversial opinion is…', a: 'Breakfast is a valid dinner and dessert is a valid breakfast.' }
        ]
      },
      {
        id: 'u6', name: 'Leila', age: 23, city: 'Lagos, Nigeria', role: 'Music producer',
        verified: false, online: true, lastSeen: T - 2 * MIN, distance: 22, likesYou: false,
        palette: 5, emoji: '🎶',
        bio: 'Making beats at 3am, dancing badly at 3pm. Looking for a duet partner, literally or otherwise.',
        interests: ['Music', 'Fashion', 'Dancing', 'Movies', 'Coffee'],
        prompts: [
          { q: 'I’m looking for someone who…', a: 'Has a voice note waiting for me after a long day.' }
        ]
      },
      {
        id: 'u7', name: 'Théo', age: 28, city: 'Paris, France', role: 'Travel writer',
        verified: true, online: false, lastSeen: T - HOUR, distance: 56, likesYou: false,
        palette: 3, emoji: '✈️',
        bio: 'Window seats and unfinished letters. Somewhere between Paris and everywhere. Tell me where you would go first.',
        interests: ['Travel', 'Books', 'Wine', 'Photography', 'Coffee'],
        prompts: [
          { q: 'A perfect Sunday looks like…', a: 'A train I almost missed and a town I can’t pronounce.' }
        ]
      },
      {
        id: 'u8', name: 'Nia', age: 27, city: 'Accra, Ghana', role: 'Dancer & choreographer',
        verified: false, online: true, lastSeen: T - 4 * MIN, distance: 33, likesYou: false,
        palette: 0, emoji: '💃',
        bio: 'Rehearsals run late, joy runs later. I judge people by how they move when they think no one is watching.',
        interests: ['Dancing', 'Music', 'Fitness', 'Fashion', 'Nature'],
        prompts: [
          { q: 'A green flag I always notice…', a: 'Someone who laughs with their whole body.' }
        ]
      },
      {
        id: 'u9', name: 'Sam', age: 30, city: 'Cape Town, South Africa', role: 'Doctor',
        verified: true, online: false, lastSeen: T - 6 * HOUR, distance: 47, likesYou: false,
        palette: 7, emoji: '🩺',
        bio: 'Long shifts, longer trail runs. Trying to be the calm in someone’s chaos — and find the same.',
        interests: ['Fitness', 'Books', 'Nature', 'Coffee', 'Yoga', 'Pets'],
        prompts: [
          { q: 'The way to my heart is…', a: 'A quiet morning and a dog who likes me.' }
        ]
      },
      {
        id: 'u10', name: 'Yuki', age: 25, city: 'Tokyo, Japan', role: 'Illustrator',
        verified: false, online: true, lastSeen: T - 3 * MIN, distance: 71, likesYou: false,
        palette: 3, emoji: '🎨',
        bio: 'Ink, gouache, and a little chaos. Drawing the people I wish I could meet — maybe you’re next.',
        interests: ['Art', 'Design', 'Books', 'Coffee', 'Movies', 'Gaming'],
        prompts: [
          { q: 'I’m looking for someone who…', a: 'Would sit in comfortable silence with me while I draw.' }
        ]
      }
    ];
  }

  function seedState() {
    const T = Date.now();
    const users = seedUsers(T);

    const posts = [
      {
        id: 'p1', authorId: 'u4', ts: T - 2 * HOUR, location: 'Nairobi, Kenya',
        caption: 'Chasing the last light on the rooftop — golden hour does the heavy lifting. ✨',
        media: { type: 'art', emoji: '🌅', bg: gradientFromPalette(2, 0) },
        tags: ['goldenhour', 'citylights'], likes: ['u1', 'u2', 'u3', 'u6', 'me'], savedBy: [],
        comments: [
          { id: 'c1', authorId: 'u1', text: 'That light is unreal 😍', ts: T - 110 * MIN },
          { id: 'c2', authorId: 'u6', text: 'Taking notes for our next shoot 📸', ts: T - 95 * MIN }
        ]
      },
      {
        id: 'p2', authorId: 'u1', ts: T - 5 * HOUR, location: 'Kigali, Rwanda',
        caption: 'Slow mornings, loud playlists, and a coffee order I refuse to complicate.',
        media: { type: 'art', emoji: '☕', bg: gradientFromPalette(0, 1) },
        tags: ['coffee', 'slowmornings'], likes: ['u2', 'u3', 'u5', 'u6', 'u10'], savedBy: ['me'],
        comments: [
          { id: 'c3', authorId: 'u2', text: 'My order is embarrassingly complicated, so respect.', ts: T - 4 * HOUR },
          { id: 'c4', authorId: 'u1', text: 'Slow mornings club ☕', ts: T - 3.5 * HOUR }
        ]
      },
      {
        id: 'p3', authorId: 'u2', ts: T - 8 * HOUR, location: 'Mount Kigali',
        caption: 'Sunrise on Mount Kigali. The city looks softer from up here.',
        media: { type: 'art', emoji: '🥾', bg: gradientFromPalette(6, 2) },
        tags: ['hiking', 'citylights'], likes: ['u1', 'u3', 'u5', 'u8'], savedBy: [],
        comments: [{ id: 'c5', authorId: 'u4', text: 'You didn’t invite me?!', ts: T - 7 * HOUR }]
      },
      {
        id: 'p4', authorId: 'u6', ts: T - DAY, location: 'Lagos, Nigeria',
        caption: 'New track, 3am, tears of joy. This one’s for the lovers.',
        media: { type: 'art', emoji: '🎶', bg: gradientFromPalette(5, 0) },
        tags: ['music', 'love'], likes: ['u1', 'u2', 'u8', 'u10', 'me'], savedBy: ['me'],
        comments: [{ id: 'c6', authorId: 'u1', text: 'This is going straight to my 3am playlist.', ts: T - 22 * HOUR }]
      },
      {
        id: 'p5', authorId: 'u8', ts: T - DAY - 3 * HOUR, location: 'Accra, Ghana',
        caption: 'Rehearsal ran late but the energy was too good to stop. Who’s coming Friday?',
        media: { type: 'art', emoji: '💃', bg: gradientFromPalette(0, 2) },
        tags: ['dancing', 'citylights'], likes: ['u3', 'u5', 'u6'], savedBy: [],
        comments: [{ id: 'c7', authorId: 'u6', text: 'I’m coming and I’m bringing glitter.', ts: T - 20 * HOUR }]
      },
      {
        id: 'p6', authorId: 'u10', ts: T - 2 * DAY, location: 'Tokyo, Japan',
        caption: 'Ink, gouache, and a little chaos. Drawing the people I wish I could meet.',
        media: { type: 'art', emoji: '🎨', bg: gradientFromPalette(3, 1) },
        tags: ['art', 'slowmornings'], likes: ['u1', 'u3', 'u4', 'u7'], savedBy: [],
        comments: [{ id: 'c8', authorId: 'u1', text: 'The colors! 😍', ts: T - 40 * HOUR }]
      },
      {
        id: 'p7', authorId: 'u7', ts: T - 2 * DAY - 5 * HOUR, location: 'Paris, France',
        caption: 'Window seats and unfinished letters. Somewhere between Paris and everywhere.',
        media: { type: 'art', emoji: '✈️', bg: gradientFromPalette(3, 0) },
        tags: ['travel', 'slowmornings'], likes: ['u4', 'u9'], savedBy: [],
        comments: [{ id: 'c9', authorId: 'u4', text: 'Window seat gang.', ts: T - 44 * HOUR }]
      }
    ];

    const stories = [
      {
        id: 'sg1', userId: 'u1', createdAt: T - 2 * HOUR, viewedBy: [],
        slides: [
          { id: 's1', emoji: '☕', bg: gradientFromPalette(0, 1), caption: 'First coffee of the day ☕' },
          { id: 's2', emoji: '🌇', bg: gradientFromPalette(0, 2), caption: 'Rooftop o’clock' }
        ]
      },
      {
        id: 'sg2', userId: 'u4', createdAt: T - 4 * HOUR, viewedBy: ['me'],
        slides: [{ id: 's3', emoji: '🌄', bg: gradientFromPalette(2, 1), caption: '6:04am. Worth it.' }]
      },
      {
        id: 'sg3', userId: 'u6', createdAt: T - 6 * HOUR, viewedBy: [],
        slides: [
          { id: 's4', emoji: '🎧', bg: gradientFromPalette(5, 0), caption: 'Studio night 🌙' },
          { id: 's5', emoji: '🌃', bg: gradientFromPalette(5, 2), caption: '3am and still going' }
        ]
      },
      {
        id: 'sg4', userId: 'u10', createdAt: T - 8 * HOUR, viewedBy: [],
        slides: [{ id: 's6', emoji: '🌸', bg: gradientFromPalette(3, 0), caption: 'Sketchbook pages' }]
      },
      {
        id: 'sg5', userId: 'u8', createdAt: T - 10 * HOUR, viewedBy: [],
        slides: [{ id: 's7', emoji: '✨', bg: gradientFromPalette(0, 0), caption: 'Friday energy, early' }]
      }
    ];

    const chats = {};

    return {
      version: 1,
      session: null,
      me: {
        id: 'me', accountId: uid('acc'), name: '', age: '', city: '', role: '', bio: '',
        interests: [], emoji: '🌸', palette: 0, photo: null,
        prompt: { q: PROMPT_QUESTIONS[0], a: '' },
        joinedAt: T - 10 * DAY, updatedAt: T - 10 * DAY
      },
      users,
      posts,
      stories,
      chats,
      matches: [],
      swipes: { liked: [], passed: [], history: [] },
      notifications: [],
      filters: { ageMin: 20, ageMax: 38, distance: 120, onlineOnly: false, interests: [] },
      settings: {
        dark: false, sound: true, notifications: true, browserNotif: false, demoActivity: false,
        gold: false, syncRoom: generateRoom(), syncServer: ''
      },
      stats: { likesReceived: 0, superLikes: 0 },
      mutedAuthors: [],
      meta: { createdAt: T, version: 1 }
    };
  }

  function normalizeState(parsed) {
    const base = seedState();
    if (!parsed || typeof parsed !== 'object') return base;
    const s = Object.assign({}, base, parsed);
    const hadDemoActivity = !!(parsed.settings && parsed.settings.demoActivity);
    s.me = Object.assign({}, base.me, parsed.me || {});
    s.settings = Object.assign({}, base.settings, parsed.settings || {});
    s.settings.demoActivity = false;
    s.filters = Object.assign({}, base.filters, parsed.filters || {});
    s.stats = Object.assign({}, base.stats, parsed.stats || {});
    s.users = Array.isArray(parsed.users) ? parsed.users : base.users;
    s.posts = Array.isArray(parsed.posts) ? parsed.posts : base.posts;
    s.stories = Array.isArray(parsed.stories) ? parsed.stories : base.stories;
    s.matches = Array.isArray(parsed.matches) ? parsed.matches : [];
    s.notifications = Array.isArray(parsed.notifications) ? parsed.notifications : [];
    s.mutedAuthors = Array.isArray(parsed.mutedAuthors) ? parsed.mutedAuthors : [];
    s.swipes = Object.assign({ liked: [], passed: [], history: [] }, parsed.swipes || {});
    s.swipes.liked = Array.isArray(s.swipes.liked) ? s.swipes.liked : [];
    s.swipes.passed = Array.isArray(s.swipes.passed) ? s.swipes.passed : [];
    s.swipes.history = Array.isArray(s.swipes.history) ? s.swipes.history.slice(-20) : [];
    s.chats = parsed.chats && typeof parsed.chats === 'object' ? parsed.chats : {};
    Object.keys(s.chats).forEach((k) => {
      const c = s.chats[k] || {};
      s.chats[k] = {
        messages: Array.isArray(c.messages) ? c.messages : [],
        lastReadAt: c.lastReadAt || 0,
        unread: c.unread || 0
      };
    });
    if (hadDemoActivity) {
      s.matches = [];
      s.chats = {};
      s.swipes = { liked: [], passed: [], history: [] };
      s.notifications = [];
      s.stats = { likesReceived: 0, superLikes: 0 };
    }
    if (!s.me.prompt) s.me.prompt = { q: PROMPT_QUESTIONS[0], a: '' };
    if (!Array.isArray(s.me.interests)) s.me.interests = [];
    if (typeof s.me.palette !== 'number') s.me.palette = 0;
    if (!s.me.accountId) s.me.accountId = (s.session && s.session.accountId) || uid('acc');
    if (!s.settings.syncRoom) s.settings.syncRoom = generateRoom();
    s.version = 1;
    return s;
  }

  function loadInitial() {
    let raw = null;
    try {
      raw = localStorage.getItem(STORE_KEY);
    } catch (e) { /* storage blocked */ }
    if (raw) {
      try {
        return { state: normalizeState(JSON.parse(raw)), fresh: false };
      } catch (e) { /* corrupted, reseed */ }
    }
    return { state: seedState(), fresh: true };
  }

  const app = createApp({
    setup() {
      const boot = loadInitial();
      const state = reactive(boot.state);
      if (state.session && state.session.expiresAt <= Date.now()) state.session = null;

      const deviceId = getDeviceId();
      const deviceName = detectDeviceName();
      const nowTick = ref(Date.now());

      const tab = ref('discover');
      const authStep = ref(0);
      const authBusy = ref(false);
      const authError = ref('');
      const pairOffer = ref(null);
      const toasts = ref([]);
      const toastTimers = new Map();
      const dialog = ref(null);
      const lightboxSrc = ref(null);
      const browserNotifyState = ref('Notification' in window ? Notification.permission : 'unsupported');

      const authForm = reactive({
        name: state.me.name || '',
        age: state.me.age || 24,
        city: state.me.city || 'Kigali, Rwanda',
        lookingFor: 'Everyone',
        remember: true,
        emoji: state.me.emoji || '🌸',
        palette: typeof state.me.palette === 'number' ? state.me.palette : 0,
        bio: state.me.bio || '',
        interests: Array.isArray(state.me.interests) ? state.me.interests.slice(0, 6) : [],
        photo: state.me.photo || null,
        phone: '',
        username: '',
        password: ''
      });

      const authSheet = ref(null);
      const authSheetError = ref('');
      const authSheetBusy = ref(false);
      const loginForm = reactive({ identifier: '', password: '' });
      const recoverForm = reactive({ phone: '', code: '', password: '' });
      const recoverChallenge = ref(null);
      const verifyForm = reactive({ code: '', busy: false });
      const verifyChallenge = ref(null);
      const emailForm = reactive({ email: '', name: '', password: '', code: '', mode: 'login' });
      const emailChallenge = ref(null);
      const linkForm = reactive({ handle: '' });
      const socialForm = reactive({ provider: 'google', email: '', name: '' });
      const oauthStatus = ref({ google: { configured: false }, facebook: { configured: false }, demo: false });
      const linkedAccounts = computed(() => (state.session && state.session.links) || {});
      const notifySettings = ref(null);
      const notifyDraft = reactive({ channel: 'auto', email: '', phone: '' });
      const notifyBusy = ref(false);
      const notifySaving = ref(false);
      const pendingAuthProfile = ref(null);
      const authVerified = ref(true);
      const authExpired = ref(false);
      const authServerMissing = ref(false);

      const activeTag = ref(null);
      const commentDrafts = reactive({});
      const inboxQuery = ref('');
      const typing = reactive({});
      const peerTimers = new Set();

      const me = computed(() => state.me);
      const isAuthed = computed(() => !!state.session);
      const authBanner = computed(() => {
        if (!state.session) return null;
        if (authExpired.value) {
          return { tone: 'danger', icon: 'lucide:shield-alert', text: 'Your session expired. Sign in again to keep your account protected.' };
        }
        if (!state.session.authToken) {
          if (state.session.phone) {
            return { tone: 'danger', icon: 'lucide:shield-alert', text: 'Your sign-in expired. Sign in again to keep your account protected.' };
          }
          return { tone: 'warn', icon: 'lucide:shield-alert', text: 'Guest mode — this profile is not signed in. Add a phone number and password to secure it.' };
        }
        if (authServerMissing.value) {
          return { tone: 'warn', icon: 'lucide:wifi-off', text: 'Auth server unreachable — your sign-in could not be verified. Start server.js or check its address.' };
        }
        return null;
      });
      const authSheetTitle = computed(() => ({
        login: 'Sign in',
        recover: 'Reset password',
        verify: 'Verify your phone',
        email: emailForm.mode === 'signup' ? 'Create an account' : emailForm.mode === 'link' ? 'Link your email' : 'Sign in with email',
        link: 'Link Instagram',
        social: 'Continue with ' + (socialForm.provider === 'google' ? 'Google' : 'Facebook')
      }[authSheet.value] || 'Account'));
      const authSheetHint = computed(() => {
        if (authSheet.value === 'login') return 'Use the phone number, email or username you signed up with.';
        if (authSheet.value === 'social') return 'Enter the email address on your ' + (socialForm.provider === 'google' ? 'Google' : 'Facebook') + ' account so notifications for this profile land there.';
        if (authSheet.value === 'email') {
          if (emailChallenge.value) return 'Enter the 6-digit code we sent to ' + emailChallenge.value.destination + '.';
          if (emailForm.mode === 'signup') return 'We will email you a 6-digit code to confirm the address.';
          if (emailForm.mode === 'link') return 'We will email a code to confirm this address belongs to you.';
          return 'Email sign-in works on accounts that added an email address.';
        }
        if (authSheet.value === 'link') return 'Add the Instagram handle you want shown on your profile.';
        if (authSheet.value === 'recover') {
          return recoverChallenge.value
            ? 'Enter the 6-digit code, then choose a new password.'
            : 'We will send a 6-digit code to your phone number.';
        }
        if (authSheet.value === 'verify') {
          const challenge = verifyChallenge.value;
          const where = challenge && challenge.destination
            ? challenge.channel === 'email' ? ' emailed to ' + challenge.destination : ' texted to +' + String(challenge.destination).replace(/\D/g, '')
            : '';
          return challenge && challenge.purpose === 'signup'
            ? 'One more step to secure your new account — enter the code' + where + '.'
            : 'Two-step verification keeps your account yours — enter the code' + where + '.';
        }
        return '';
      });
      const firstName = computed(() => {
        const raw = (state.me.name || 'you').trim().split(/\s+/)[0];
        return raw.charAt(0).toUpperCase() + raw.slice(1);
      });
      const greeting = computed(() => {
        const h = new Date().getHours();
        if (h < 5) return 'Still up';
        if (h < 12) return 'Good morning';
        if (h < 17) return 'Good afternoon';
        return 'Good evening';
      });
      const headerSub = computed(() => ({
        discover: 'Find your spark',
        feed: 'Moments',
        matches: 'Mutual sparks',
        messages: 'Private chats',
        profile: 'Your corner'
      }[tab.value] || ''));
      const sessionShort = computed(() => state.session && state.session.token ? state.session.token.slice(0, 10) + '…' : '—');
      const joinedLabel = computed(() => {
        const ts = state.me.joinedAt ? new Date(state.me.joinedAt) : new Date();
        return ts.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
      });

      let saveTimer = null;
      let storageWarned = false;
      let wiped = false;
      let applyingRemote = false;
      let lastTouch = 0;

      function persistNow() {
        if (wiped) return;
        try {
          localStorage.setItem(STORE_KEY, JSON.stringify(state));
        } catch (e) {
          if (!storageWarned) {
            storageWarned = true;
            toast('system', 'Storage is full or blocked', 'Your changes stay in this tab. Try removing a photo or serving the app over http.');
          }
        }
      }

      function schedulePersist() {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(persistNow, 260);
      }

      watch(state, () => {
        if (applyingRemote) return;
        schedulePersist();
        if (typeof schedulePublish === 'function') schedulePublish(900);
        if (typeof scheduleBus === 'function') scheduleBus(650);
      }, { deep: true });

      function applyTheme() {
        const dark = !!state.settings.dark;
        document.documentElement.classList.toggle('dark', dark);
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', dark ? '#071816' : '#f7fefc');
      }

      watch(() => state.settings.dark, () => {
        applyTheme();
        if (window.Lovers3D) window.Lovers3D.setTheme(!!state.settings.dark);
      });

      function toggleDark() {
        state.settings.dark = !state.settings.dark;
        applyTheme();
        vibrate(6);
      }

      function playSound(kind) {
        if (!state.settings.sound) return;
        try {
          if (kind === 'like') {
            tone(660, 0, 0.12, 'sine', 0.045);
            tone(880, 0.09, 0.16, 'sine', 0.035);
          } else if (kind === 'message') {
            tone(520, 0, 0.09, 'triangle', 0.05);
            tone(690, 0.06, 0.1, 'triangle', 0.035);
          } else if (kind === 'match') {
            [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.085, 0.28, 'sine', 0.04));
          } else if (kind === 'notify') {
            tone(740, 0, 0.09, 'sine', 0.03);
          }
        } catch (e) { /* audio is best-effort */ }
      }

      function removeToast(id) {
        const timer = toastTimers.get(id);
        if (timer) clearTimeout(timer);
        toastTimers.delete(id);
        toasts.value = toasts.value.filter((t) => t.id !== id);
      }

      function toast(type, title, text, opts) {
        const options = opts || {};
        const t = {
          id: uid('t'), type: type || 'system', title: title || '', text: text || '',
          action: options.action || null, actionLabel: options.actionLabel || 'Open'
        };
        toasts.value.push(t);
        while (toasts.value.length > 3) {
          const old = toasts.value.shift();
          const oldTimer = toastTimers.get(old.id);
          if (oldTimer) clearTimeout(oldTimer);
          toastTimers.delete(old.id);
        }
        const timer = setTimeout(() => removeToast(t.id), options.duration || 4300);
        toastTimers.set(t.id, timer);
        if (['like', 'match', 'message'].indexOf(type) !== -1) playSound(type);
        else if (type === 'sync') playSound('notify');
      }

      function runToastAction(t) {
        if (!t || !t.action) {
          removeToast(t.id);
          return;
        }
        const action = t.action;
        removeToast(t.id);
        if (action === 'messages') setTab('messages');
        else if (action === 'matches') setTab('matches');
        else if (action === 'feed') setTab('feed');
        else if (action === 'profile') setTab('profile');
        else if (action.indexOf('chat:') === 0) {
          setTab('messages');
          openChat(action.slice(5));
        }
      }

      function maybeBrowserNotify(title, body) {
        try {
          if (!state.settings.browserNotif) return;
          if (!('Notification' in window) || Notification.permission !== 'granted') return;
          if (!document.hidden) return;
          const n = new Notification(title, { body: body || '', silent: !state.settings.sound });
          n.onclick = () => {
            try { window.focus(); } catch (e) { /* ignore */ }
            n.close();
          };
        } catch (e) { /* browsers can refuse */ }
      }

      function notify(opts) {
        const o = opts || {};
        const n = {
          id: uid('n'), type: o.type || 'system', title: o.title || '', text: o.text || '',
          userId: o.userId || null, ts: Date.now(), read: false
        };
        state.notifications.unshift(n);
        state.notifications = state.notifications.slice(0, 120);
        if (o.toast !== false) toast(n.type, n.title, n.text, o.action ? { action: o.action } : undefined);
        maybeBrowserNotify(n.title, n.text);
        if (state.session && state.session.authToken && ['match', 'message', 'like'].indexOf(n.type) !== -1) {
          notifyRequest('/event', {
            token: state.session.authToken, kind: n.type, title: n.title, text: n.text
          }).catch(() => {});
        }
        return n;
      }

      async function requestBrowserNotify() {
        if (!('Notification' in window)) {
          toast('system', 'Browser alerts unavailable', 'This browser does not expose the Notification API.');
          return;
        }
        try {
          const perm = await Notification.requestPermission();
          browserNotifyState.value = perm;
          if (perm === 'granted') {
            state.settings.browserNotif = true;
            toast('system', 'Browser alerts on', 'You’ll get pop-ups when this tab is in the background.');
          } else {
            state.settings.browserNotif = false;
            toast('system', 'Alerts not enabled', 'You can turn them on later in Settings.');
          }
        } catch (e) {
          toast('system', 'Could not ask for alerts', 'Your browser blocked the permission prompt.');
        }
      }

      function openDialog(opts) {
        dialog.value = Object.assign({
          title: '', text: '', confirmText: 'Got it', cancelText: 'Cancel',
          danger: false, icon: 'lucide:sparkles', onConfirm: null
        }, opts || {});
      }

      function closeDialog() {
        dialog.value = null;
      }

      function runDialog() {
        const d = dialog.value;
        if (!d) return;
        const cb = d.onConfirm;
        dialog.value = null;
        if (typeof cb === 'function') cb();
      }

      function ensureSession(remember, auth) {
        if (!state.me.accountId) state.me.accountId = uid('acc');
        const now = Date.now();
        const ttl = remember ? LONG_SESSION : SHORT_SESSION;
        if (auth && auth.token) {
          state.session = {
            token: uid('tok') + uid('tok'),
            authToken: auth.token,
            phone: auth.phone || '',
            email: auth.email || '',
            username: auth.username || '',
            links: auth.links || {},
            accountId: state.me.accountId,
            createdAt: now, lastActiveAt: now,
            expiresAt: auth.expiresAt || (now + ttl),
            remember: !!remember, deviceId, method: auth.method || 'password'
          };
          authVerified.value = true;
          authExpired.value = false;
          authServerMissing.value = false;
          if (typeof broadcastSession === 'function') broadcastSession();
          return;
        }
        if (!state.session || state.session.accountId !== state.me.accountId) {
          state.session = {
            token: uid('tok') + uid('tok'), accountId: state.me.accountId,
            createdAt: now, lastActiveAt: now, expiresAt: now + ttl,
            remember: !!remember, deviceId
          };
        } else {
          state.session.remember = !!remember;
          state.session.lastActiveAt = now;
          state.session.expiresAt = now + ttl;
        }
        if (typeof broadcastSession === 'function') broadcastSession();
      }

      function touchSession() {
        const s = state.session;
        if (!s) return;
        const now = Date.now();
        if (now - lastTouch < 5 * MIN) return;
        lastTouch = now;
        s.lastActiveAt = now;
        if (s.remember && s.expiresAt - now < 2 * DAY) s.expiresAt = now + LONG_SESSION;
      }

      function startOnboarding() {
        authError.value = '';
        authStep.value = 1;
        if (state.me.name) {
          authForm.name = state.me.name;
          authForm.age = state.me.age || authForm.age;
          authForm.city = state.me.city || authForm.city;
          authForm.emoji = state.me.emoji || authForm.emoji;
          authForm.palette = typeof state.me.palette === 'number' ? state.me.palette : 0;
          authForm.bio = state.me.bio || authForm.bio;
          authForm.interests = (state.me.interests || []).slice(0, 6);
          authForm.photo = state.me.photo || null;
        }
      }

      function nextAuth() {
        authError.value = '';
        if ((authForm.name || '').trim().length < 2) {
          authError.value = 'Tell us your first name so people know who they’re meeting.';
          return;
        }
        authForm.age = Number(authForm.age);
        if (!authForm.age || authForm.age < 18 || authForm.age > 99) {
          authError.value = 'Lover’s.app is for adults 18+. Enter an age between 18 and 99.';
          return;
        }
        if ((authForm.city || '').trim().length < 2) {
          authError.value = 'Add a city so we can show people nearby.';
          return;
        }
        const phoneDigits = (authForm.phone || '').replace(/[^\d]/g, '');
        if (phoneDigits.length < 9 || phoneDigits.length > 15) {
          authError.value = 'Add a phone number (9-15 digits) for verification and recovery.';
          return;
        }
        const username = (authForm.username || '').trim().replace(/^@/, '');
        if (username && !/^[a-z0-9][a-z0-9._]{2,19}$/i.test(username)) {
          authError.value = 'Usernames use 3-20 letters, numbers, dots or underscores.';
          return;
        }
        if ((authForm.password || '').length < 8) {
          authError.value = 'Choose a password with at least 8 characters.';
          return;
        }
        authStep.value = 2;
        vibrate(8);
      }

      function prevAuth() {
        authError.value = '';
        authStep.value = authStep.value > 1 ? authStep.value - 1 : 0;
      }

      function toggleAuthInterest(tag) {
        const list = authForm.interests;
        if (list.indexOf(tag) !== -1) authForm.interests = list.filter((x) => x !== tag);
        else if (list.length < 6) authForm.interests = list.concat([tag]);
        else toast('system', 'Six is plenty', 'Pick the six that describe you best.');
      }

      function authEndpoint(path) { return apiPath('/api/auth' + path); }

      async function authRequest(path, body, method) {
        const url = authEndpoint(path);
        if (!url) throw new Error('Sign-in needs the Lover’s.app server. Open the hosted site instead of the HTML file.');
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 15000);
        let res;
        try {
          res = await fetch(url, {
            method: method || (body ? 'POST' : 'GET'),
            headers: body ? { 'Content-Type': 'application/json' } : undefined,
            body: body ? JSON.stringify(body) : undefined,
            cache: 'no-store',
            signal: ctrl.signal
          });
        } catch (err) {
          throw new Error('Can’t reach the auth server. Check your connection or start server.js.');
        } finally { clearTimeout(timer); }
        let data = {};
        try { data = await res.json(); } catch (e) { /* ignore non-JSON */ }
        if (!res.ok) {
          const err = new Error(data.error || ('Request failed (' + res.status + ')'));
          err.status = res.status;
          throw err;
        }
        return data;
      }

      async function notifyRequest(path, body) {
        const url = apiPath('/api/notify' + path);
        if (!url) throw new Error('Notifications need the Lover’s.app server running.');
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 15000);
        let res;
        try {
          res = await fetch(url, {
            method: body ? 'POST' : 'GET',
            headers: body ? { 'Content-Type': 'application/json' } : undefined,
            body: body ? JSON.stringify(body) : undefined,
            cache: 'no-store',
            signal: ctrl.signal
          });
        } catch (err) {
          throw new Error('Can’t reach the notification service. Check your connection.');
        } finally { clearTimeout(timer); }
        let data = {};
        try { data = await res.json(); } catch (e) { /* ignore non-JSON */ }
        if (!res.ok) {
          const err = new Error(data.error || ('Notification request failed (' + res.status + ')'));
          err.status = res.status;
          throw err;
        }
        return data;
      }

      function saveCredential(id, password, name) {
        try {
          if (!id || !password) return;
          if (typeof window.PasswordCredential !== 'function') return;
          if (!navigator.credentials || typeof navigator.credentials.store !== 'function') return;
          const credential = new window.PasswordCredential({ id, password, name: name || '' });
          navigator.credentials.store(credential).catch(() => {});
        } catch (err) { /* password managers are optional */ }
      }

      function openAuthSheet(kind) {
        authSheetError.value = '';
        authSheetBusy.value = false;
        if (kind === 'login') {
          if (!loginForm.identifier && state.session) {
            loginForm.identifier = state.session.username || state.session.email || state.session.phone || '';
          }
          loginForm.password = '';
        }
        if (kind === 'recover' && !recoverChallenge.value) {
          if (!recoverForm.phone && state.session && state.session.phone) recoverForm.phone = state.session.phone;
        }
        if (kind === 'email') {
          emailChallenge.value = null;
          emailForm.mode = 'login';
          emailForm.email = (state.session && state.session.email) || '';
          emailForm.name = '';
          emailForm.password = '';
        }
        if (kind === 'link') {
          linkForm.handle = (linkedAccounts.value.instagram && linkedAccounts.value.instagram.handle) || '';
        }
        authSheet.value = kind;
      }

      function openEmailSheet(mode) {
        authSheetError.value = '';
        authSheetBusy.value = false;
        emailChallenge.value = null;
        emailForm.mode = mode || 'login';
        emailForm.email = (state.session && state.session.email) || '';
        emailForm.name = '';
        emailForm.password = '';
        authSheet.value = 'email';
      }

      function closeAuthSheet() {
        if (authSheet.value === 'recover') recoverChallenge.value = null;
        if (authSheet.value === 'email') emailChallenge.value = null;
        authSheet.value = null;
        authSheetError.value = '';
        authSheetBusy.value = false;
      }

      function applyAuthSession(data, remember) {
        if (data.accountId) state.me.accountId = data.accountId;
        if (!state.me.name && data.name) state.me.name = data.name;
        if (!state.me.email && data.email) state.me.email = data.email;
        ensureSession(!!remember, data);
        persistNow();
        loadNotifySettings();
      }

      function applyProfileFromAuthForm() {
        state.me.name = authForm.name.trim();
        state.me.age = Number(authForm.age);
        state.me.city = authForm.city.trim();
        state.me.lookingFor = authForm.lookingFor;
        state.me.emoji = authForm.emoji;
        state.me.palette = authForm.palette;
        state.me.bio = (authForm.bio || '').trim() ||
          'New here — building a profile that sounds like me. Say hi and ask me anything.';
        state.me.interests = authForm.interests.slice();
        state.me.photo = authForm.photo;
        state.me.updatedAt = Date.now();
        if (!state.me.prompt) state.me.prompt = { q: PROMPT_QUESTIONS[0], a: '' };
      }

      async function finishOnboarding() {
        authError.value = '';
        if (authForm.interests.length < 2) {
          authError.value = 'Pick at least two things you love — it powers your matches.';
          return;
        }
        authBusy.value = true;
        const phone = (authForm.phone || '').replace(/[^\d]/g, '');
        const username = (authForm.username || '').trim().replace(/^@/, '');
        const accountId = state.me.accountId || uid('acc');
        try {
          const data = await authRequest('/signup', {
            phone, password: authForm.password, name: authForm.name.trim(), accountId, username
          });
          applyProfileFromAuthForm();
          pendingAuthProfile.value = {
            remember: !!authForm.remember,
            credential: { id: phone, password: authForm.password, name: authForm.name.trim() }
          };
          verifyChallenge.value = {
            challengeId: data.challengeId,
            expiresAt: data.expiresAt,
            purpose: 'signup',
            channel: data.channel || 'phone',
            destination: data.destination || phone,
            sent: !!data.sent,
            devCode: data.devCode || ''
          };
          verifyForm.code = '';
          authBusy.value = false;
          authStep.value = 0;
          authSheetError.value = '';
          authSheet.value = 'verify';
          if (data.devCode) {
            toast('system', 'Demo verification code', 'SMS isn’t connected yet, so your code is ' + data.devCode + '.');
          } else if (data.sent) {
            toast('match', 'Code sent', 'We texted +' + (data.destination || phone) + '.');
          }
        } catch (err) {
          authBusy.value = false;
          authError.value = err.message;
          if (err.status === 409) {
            loginForm.identifier = phone;
            loginForm.password = '';
          }
        }
      }

      async function submitVerify() {
        if (!verifyChallenge.value) return;
        const code = (verifyForm.code || '').replace(/[^\d]/g, '');
        if (code.length !== 6) { authSheetError.value = 'Enter the 6-digit code from your phone.'; return; }
        const profile = pendingAuthProfile.value || {};
        authSheetBusy.value = true;
        authSheetError.value = '';
        try {
          const data = await authRequest('/verify', { challengeId: verifyChallenge.value.challengeId, code });
          applyAuthSession(data, profile.remember !== false);
          if (profile.credential) {
            saveCredential(profile.credential.id, profile.credential.password, profile.credential.name);
          }
          verifyChallenge.value = null;
          verifyForm.code = '';
          pendingAuthProfile.value = null;
          authSheet.value = null;
          tab.value = 'discover';
          burstBackground();
          toast('match', 'Phone verified', 'Two-step verification is on and your account is secured.');
        } catch (err) {
          authSheetError.value = err.message;
        } finally {
          authSheetBusy.value = false;
        }
      }

      async function submitLogin() {
        const identifier = (loginForm.identifier || '').trim();
        if (!identifier) { authSheetError.value = 'Enter your phone number, email or username.'; return; }
        authSheetBusy.value = true;
        authSheetError.value = '';
        try {
          const data = await authRequest('/login', { identifier, password: loginForm.password });
          pendingAuthProfile.value = {
            remember: true,
            credential: { id: identifier, password: loginForm.password, name: state.me.name || '' }
          };
          verifyChallenge.value = {
            challengeId: data.challengeId,
            expiresAt: data.expiresAt,
            purpose: 'login',
            channel: data.channel || 'phone',
            destination: data.destination || '',
            sent: !!data.sent,
            devCode: data.devCode || ''
          };
          verifyForm.code = '';
          loginForm.password = '';
          authSheet.value = 'verify';
          if (data.devCode) {
            toast('system', 'Demo verification code', 'SMS isn’t connected yet, so your code is ' + data.devCode + '.');
          } else if (data.sent) {
            toast('match', 'Code sent', data.channel === 'email' ? 'We emailed ' + data.destination + '.' : 'We texted +' + data.destination + '.');
          }
        } catch (err) {
          authSheetError.value = err.message;
        } finally {
          authSheetBusy.value = false;
        }
      }

      async function startRecovery() {
        const phone = (recoverForm.phone || '').replace(/[^\d]/g, '');
        if (phone.length < 9) { authSheetError.value = 'Enter the phone number you signed up with.'; return; }
        authSheetBusy.value = true;
        authSheetError.value = '';
        try {
          const data = await authRequest('/recover/start', { phone });
          recoverChallenge.value = {
            challengeId: data.challengeId,
            expiresAt: data.expiresAt,
            sent: !!data.sent,
            devCode: data.devCode || ''
          };
          recoverForm.code = '';
          recoverForm.password = '';
          if (data.devCode) {
            toast('system', 'Demo recovery code', 'SMS isn’t connected yet, so your code is ' + data.devCode + '.');
          } else if (data.sent) {
            toast('match', 'Code sent', 'We texted your recovery code to +' + (data.destination || phone) + '.');
          }
        } catch (err) {
          authSheetError.value = err.message;
        } finally {
          authSheetBusy.value = false;
        }
      }

      async function submitRecovery() {
        if (!recoverChallenge.value) return;
        const code = (recoverForm.code || '').replace(/[^\d]/g, '');
        if (code.length !== 6) { authSheetError.value = 'Enter the 6-digit code you were sent.'; return; }
        if ((recoverForm.password || '').length < 8) { authSheetError.value = 'New password needs at least 8 characters.'; return; }
        authSheetBusy.value = true;
        authSheetError.value = '';
        try {
          const data = await authRequest('/recover/complete', {
            challengeId: recoverChallenge.value.challengeId,
            code,
            password: recoverForm.password
          });
          applyAuthSession(data, true);
          recoverChallenge.value = null;
          recoverForm.phone = '';
          recoverForm.code = '';
          recoverForm.password = '';
          authSheet.value = null;
          tab.value = 'discover';
          burstBackground();
          toast('match', 'Password reset', 'You’re signed in with your new password.');
        } catch (err) {
          authSheetError.value = err.message;
        } finally {
          authSheetBusy.value = false;
        }
      }

      async function loadOauthStatus() {
        try {
          const data = await authRequest('/oauth/status', null, 'GET');
          oauthStatus.value = {
            google: { configured: !!(data.google && data.google.configured) },
            facebook: { configured: !!(data.facebook && data.facebook.configured) },
            demo: !!data.demo
          };
        } catch (err) { /* auth server unavailable; buttons fall back to guidance */ }
      }

      function consumeOauthRedirect() {
        let params;
        try { params = new URLSearchParams(location.search); } catch (e) { return; }
        const token = params.get('oauth_token');
        const error = params.get('oauth_error');
        if (!token && !error) return;
        const provider = sanitizeRoom(params.get('oauth_provider') || '');
        try {
          const url = new URL(location.href);
          ['oauth_token', 'oauth_error', 'oauth_provider'].forEach((k) => url.searchParams.delete(k));
          history.replaceState({}, '', url.pathname + (url.search ? url.search : '') + url.hash);
        } catch (e) { /* ignore */ }
        if (token) {
          state.session = Object.assign({}, state.session || {}, { authToken: token, method: provider || 'oauth' });
          refreshAuthStatus().then(() => {
            tab.value = 'discover';
            burstBackground();
            toast('match', 'Signed in with ' + (provider || 'social account'), 'Your profile is connected.');
          });
          return;
        }
        const messages = {
          not_configured: 'This server is missing the OAuth keys for that provider.',
          denied: 'You cancelled the sign-in. Nothing changed.',
          state_expired: 'That sign-in link expired. Try again.',
          provider_error: 'The provider could not complete the sign-in.',
          session_expired: 'Your session expired before linking finished. Sign in again.',
          link_conflict: 'That provider is already linked to a different profile.',
          link_failed: 'Linking failed. Try again.',
          missing_code: 'The provider did not return a code.',
          callback_failed: 'Something went wrong completing sign-in.'
        };
        toast('system', 'Sign-in not completed', messages[error] || 'Try again.');
      }

      async function socialSignIn(provider) {
        const status = oauthStatus.value[provider] || {};
        if (status.configured) {
          window.location.href = authEndpoint('/oauth/' + provider + '/start');
          return;
        }
        if (oauthStatus.value.demo) {
          socialForm.provider = provider;
          socialForm.email = (state.session && state.session.email) || state.me.email || '';
          socialForm.name = state.me.name || '';
          authSheetError.value = '';
          authSheetBusy.value = false;
          authSheet.value = 'social';
          return;
        }
        toast('system', 'Not configured yet', 'This server needs ' + provider + ' OAuth keys before that button works.');
      }

      function submitSocialDemo() {
        const provider = socialForm.provider;
        const email = (socialForm.email || '').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          authSheetError.value = 'Enter the email your ' + provider + ' account uses.';
          return;
        }
        authSheetBusy.value = true;
        authSheetError.value = '';
        (async () => {
          try {
            const data = await authRequest('/social/demo', { provider, email, name: (socialForm.name || '').trim() || state.me.name });
            applyAuthSession(data, true);
            authSheet.value = null;
            tab.value = 'discover';
            burstBackground();
            toast('match', 'Signed in with ' + (provider === 'google' ? 'Google' : 'Facebook'), 'Notifications for this profile will arrive at ' + email + '.');
          } catch (err) {
            authSheetError.value = err.message;
          } finally {
            authSheetBusy.value = false;
          }
        })();
      }

      async function submitEmailStart() {
        const mode = emailForm.mode;
        const body = { email: (emailForm.email || '').trim(), purpose: mode === 'link' ? 'link' : mode };
        if (!body.email) { authSheetError.value = 'Enter your email address.'; return; }
        if (mode === 'login' || mode === 'signup') {
          if ((emailForm.password || '').length < 8) { authSheetError.value = 'Password needs at least 8 characters.'; return; }
          body.password = emailForm.password;
          body.name = (emailForm.name || '').trim();
        }
        if (mode === 'link') body.token = state.session && state.session.authToken;
        authSheetBusy.value = true;
        authSheetError.value = '';
        try {
          const data = await authRequest('/email/start', body);
          emailChallenge.value = {
            challengeId: data.challengeId,
            expiresAt: data.expiresAt,
            destination: data.destination || body.email,
            mode,
            sent: !!data.sent,
            devCode: data.devCode || ''
          };
          if (data.devCode) {
            toast('system', 'Demo email code', 'Email delivery is not connected yet, so your code is ' + data.devCode + '.');
          } else if (data.sent) {
            toast('match', 'Code emailed', 'Check ' + (data.destination || body.email) + ' for the 6 digits.');
          }
        } catch (err) {
          authSheetError.value = err.message;
        } finally {
          authSheetBusy.value = false;
        }
      }

      async function submitEmailVerify() {
        if (!emailChallenge.value) return;
        const code = ((emailForm.code || '') + '').replace(/[^\d]/g, '');
        if (code.length !== 6) { authSheetError.value = 'Enter the 6-digit code from your email.'; return; }
        authSheetBusy.value = true;
        authSheetError.value = '';
        const mode = emailChallenge.value.mode;
        const destination = emailChallenge.value.destination;
        const passwordUsed = emailForm.password;
        try {
          const data = await authRequest('/email/verify', {
            challengeId: emailChallenge.value.challengeId,
            code,
            password: emailForm.password,
            name: emailForm.name,
            token: state.session && state.session.authToken
          });
          applyAuthSession(data, true);
          if (mode !== 'link') saveCredential(destination, passwordUsed, state.me.name || '');
          emailChallenge.value = null;
          emailForm.code = '';
          emailForm.password = '';
          authSheet.value = null;
          tab.value = 'discover';
          burstBackground();
          toast('match', mode === 'link' ? 'Email linked' : 'Signed in', mode === 'link' ? 'That email is now connected to your profile.' : 'Your email is verified and your account is secured.');
        } catch (err) {
          authSheetError.value = err.message;
        } finally {
          authSheetBusy.value = false;
        }
      }

      function linkProvider(provider) {
        if (!state.session || !state.session.authToken) {
          toast('system', 'Sign in first', 'Sign in to connect Google, Facebook, Instagram or email to your profile.');
          openAuthSheet('login');
          return;
        }
        if (provider === 'email') { openEmailSheet('link'); return; }
        if (provider === 'instagram') { openAuthSheet('link'); return; }
        const status = oauthStatus.value[provider] || {};
        if (status.configured) {
          window.location.href = authEndpoint('/oauth/' + provider + '/start') + '?token=' + encodeURIComponent(state.session.authToken);
          return;
        }
        if (oauthStatus.value.demo) {
          (async () => {
            try {
              const data = await authRequest('/social/demo', { provider, token: state.session.authToken, email: state.session.email || '' });
              applyAuthSession(data, state.session.remember !== false);
              toast('match', provider.charAt(0).toUpperCase() + provider.slice(1) + ' linked', 'Notifications can now follow this ' + provider + ' account.');
            } catch (err) {
              toast('system', 'Could not link', err.message);
            }
          })();
          return;
        }
        toast('system', 'Not configured yet', 'Add ' + provider + ' OAuth keys on the server to enable linking.');
      }

      async function submitLink() {
        const handle = (linkForm.handle || '').trim().replace(/^@/, '');
        if (!handle) { authSheetError.value = 'Enter your Instagram handle.'; return; }
        authSheetBusy.value = true;
        authSheetError.value = '';
        try {
          const data = await authRequest('/link', { type: 'instagram', value: handle, token: state.session && state.session.authToken });
          if (state.session) state.session.links = data.links;
          authSheet.value = null;
          toast('system', 'Instagram linked', '@' + handle + ' is now shown on your profile.');
        } catch (err) {
          authSheetError.value = err.message;
        } finally {
          authSheetBusy.value = false;
        }
      }

      function unlinkAccount(type) {
        openDialog({
          title: 'Disconnect ' + type + '?',
          text: 'You can connect it again any time from Settings.',
          confirmText: 'Disconnect', cancelText: 'Keep linked', icon: 'lucide:unlink',
          onConfirm: async () => {
            try {
              const data = await authRequest('/unlink', { type, token: state.session && state.session.authToken });
              if (state.session) state.session.links = data.links;
              toast('system', 'Disconnected', type + ' was removed from your profile.');
            } catch (err) {
              toast('system', 'Could not disconnect', err.message);
            }
          }
        });
      }

      async function refreshAuthStatus() {
        if (!state.session) return;
        if (!state.session.authToken) { authVerified.value = false; return; }
        try {
          const data = await authRequest('/session?token=' + encodeURIComponent(state.session.authToken), null, 'GET');
          authVerified.value = true;
          authExpired.value = false;
          authServerMissing.value = false;
          if (data.expiresAt) state.session.expiresAt = data.expiresAt;
          if (data.phone) state.session.phone = data.phone;
          if (data.email) state.session.email = data.email;
          if (data.username) state.session.username = data.username;
          if (data.links) state.session.links = data.links;
          if (data.notification) {
            notifySettings.value = data.notification;
            notifyDraft.channel = data.notification.preference || 'auto';
            notifyDraft.email = data.notification.email || '';
            notifyDraft.phone = data.notification.phone || '';
          }
          if (data.accountId) state.me.accountId = data.accountId;
        } catch (err) {
          if (err.status === 401) {
            state.session.authToken = null;
            authExpired.value = true;
            authVerified.value = false;
          } else {
            authServerMissing.value = true;
          }
        }
      }

      async function loadNotifySettings() {
        if (!state.session || !state.session.authToken) { notifySettings.value = null; return; }
        try {
          const data = await notifyRequest('/settings?token=' + encodeURIComponent(state.session.authToken), null);
          if (!data || !data.ok) return;
          notifySettings.value = data;
          notifyDraft.channel = data.preference || 'auto';
          notifyDraft.email = data.email || '';
          notifyDraft.phone = data.phone || '';
        } catch (err) {
          notifySettings.value = null;
        }
      }

      async function saveNotifySettings() {
        if (!state.session || !state.session.authToken) { openAuthSheet('login'); return; }
        const body = { token: state.session.authToken, channel: notifyDraft.channel };
        const email = (notifyDraft.email || '').trim();
        const phone = (notifyDraft.phone || '').trim();
        if (email) body.email = email;
        if (phone) body.phone = phone;
        notifySaving.value = true;
        try {
          const data = await notifyRequest('/settings', body);
          notifySettings.value = data;
          notifyDraft.channel = data.preference || 'auto';
          notifyDraft.email = data.email || notifyDraft.email;
          notifyDraft.phone = data.phone || notifyDraft.phone;
          toast('system', 'Notification settings saved',
            data.channel === 'email' ? 'Notifications go to ' + data.email + '.'
              : data.channel === 'sms' ? 'Notifications go to +' + data.phone + '.'
              : data.channel === 'off' ? 'Notifications are off for this account.'
              : 'Notifications stay in the app.');
        } catch (err) {
          toast('system', 'Could not save', err.message);
        } finally {
          notifySaving.value = false;
        }
      }

      async function sendTestNotification() {
        if (!state.session || !state.session.authToken) { openAuthSheet('login'); return; }
        notifyBusy.value = true;
        try {
          const data = await notifyRequest('/test', { token: state.session.authToken });
          if (data.summary) notifySettings.value = data.summary;
          const d = data.delivery || {};
          const reason = String(d.reason || 'the channel is not configured yet').replace(/\.$/, '');
          const messages = {
            sent: 'Sent to ' + d.destination + ' via ' + d.channel + '.',
            queued: 'Saved for delivery — ' + reason + '. It waits in the server outbox.',
            inapp: 'This account is set to in-app notifications only.',
            off: 'Notifications are turned off for this account.',
            skipped: 'A similar notification went out a moment ago, so it was skipped.'
          };
          toast(d.status === 'sent' ? 'match' : 'system', 'Test notification', messages[d.status] || ('Delivery status: ' + d.status));
        } catch (err) {
          toast('system', 'Test failed', err.message);
        } finally {
          notifyBusy.value = false;
        }
      }

      const notifyOptions = [
        { id: 'auto', label: 'Auto' },
        { id: 'email', label: 'Email' },
        { id: 'sms', label: 'SMS' },
        { id: 'off', label: 'Off' }
      ];
      const notifyMethodLabel = computed(() => ({
        phone: 'phone', email: 'email', google: 'Google', facebook: 'Facebook', username: 'username'
      }[notifySettings.value && notifySettings.value.method] || 'this device'));
      const notifyDestination = computed(() => {
        const s = notifySettings.value;
        if (!s) return '';
        if (s.channel === 'email') return s.email || 'no email yet';
        if (s.channel === 'sms') return s.phone ? '+' + s.phone : 'no phone yet';
        if (s.channel === 'off') return 'nothing — off';
        return 'the app inbox';
      });

      function authBannerAction() {
        if (authExpired.value) openAuthSheet('login');
        else if (!state.session || !state.session.authToken) openAuthSheet('login');
        else refreshAuthStatus();
      }

      function startDemo() {
        if (!state.me.name) {
          state.me.name = 'Amara';
          state.me.age = 24;
          state.me.city = 'Kigali, Rwanda';
          state.me.role = 'Product designer';
          state.me.bio = 'Sunset chaser, playlist perfectionist and unapologetic coffee snob. Looking for someone who makes ordinary Tuesdays feel cinematic.';
          state.me.interests = ['Travel', 'Coffee', 'Design', 'Music'];
          state.me.emoji = '🌸';
          state.me.palette = 0;
          state.me.prompt = { q: PROMPT_QUESTIONS[0], a: 'Markets, a shared playlist, and nowhere to be.' };
        }
        state.me.updatedAt = Date.now();
        ensureSession(true);
        authStep.value = 0;
        tab.value = 'discover';
        persistNow();
        burstBackground();
        toast('system', 'Browsing as guest', 'Sign in with a phone number and password to save your sparks and secure this profile.');
      }

      function onAuthPhoto(e) {
        const file = e.target && e.target.files && e.target.files[0];
        if (e.target) e.target.value = '';
        if (!file) return;
        compressImage(file, 640, 0.78)
          .then((data) => { authForm.photo = data; toast('system', 'Photo ready', 'Looking good. You can change it later.'); })
          .catch((err) => toast('system', 'That photo didn’t work', err.message || 'Try a JPG or PNG.'));
      }

      function askSignOut() {
        openDialog({
          title: 'Sign out?',
          text: 'Your matches, messages and photos stay saved on this device. You can sign back in any time.',
          confirmText: 'Sign out', cancelText: 'Stay signed in', icon: 'lucide:log-out',
          onConfirm: signOutNow
        });
      }

      function signOutNow() {
        const token = state.session && state.session.authToken;
        if (typeof closeEverything === 'function') closeEverything();
        state.session = null;
        notifySettings.value = null;
        authVerified.value = false;
        authExpired.value = false;
        tab.value = 'discover';
        authStep.value = 0;
        if (token) authRequest('/logout', { token }).catch(() => {});
        try {
          if (typeof bus !== 'undefined' && bus) bus.postMessage({ kind: 'signout', from: deviceId });
        } catch (e) { /* ignore */ }
        persistNow();
        toast('system', 'Signed out', 'Your sparks are waiting when you come back.');
      }

      function askErase() {
        openDialog({
          title: 'Erase everything?',
          text: 'This removes your profile, matches, messages, photos and settings from this browser. It cannot be undone.',
          confirmText: 'Erase everything', cancelText: 'Keep my data', danger: true, icon: 'lucide:trash-2',
          onConfirm: wipeAll
        });
      }

      function wipeAll() {
        wiped = true;
        try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }
        setTimeout(() => {
          try { location.reload(); } catch (e) { /* ignore */ }
        }, 120);
      }

      function showSessionInfo() {
        const s = state.session;
        const expires = s ? new Date(s.expiresAt).toLocaleString() : 'no active session';
        const remember = s && s.remember ? 'remembered on this device' : 'this session only';
        openDialog({
          title: 'Session & privacy',
          text: 'Signed in on ' + deviceName + '. Session expires ' + expires + ' (' + remember + '). Your profile and matches live in this browser’s localStorage — nothing is sent anywhere unless you connect a sync server.',
          confirmText: 'Manage sync', cancelText: 'Close', icon: 'lucide:shield-check',
          onConfirm: () => { if (typeof openSync === 'function') openSync(); }
        });
      }

      /* ---------- Session sync: live server + local tabs ---------- */

      const pendingRoom = ref('');
      try {
        const roomParam = sanitizeRoom(new URLSearchParams(location.search).get('room'));
        if (roomParam) {
          pendingRoom.value = roomParam;
          state.settings.syncRoom = roomParam;
        }
      } catch (e) { /* no URL parsing */ }

      const live = reactive({
        status: 'local', available: false, room: state.settings.syncRoom,
        devices: [], lastSync: 0, info: null, error: ''
      });
      const localPeers = reactive({});
      const syncOpen = ref(false);
      const qrReady = ref(false);
      const roomDraft = ref(state.settings.syncRoom);
      const serverDraft = ref(state.settings.syncServer || '');
      const backupOpen = ref(false);
      const restoreOpen = ref(false);
      const backupCode = ref('');
      const restoreCode = ref('');

      const qrBox = ref(null);
      let bus = null;
      let es = null;
      let publishTimer = null;
      let busTimer = null;

      try {
        if ('BroadcastChannel' in window) {
          bus = new BroadcastChannel('lovers.app.bus');
          bus.onmessage = (ev) => handleBus(ev.data);
        }
      } catch (e) {
        bus = null;
      }

      function apiBase() {
        return (state.settings.syncServer || '').trim().replace(/\/+$/, '');
      }

      function apiPath(path) {
        const base = apiBase();
        if (base) return base + path;
        if (location.protocol === 'file:') return null;
        return path;
      }

      async function probeServer() {
        const health = apiPath('/api/health');
        if (!health) {
          live.available = false;
          live.status = 'local';
          return false;
        }
        live.status = 'connecting';
        live.error = '';
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 4200);
          const res = await fetch(health, { cache: 'no-store', signal: ctrl.signal });
          clearTimeout(timer);
          if (!res.ok) throw new Error('Server responded ' + res.status);
          const info = await res.json();
          live.info = info;
          live.available = true;
          live.status = 'connecting';
          connectLive();
          if (!state.session && pendingRoom.value) fetchPairSnapshot();
          return true;
        } catch (err) {
          live.available = false;
          live.status = 'local';
          live.error = err && err.message ? err.message : 'offline';
          return false;
        }
      }

      function connectLive() {
        disconnectLive();
        const endpoint = apiPath('/api/live');
        if (!endpoint) return;
        let url;
        try {
          url = new URL(endpoint, location.href);
        } catch (e) {
          live.status = 'local';
          return;
        }
        url.searchParams.set('room', state.settings.syncRoom);
        url.searchParams.set('device', deviceId);
        url.searchParams.set('name', deviceName);
        live.room = state.settings.syncRoom;
        live.status = 'connecting';
        try {
          es = new EventSource(url.toString());
        } catch (e) {
          live.status = 'local';
          es = null;
          return;
        }
        es.onopen = () => {
          live.status = 'live';
          live.lastSync = Date.now();
          if (state.session) schedulePublish(700);
        };
        es.addEventListener('snapshot', (ev) => {
          try {
            const data = JSON.parse(ev.data);
            if (!data || data.deviceId === deviceId) return;
            if (data.state) mergeRemoteState(data.state, data.deviceId);
            live.lastSync = Date.now();
          } catch (e) { /* ignore malformed */ }
        });
        es.addEventListener('presence', (ev) => {
          try {
            const data = JSON.parse(ev.data);
            live.devices = Array.isArray(data.devices) ? data.devices : [];
            live.lastSync = Date.now();
          } catch (e) { /* ignore */ }
        });
        es.onerror = () => {
          live.status = 'reconnecting';
        };
      }

      function disconnectLive() {
        if (es) {
          try { es.close(); } catch (e) { /* ignore */ }
          es = null;
        }
      }

      function publicSnapshot() {
        return clone({
          version: 1,
          me: state.me,
          users: state.users,
          posts: state.posts,
          stories: state.stories,
          chats: state.chats,
          matches: state.matches,
          swipes: state.swipes,
          notifications: state.notifications,
          filters: state.filters,
          settings: Object.assign({}, state.settings, { syncRoom: '', syncServer: '' }),
          stats: state.stats,
          mutedAuthors: state.mutedAuthors,
          meta: { accountId: state.me.accountId, deviceId, deviceName, sentAt: Date.now() }
        });
      }

      async function publishNow() {
        if (!live.available || !state.session || wiped) return;
        const endpoint = apiPath('/api/publish?room=' + encodeURIComponent(state.settings.syncRoom) + '&device=' + encodeURIComponent(deviceId));
        if (!endpoint) return;
        try {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ deviceId, deviceName, state: publicSnapshot(), ts: Date.now() })
          });
          if (!res.ok) throw new Error('publish failed');
          live.status = 'live';
          live.lastSync = Date.now();
        } catch (e) {
          live.status = live.available ? 'reconnecting' : 'local';
        }
      }

      function schedulePublish(delay) {
        if (!state.session) return;
        clearTimeout(publishTimer);
        publishTimer = setTimeout(publishNow, typeof delay === 'number' ? delay : 900);
      }

      function scheduleBus(delay) {
        if (!bus || !state.session) return;
        clearTimeout(busTimer);
        busTimer = setTimeout(() => {
          if (!bus || !state.session) return;
          try {
            bus.postMessage({ kind: 'state', from: deviceId, state: publicSnapshot() });
          } catch (e) { /* ignore */ }
        }, typeof delay === 'number' ? delay : 650);
      }

      function broadcastSession() {
        if (!bus || !state.session) return;
        try {
          bus.postMessage({ kind: 'session', from: deviceId, session: state.session });
        } catch (e) { /* ignore */ }
      }

      function mergeRemoteState(remote, fromId) {
        if (!remote || !remote.me || !state.me.accountId) return;
        if (remote.me.accountId !== state.me.accountId) return;
        if (remote.meta && remote.meta.deviceId === deviceId) return;

        let before = 0;
        Object.keys(state.chats || {}).forEach((k) => { before += (state.chats[k].messages || []).length; });
        applyingRemote = true;

        const umap = new Map(state.users.map((u) => [u.id, u]));
        (remote.users || []).forEach((ru) => {
          if (!ru || !ru.id) return;
          const lu = umap.get(ru.id);
          if (!lu) umap.set(ru.id, ru);
          else {
            if (ru.likesYou) lu.likesYou = true;
            if (ru.photo && !lu.photo) lu.photo = ru.photo;
            if ((ru.lastSeen || 0) > (lu.lastSeen || 0)) lu.lastSeen = ru.lastSeen;
            if (typeof ru.online === 'boolean') lu.online = ru.online;
          }
        });
        state.users = [...umap.values()];

        const pmap = new Map((state.posts || []).map((p) => [p.id, p]));
        (remote.posts || []).forEach((rp) => {
          const lp = pmap.get(rp.id);
          if (!lp) pmap.set(rp.id, rp);
          else {
            lp.likes = unique((lp.likes || []).concat(rp.likes || []));
            lp.savedBy = unique((lp.savedBy || []).concat(rp.savedBy || []));
            const cmap = new Map((lp.comments || []).map((c) => [c.id, c]));
            (rp.comments || []).forEach((rc) => { if (!cmap.has(rc.id)) cmap.set(rc.id, rc); });
            lp.comments = [...cmap.values()].sort((a, b) => a.ts - b.ts);
          }
        });
        state.posts = [...pmap.values()].sort((a, b) => b.ts - a.ts).slice(0, 200);

        const sgmap = new Map((state.stories || []).map((g) => [g.id, g]));
        (remote.stories || []).forEach((rg) => {
          const lg = sgmap.get(rg.id);
          if (!lg) sgmap.set(rg.id, rg);
          else {
            lg.viewedBy = unique((lg.viewedBy || []).concat(rg.viewedBy || []));
            const smap = new Map((lg.slides || []).map((s) => [s.id, s]));
            (rg.slides || []).forEach((rs) => { if (!smap.has(rs.id)) smap.set(rs.id, rs); });
            lg.slides = [...smap.values()];
            lg.createdAt = Math.max(lg.createdAt || 0, rg.createdAt || 0);
          }
        });
        state.stories = [...sgmap.values()].sort((a, b) => b.createdAt - a.createdAt).slice(0, 60);

        const rchats = remote.chats || {};
        Object.keys(rchats).forEach((id) => {
          const rc = rchats[id] || {};
          let lc = state.chats[id];
          if (!lc) {
            lc = state.chats[id] = { messages: [], lastReadAt: 0, unread: 0 };
          }
          const mmap = new Map((lc.messages || []).map((m) => [m.id, m]));
          (rc.messages || []).forEach((rm) => {
            if (!rm || !rm.id) return;
            const lm = mmap.get(rm.id);
            if (!lm) mmap.set(rm.id, rm);
            else {
              if ((rm.readAt || 0) > (lm.readAt || 0)) lm.readAt = rm.readAt;
              if (!lm.reaction && rm.reaction) lm.reaction = rm.reaction;
            }
          });
          lc.messages = [...mmap.values()].sort((a, b) => a.ts - b.ts).slice(-300);
          lc.lastReadAt = Math.max(lc.lastReadAt || 0, rc.lastReadAt || 0);
          lc.unread = lc.messages.filter((m) => m.from === 'them' && m.ts > lc.lastReadAt).length;
        });

        const mtmap = new Map((state.matches || []).map((m) => [m.userId, m]));
        (remote.matches || []).forEach((rm) => {
          const lm = mtmap.get(rm.userId);
          if (!lm) mtmap.set(rm.userId, rm);
          else {
            lm.matchedAt = Math.min(lm.matchedAt || Infinity, rm.matchedAt || Infinity);
            lm.lastReadAt = Math.max(lm.lastReadAt || 0, rm.lastReadAt || 0);
          }
        });
        state.matches = [...mtmap.values()].sort((a, b) => b.matchedAt - a.matchedAt);

        state.swipes.liked = unique((state.swipes.liked || []).concat((remote.swipes && remote.swipes.liked) || []));
        state.swipes.passed = unique((state.swipes.passed || []).concat((remote.swipes && remote.swipes.passed) || []));
        const hmap = new Map((state.swipes.history || []).map((h) => [h.userId + ':' + h.at, h]));
        (((remote.swipes && remote.swipes.history) || [])).forEach((rh) => {
          const key = rh.userId + ':' + rh.at;
          if (!hmap.has(key)) hmap.set(key, rh);
        });
        state.swipes.history = [...hmap.values()].sort((a, b) => a.at - b.at).slice(-20);

        const nmap = new Map((state.notifications || []).map((n) => [n.id, n]));
        (remote.notifications || []).forEach((rn) => {
          const ln = nmap.get(rn.id);
          if (!ln) nmap.set(rn.id, rn);
          else if (rn.read) ln.read = true;
        });
        state.notifications = [...nmap.values()].sort((a, b) => b.ts - a.ts).slice(0, 150);

        state.mutedAuthors = unique((state.mutedAuthors || []).concat(remote.mutedAuthors || []));

        if (remote.stats) {
          state.stats.likesReceived = Math.max(state.stats.likesReceived || 0, remote.stats.likesReceived || 0);
          if (typeof remote.stats.superLikes === 'number') {
            state.stats.superLikes = Math.min(state.stats.superLikes || 0, remote.stats.superLikes);
          }
        }
        if (remote.settings && remote.settings.gold) state.settings.gold = true;

        if (remote.me && (remote.me.updatedAt || 0) > (state.me.updatedAt || 0)) {
          const accountId = state.me.accountId;
          state.me = Object.assign({}, state.me, remote.me, { accountId });
        }

        let after = 0;
        Object.keys(state.chats || {}).forEach((k) => { after += (state.chats[k].messages || []).length; });
        const newMessages = Math.max(0, after - before);
        const fromName = (remote.meta && remote.meta.deviceName) || 'another device';
        persistNow();
        if (newMessages > 0) {
          toast('sync', 'Synced with ' + fromName, newMessages + ' new message' + (newMessages === 1 ? '' : 's') + ' arrived.', { action: 'messages' });
        }
        setTimeout(() => { applyingRemote = false; }, 90);
      }

      function adoptSnapshot(remote) {
        if (!remote || !remote.me || !remote.me.name) throw new Error('This snapshot has no profile.');
        applyingRemote = true;
        const localSettings = state.settings;
        state.me = clone(remote.me);
        if (!state.me.accountId) state.me.accountId = uid('acc');
        state.users = Array.isArray(remote.users) ? clone(remote.users) : [];
        state.posts = Array.isArray(remote.posts) ? clone(remote.posts) : [];
        state.stories = Array.isArray(remote.stories) ? clone(remote.stories) : [];
        state.chats = remote.chats && typeof remote.chats === 'object' ? clone(remote.chats) : {};
        state.matches = Array.isArray(remote.matches) ? clone(remote.matches) : [];
        state.swipes = Object.assign({ liked: [], passed: [], history: [] }, clone(remote.swipes || {}));
        state.notifications = Array.isArray(remote.notifications) ? clone(remote.notifications) : [];
        state.filters = Object.assign({}, state.filters, remote.filters || {});
        state.stats = Object.assign({}, state.stats, remote.stats || {});
        state.mutedAuthors = Array.isArray(remote.mutedAuthors) ? clone(remote.mutedAuthors) : [];
        state.settings = Object.assign({}, localSettings, remote.settings || {}, {
          dark: localSettings.dark,
          syncRoom: localSettings.syncRoom,
          syncServer: localSettings.syncServer,
          sound: localSettings.sound,
          demoActivity: localSettings.demoActivity
        });
        Object.keys(state.chats).forEach((k) => {
          const c = state.chats[k] || {};
          state.chats[k] = {
            messages: Array.isArray(c.messages) ? c.messages : [],
            lastReadAt: c.lastReadAt || 0,
            unread: c.unread || 0
          };
        });
        persistNow();
        setTimeout(() => { applyingRemote = false; }, 100);
      }

      async function fetchPairSnapshot() {
        if (state.session) return;
        const room = sanitizeRoom(pendingRoom.value || '');
        if (!room) return;
        const endpoint = apiPath('/api/snapshot?room=' + encodeURIComponent(room));
        if (!endpoint) return;
        try {
          const res = await fetch(endpoint, { cache: 'no-store' });
          if (!res.ok) return;
          const data = await res.json();
          if (data && data.state && data.state.me && data.state.me.name && data.state.me.accountId) {
            pairOffer.value = { name: data.state.me.name, room, state: data.state };
          } else {
            pairOffer.value = null;
          }
        } catch (e) { /* stay on auth screen */ }
      }

      function adoptPair() {
        const offer = pairOffer.value;
        if (!offer) return;
        try {
          adoptSnapshot(offer.state);
          ensureSession(true);
          pairOffer.value = null;
          authStep.value = 0;
          tab.value = 'discover';
          persistNow();
          toast('sync', 'Paired as ' + firstName.value, 'Live sync is on for room ' + offer.room + '.');
          schedulePublish(350);
        } catch (e) {
          toast('system', 'Could not pair', e.message || 'The snapshot was incomplete.');
        }
      }

      function skipPairOffer() {
        pairOffer.value = null;
      }

      function handleBus(msg) {
        if (!msg || msg.from === deviceId) return;
        if (msg.kind === 'presence') {
          localPeers[msg.from] = { id: msg.from, name: msg.name || 'Another tab', at: Date.now() };
          return;
        }
        if (msg.kind === 'hello') {
          if (state.session) {
            try { bus.postMessage({ kind: 'state', from: deviceId, state: publicSnapshot() }); } catch (e) { /* ignore */ }
          }
          return;
        }
        if (msg.kind === 'state') {
          if (state.session) mergeRemoteState(msg.state, msg.from);
          return;
        }
        if (msg.kind === 'session') {
          if (!state.session && msg.session) {
            state.session = msg.session;
            persistNow();
          }
          return;
        }
        if (msg.kind === 'signout') {
          if (state.session) {
            state.session = null;
            tab.value = 'discover';
            authStep.value = 0;
            toast('system', 'Signed out elsewhere', 'Another tab signed out of Lover’s.app.');
          }
        }
      }

      function presenceTick() {
        try {
          if (bus) bus.postMessage({ kind: 'presence', from: deviceId, name: deviceName, at: Date.now() });
        } catch (e) { /* ignore */ }
        const now = Date.now();
        Object.keys(localPeers).forEach((k) => {
          if (now - (localPeers[k].at || 0) > 45000) delete localPeers[k];
        });
      }

      const connectedDevices = computed(() => {
        let list = [];
        if (live.status === 'live' && live.devices.length) {
          list = live.devices.map((d) => ({ id: d.id, name: d.name || 'Device', at: d.at || nowTick.value }));
        } else {
          list = [{ id: deviceId, name: deviceName, at: nowTick.value }].concat(Object.values(localPeers));
        }
        const seen = new Set();
        const out = [];
        list.forEach((d) => {
          if (!d || !d.id || seen.has(d.id)) return;
          seen.add(d.id);
          out.push(d);
        });
        if (!out.some((d) => d.id === deviceId)) out.unshift({ id: deviceId, name: deviceName, at: nowTick.value });
        return out.sort((a, b) => {
          if (a.id === deviceId) return -1;
          if (b.id === deviceId) return 1;
          return String(a.name).localeCompare(String(b.name));
        });
      });
      const connectedCount = computed(() => connectedDevices.value.length);

      const syncModeLabel = computed(() => ({
        live: 'Live sync',
        connecting: 'Connecting…',
        reconnecting: 'Reconnecting…',
        local: 'Local mode'
      }[live.status] || 'Local mode'));

      const syncModeHint = computed(() => {
        if (live.status === 'live') {
          return 'Real-time across ' + connectedCount.value + ' connected device' + (connectedCount.value === 1 ? '' : 's') + '.';
        }
        if (live.status === 'connecting') return 'Looking for the sync server…';
        if (live.status === 'reconnecting') return 'Connection dropped — retrying automatically.';
        return 'Saved in this browser. Run node server.js (or connect one) to sync across devices.';
      });

      const syncDotClass = computed(() => {
        if (live.status === 'live') return 'bg-emerald-500';
        if (live.status === 'connecting' || live.status === 'reconnecting') return 'bg-amber-400';
        return 'bg-slate-400';
      });

      const syncStatusClass = computed(() => {
        if (live.status === 'live') return 'border-emerald-200/70 bg-emerald-50/70 dark:border-emerald-400/20 dark:bg-emerald-500/10';
        if (live.status === 'connecting' || live.status === 'reconnecting') return 'border-amber-200/70 bg-amber-50/70 dark:border-amber-400/20 dark:bg-amber-500/10';
        return 'border-slate-200/70 bg-slate-50/70 dark:border-white/10 dark:bg-white/5';
      });

      const roomLabel = computed(() => state.settings.syncRoom);

      function pairLink() {
        const room = state.settings.syncRoom;
        if (!room) return null;
        if (location.protocol === 'http:' || location.protocol === 'https:') {
          try {
            const u = new URL(location.href);
            u.search = '';
            u.hash = '';
            u.searchParams.set('room', room);
            return u.toString();
          } catch (e) { /* fall through */ }
        }
        const base = apiBase();
        if (base) return base + '/?room=' + encodeURIComponent(room);
        return null;
      }

      function renderQR() {
        const link = pairLink();
        qrReady.value = !!(link && typeof QRCode !== 'undefined');
        const el = qrBox.value;
        if (!qrReady.value || !el) return;
        el.innerHTML = '';
        try {
          new QRCode(el, {
            text: link, width: 112, height: 112,
            colorDark: '#2a1020', colorLight: '#ffffff',
            correctLevel: QRCode.CorrectLevel.M
          });
        } catch (e) {
          qrReady.value = false;
        }
      }

      function openSync() {
        syncOpen.value = true;
        roomDraft.value = state.settings.syncRoom;
        serverDraft.value = state.settings.syncServer || '';
        backupOpen.value = false;
        restoreOpen.value = false;
        nextTick(renderQR);
        setTimeout(renderQR, 160);
        if (!live.available) probeServer();
      }

      function saveRoom() {
        const room = sanitizeRoom(roomDraft.value);
        if (room.length < 4) {
          toast('system', 'Room code is too short', 'Use at least 4 letters, numbers or dashes.');
          return;
        }
        state.settings.syncRoom = room;
        roomDraft.value = room;
        persistNow();
        if (live.available) connectLive();
        else probeServer();
        nextTick(renderQR);
        toast('sync', 'Room saved', '“' + room + '” is now this device’s sync room.');
      }

      function newRoom() {
        roomDraft.value = generateRoom();
        saveRoom();
      }

      async function copyRoom() {
        const ok = await copyText(state.settings.syncRoom);
        toast(ok ? 'sync' : 'system', ok ? 'Room code copied' : 'Copy failed', ok ? 'Share it with the device you want to pair.' : 'Select the code manually.');
      }

      async function copyPairLink() {
        const link = pairLink();
        if (!link) {
          const ok = await copyText(state.settings.syncRoom);
          toast(ok ? 'system' : 'system', ok ? 'Room code copied' : 'No link yet', ok ? 'Open the app on the other device, enter this room code and save.' : 'Run node server.js to get a pair link and QR.');
          return;
        }
        const ok = await copyText(link);
        toast(ok ? 'sync' : 'system', ok ? 'Pair link copied' : 'Copy failed', ok ? 'Open it on the other device (same Wi-Fi).' : 'Copy the link from the QR flow instead.');
      }

      async function connectServer() {
        let value = (serverDraft.value || '').trim().replace(/\/+$/, '');
        if (value && !/^https?:\/\//i.test(value)) value = 'http://' + value;
        state.settings.syncServer = value;
        serverDraft.value = value;
        persistNow();
        const ok = await probeServer();
        if (ok) toast('sync', 'Sync server connected', 'Live updates are on. Keep both devices on the same network.');
        else toast('system', 'Could not reach that server', 'Check the URL and that node server.js is running.');
      }

      async function reconnectLive() {
        if (live.available) {
          connectLive();
          toast('sync', 'Reconnecting…', 'Trying the sync server again.');
          return;
        }
        const ok = await probeServer();
        if (ok) toast('sync', 'Sync is live', 'Real-time updates are flowing again.');
        else toast('system', 'Still offline', 'Saved locally. Start server.js or check its address.');
      }

      function encodeBackup() {
        try {
          return utf8ToB64(JSON.stringify(publicSnapshot()));
        } catch (e) {
          return '';
        }
      }

      function openBackup() {
        backupOpen.value = true;
        restoreOpen.value = false;
        backupCode.value = encodeBackup();
      }

      function openRestore() {
        restoreOpen.value = true;
        backupOpen.value = false;
      }

      async function copyBackup() {
        if (!backupCode.value) backupCode.value = encodeBackup();
        const ok = await copyText(backupCode.value);
        toast(ok ? 'sync' : 'system', ok ? 'Backup copied' : 'Copy failed', ok ? 'Keep it somewhere safe — it contains your whole account.' : 'Select the code and copy it manually.');
      }

      function restoreBackup() {
        const code = (restoreCode.value || '').trim();
        if (!code) {
          toast('system', 'Paste a backup code first', 'It starts with a long block of letters and numbers.');
          return;
        }
        try {
          const data = JSON.parse(b64ToUtf8(code));
          adoptSnapshot(data);
          ensureSession(true);
          restoreOpen.value = false;
          restoreCode.value = '';
          persistNow();
          toast('sync', 'Backup restored', 'Your profile, matches and moments are back.');
        } catch (e) {
          toast('system', 'Could not restore', e.message || 'That code looks incomplete.');
        }
      }

      /* ---------- Discover, swiping, likes ---------- */

      const drag = reactive({ x: 0, y: 0, active: false, startX: 0, startY: 0, moved: false });
      const flying = ref(null);
      const photoIndex = ref(0);
      const bursts = ref([]);
      const mediaTaps = {};
      const matchUserId = ref(null);
      const menuPost = ref(null);
      const detailPostId = ref(null);
      const userSheetId = ref(null);
      const notificationsOpen = ref(false);
      const settingsOpen = ref(false);
      const editOpen = ref(false);
      const filtersOpen = ref(false);
      const searchOpen = ref(false);
      const searchQuery = ref('');
      const searchInput = ref(null);
      const composerOpen = ref(false);
      const composerMode = ref('post');
      const composerBusy = ref(false);
      const goldOpen = ref(false);
      const dateIdea = ref(DATE_IDEAS[0]);

      const composerForm = reactive({
        emoji: '✨', palette: 0, photo: null, caption: '', location: '', tags: []
      });
      const editForm = reactive({
        name: '', age: '', city: '', role: '', bio: '', emoji: '🌸', palette: 0,
        photo: null, interests: [], promptQ: PROMPT_QUESTIONS[0], promptA: ''
      });

      function setTab(t) {
        tab.value = t;
        vibrate(4);
      }

      function userById(id) {
        if (!id) return null;
        if (id === 'me') return state.me;
        return state.users.find((u) => u.id === id) || null;
      }

      function isMatched(u) {
        if (!u) return false;
        return state.matches.some((m) => m.userId === u.id);
      }

      function sharedInterests(u) {
        if (!u) return [];
        const mine = state.me.interests || [];
        return (u.interests || []).filter((i) => mine.indexOf(i) !== -1);
      }

      function matchScore(u) {
        if (!u) return 0;
        const shared = sharedInterests(u).length;
        const score = 64 + shared * 6 + (u.likesYou ? 6 : 0) + (u.online ? 2 : 0) + (u.verified ? 1 : 0);
        return Math.min(99, score);
      }

      const discoverPool = computed(() => {
        const swiped = new Set((state.swipes.liked || []).concat(state.swipes.passed || []));
        const matched = new Set(state.matches.map((m) => m.userId));
        const f = state.filters;
        return state.users.filter((u) => {
          if (!u || u.id === 'me') return false;
          if (swiped.has(u.id) || matched.has(u.id)) return false;
          if (Number(u.age) < f.ageMin || Number(u.age) > f.ageMax) return false;
          if ((u.distance || 0) > f.distance) return false;
          if (f.onlineOnly && !u.online) return false;
          if (f.interests.length && !(u.interests || []).some((i) => f.interests.indexOf(i) !== -1)) return false;
          return true;
        }).sort((a, b) => (Number(b.online) - Number(a.online)) || ((a.distance || 999) - (b.distance || 999)));
      });

      const currentUser = computed(() => discoverPool.value[0] || null);
      const nextUser = computed(() => discoverPool.value[1] || null);

      function userSlides(user) {
        if (!user) return [];
        const interests = user.interests || [];
        const emojis = [
          user.emoji || '✨',
          interests[0] ? interestEmoji(interests[0]) : '✨',
          interests[1] ? interestEmoji(interests[1]) : '💫'
        ];
        return emojis.map((emoji, i) => ({
          emoji,
          image: i === 0 && user.photo ? user.photo : null,
          bg: slideBg(user, i)
        }));
      }

      const currentSlides = computed(() => userSlides(currentUser.value));
      const currentSlide = computed(() => currentSlides.value[photoIndex.value] || currentSlides.value[0] || { emoji: '✨', bg: gradientFromPalette(0, 0) });

      watch(() => currentUser.value && currentUser.value.id, () => {
        photoIndex.value = 0;
      });

      function slideBg(user, variant) {
        return gradientFromPalette(user && typeof user.palette === 'number' ? user.palette : 0, variant || 0);
      }

      function avatarBg(user) {
        return { background: gradientFromPalette(user && typeof user.palette === 'number' ? user.palette : 0, 0) };
      }

      const cardStyle = computed(() => {
        if (flying.value === 'right') {
          return { transform: 'translate(120%, -30px) rotate(17deg)', opacity: 0, transition: 'transform .34s ease-in, opacity .3s' };
        }
        if (flying.value === 'left') {
          return { transform: 'translate(-120%, -20px) rotate(-16deg)', opacity: 0, transition: 'transform .34s ease-in, opacity .3s' };
        }
        if (flying.value === 'super') {
          return { transform: 'translate(0, -130%) scale(.92)', opacity: 0, transition: 'transform .38s ease-in, opacity .3s' };
        }
        const rot = clamp(drag.x / 22, -16, 16);
        return {
          transform: 'translate(' + drag.x + 'px, ' + drag.y + 'px) rotate(' + rot + 'deg)',
          transition: drag.active ? 'none' : 'transform .46s cubic-bezier(.2,.9,.3,1.15)'
        };
      });

      const likeOpacity = computed(() => {
        if (flying.value === 'right' || flying.value === 'super') return 1;
        return clamp(drag.x / 110, 0, 1);
      });
      const nopeOpacity = computed(() => flying.value === 'left' ? 1 : clamp(-drag.x / 110, 0, 1));

      function onCardPointerDown(e) {
        if (flying.value || !currentUser.value) return;
        if (e.target && e.target.closest && e.target.closest('button')) return;
        drag.active = true;
        drag.startX = e.clientX;
        drag.startY = e.clientY;
        drag.x = 0;
        drag.y = 0;
        drag.moved = false;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      }

      function onCardPointerMove(e) {
        if (!drag.active) return;
        drag.x = clamp(e.clientX - drag.startX, -window.innerWidth * 1.1, window.innerWidth * 1.1);
        drag.y = clamp(e.clientY - drag.startY, -window.innerHeight * 0.65, window.innerHeight * 0.65);
        if (Math.abs(drag.x) > 6 || Math.abs(drag.y) > 6) drag.moved = true;
      }

      function onCardPointerUp(e) {
        if (!drag.active) return;
        drag.active = false;
        const dx = drag.x;
        const dy = drag.y;
        const moved = drag.moved;
        try { e.currentTarget.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        if (Math.abs(dx) > 88 && Math.abs(dx) > Math.abs(dy) * 0.7) {
          drag.x = 0;
          drag.y = 0;
          commitSwipe(dx > 0 ? 'right' : 'left');
        } else if (dy < -110 && Math.abs(dx) < 95) {
          drag.x = 0;
          drag.y = 0;
          commitSwipe('super');
        } else {
          drag.x = 0;
          drag.y = 0;
          if (!moved && typeof e.clientX === 'number') handleCardTap(e);
        }
      }

      function onCardPointerCancel() {
        drag.active = false;
        drag.x = 0;
        drag.y = 0;
      }

      function handleCardTap(e) {
        if (!currentUser.value || flying.value) return;
        const el = e.currentTarget;
        if (!el || !el.getBoundingClientRect) return;
        const rect = el.getBoundingClientRect();
        const x = typeof e.clientX === 'number' ? e.clientX : (e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientX : rect.left + rect.width / 2);
        const ratio = (x - rect.left) / Math.max(1, rect.width);
        if (ratio < 0.3) changePhoto(-1);
        else if (ratio > 0.7) changePhoto(1);
        else openUserSheet(currentUser.value);
      }

      function changePhoto(dir) {
        const total = currentSlides.value.length;
        if (!total) return;
        photoIndex.value = (photoIndex.value + dir + total) % total;
        vibrate(4);
      }

      function commitSwipe(dir) {
        if (!currentUser.value || flying.value) return;
        const user = currentUser.value;
        flying.value = dir;
        vibrate(dir === 'left' ? 4 : 9);
        if (dir !== 'left') playSound('like');
        setTimeout(() => {
          flying.value = null;
          drag.x = 0;
          drag.y = 0;
          applySwipe(user.id, dir);
        }, 280);
      }

      function applySwipe(userId, dir) {
        const user = userById(userId);
        if (!user) return;
        const historyEntry = { userId, dir, at: Date.now(), matched: false };
        photoIndex.value = 0;
        if (dir === 'left') {
          if (state.swipes.passed.indexOf(userId) === -1) state.swipes.passed.push(userId);
          state.swipes.history.push(historyEntry);
          state.swipes.history = state.swipes.history.slice(-20);
          return;
        }
        if (state.swipes.liked.indexOf(userId) === -1) state.swipes.liked.push(userId);
        let matched = false;
        if (user.likesYou) {
          matched = createMatch(user);
        }
        historyEntry.matched = !!matched;
        state.swipes.history.push(historyEntry);
        state.swipes.history = state.swipes.history.slice(-20);
        if (!matched) {
          toast('like', 'Spark sent', 'If ' + user.name + ' feels it too, we’ll let you know.');
        }
      }

      function likeCurrent() {
        commitSwipe('right');
      }

      function passCurrent() {
        commitSwipe('left');
      }

      function superLikeCurrent() {
        if (!currentUser.value || flying.value) return;
        if ((state.stats.superLikes || 0) <= 0) {
          goldOpen.value = true;
          toast('system', 'Out of super likes', 'Lover’s Gold keeps the extra sparkle coming.');
          return;
        }
        state.stats.superLikes = Math.max(0, (state.stats.superLikes || 0) - 1);
        commitSwipe('super');
      }

      const canUndo = computed(() => {
        const h = state.swipes.history || [];
        return h.length > 0 && !h[h.length - 1].matched;
      });

      function undoSwipe() {
        if (!canUndo.value) {
          toast('system', 'Nothing to rewind', 'Once a match happens, the story moves forward.');
          return;
        }
        const last = state.swipes.history.pop();
        if (!last) return;
        if (last.dir === 'left') state.swipes.passed = state.swipes.passed.filter((id) => id !== last.userId);
        else state.swipes.liked = state.swipes.liked.filter((id) => id !== last.userId);
        photoIndex.value = 0;
        vibrate(6);
        toast('system', 'Rewound', 'Second chances are a love language.');
      }

      function resetDeck() {
        state.swipes.passed = [];
        state.swipes.history = [];
        photoIndex.value = 0;
        vibrate(8);
        toast('system', 'Deck refreshed', 'Everyone is back in play. Be bold.');
      }

      function openUserSheet(u) {
        if (!u || u.id === 'me') return;
        userSheetId.value = u.id;
      }

      const userSheetUser = computed(() => userById(userSheetId.value));

      function messageUser(u) {
        if (!u) return;
        userSheetId.value = null;
        openChat(u.id);
      }

      function likeUser(u) {
        if (!u) return;
        userSheetId.value = null;
        if (isMatched(u)) {
          openChat(u.id);
          return;
        }
        if (state.swipes.liked.indexOf(u.id) === -1) state.swipes.liked.push(u.id);
        state.swipes.passed = state.swipes.passed.filter((id) => id !== u.id);
        let matched = false;
        if (u.likesYou) matched = createMatch(u);
        if (!matched) {
          toast('like', 'Spark sent', u.name + ' will feel that one.');
        }
      }

      function likeBack(u) {
        if (!u) return;
        likeUser(u);
      }

      function passUser(u) {
        if (!u) return;
        userSheetId.value = null;
        if (!isMatched(u) && state.swipes.passed.indexOf(u.id) === -1) state.swipes.passed.push(u.id);
        state.swipes.liked = state.swipes.liked.filter((id) => id !== u.id);
        toast('system', 'Noted', 'We’ll keep showing people closer to your vibe.');
      }

      /* ---------- Matches, likes, matches UI ---------- */

      const likesList = computed(() => {
        return state.users.filter((u) => u && u.likesYou && !isMatched(u) && (state.mutedAuthors || []).indexOf(u.id) === -1);
      });
      const newLikesCount = computed(() => likesList.value.length);

      const matchesList = computed(() => {
        return state.matches
          .slice()
          .sort((a, b) => b.matchedAt - a.matchedAt)
          .map((m) => userById(m.userId))
          .filter(Boolean);
      });

      const activeNow = computed(() => matchesList.value.filter((u) => u.online));

      function matchTimeAgo(userId) {
        const m = state.matches.find((x) => x.userId === userId);
        if (!m) return 'recently';
        const d = Date.now() - m.matchedAt;
        if (d < HOUR) return Math.max(1, Math.floor(d / MIN)) + 'm ago';
        if (d < DAY) return Math.floor(d / HOUR) + 'h ago';
        if (d < 7 * DAY) return Math.floor(d / DAY) + 'd ago';
        return 'on ' + new Date(m.matchedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      }

      function likeIsLocked(i) {
        return !state.settings.gold && i > 0;
      }

      function openLikeTile(u, i) {
        if (likeIsLocked(i)) {
          goldOpen.value = true;
          return;
        }
        openUserSheet(u);
      }

      const matchUser = computed(() => userById(matchUserId.value));

      const matchConfetti = computed(() => {
        if (!matchUserId.value) return [];
        const emojis = ['💖', '💘', '✨', '💕', '❤️', '💫'];
        const out = [];
        for (let i = 0; i < 26; i++) {
          out.push({
            id: i,
            emoji: emojis[i % emojis.length],
            style: {
              left: (Math.random() * 100) + '%',
              animationDelay: (Math.random() * 1.4) + 's',
              fontSize: (13 + Math.random() * 22) + 'px',
              opacity: String(0.5 + Math.random() * 0.5)
            }
          });
        }
        return out;
      });

      function showMatch(user) {
        if (!user) return;
        matchUserId.value = user.id;
        burstBackground();
        vibrate([12, 60, 20]);
      }

      function closeMatch() {
        matchUserId.value = null;
      }

      function sayHi() {
        const u = matchUser.value;
        if (!u) return;
        closeMatch();
        setTab('messages');
        openChat(u.id);
      }

      function createMatch(user) {
        if (!user || isMatched(user)) return false;
        const t = Date.now();
        state.matches.unshift({ userId: user.id, matchedAt: t, lastReadAt: 0 });
        state.matches.sort((a, b) => b.matchedAt - a.matchedAt);
        ensureChat(user.id);
        user.likesYou = false;
        notify({
          type: 'match',
          title: 'You matched with ' + user.name,
          text: 'You both felt the spark. Say something lovely.',
          userId: user.id,
          action: 'messages'
        });
        showMatch(user);
        return true;
      }

      function unlockGold() {
        state.settings.gold = true;
        goldOpen.value = false;
        vibrate(10);
        burstBackground();
        toast('match', 'Lover’s Gold unlocked', 'Every like is now in plain sight. Go be irresistible.');
      }

      function generateIdea() {
        const pool = DATE_IDEAS.filter((d) => d.title !== dateIdea.value.title);
        dateIdea.value = pick(pool);
        vibrate(4);
      }

      /* ---------- Feed, comments, stories ---------- */

      function postAuthor(post) {
        if (!post) return state.me;
        return userById(post.authorId) || state.me;
      }

      const feedPosts = computed(() => {
        const muted = state.mutedAuthors || [];
        return (state.posts || [])
          .filter((p) => muted.indexOf(p.authorId) === -1)
          .filter((p) => !activeTag.value || (p.tags || []).indexOf(activeTag.value) !== -1)
          .slice()
          .sort((a, b) => b.ts - a.ts);
      });

      const myPosts = computed(() => (state.posts || []).filter((p) => p.authorId === 'me').sort((a, b) => b.ts - a.ts));

      function isPostLiked(post) {
        return !!(post && (post.likes || []).indexOf('me') !== -1);
      }

      function toggleLike(post) {
        if (!post) return;
        post.likes = Array.isArray(post.likes) ? post.likes : [];
        const i = post.likes.indexOf('me');
        if (i === -1) {
          post.likes.push('me');
          playSound('like');
          vibrate(6);
        } else {
          post.likes.splice(i, 1);
          vibrate(3);
        }
      }

      function isPostSaved(post) {
        return !!(post && (post.savedBy || []).indexOf('me') !== -1);
      }

      function toggleSave(post) {
        if (!post) return;
        post.savedBy = Array.isArray(post.savedBy) ? post.savedBy : [];
        const i = post.savedBy.indexOf('me');
        if (i === -1) {
          post.savedBy.push('me');
          toast('system', 'Saved', 'Find it again in your corner of the app.');
          vibrate(5);
        } else {
          post.savedBy.splice(i, 1);
          toast('system', 'Removed from saved', 'The moment is still out there.');
        }
      }

      async function sharePost(post) {
        if (!post) return;
        const text = (postAuthor(post).name || 'Someone') + ' on Lover’s.app: ' + (post.caption || '');
        try {
          if (navigator.share) {
            await navigator.share({ title: 'A moment on Lover’s.app', text, url: location.href });
            return;
          }
        } catch (e) {
          if (e && e.name === 'AbortError') return;
        }
        const ok = await copyText(location.href);
        toast(ok ? 'sync' : 'system', ok ? 'Link copied' : 'Could not share', ok ? 'Spread the spark.' : 'Your browser blocked the share sheet.');
      }

      function onMediaTap(e, post) {
        if (!post) return;
        const now = Date.now();
        const entry = mediaTaps[post.id] || { last: 0 };
        if (now - entry.last < 330) {
          entry.last = 0;
          if (!isPostLiked(post)) toggleLike(post);
          const el = e.currentTarget;
          const rect = el && el.getBoundingClientRect ? el.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
          const x = (e.clientX || rect.left + rect.width / 2) - rect.left;
          const y = (e.clientY || rect.top + rect.height / 2) - rect.top;
          const b = { id: uid('b'), postId: post.id, x, y };
          bursts.value.push(b);
          setTimeout(() => {
            bursts.value = bursts.value.filter((x2) => x2.id !== b.id);
          }, 950);
        } else {
          entry.last = now;
        }
        mediaTaps[post.id] = entry;
      }

      function burstsFor(postId) {
        return bursts.value.filter((b) => b.postId === postId);
      }

      function commentAuthorName(c) {
        if (!c) return 'Someone';
        if (c.authorId === 'me') return 'You';
        const u = userById(c.authorId);
        return u ? u.name : 'Someone';
      }

      function addComment(post) {
        if (!post) return;
        const text = (commentDrafts[post.id] || '').trim();
        if (!text) return;
        post.comments = Array.isArray(post.comments) ? post.comments : [];
        post.comments.push({ id: uid('c'), authorId: 'me', text, ts: Date.now() });
        commentDrafts[post.id] = '';
        vibrate(5);
      }

      const detailPost = computed(() => {
        if (!detailPostId.value) return null;
        return (state.posts || []).find((p) => p.id === detailPostId.value) || null;
      });

      function openPostDetail(post) {
        if (!post) return;
        detailPostId.value = post.id;
        vibrate(4);
      }

      function setTagFilter(tag) {
        activeTag.value = tag;
        tab.value = 'feed';
        menuPost.value = null;
        detailPostId.value = null;
        nextTick(() => {
          const el = document.querySelector('.app-main');
          if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
        });
        vibrate(4);
      }

      function reportPost(post) {
        menuPost.value = null;
        toast('system', 'Report received', 'Thanks — our (imaginary) safety team will take a look.');
      }

      function unfollowPost(post) {
        menuPost.value = null;
        if (!post || post.authorId === 'me') return;
        const author = postAuthor(post);
        if ((state.mutedAuthors || []).indexOf(post.authorId) === -1) state.mutedAuthors.push(post.authorId);
        toast('system', 'Unfollowed ' + author.name, 'Their moments are hidden from your feed.');
      }

      function storyCardFor(userId) {
        const now = Date.now();
        const groups = (state.stories || [])
          .filter((g) => g.userId === userId && now - g.createdAt < DAY && Array.isArray(g.slides) && g.slides.length)
          .sort((a, b) => a.createdAt - b.createdAt);
        if (!groups.length) return null;
        const slides = [];
        groups.forEach((g) => g.slides.forEach((s) => slides.push(s)));
        return {
          userId,
          user: userById(userId),
          slides,
          createdAt: groups[groups.length - 1].createdAt
        };
      }

      const myStory = computed(() => storyCardFor('me'));

      const storyCards = computed(() => {
        const ids = unique((state.stories || [])
          .filter((g) => g.userId !== 'me' && Date.now() - g.createdAt < DAY && g.slides && g.slides.length)
          .map((g) => g.userId));
        return ids
          .map((id) => storyCardFor(id))
          .filter((c) => c && c.user)
          .sort((a, b) => b.createdAt - a.createdAt);
      });

      function hasUnseenStory(userId) {
        const now = Date.now();
        return (state.stories || []).some((g) => g.userId === userId && now - g.createdAt < DAY && (g.viewedBy || []).indexOf('me') === -1);
      }

      const storyViewer = ref(null);
      const storyProgress = ref(0);
      let storyTimer = null;

      const activeStoryGroup = computed(() => {
        if (!storyViewer.value) return null;
        return storyCardFor(storyViewer.value.userId);
      });
      const activeStoryUser = computed(() => activeStoryGroup.value ? activeStoryGroup.value.user : null);
      const activeStorySlide = computed(() => {
        const g = activeStoryGroup.value;
        if (!g) return { emoji: '✨', bg: gradientFromPalette(0, 0), caption: '' };
        return g.slides[storyViewer.value.index] || g.slides[0];
      });

      function storyBarWidth(i) {
        if (!storyViewer.value) return 0;
        if (i < storyViewer.value.index) return 100;
        if (i === storyViewer.value.index) return storyProgress.value;
        return 0;
      }

      function markStoryViewed(userId) {
        const now = Date.now();
        (state.stories || []).forEach((g) => {
          if (g.userId !== userId || now - g.createdAt >= DAY) return;
          g.viewedBy = unique((g.viewedBy || []).concat(['me']));
        });
      }

      function startStoryTimer() {
        clearInterval(storyTimer);
        storyProgress.value = 0;
        storyTimer = setInterval(() => {
          if (!storyViewer.value) return;
          storyProgress.value = Math.min(100, storyProgress.value + 2);
          if (storyProgress.value >= 100) storyNext();
        }, 100);
      }

      function openStory(userId, index) {
        const card = storyCardFor(userId);
        if (!card) {
          if (userId === 'me') openComposer('story');
          return;
        }
        storyViewer.value = { userId, index: clamp(Number(index) || 0, 0, card.slides.length - 1) };
        markStoryViewed(userId);
        startStoryTimer();
        vibrate(4);
      }

      function storyNext() {
        const group = activeStoryGroup.value;
        if (!group || !storyViewer.value) {
          closeStory();
          return;
        }
        if (storyViewer.value.index < group.slides.length - 1) {
          storyViewer.value = { userId: storyViewer.value.userId, index: storyViewer.value.index + 1 };
          startStoryTimer();
          return;
        }
        const cards = storyCards.value;
        const idx = cards.findIndex((c) => c.userId === storyViewer.value.userId);
        if (idx !== -1 && idx < cards.length - 1) {
          const next = cards[idx + 1];
          storyViewer.value = { userId: next.userId, index: 0 };
          markStoryViewed(next.userId);
          startStoryTimer();
        } else {
          closeStory();
        }
      }

      function storyPrev() {
        if (!storyViewer.value) return;
        if (storyViewer.value.index > 0) {
          storyViewer.value = { userId: storyViewer.value.userId, index: storyViewer.value.index - 1 };
          startStoryTimer();
          return;
        }
        const cards = storyCards.value;
        const idx = cards.findIndex((c) => c.userId === storyViewer.value.userId);
        if (idx > 0) {
          const prev = cards[idx - 1];
          storyViewer.value = { userId: prev.userId, index: Math.max(0, prev.slides.length - 1) };
          markStoryViewed(prev.userId);
          startStoryTimer();
        } else {
          closeStory();
        }
      }

      function closeStory() {
        clearInterval(storyTimer);
        storyTimer = null;
        storyViewer.value = null;
        storyProgress.value = 0;
      }

      function reactStory(emoji) {
        const user = activeStoryUser.value;
        if (!user) return;
        vibrate(6);
        if (isMatched(user)) {
          const c = ensureChat(user.id);
          const now = Date.now();
          c.messages.push({ id: uid('m'), from: 'me', text: emoji + ' your story', ts: now, readAt: null, reaction: null });
          c.messages = c.messages.slice(-300);
          c.unread = 0;
          c.lastReadAt = now;
        }
        toast('like', 'Reaction sent', emoji + ' flew to ' + user.name + '.');
      }

      function viewStoryProfile() {
        const user = activeStoryUser.value;
        closeStory();
        if (user && user.id !== 'me') openUserSheet(user);
      }

      /* ---------- Composer ---------- */

      const composerBg = computed(() => gradientFromPalette(composerForm.palette, 0));

      function openComposer(mode) {
        composerMode.value = mode === 'story' ? 'story' : 'post';
        composerForm.emoji = state.me.emoji || '✨';
        composerForm.palette = typeof state.me.palette === 'number' ? state.me.palette : 0;
        composerForm.photo = null;
        composerForm.caption = '';
        composerForm.location = state.me.city || '';
        composerForm.tags = [];
        composerOpen.value = true;
        vibrate(4);
      }

      function setComposerMode(mode) {
        composerMode.value = mode === 'story' ? 'story' : 'post';
      }

      function toggleComposerTag(tag) {
        const tags = composerForm.tags;
        if (tags.indexOf(tag) !== -1) composerForm.tags = tags.filter((t) => t !== tag);
        else if (tags.length < 3) composerForm.tags = tags.concat([tag]);
        else toast('system', 'Three tags is plenty', 'Keep it focused.');
      }

      function onComposerPhoto(e) {
        const file = e.target && e.target.files && e.target.files[0];
        if (e.target) e.target.value = '';
        if (!file) return;
        compressImage(file, 1100, 0.74)
          .then((data) => { composerForm.photo = data; })
          .catch((err) => toast('system', 'Photo failed', err.message || 'Try a smaller JPG or PNG.'));
      }

      function publishPost() {
        if (composerBusy.value) return;
        const caption = (composerForm.caption || '').trim();
        if (!caption && !composerForm.photo) {
          toast('system', 'Add a little something', 'A caption or a photo makes a moment.');
          return;
        }
        composerBusy.value = true;
        setTimeout(() => {
          const bg = gradientFromPalette(composerForm.palette, 0);
          if (composerMode.value === 'story') {
            const slide = {
              id: uid('s'), emoji: composerForm.emoji, bg,
              image: composerForm.photo || null,
              caption: caption || 'Just vibes ✨'
            };
            let group = (state.stories || []).find((g) => g.userId === 'me' && Date.now() - g.createdAt < DAY);
            if (group) {
              group.slides.push(slide);
              group.createdAt = Date.now();
              group.viewedBy = unique((group.viewedBy || []).concat(['me']));
            } else {
              state.stories.unshift({ id: uid('sg'), userId: 'me', slides: [slide], createdAt: Date.now(), viewedBy: ['me'] });
            }
            toast('like', 'Story shared', 'It stays up for 24 hours — make it count.');
          } else {
            const post = {
              id: uid('p'), authorId: 'me', ts: Date.now(),
              location: (composerForm.location || '').trim() || state.me.city || '',
              caption: caption || 'Just vibes ✨',
              media: composerForm.photo
                ? { type: 'image', image: composerForm.photo }
                : { type: 'art', emoji: composerForm.emoji, bg },
              tags: composerForm.tags.slice(),
              likes: [], comments: [], savedBy: []
            };
            state.posts.unshift(post);
            activeTag.value = null;
            tab.value = 'feed';
            nextTick(() => {
              const el = document.querySelector('.app-main');
              if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
            });
            toast('like', 'Moment shared', 'Your spark is out in the world.');
          }
          composerBusy.value = false;
          composerOpen.value = false;
          vibrate(10);
          burstBackground();
        }, 380);
      }

      /* ---------- Filters & search ---------- */

      const activeFilterCount = computed(() => {
        const f = state.filters;
        let n = 0;
        if (f.ageMin > 20) n += 1;
        if (f.ageMax < 38) n += 1;
        if (f.distance < 120) n += 1;
        if (f.onlineOnly) n += 1;
        n += (f.interests || []).length;
        return n;
      });

      function openFilters() {
        filtersOpen.value = true;
        vibrate(4);
      }

      function toggleFilterInterest(tag) {
        const list = state.filters.interests || [];
        if (list.indexOf(tag) !== -1) state.filters.interests = list.filter((t) => t !== tag);
        else if (list.length < 6) state.filters.interests = list.concat([tag]);
        else toast('system', 'Six is plenty', 'Too many interests narrows the pool too much.');
      }

      function applyFilters() {
        filtersOpen.value = false;
        photoIndex.value = 0;
        const n = discoverPool.value.length;
        if (n) toast('system', 'Filters tuned', n + ' people fit right now.');
        else toast('system', 'No one fits yet', 'Try widening your age, distance or interests.');
        vibrate(6);
      }

      function resetFilters() {
        state.filters.ageMin = 20;
        state.filters.ageMax = 38;
        state.filters.distance = 120;
        state.filters.onlineOnly = false;
        state.filters.interests = [];
        toast('system', 'Filters reset', 'Back to the whole neighborhood.');
      }

      watch(() => state.filters.ageMin, (v) => {
        if (v > state.filters.ageMax) state.filters.ageMax = v;
      });
      watch(() => state.filters.ageMax, (v) => {
        if (v < state.filters.ageMin) state.filters.ageMin = v;
      });

      function openSearch() {
        searchOpen.value = true;
        searchQuery.value = '';
        nextTick(() => {
          if (searchInput.value) searchInput.value.focus();
        });
      }

      function closeSearch() {
        searchOpen.value = false;
        searchQuery.value = '';
      }

      function includesQuery(value) {
        return String(value || '').toLowerCase().indexOf(searchQuery.value.toLowerCase()) !== -1;
      }

      const searchUsers = computed(() => {
        const q = searchQuery.value.trim();
        if (!q) return [];
        return state.users.filter((u) => {
          return includesQuery(u.name) || includesQuery(u.city) || includesQuery(u.role) ||
            (u.interests || []).some((i) => includesQuery(i));
        }).slice(0, 20);
      });

      const searchPosts = computed(() => {
        const q = searchQuery.value.trim();
        if (!q) return [];
        return (state.posts || []).filter((p) => {
          const author = postAuthor(p);
          return includesQuery(p.caption) || includesQuery(p.location) ||
            (p.tags || []).some((t) => includesQuery(t)) || includesQuery(author.name);
        }).slice(0, 24);
      });

      /* ---------- Profile & settings ---------- */

      const profileCompletion = computed(() => {
        const m = state.me;
        let score = 0;
        if (m.name) score += 12;
        if (Number(m.age) >= 18) score += 8;
        if (m.city) score += 8;
        if (m.role) score += 5;
        if (m.bio) score += 12;
        score += Math.min(4, (m.interests || []).length) * 5;
        if (m.photo) score += 20;
        if (m.prompt && m.prompt.a) score += 8;
        if (m.emoji) score += 7;
        return Math.min(100, score);
      });

      const profileCoverBg = computed(() => {
        return 'radial-gradient(120% 100% at 18% 8%, rgba(255,255,255,.35), rgba(255,255,255,0) 55%), ' +
          gradientFromPalette(state.me.palette || 0, 0);
      });

      function openEdit() {
        editOpen.value = true;
        editForm.name = state.me.name || '';
        editForm.age = state.me.age || '';
        editForm.city = state.me.city || '';
        editForm.role = state.me.role || '';
        editForm.bio = state.me.bio || '';
        editForm.emoji = state.me.emoji || '🌸';
        editForm.palette = typeof state.me.palette === 'number' ? state.me.palette : 0;
        editForm.photo = state.me.photo || null;
        editForm.interests = (state.me.interests || []).slice();
        editForm.promptQ = (state.me.prompt && state.me.prompt.q) || PROMPT_QUESTIONS[0];
        editForm.promptA = (state.me.prompt && state.me.prompt.a) || '';
      }

      function toggleEditInterest(tag) {
        const list = editForm.interests;
        if (list.indexOf(tag) !== -1) editForm.interests = list.filter((t) => t !== tag);
        else if (list.length < 8) editForm.interests = list.concat([tag]);
        else toast('system', 'Eight is plenty', 'Pick the ones that really sound like you.');
      }

      function onEditPhoto(e) {
        const file = e.target && e.target.files && e.target.files[0];
        if (e.target) e.target.value = '';
        if (!file) return;
        compressImage(file, 640, 0.78)
          .then((data) => { editForm.photo = data; })
          .catch((err) => toast('system', 'Photo failed', err.message || 'Try a smaller image.'));
      }

      function saveProfile() {
        if ((editForm.name || '').trim().length < 2) {
          toast('system', 'Name needed', 'At least two characters, please.');
          return;
        }
        if (!Number(editForm.age) || Number(editForm.age) < 18) {
          toast('system', 'Age needed', 'Lover’s.app is 18+.');
          return;
        }
        state.me.name = editForm.name.trim();
        state.me.age = Number(editForm.age);
        state.me.city = (editForm.city || '').trim();
        state.me.role = (editForm.role || '').trim();
        state.me.bio = (editForm.bio || '').trim();
        state.me.emoji = editForm.emoji;
        state.me.palette = editForm.palette;
        state.me.photo = editForm.photo;
        state.me.interests = editForm.interests.slice();
        state.me.prompt = { q: editForm.promptQ, a: (editForm.promptA || '').trim() };
        state.me.updatedAt = Date.now();
        editOpen.value = false;
        vibrate(8);
        burstBackground();
        toast('match', 'Profile updated', 'Looking good, ' + firstName.value + '.');
      }

      function openSettings() {
        settingsOpen.value = true;
        vibrate(4);
        loadNotifySettings();
      }

      /* ---------- Notifications UI ---------- */

      function openNotifications() {
        notificationsOpen.value = true;
        vibrate(4);
      }

      const unreadNotifications = computed(() => (state.notifications || []).filter((n) => !n.read).length);

      function notifIcon(type) {
        return ({
          like: 'lucide:heart',
          message: 'lucide:message-circle',
          match: 'lucide:sparkles',
          system: 'lucide:bell'
        }[type] || 'lucide:bell');
      }

      function notifTint(type) {
        return ({
          like: 'bg-rose-500',
          message: 'bg-indigo-500',
          match: 'bg-amber-500',
          system: 'bg-slate-500'
        }[type] || 'bg-slate-500');
      }

      function toastIcon(type) {
        return ({
          like: 'lucide:heart',
          message: 'lucide:message-circle',
          match: 'lucide:sparkles',
          sync: 'lucide:wifi',
          system: 'lucide:bell'
        }[type] || 'lucide:bell');
      }

      function markAllNotificationsRead() {
        state.notifications.forEach((n) => { n.read = true; });
        vibrate(4);
      }

      function clearNotifications() {
        state.notifications = [];
        notificationsOpen.value = false;
        toast('system', 'Notifications cleared', 'A clean slate.');
      }

      function clickNotification(n) {
        if (!n) return;
        n.read = true;
        notificationsOpen.value = false;
        if (n.userId && (n.type === 'message' || n.type === 'match')) {
          setTab('messages');
          openChat(n.userId);
        } else if (n.type === 'like' && n.userId) {
          const u = userById(n.userId);
          setTab('matches');
          if (u) openUserSheet(u);
        } else {
          setTab('feed');
        }
        vibrate(4);
      }

      /* ---------- Private messages ---------- */

      const chatUserId = ref(null);
      const chatDraft = ref('');
      const emojiOpen = ref(false);
      const chatScroll = ref(null);
      const chatImageInput = ref(null);
      const replyTimers = new Map();

      const chatUser = computed(() => userById(chatUserId.value));
      const activeChat = computed(() => (chatUserId.value ? state.chats[chatUserId.value] : null));
      const activeMessages = computed(() => {
        const c = activeChat.value;
        return c && Array.isArray(c.messages) ? c.messages : [];
      });

      function ensureChat(userId) {
        if (!state.chats || typeof state.chats !== 'object') state.chats = {};
        if (!state.chats[userId]) {
          state.chats[userId] = { messages: [], lastReadAt: 0, unread: 0 };
        }
        const c = state.chats[userId];
        if (!Array.isArray(c.messages)) c.messages = [];
        if (typeof c.unread !== 'number') c.unread = 0;
        if (typeof c.lastReadAt !== 'number') c.lastReadAt = 0;
        return c;
      }

      function markChatRead(userId) {
        if (!userId) return;
        const c = ensureChat(userId);
        c.unread = 0;
        c.lastReadAt = Date.now();
        const m = state.matches.find((x) => x.userId === userId);
        if (m) m.lastReadAt = c.lastReadAt;
      }

      function scrollChat() {
        const el = chatScroll.value;
        if (el) el.scrollTop = el.scrollHeight;
      }

      function openChat(userId) {
        const u = userById(userId);
        if (!u || u.id === 'me') return;
        ensureChat(u.id);
        chatUserId.value = u.id;
        emojiOpen.value = false;
        chatDraft.value = '';
        setTab('messages');
        markChatRead(u.id);
        vibrate(4);
        nextTick(scrollChat);
        setTimeout(scrollChat, 180);
      }

      function closeChat() {
        chatUserId.value = null;
        emojiOpen.value = false;
        chatDraft.value = '';
      }

      function needsDay(m, i) {
        if (!m) return false;
        if (i === 0) return true;
        const prev = activeMessages.value[i - 1];
        return !prev || dayKey(prev.ts) !== dayKey(m.ts);
      }

      function insertChatEmoji(e) {
        chatDraft.value = (chatDraft.value || '') + e;
        vibrate(3);
      }

      function pickImage(target) {
        const input = typeof target === 'string' ? document.querySelector(target) : target;
        if (input && input.click) input.click();
      }

      async function onChatImage(e) {
        const file = e.target && e.target.files && e.target.files[0];
        if (e.target) e.target.value = '';
        if (!file || !chatUser.value) return;
        try {
          const data = await compressImage(file, 900, 0.7);
          const c = ensureChat(chatUser.value.id);
          const msg = { id: uid('m'), from: 'me', text: '', image: data, ts: Date.now(), readAt: null, reaction: null };
          c.messages.push(msg);
          c.messages = c.messages.slice(-300);
          markChatRead(chatUser.value.id);
          playSound('message');
          nextTick(scrollChat);
        } catch (err) {
          toast('system', 'Photo failed', 'That image could not be processed.');
        }
      }

      function reactMessage(m) {
        if (!m) return;
        m.reaction = m.reaction ? null : '❤️';
        vibrate(4);
        playSound('message');
      }

      function isPeerTyping(userId) {
        if (!userId) return false;
        return (typing[userId] || 0) > nowTick.value;
      }

      function sendMessage() {
        const user = chatUser.value;
        if (!user) return;
        const text = (chatDraft.value || '').trim();
        if (!text) return;
        const c = ensureChat(user.id);
        const msg = { id: uid('m'), from: 'me', text, ts: Date.now(), readAt: null, reaction: null };
        c.messages.push(msg);
        c.messages = c.messages.slice(-300);
        markChatRead(user.id);
        chatDraft.value = '';
        emojiOpen.value = false;
        playSound('message');
        vibrate(6);
        nextTick(scrollChat);
      }

      const chatStatus = computed(() => {
        const u = chatUser.value;
        if (!u) return '';
        if (isPeerTyping(u.id)) return 'typing…';
        if (u.online) return 'Active now';
        return 'Last seen ' + timeAgo(u.lastSeen || (Date.now() - 3 * HOUR));
      });

      const unreadMessages = computed(() => {
        const chats = state.chats || {};
        return Object.keys(chats).reduce((sum, k) => sum + (chats[k] && chats[k].unread ? chats[k].unread : 0), 0);
      });

      const inbox = computed(() => {
        const items = (state.matches || []).map((m) => {
          const u = userById(m.userId);
          if (!u) return null;
          const c = state.chats[m.userId] || { messages: [], unread: 0, lastReadAt: 0 };
          const msgs = Array.isArray(c.messages) ? c.messages : [];
          const last = msgs.length ? msgs[msgs.length - 1] : null;
          return { user: u, last, unread: c.unread || 0, ts: last ? last.ts : 0 };
        }).filter(Boolean);
        const q = (inboxQuery.value || '').trim().toLowerCase();
        return items
          .filter((it) => {
            if (!q) return true;
            if (it.user.name.toLowerCase().indexOf(q) !== -1) return true;
            return !!(it.last && String(it.last.text || '').toLowerCase().indexOf(q) !== -1);
          })
          .sort((a, b) => {
            if (b.ts !== a.ts) return b.ts - a.ts;
            return String(a.user.name).localeCompare(String(b.user.name));
          });
      });

      function startCall(kind) {
        toast('system', kind === 'video' ? 'Video calls coming soon' : 'Voice calls coming soon', 'Calls are not available in this version yet.');
      }

      function burstBackground() {
        try {
          if (window.Lovers3D && typeof window.Lovers3D.burst === 'function') window.Lovers3D.burst();
        } catch (e) { /* background is decorative */ }
      }

      /* ---------- Session, demo life & lifecycle ---------- */

      let nowTimer = null;
      let presenceTimer = null;
      let sessionTimer = null;
      let activityAt = 0;
      let mounted = false;

      function checkSession() {
        const s = state.session;
        if (!s) return;
        if (s.expiresAt && s.expiresAt <= Date.now()) {
          state.session = null;
          closeChat();
          toast('system', 'Session expired', 'Sign back in and your sparks will still be here.');
          return;
        }
        if (s.remember && s.expiresAt - Date.now() < 2 * DAY) {
          s.expiresAt = Date.now() + LONG_SESSION;
        }
      }

      function onAppActivity() {
        const now = Date.now();
        if (now - activityAt < 20000) return;
        activityAt = now;
        touchSession();
      }

      function closeEverything() {
        closeStory();
        closeChat();
        lightboxSrc.value = null;
        menuPost.value = null;
        detailPostId.value = null;
        userSheetId.value = null;
        notificationsOpen.value = false;
        settingsOpen.value = false;
        editOpen.value = false;
        filtersOpen.value = false;
        composerOpen.value = false;
        syncOpen.value = false;
        goldOpen.value = false;
        matchUserId.value = null;
        searchOpen.value = false;
      }

      function onKey(e) {
        if (!e || e.key !== 'Escape') return;
        if (dialog.value) { closeDialog(); return; }
        if (lightboxSrc.value) { lightboxSrc.value = null; return; }
        if (storyViewer.value) { closeStory(); return; }
        if (menuPost.value) { menuPost.value = null; return; }
        if (chatUserId.value) { closeChat(); return; }
        if (userSheetId.value) { userSheetId.value = null; return; }
        if (matchUserId.value) { closeMatch(); return; }
        if (detailPostId.value) { detailPostId.value = null; return; }
        if (composerOpen.value || editOpen.value || filtersOpen.value || searchOpen.value || syncOpen.value || settingsOpen.value || goldOpen.value) {
          closeEverything();
        }
      }

      function onVisibility() {
        if (document.hidden) {
          persistNow();
          return;
        }
        if (chatUserId.value) markChatRead(chatUserId.value);
        presenceTick();
      }

      function onOnline() {
        probeServer();
      }

      watch(chatUserId, () => { nextTick(scrollChat); });

      onMounted(() => {
        mounted = true;
        applyTheme();
        if (boot.fresh) persistNow();
        initBackground();
        presenceTick();
        try { if (bus) bus.postMessage({ kind: 'hello', from: deviceId }); } catch (e) { /* ignore */ }
        nowTimer = setInterval(() => { nowTick.value = Date.now(); }, 1000);
        presenceTimer = setInterval(presenceTick, 12000);
        sessionTimer = setInterval(checkSession, 20000);
        probeServer();
        consumeOauthRedirect();
        loadOauthStatus();
        refreshAuthStatus();
        loadNotifySettings();
        window.addEventListener('keydown', onKey);
        window.addEventListener('pointerdown', onAppActivity, { passive: true });
        window.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('online', onOnline);
        window.addEventListener('beforeunload', persistNow);
        window.addEventListener('pagehide', persistNow);
        if (isAuthed.value) {
          try {
            if (!sessionStorage.getItem('lovers.welcomed')) {
              sessionStorage.setItem('lovers.welcomed', '1');
              setTimeout(() => toast('system', 'Welcome back, ' + firstName.value, 'Your sparks are exactly where you left them.'), 800);
            }
          } catch (e) { /* private mode */ }
        }
      });

      onBeforeUnmount(() => {
        mounted = false;
        clearInterval(nowTimer);
        clearInterval(presenceTimer);
        clearInterval(sessionTimer);
        clearInterval(storyTimer);
        peerTimers.forEach((t) => { clearTimeout(t); clearInterval(t); });
        peerTimers.clear();
        replyTimers.forEach((t) => clearTimeout(t));
        replyTimers.clear();
        toastTimers.forEach((t) => clearTimeout(t));
        toastTimers.clear();
        disconnectLive();
        try { if (bus) bus.close(); } catch (e) { /* ignore */ }
        window.removeEventListener('keydown', onKey);
        window.removeEventListener('pointerdown', onAppActivity);
        window.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('online', onOnline);
        window.removeEventListener('beforeunload', persistNow);
        window.removeEventListener('pagehide', persistNow);
        persistNow();
      });

      return {
        state, me, isAuthed,
        firstName, greeting, headerSub, joinedLabel, sessionShort,
        tab, setTab,
        authStep, authBusy, authError, authForm,
        startOnboarding, nextAuth, prevAuth, toggleAuthInterest, finishOnboarding, startDemo, onAuthPhoto,
        authSheet, authSheetError, authSheetBusy, authSheetTitle, authSheetHint,
        loginForm, recoverForm, recoverChallenge, verifyForm, verifyChallenge,
        authBanner, authBannerAction, openAuthSheet, closeAuthSheet,
        submitVerify, submitLogin, startRecovery, submitRecovery, refreshAuthStatus,
        emailForm, emailChallenge, openEmailSheet, submitEmailStart, submitEmailVerify,
        linkForm, submitLink, linkProvider, unlinkAccount, oauthStatus, linkedAccounts, socialSignIn,
        socialForm, submitSocialDemo,
        notifySettings, notifyDraft, notifyBusy, notifySaving, notifyOptions,
        notifyMethodLabel, notifyDestination, loadNotifySettings, saveNotifySettings, sendTestNotification,
        pairOffer, adoptPair, skipPairOffer,
        live, syncOpen, openSync, syncModeLabel, syncModeHint, syncDotClass, syncStatusClass,
        connectedDevices, connectedCount, deviceId, deviceName, roomLabel, roomDraft, serverDraft,
        saveRoom, copyRoom, copyPairLink, newRoom, connectServer, reconnectLive, qrReady, qrBox,
        backupOpen, restoreOpen, backupCode, restoreCode, openBackup, openRestore, copyBackup, restoreBackup,
        browserNotifyState, requestBrowserNotify,
        drag, flying, photoIndex, bursts,
        currentUser, nextUser, currentSlides, currentSlide, cardStyle, likeOpacity, nopeOpacity, canUndo,
        onCardPointerDown, onCardPointerMove, onCardPointerUp, onCardPointerCancel,
        likeCurrent, passCurrent, superLikeCurrent, undoSwipe, resetDeck,
        discoverPool, matchScore, openUserSheet, userSheetUser, userSheetId,
        likeUser, passUser, messageUser, isMatched, sharedInterests,
        likesList, newLikesCount, likeIsLocked, openLikeTile, likeBack,
        matchesList, activeNow, matchTimeAgo,
        matchUser, matchConfetti, closeMatch, sayHi,
        feedPosts, activeTag, postAuthor, burstsFor, onMediaTap, isPostLiked, toggleLike,
        isPostSaved, toggleSave, sharePost, commentDrafts, addComment, commentAuthorName,
        setTagFilter, openPostDetail, detailPost, detailPostId, menuPost, reportPost, unfollowPost,
        storyCards, myStory, hasUnseenStory, avatarBg, slideBg, openStory,
        storyViewer, activeStoryGroup, activeStoryUser, activeStorySlide, storyBarWidth,
        storyNext, storyPrev, closeStory, reactStory, viewStoryProfile,
        composerOpen, composerMode, composerForm, composerBg, composerBusy,
        openComposer, setComposerMode, toggleComposerTag, onComposerPhoto, publishPost,
        filtersOpen, activeFilterCount, openFilters, toggleFilterInterest, applyFilters, resetFilters,
        searchOpen, searchQuery, searchInput, openSearch, closeSearch, searchUsers, searchPosts,
        profileCompletion, profileCoverBg, editOpen, editForm, openEdit,
        toggleEditInterest, onEditPhoto, saveProfile, myPosts, openSettings, settingsOpen,
        askSignOut, askErase, showSessionInfo, toggleDark,
        dateIdea, generateIdea,
        goldOpen, unlockGold,
        chatUser, chatDraft, emojiOpen, chatScroll, chatImageInput, activeMessages,
        chatStatus, unreadMessages, inbox, inboxQuery, isPeerTyping,
        openChat, closeChat, sendMessage, insertChatEmoji, pickImage, onChatImage,
        reactMessage, needsDay, startCall,
        notificationsOpen, openNotifications, unreadNotifications, notifIcon, notifTint,
        clickNotification, markAllNotificationsRead, clearNotifications,
        toasts, toastIcon, runToastAction, dialog, closeDialog, runDialog,
        lightboxSrc, userById, timeAgo, clockTime, dayLabel, fmtCount,
        interestEmoji, paletteGradient, paletteCss,
        INTERESTS, AVATAR_EMOJIS, PALETTES, COMPOSER_EMOJIS, CHAT_EMOJIS, TAG_SUGGESTIONS, PROMPT_QUESTIONS
      };
    }
  });

  app.config.compilerOptions.isCustomElement = (tag) => typeof tag === 'string' && tag.indexOf('iconify-') === 0;
  app.config.errorHandler = (err) => {
    if (window.console) console.error('[lovers]', err);
  };

  /* ---------- Three.js particle heart background ---------- */

  function initBackground() {
    const canvas = document.getElementById('bg-canvas');
    if (!canvas) return;
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    import('https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js').then((THREE) => {
      let renderer;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
      } catch (e) {
        return;
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 120);
      camera.position.set(0, 0, 16);

      const PALETTE_LIGHT = [0x2dd4bf, 0x22d3ee, 0x818cf8, 0xa7f3d0];
      const PALETTE_DARK = [0x0d9488, 0x0891b2, 0x6366f1, 0x22d3ee];
      let palette = document.documentElement.classList.contains('dark') ? PALETTE_DARK : PALETTE_LIGHT;

      function heartTexture() {
        const c = document.createElement('canvas');
        c.width = c.height = 96;
        const ctx = c.getContext('2d');
        ctx.translate(48, 50);
        ctx.scale(2.5, 2.5);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(0, 13);
        ctx.bezierCurveTo(-17, 0, -13, -15, 0, -7);
        ctx.bezierCurveTo(13, -15, 17, 0, 0, 13);
        ctx.closePath();
        ctx.fill();
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      }

      const tex = heartTexture();
      const count = window.innerWidth < 640 ? 90 : 170;
      const sprites = [];
      const group = new THREE.Group();
      for (let i = 0; i < count; i += 1) {
        const mat = new THREE.SpriteMaterial({
          map: tex,
          color: palette[i % palette.length],
          transparent: true,
          opacity: 0.16 + Math.random() * 0.34,
          depthWrite: false
        });
        const s = new THREE.Sprite(mat);
        s.position.set((Math.random() - 0.5) * 54, (Math.random() - 0.5) * 38, -26 + Math.random() * 22);
        const sc = 0.5 + Math.random() * 1.5;
        s.scale.set(sc, sc, 1);
        s.userData = {
          speed: 0.16 + Math.random() * 0.5,
          drift: (Math.random() - 0.5) * 0.14,
          sway: Math.random() * Math.PI * 2,
          baseScale: sc
        };
        sprites.push(s);
        group.add(s);
      }
      scene.add(group);

      function heartShape(scale) {
        const shape = new THREE.Shape();
        shape.moveTo(0, 1.6 * scale);
        shape.bezierCurveTo(-2.2 * scale, 0, -1.7 * scale, -2.6 * scale, 0, -1.4 * scale);
        shape.bezierCurveTo(1.7 * scale, -2.6 * scale, 2.2 * scale, 0, 0, 1.6 * scale);
        return shape;
      }

      const wireMat = new THREE.MeshBasicMaterial({ color: palette[0], wireframe: true, transparent: true, opacity: 0.16 });
      const wireHeart = new THREE.Mesh(new THREE.ShapeGeometry(heartShape(2.4), 14), wireMat);
      wireHeart.position.set(8.5, 3.2, -8);
      wireHeart.rotation.z = Math.PI;
      scene.add(wireHeart);

      const wireMat2 = new THREE.MeshBasicMaterial({ color: palette[2], wireframe: true, transparent: true, opacity: 0.1 });
      const wireHeart2 = new THREE.Mesh(new THREE.ShapeGeometry(heartShape(1.8), 10), wireMat2);
      wireHeart2.position.set(-10, -5, -12);
      wireHeart2.rotation.z = Math.PI;
      scene.add(wireHeart2);

      const burst = [];
      function spawnBurst() {
        if (reduceMotion) return;
        const origin = new THREE.Vector3((Math.random() - 0.5) * 4, 1 + Math.random() * 2, 4);
        for (let i = 0; i < 22; i += 1) {
          const mat = new THREE.SpriteMaterial({
            map: tex,
            color: palette[i % palette.length],
            transparent: true,
            opacity: 0.9,
            depthWrite: false
          });
          const s = new THREE.Sprite(mat);
          s.position.copy(origin);
          const sc = 0.35 + Math.random() * 0.7;
          s.scale.set(sc, sc, 1);
          const vel = new THREE.Vector3((Math.random() - 0.5) * 9, 2 + Math.random() * 7, 3 + Math.random() * 4);
          scene.add(s);
          burst.push({ sprite: s, vel, life: 1, ttl: 1.2 + Math.random() * 0.9, base: sc });
        }
      }

      function setTheme(dark) {
        palette = dark ? PALETTE_DARK : PALETTE_LIGHT;
        sprites.forEach((s, i) => { s.material.color.setHex(palette[i % palette.length]); });
        wireMat.color.setHex(palette[0]);
        wireMat2.color.setHex(palette[2]);
        wireMat.opacity = dark ? 0.24 : 0.15;
        wireMat2.opacity = dark ? 0.16 : 0.1;
      }
      window.Lovers3D = { burst: spawnBurst, setTheme };

      let pointerX = 0;
      let pointerY = 0;
      window.addEventListener('pointermove', (e) => {
        pointerX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        pointerY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      }, { passive: true });

      function resize() {
        const w = window.innerWidth;
        const h = window.innerHeight;
        renderer.setSize(w, h, false);
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
      }
      window.addEventListener('resize', resize);
      resize();

      const clock = new THREE.Clock();
      function frame() {
        requestAnimationFrame(frame);
        if (document.hidden) return;
        const dt = Math.min(clock.getDelta(), 0.05);
        const t = clock.elapsedTime;
        camera.rotation.y += ((pointerX * 0.05) - camera.rotation.y) * 0.03;
        camera.rotation.x += ((pointerY * 0.03) - camera.rotation.x) * 0.03;
        if (!reduceMotion) {
          sprites.forEach((s) => {
            s.position.y += s.userData.speed * dt;
            s.position.x += Math.sin(t * 0.4 + s.userData.sway) * s.userData.drift * dt;
            if (s.position.y > 20) {
              s.position.y = -20;
              s.position.x = (Math.random() - 0.5) * 54;
            }
            s.material.rotation = Math.sin(t * 0.3 + s.userData.sway) * 0.25;
          });
          wireHeart.rotation.y = Math.sin(t * 0.25) * 0.35;
          wireHeart.rotation.z = Math.PI + Math.sin(t * 0.18) * 0.08;
          wireHeart2.rotation.y = Math.cos(t * 0.22) * 0.3;
          group.rotation.y = Math.sin(t * 0.05) * 0.05;
          for (let i = burst.length - 1; i >= 0; i -= 1) {
            const b = burst[i];
            b.life -= dt / b.ttl;
            if (b.life <= 0) {
              scene.remove(b.sprite);
              b.sprite.material.dispose();
              burst.splice(i, 1);
              continue;
            }
            b.vel.y -= 3.2 * dt;
            b.sprite.position.addScaledVector(b.vel, dt);
            b.sprite.material.opacity = Math.max(0, b.life);
            const grow = b.base * (1 + (1 - b.life) * 0.7);
            b.sprite.scale.set(grow, grow, 1);
          }
        }
        renderer.render(scene, camera);
      }
      frame();

      if (window.Lovers3D) {
        window.Lovers3D.setTheme = setTheme;
        setTheme(document.documentElement.classList.contains('dark'));
      }
    }).catch(() => { /* no WebGL or offline: gradients still look great */ });
  }

  app.mount('#app');

  const bootEl = document.getElementById('boot');
  if (bootEl) {
    bootEl.style.opacity = '0';
    setTimeout(() => bootEl.remove(), 380);
  }
})();
