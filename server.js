#!/usr/bin/env node
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const DATA_FILE = process.env.SNAPSHOT_FILE
  ? path.resolve(process.env.SNAPSHOT_FILE)
  : path.join(ROOT, '.lovers-snapshots.json');
const MAX_BODY = 12 * 1024 * 1024;
const MAX_ROOMS = 120;
const SNAPSHOT_TTL = 1000 * 60 * 60 * 24 * 14;
const AUTH_FILE = process.env.AUTH_FILE
  ? path.resolve(process.env.AUTH_FILE)
  : path.join(path.dirname(DATA_FILE), '.lovers-auth.json');
const AUTH_SESSION_TTL = 1000 * 60 * 60 * 24 * 30;
const AUTH_CHALLENGE_TTL = 1000 * 60 * 10;
const AUTH_DEV_CODES = process.env.AUTH_DEV_CODES !== '0';
const AUTH_RATE_LIMIT = Number(process.env.AUTH_RATE_LIMIT || 40);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8'
};

const rooms = new Map();
const clients = new Map();
let saveTimer = null;

function sanitizeRoom(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
}

function sanitizeDevice(value) {
  return String(value || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

function sanitizeName(value) {
  return String(value || '').trim().slice(0, 60) || 'A device';
}

/* ---------- accounts, 2FA and sessions ---------- */

const accounts = new Map();
const authSessions = new Map();
const authChallenges = new Map();
const authRate = new Map();
let authSaveTimer = null;

function normalizePhone(value) {
  const digits = String(value || '').replace(/[^\d]/g, '');
  if (digits.length < 9 || digits.length > 15) return '';
  return digits;
}

function sanitizeAccountId(value) {
  return String(value || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

// Accept "+250 788…", "250788…" or local "0788…" for the same person.
function findAccountByPhone(digits) {
  if (!digits) return null;
  const exact = accounts.get(digits);
  if (exact) return exact;
  if (digits.length < 9) return null;
  const suffix = digits.slice(-9);
  let found = null;
  for (const acc of accounts.values()) {
    if (String(acc.phone).slice(-9) === suffix) {
      if (found) return null;
      found = acc;
    }
  }
  return found;
}

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 64).toString('hex');
}

function hashSecret(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function safeEqualHex(a, b) {
  const left = Buffer.from(String(a || ''), 'hex');
  const right = Buffer.from(String(b || ''), 'hex');
  return left.length > 0 && left.length === right.length && crypto.timingSafeEqual(left, right);
}

function validPassword(password) {
  return typeof password === 'string' && password.length >= 8 && password.length <= 200;
}

function rateLimited(ip) {
  const now = Date.now();
  const entry = authRate.get(ip);
  if (!entry || now > entry.resetAt) {
    authRate.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 });
    return false;
  }
  entry.count += 1;
  return entry.count > AUTH_RATE_LIMIT;
}

function issueChallenge(phone, purpose, name) {
  const now = Date.now();
  authChallenges.forEach((c, key) => { if (c.expiresAt <= now) authChallenges.delete(key); });
  const id = crypto.randomBytes(12).toString('hex');
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const challenge = {
    phone,
    purpose,
    name: name || '',
    codeHash: hashSecret(code),
    expiresAt: now + AUTH_CHALLENGE_TTL,
    attempts: 0
  };
  authChallenges.set(id, challenge);
  console.log('[auth] ' + purpose + ' code for +' + phone + ': ' + code);
  return { id, code, expiresAt: challenge.expiresAt };
}

function challengePayload(challenge) {
  const out = { challengeId: challenge.id, expiresAt: challenge.expiresAt, demo: AUTH_DEV_CODES };
  if (AUTH_DEV_CODES) out.devCode = challenge.code;
  return out;
}

function createAccount(phone, password, name, accountId) {
  const salt = crypto.randomBytes(16).toString('hex');
  const account = {
    phone,
    accountId: sanitizeAccountId(accountId) || ('acc-' + crypto.randomBytes(8).toString('hex')),
    name: sanitizeName(name),
    salt,
    hash: hashPassword(password, salt),
    createdAt: Date.now()
  };
  accounts.set(phone, account);
  saveAuthSoon();
  return account;
}

function createSession(account) {
  const token = crypto.randomBytes(32).toString('hex');
  const record = {
    tokenHash: hashSecret(token),
    phone: account.phone,
    accountId: account.accountId,
    name: account.name,
    createdAt: Date.now(),
    expiresAt: Date.now() + AUTH_SESSION_TTL
  };
  authSessions.set(record.tokenHash, record);
  saveAuthSoon();
  return {
    token,
    expiresAt: record.expiresAt,
    phone: account.phone,
    accountId: account.accountId,
    name: account.name
  };
}

function loadAuth() {
  try {
    if (!fs.existsSync(AUTH_FILE)) return;
    const parsed = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'));
    (parsed.accounts || []).forEach((a) => {
      if (a && a.phone && a.salt && a.hash) accounts.set(a.phone, a);
    });
    (parsed.sessions || []).forEach((s) => {
      if (s && s.tokenHash && s.expiresAt > Date.now()) authSessions.set(s.tokenHash, s);
    });
    if (accounts.size) console.log('Restored ' + accounts.size + ' account(s) and ' + authSessions.size + ' session(s).');
  } catch (err) {
    console.warn('Could not restore auth data:', err.message);
  }
}

function saveAuthNow() {
  const tmp = AUTH_FILE + '.tmp';
  try {
    fs.mkdirSync(path.dirname(AUTH_FILE), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify({
      accounts: Array.from(accounts.values()),
      sessions: Array.from(authSessions.values())
    }));
    fs.renameSync(tmp, AUTH_FILE);
  } catch (err) {
    console.warn('Could not persist auth data:', err.message);
  }
}

function saveAuthSoon() {
  clearTimeout(authSaveTimer);
  authSaveTimer = setTimeout(saveAuthNow, 400);
}

async function readJson(req) {
  const raw = await readBody(req, 64 * 1024);
  return raw ? JSON.parse(raw) : {};
}

function authError(res, status, message) {
  sendJSON(res, status, { ok: false, error: message });
}

function loadSnapshots() {
  try {
    if (!fs.existsSync(DATA_FILE)) return;
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    const now = Date.now();
    Object.keys(parsed || {}).forEach((room) => {
      const entry = parsed[room];
      if (!entry || !entry.state || !entry.ts) return;
      if (now - entry.ts > SNAPSHOT_TTL) return;
      rooms.set(room, entry);
    });
    if (rooms.size) console.log('Restored ' + rooms.size + ' saved room snapshot(s).');
  } catch (err) {
    console.warn('Could not restore snapshots:', err.message);
  }
}

function saveSnapshotsSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const out = {};
    rooms.forEach((entry, room) => { out[room] = entry; });
    const tmp = DATA_FILE + '.tmp';
    try {
      fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
      fs.writeFileSync(tmp, JSON.stringify(out));
      fs.renameSync(tmp, DATA_FILE);
    } catch (err) {
      console.warn('Could not persist snapshots:', err.message);
    }
  }, 500);
}

