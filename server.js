#!/usr/bin/env node
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const DATA_FILE = process.env.SNAPSHOT_FILE
  ? path.resolve(process.env.SNAPSHOT_FILE)
  : path.join(ROOT, '.lovers-snapshots.json');
const MAX_BODY = 12 * 1024 * 1024;
const MAX_ROOMS = 120;
const SNAPSHOT_TTL = 1000 * 60 * 60 * 24 * 14;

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
      uptime: Math.round(process.uptime())
    });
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