function clientsIn(room) {
  const set = clients.get(room);
  return set ? Array.from(set) : [];
}

function presenceList(room) {
  const now = Date.now();
  return clientsIn(room).map((c) => ({ id: c.id, name: c.name, at: now }));
}

function writeEvent(res, event, data) {
  res.write('event: ' + event + '\n');
  res.write('data: ' + JSON.stringify(data) + '\n\n');
}

function broadcastPresence(room) {
  const devices = presenceList(room);
  clientsIn(room).forEach((c) => {
    try { writeEvent(c.res, 'presence', { room, devices, count: devices.length }); } catch (err) { /* closed */ }
  });
}

function broadcastSnapshot(room, payload, exceptDevice) {
  clientsIn(room).forEach((c) => {
    if (exceptDevice && c.id === exceptDevice) return;
    try { writeEvent(c.res, 'snapshot', payload); } catch (err) { /* closed */ }
  });
}

function pruneRooms() {
  if (rooms.size <= MAX_ROOMS) return;
  const entries = Array.from(rooms.entries()).sort((a, b) => (a[1].ts || 0) - (b[1].ts || 0));
  for (const [room] of entries) {
    if (rooms.size <= MAX_ROOMS) break;
    if (clientsIn(room).length) continue;
    rooms.delete(room);
  }
}

function sendJSON(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(data),
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(data);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function handleLive(req, res, url) {
  const room = sanitizeRoom(url.searchParams.get('room'));
  const device = sanitizeDevice(url.searchParams.get('device')) || ('dev-' + Math.random().toString(36).slice(2, 10));
  const name = sanitizeName(url.searchParams.get('name'));
  if (!room) {
    sendJSON(res, 400, { ok: false, error: 'room is required' });
    return;
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
    'Access-Control-Allow-Origin': '*'
  });
  res.write('retry: 4000\n\n');

  const client = { res, id: device, name, at: Date.now() };
  if (!clients.has(room)) clients.set(room, new Set());
  clients.get(room).add(client);

  const entry = rooms.get(room);
  if (entry && entry.state) {
    writeEvent(res, 'snapshot', {
      room,
      deviceId: entry.deviceId || '',
      deviceName: entry.deviceName || '',
      state: entry.state,
      ts: entry.ts
    });
  }
  broadcastPresence(room);
  console.log('[live] ' + name + ' joined ' + room + ' (' + clientsIn(room).length + ' connected)');

  const heartbeat = setInterval(() => {
    client.at = Date.now();
    try { res.write(': keep-alive ' + Date.now() + '\n\n'); } catch (err) { /* closed */ }
  }, 25000);

  const cleanup = () => {
    clearInterval(heartbeat);
    const set = clients.get(room);
    if (set) {
      set.delete(client);
      if (!set.size) clients.delete(room);
    }
    broadcastPresence(room);
    console.log('[live] ' + name + ' left ' + room + ' (' + clientsIn(room).length + ' connected)');
  };
  req.on('close', cleanup);
  req.on('error', cleanup);
}

async function handlePublish(req, res, url) {
  const room = sanitizeRoom(url.searchParams.get('room'));
  if (!room) {
    sendJSON(res, 400, { ok: false, error: 'room is required' });
    return;
  }
  let payload;
  try {
    const raw = await readBody(req, MAX_BODY);
    payload = JSON.parse(raw || '{}');
  } catch (err) {
    sendJSON(res, err.message === 'Payload too large' ? 413 : 400, { ok: false, error: err.message });
    return;
  }
  if (!payload || !payload.state || typeof payload.state !== 'object') {
    sendJSON(res, 400, { ok: false, error: 'state is required' });
    return;
  }

  const deviceId = sanitizeDevice(payload.deviceId || url.searchParams.get('device'));
  const deviceName = sanitizeName(payload.deviceName || url.searchParams.get('name'));
  const snapshot = {
    state: payload.state,
    deviceId,
    deviceName,
    ts: Date.now()
  };
  rooms.set(room, snapshot);
  pruneRooms();
  saveSnapshotsSoon();
  broadcastSnapshot(room, Object.assign({ room }, snapshot), deviceId);
  sendJSON(res, 200, { ok: true, room, devices: clientsIn(room).length, ts: snapshot.ts });
}

function handleAuthSignup(req, res) {
  return (async () => {
    if (rateLimited(req.socket.remoteAddress || 'unknown')) return authError(res, 429, 'Too many attempts. Try again in a few minutes.');
    let body;
    try { body = await readJson(req); } catch (err) { return authError(res, 400, 'Invalid request body.'); }
    const phone = normalizePhone(body.phone);
    if (!phone) return authError(res, 400, 'Enter a valid phone number (9-15 digits).');
    if (!validPassword(body.password)) return authError(res, 400, 'Password must be at least 8 characters.');
    if (accounts.has(phone) || findAccountByPhone(phone)) return authError(res, 409, 'This phone number already has an account. Sign in instead.');
    const account = createAccount(phone, body.password, body.name, body.accountId);
    const challenge = issueChallenge(account.phone, 'signup', account.name);
    sendJSON(res, 201, Object.assign({
      ok: true,
      phone: account.phone,
      accountId: account.accountId,
      name: account.name
    }, challengePayload(challenge)));
  })();
}

function handleAuthLogin(req, res) {
  return (async () => {
    if (rateLimited(req.socket.remoteAddress || 'unknown')) return authError(res, 429, 'Too many attempts. Try again in a few minutes.');
    let body;
    try { body = await readJson(req); } catch (err) { return authError(res, 400, 'Invalid request body.'); }
    const phone = normalizePhone(body.phone);
    const account = phone ? findAccountByPhone(phone) : null;
    const passwordOk = account && safeEqualHex(account.hash, hashPassword(String(body.password || ''), account.salt));
    if (!passwordOk) return authError(res, 401, 'Phone number or password is incorrect.');
    const challenge = issueChallenge(account.phone, 'login', account.name);
    sendJSON(res, 200, Object.assign({
      ok: true,
      phone: account.phone,
      accountId: account.accountId,
      name: account.name
    }, challengePayload(challenge)));
  })();
}

function takeChallenge(id, purpose, code) {
  const challenge = authChallenges.get(String(id || ''));
  if (!challenge) return { error: [400, 'That code expired. Request a new one.'] };
  if (challenge.purpose !== purpose) return { error: [400, 'That code is not valid for this step.'] };
  if (challenge.expiresAt <= Date.now()) {
    authChallenges.delete(id);
    return { error: [400, 'That code expired. Request a new one.'] };
  }
  if (challenge.attempts >= 5) {
    authChallenges.delete(id);
    return { error: [429, 'Too many incorrect codes. Request a new one.'] };
  }
  challenge.attempts += 1;
  if (!safeEqualHex(challenge.codeHash, hashSecret(String(code || '').trim()))) {
    return { error: [401, 'Incorrect code. Check the 6 digits and try again.'] };
  }
  return { challenge };
}

function handleAuthVerify(req, res) {
  return (async () => {
    if (rateLimited(req.socket.remoteAddress || 'unknown')) return authError(res, 429, 'Too many attempts. Try again in a few minutes.');
    let body;
    try { body = await readJson(req); } catch (err) { return authError(res, 400, 'Invalid request body.'); }
    const result = takeChallenge(body.challengeId, 'login', body.code);
    let challenge = result.challenge;
    if (!challenge) {
      const signupResult = takeChallenge(body.challengeId, 'signup', body.code);
      challenge = signupResult.challenge;
      if (!challenge) return authError(res, ...signupResult.error);
    }
    const account = findAccountByPhone(challenge.phone);
    if (!account) return authError(res, 404, 'No account found for this number.');
    authChallenges.delete(String(body.challengeId));
    const session = createSession(account);
    sendJSON(res, 200, Object.assign({ ok: true }, session));
  })();
}

function handleRecoverStart(req, res) {
  return (async () => {
    if (rateLimited(req.socket.remoteAddress || 'unknown')) return authError(res, 429, 'Too many attempts. Try again in a few minutes.');
    let body;
    try { body = await readJson(req); } catch (err) { return authError(res, 400, 'Invalid request body.'); }
    const phone = normalizePhone(body.phone);
    if (!phone) return authError(res, 400, 'Enter a valid phone number (9-15 digits).');
    const account = findAccountByPhone(phone);
    if (!account) return authError(res, 404, 'No account uses that phone number.');
    const challenge = issueChallenge(account.phone, 'recover', account.name);
    sendJSON(res, 200, Object.assign({ ok: true, phone: account.phone }, challengePayload(challenge)));
  })();
}

function handleRecoverComplete(req, res) {
  return (async () => {
    if (rateLimited(req.socket.remoteAddress || 'unknown')) return authError(res, 429, 'Too many attempts. Try again in a few minutes.');
    let body;
    try { body = await readJson(req); } catch (err) { return authError(res, 400, 'Invalid request body.'); }
    if (!validPassword(body.password)) return authError(res, 400, 'New password must be at least 8 characters.');
    const result = takeChallenge(body.challengeId, 'recover', body.code);
    if (!result.challenge) return authError(res, ...result.error);
    const account = findAccountByPhone(result.challenge.phone);
    if (!account) return authError(res, 404, 'No account found for this number.');
    const salt = crypto.randomBytes(16).toString('hex');
    account.salt = salt;
    account.hash = hashPassword(body.password, salt);
    authSessions.forEach((s, key) => { if (s.phone === account.phone) authSessions.delete(key); });
    authChallenges.delete(String(body.challengeId));
    saveAuthSoon();
    const session = createSession(account);
    sendJSON(res, 200, Object.assign({ ok: true, reset: true }, session));
  })();
}

function handleAuthSession(req, res, url) {
  const token = String(url.searchParams.get('token') || '');
  const key = hashSecret(token);
  const record = authSessions.get(key);
  if (!record || record.expiresAt <= Date.now()) {
    if (record) authSessions.delete(key);
    return authError(res, 401, 'Session expired. Sign in again.');
  }
  sendJSON(res, 200, {
    ok: true,
    phone: record.phone,
    name: record.name,
    accountId: record.accountId,
    expiresAt: record.expiresAt
  });
}

function handleAuthLogout(req, res) {
  return (async () => {
    let body = {};
    try { body = await readJson(req); } catch (err) { body = {}; }
    const key = hashSecret(String(body.token || ''));
    if (authSessions.delete(key)) saveAuthSoon();
    sendJSON(res, 200, { ok: true });
  })();
}

function serveStatic(req, res, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch (err) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad request');
    return;
  }
  if (decoded === '/' || decoded === '') decoded = '/index.html';
  const segments = decoded.split('/').filter(Boolean);
  if (segments.some((s) => s.startsWith('.'))) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }
  const filePath = path.resolve(ROOT, '.' + decoded);
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><meta charset="utf-8"><title>Not found</title><body style="font-family:system-ui;padding:40px"><h1>404</h1><p>Nothing here. <a href="/">Back to Lover\'s.app</a></p>');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    const cache = ext === '.html' || ext === '.js' || ext === '.css' ? 'no-cache' : 'public, max-age=3600';
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': stat.size,
      'Cache-Control': cache
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => { res.end(); });
    stream.pipe(res);
  });
}

const server = http.createServer((req, res) => {
  let url;
  try {
    url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  } catch (err) {
    sendJSON(res, 400, { ok: false, error: 'Bad URL' });
    return;
  }
  const pathname = url.pathname;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400'
    });
    res.end();
    return;
  }

  if (pathname === '/api/health') {
    let total = 0;
    clients.forEach((set) => { total += set.size; });
    sendJSON(res, 200, {
      ok: true,
      service: 'lovers-sync',
      version: 1,
      time: Date.now(),
      rooms: rooms.size,
      clients: total,
      accounts: accounts.size,
      authSessions: authSessions.size,
      uptime: Math.round(process.uptime())
    });
    return;
  }

  if (pathname === '/api/auth/signup' && req.method === 'POST') {
    handleAuthSignup(req, res).catch((err) => sendJSON(res, 500, { ok: false, error: err.message }));
    return;
  }

  if (pathname === '/api/auth/login' && req.method === 'POST') {
    handleAuthLogin(req, res).catch((err) => sendJSON(res, 500, { ok: false, error: err.message }));
    return;
  }

  if (pathname === '/api/auth/verify' && req.method === 'POST') {
    handleAuthVerify(req, res).catch((err) => sendJSON(res, 500, { ok: false, error: err.message }));
    return;
  }

  if (pathname === '/api/auth/recover/start' && req.method === 'POST') {
    handleRecoverStart(req, res).catch((err) => sendJSON(res, 500, { ok: false, error: err.message }));
    return;
  }

  if (pathname === '/api/auth/recover/complete' && req.method === 'POST') {
    handleRecoverComplete(req, res).catch((err) => sendJSON(res, 500, { ok: false, error: err.message }));
    return;
  }

  if (pathname === '/api/auth/session' && req.method === 'GET') {
    handleAuthSession(req, res, url);
    return;
  }

  if (pathname === '/api/auth/logout' && req.method === 'POST') {
    handleAuthLogout(req, res).catch((err) => sendJSON(res, 500, { ok: false, error: err.message }));
    return;
  }

  if (pathname === '/api/live' && req.method === 'GET') {
    handleLive(req, res, url);
    return;
  }

  if (pathname === '/api/publish' && req.method === 'POST') {
    handlePublish(req, res, url).catch((err) => {
      sendJSON(res, 500, { ok: false, error: err.message });
    });
    return;
  }

  if (pathname === '/api/snapshot' && req.method === 'GET') {
    const room = sanitizeRoom(url.searchParams.get('room'));
    if (!room) {
      sendJSON(res, 400, { ok: false, error: 'room is required' });
      return;
    }
    const entry = rooms.get(room);
    if (!entry) {
      sendJSON(res, 404, { ok: false, error: 'No snapshot for this room yet' });
      return;
    }
    sendJSON(res, 200, {
      ok: true,
      room,
      state: entry.state,
      ts: entry.ts,
      deviceName: entry.deviceName || ''
    });
    return;
  }

  if (pathname.startsWith('/api/')) {
    sendJSON(res, 404, { ok: false, error: 'Unknown endpoint' });
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', Allow: 'GET, HEAD' });
    res.end('Method not allowed');
    return;
  }

  serveStatic(req, res, pathname);
});

function lanAddresses() {
  const out = [];
  const nets = os.networkInterfaces();
  Object.keys(nets).forEach((name) => {
    (nets[name] || []).forEach((net) => {
      if (!net || net.family !== 'IPv4' || net.internal) return;
      out.push(net.address);
    });
  });
  return out;
}

loadSnapshots();
loadAuth();

server.listen(PORT, HOST, () => {
  console.log('');
  console.log('  💞  Lover\'s.app sync server');
  console.log('  ─────────────────────────────');
  console.log('  Local:   http://localhost:' + PORT);
  lanAddresses().forEach((ip) => {
    console.log('  Network: http://' + ip + ':' + PORT);
  });
  console.log('');
  console.log('  Open the Network URL on your phone (same Wi-Fi), use the same');
  console.log('  sync code, and your sparks follow you across devices.');
  console.log('  Rooms keep the latest snapshot. Ctrl+C to stop.');
  console.log('');
});

function shutdown() {
  console.log('\nSaving snapshots and closing…');
  clearTimeout(saveTimer);
  clearTimeout(authSaveTimer);
  saveAuthNow();
  try {
    const out = {};
    rooms.forEach((entry, room) => { out[room] = entry; });
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(out));
  } catch (err) { /* best effort */ }
  clients.forEach((set) => {
    set.forEach((c) => {
      try { c.res.end(); } catch (err) { /* ignore */ }
    });
  });
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1200);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
