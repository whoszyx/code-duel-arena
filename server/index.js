'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { WebSocketServer } = require('ws');
const { createDb } = require('./db');
const { randomProblem } = require('../shared/problems');

/* ---------- tiny .env loader (no dependency) ---------- */
(function loadEnv() {
  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
    }
  }
})();

const PORT = Number(process.env.PORT || 3000);
const DUEL_SECONDS = Number(process.env.DUEL_SECONDS || 600);
const COUNTDOWN_SECONDS = Number(process.env.COUNTDOWN_SECONDS || 3);
const GRACE_SECONDS = Number(process.env.GRACE_SECONDS || 15);
const DB_PATH =
  process.env.DATABASE_PATH || path.join(__dirname, '..', 'data', 'code-duel-arena.db');
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

const db = createDb(DB_PATH);

/* ---------- HTTP: static client + JSON API ---------- */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const httpServer = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');

  if (url.pathname === '/api/leaderboard') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ players: db.leaderboard(20) }));
  }
  if (url.pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, rooms: rooms.size, queued: queue.length }));
  }

  const relative = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  const filePath = path.normalize(path.join(PUBLIC_DIR, relative));
  if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    return res.end('Not found');
  }
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  return fs.createReadStream(filePath).pipe(res);
});

/* ---------- Game state ---------- */
/** code -> room */
const rooms = new Map();
/** FIFO quick-match queue: [{ ws, player }] */
const queue = [];

function send(ws, message) {
  if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(message));
}

function publicPlayer(player) {
  return {
    id: player.id,
    name: player.name,
    rating: player.rating,
    wins: player.wins,
    losses: player.losses,
    draws: player.draws,
  };
}

function makeRoomCode() {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = Array.from({ length: 6 }, () => alphabet[crypto.randomInt(alphabet.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function makeSlot(ws, player) {
  return {
    id: player.id,
    name: player.name,
    rating: player.rating,
    ws,
    connected: true,
    bestPassed: 0,
    lastRunPassed: null,
    submitted: false,
    codeSnapshot: '',
    rematch: false,
    left: false,
  };
}

function createRoom(ranked) {
  const room = {
    code: makeRoomCode(),
    ranked,
    state: 'waiting', // waiting | countdown | active | finished
    problem: null,
    players: [],
    spectators: new Set(),
    startsAt: null,
    endsAt: null,
    countdownTimer: null,
    duelTimer: null,
    graceTimers: new Map(),
    recorded: false,
    cleanupTimer: null,
  };
  rooms.set(room.code, room);
  return room;
}

function slotOf(room, playerId) {
  return room.players.find((slot) => slot.id === playerId) || null;
}

function opponentOf(room, playerId) {
  return room.players.find((slot) => slot.id !== playerId) || null;
}

function progressOf(slot, total) {
  return {
    id: slot.id,
    name: slot.name,
    rating: slot.rating,
    passed: slot.bestPassed,
    lastRunPassed: slot.lastRunPassed,
    total,
    submitted: slot.submitted,
    connected: slot.connected,
  };
}

function roomStateForSpectator(room) {
  const total = room.problem ? room.problem.tests.length : 0;
  return {
    type: 'spectator_state',
    code: room.code,
    ranked: room.ranked,
    state: room.state,
    problem: room.problem,
    players: room.players.map((slot) => ({
      ...progressOf(slot, total),
      codeSnapshot: slot.codeSnapshot,
    })),
    startsAt: room.startsAt,
    endsAt: room.endsAt,
    serverNow: Date.now(),
    duelSeconds: DUEL_SECONDS,
  };
}

function broadcastSpectators(room) {
  const state = roomStateForSpectator(room);
  for (const ws of room.spectators) send(ws, state);
}

function startCountdown(room) {
  room.state = 'countdown';
  room.recorded = false;
  room.problem = randomProblem(room.problem ? room.problem.id : null);
  room.startsAt = Date.now() + COUNTDOWN_SECONDS * 1000;
  room.endsAt = null;
  for (const slot of room.players) {
    slot.bestPassed = 0;
    slot.lastRunPassed = null;
    slot.submitted = false;
    slot.codeSnapshot = '';
    slot.rematch = false;
    slot.left = false;
    const opponent = opponentOf(room, slot.id);
    send(slot.ws, {
      type: 'duel_countdown',
      code: room.code,
      ranked: room.ranked,
      problem: room.problem,
      you: { id: slot.id, name: slot.name, rating: slot.rating },
      opponent: opponent
        ? { id: opponent.id, name: opponent.name, rating: opponent.rating }
        : null,
      countdownSeconds: COUNTDOWN_SECONDS,
      duelSeconds: DUEL_SECONDS,
      startsAt: room.startsAt,
      serverNow: Date.now(),
    });
  }
  broadcastSpectators(room);

  clearTimeout(room.countdownTimer);
  room.countdownTimer = setTimeout(() => {
    if (room.state !== 'countdown') return;
    room.state = 'active';
    room.endsAt = Date.now() + DUEL_SECONDS * 1000;
    for (const slot of room.players) {
      send(slot.ws, { type: 'duel_start', endsAt: room.endsAt, serverNow: Date.now() });
    }
    broadcastSpectators(room);
    clearTimeout(room.duelTimer);
    room.duelTimer = setTimeout(() => finishByProgress(room), DUEL_SECONDS * 1000);
  }, COUNTDOWN_SECONDS * 1000);
}

function finishByProgress(room) {
  if (room.state !== 'active') return;
  const [a, b] = room.players;
  const winnerId = a.bestPassed === b.bestPassed ? null : a.bestPassed > b.bestPassed ? a.id : b.id;
  finishDuel(room, winnerId, 'time');
}

function finishDuel(room, winnerId, reason) {
  if (room.state === 'finished' || room.players.length < 2) return;
  room.state = 'finished';
  clearTimeout(room.countdownTimer);
  clearTimeout(room.duelTimer);
  for (const timer of room.graceTimers.values()) clearTimeout(timer);
  room.graceTimers.clear();

  const [a, b] = room.players;
  let ratings = null;
  if (!room.recorded) {
    room.recorded = true;
    ratings = db.recordMatch({
      roomCode: room.code,
      problemId: room.problem.id,
      ranked: room.ranked,
      playerA: a,
      playerB: b,
      winnerId,
      reason,
    });
    a.rating = ratings.a.after;
    b.rating = ratings.b.after;
  }

  for (const slot of room.players) {
    const opponent = opponentOf(room, slot.id);
    const mine = slot.id === a.id ? ratings?.a : ratings?.b;
    const theirs = slot.id === a.id ? ratings?.b : ratings?.a;
    send(slot.ws, {
      type: 'duel_end',
      code: room.code,
      ranked: room.ranked,
      outcome: winnerId === null ? 'draw' : winnerId === slot.id ? 'win' : 'loss',
      reason,
      winnerName: winnerId === null ? null : slotOf(room, winnerId).name,
      yourPassed: slot.bestPassed,
      opponentPassed: opponent.bestPassed,
      total: room.problem.tests.length,
      rating: mine ? { before: mine.before, after: mine.after, delta: mine.delta } : null,
      opponentRating: theirs ? { before: theirs.before, after: theirs.after, delta: theirs.delta } : null,
    });
  }
  for (const ws of room.spectators) {
    send(ws, {
      type: 'duel_end_spectator',
      code: room.code,
      winnerName: winnerId === null ? null : slotOf(room, winnerId).name,
      reason,
    });
  }
  broadcastSpectators(room);

  clearTimeout(room.cleanupTimer);
  room.cleanupTimer = setTimeout(() => rooms.delete(room.code), 5 * 60 * 1000);
}

function deleteRoom(room) {
  clearTimeout(room.countdownTimer);
  clearTimeout(room.duelTimer);
  clearTimeout(room.cleanupTimer);
  for (const timer of room.graceTimers.values()) clearTimeout(timer);
  rooms.delete(room.code);
}

function findActiveRoomForPlayer(playerId) {
  for (const room of rooms.values()) {
    if (['countdown', 'active'].includes(room.state) && slotOf(room, playerId)) return room;
  }
  return null;
}

function tryMatchmake() {
  while (queue.length >= 2) {
    const first = queue.shift();
    const secondIndex = queue.findIndex((entry) => entry.player.id !== first.player.id);
    if (secondIndex === -1) {
      queue.unshift(first);
      return;
    }
    const [second] = queue.splice(secondIndex, 1);
    const room = createRoom(true);
    room.players = [makeSlot(first.ws, first.player), makeSlot(second.ws, second.player)];
    first.ws.meta.roomCode = room.code;
    second.ws.meta.roomCode = room.code;
    startCountdown(room);
  }
}

function removeFromQueue(ws) {
  const index = queue.findIndex((entry) => entry.ws === ws);
  if (index !== -1) queue.splice(index, 1);
}

/* ---------- WebSocket protocol ---------- */
const wss = new WebSocketServer({ server: httpServer });

wss.on('connection', (ws) => {
  ws.meta = { player: null, roomCode: null, spectating: null };

  ws.on('message', (raw) => {
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch {
      return send(ws, { type: 'error', message: 'Invalid message.' });
    }

    try {
      handleMessage(ws, message);
    } catch (error) {
      console.error('Message handling failed:', error);
      send(ws, { type: 'error', message: 'Server error. Please try again.' });
    }
  });

  ws.on('close', () => {
    removeFromQueue(ws);
    const { player, roomCode, spectating } = ws.meta;

    if (spectating && rooms.has(spectating)) {
      rooms.get(spectating).spectators.delete(ws);
    }
    if (!player || !roomCode) return;
    const room = rooms.get(roomCode);
    if (!room) return;
    const slot = slotOf(room, player.id);
    if (!slot || slot.ws !== ws) return; // a newer socket already reattached
    slot.connected = false;

    if (room.state === 'waiting') {
      for (const spectator of room.spectators) {
        send(spectator, { type: 'error', message: 'The host closed this room.' });
      }
      deleteRoom(room);
      return;
    }
    if (room.state === 'countdown' || room.state === 'active') {
      const opponent = opponentOf(room, player.id);
      if (opponent) {
        send(opponent.ws, {
          type: 'opponent_disconnected',
          graceSeconds: GRACE_SECONDS,
          name: slot.name,
        });
      }
      broadcastSpectators(room);
      const timer = setTimeout(() => {
        const current = slotOf(room, player.id);
        if (current && !current.connected && ['countdown', 'active'].includes(room.state)) {
          finishDuel(room, opponentOf(room, player.id)?.id || null, 'disconnect');
        }
      }, GRACE_SECONDS * 1000);
      room.graceTimers.set(player.id, timer);
    }
  });
});

function requirePlayer(ws) {
  if (!ws.meta.player) {
    send(ws, { type: 'error', message: 'Say hello first.' });
    return null;
  }
  return ws.meta.player;
}

function handleMessage(ws, message) {
  switch (message.type) {
    case 'hello': {
      const token = String(message.token || '');
      const name = String(message.name || 'Player').trim().slice(0, 24) || 'Player';
      if (token.length < 8 || token.length > 128) {
        return send(ws, { type: 'error', message: 'Invalid player token.' });
      }
      const player = db.upsertPlayer(token, name);
      ws.meta.player = player;
      send(ws, { type: 'welcome', player: publicPlayer(player) });

      // Reconnect into a live duel within the grace window.
      const room = findActiveRoomForPlayer(player.id);
      if (room) {
        const slot = slotOf(room, player.id);
        slot.ws = ws;
        slot.connected = true;
        slot.name = player.name;
        ws.meta.roomCode = room.code;
        clearTimeout(room.graceTimers.get(player.id));
        room.graceTimers.delete(player.id);
        const opponent = opponentOf(room, player.id);
        send(ws, {
          type: 'duel_resume',
          code: room.code,
          ranked: room.ranked,
          state: room.state,
          problem: room.problem,
          you: { id: slot.id, name: slot.name, rating: slot.rating },
          opponent: opponent
            ? { id: opponent.id, name: opponent.name, rating: opponent.rating }
            : null,
          opponentProgress: opponent ? progressOf(opponent, room.problem.tests.length) : null,
          yourPassed: slot.bestPassed,
          codeSnapshot: slot.codeSnapshot,
          startsAt: room.startsAt,
          endsAt: room.endsAt,
          duelSeconds: DUEL_SECONDS,
          serverNow: Date.now(),
        });
        if (opponent) send(opponent.ws, { type: 'opponent_reconnected', name: slot.name });
        broadcastSpectators(room);
      }
      return;
    }

    case 'queue_join': {
      const player = requirePlayer(ws);
      if (!player) return;
      if (findActiveRoomForPlayer(player.id)) {
        return send(ws, { type: 'error', message: 'You are already in a duel.' });
      }
      removeFromQueue(ws);
      queue.push({ ws, player });
      send(ws, { type: 'queue_waiting', position: queue.length });
      tryMatchmake();
      return;
    }

    case 'queue_leave': {
      removeFromQueue(ws);
      return send(ws, { type: 'queue_left' });
    }

    case 'room_create': {
      const player = requirePlayer(ws);
      if (!player) return;
      if (findActiveRoomForPlayer(player.id)) {
        return send(ws, { type: 'error', message: 'You are already in a duel.' });
      }
      removeFromQueue(ws);
      const room = createRoom(false);
      room.players = [makeSlot(ws, player)];
      ws.meta.roomCode = room.code;
      return send(ws, { type: 'room_created', code: room.code, ranked: false });
    }

    case 'room_join': {
      const player = requirePlayer(ws);
      if (!player) return;
      const code = String(message.code || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) return send(ws, { type: 'error', message: `Room ${code} not found.` });
      if (room.state !== 'waiting' || room.players.length >= 2) {
        return send(ws, {
          type: 'error',
          message: 'That duel already started. You can spectate it instead.',
        });
      }
      if (slotOf(room, player.id)) {
        return send(ws, { type: 'error', message: 'You are already in this room.' });
      }
      removeFromQueue(ws);
      room.players.push(makeSlot(ws, player));
      ws.meta.roomCode = room.code;
      return startCountdown(room);
    }

    case 'spectate': {
      const player = requirePlayer(ws);
      if (!player) return;
      const code = String(message.code || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) return send(ws, { type: 'error', message: `Room ${code} not found.` });
      if (slotOf(room, player.id)) {
        return send(ws, { type: 'error', message: 'You are a player in this room.' });
      }
      room.spectators.add(ws);
      ws.meta.spectating = room.code;
      return send(ws, roomStateForSpectator(room));
    }

    case 'progress':
    case 'submit_result': {
      const player = requirePlayer(ws);
      if (!player) return;
      const room = rooms.get(ws.meta.roomCode || '');
      if (!room || room.state !== 'active') return;
      const slot = slotOf(room, player.id);
      if (!slot) return;

      const total = room.problem.tests.length;
      const passed = Math.max(0, Math.min(total, Number(message.passed) || 0));
      if (typeof message.code === 'string') slot.codeSnapshot = message.code.slice(0, 20000);

      if (message.type === 'progress') {
        // Run button: sample tests only. Track separately from submit progress.
        slot.lastRunPassed = passed;
      } else {
        slot.submitted = true;
        slot.bestPassed = Math.max(slot.bestPassed, passed);
      }

      const opponent = opponentOf(room, player.id);
      if (opponent) {
        send(opponent.ws, {
          type: 'opponent_progress',
          progress: progressOf(slot, total),
          kind: message.type === 'progress' ? 'run' : 'submit',
        });
      }
      broadcastSpectators(room);

      if (message.type === 'submit_result' && passed >= total) {
        finishDuel(room, player.id, 'solved');
      }
      return;
    }

    case 'forfeit': {
      const player = requirePlayer(ws);
      if (!player) return;
      const room = rooms.get(ws.meta.roomCode || '');
      if (!room) return;
      if (room.state === 'waiting') {
        deleteRoom(room);
        ws.meta.roomCode = null;
        return send(ws, { type: 'room_closed' });
      }
      if (room.state === 'countdown' || room.state === 'active') {
        return finishDuel(room, opponentOf(room, player.id)?.id || null, 'forfeit');
      }
      return;
    }

    case 'rematch': {
      const player = requirePlayer(ws);
      if (!player) return;
      const room = rooms.get(ws.meta.roomCode || '');
      if (!room || room.state !== 'finished') return;
      const slot = slotOf(room, player.id);
      const opponent = opponentOf(room, player.id);
      if (!slot || !opponent) return;
      slot.rematch = true;
      if (opponent.rematch && opponent.connected) {
        return startCountdown(room);
      }
      send(opponent.ws, { type: 'rematch_offered', name: slot.name });
      return send(ws, { type: 'rematch_waiting' });
    }

    case 'leave': {
      const player = requirePlayer(ws);
      if (!player) return;
      removeFromQueue(ws);
      if (ws.meta.spectating && rooms.has(ws.meta.spectating)) {
        rooms.get(ws.meta.spectating).spectators.delete(ws);
        ws.meta.spectating = null;
      }
      const room = rooms.get(ws.meta.roomCode || '');
      ws.meta.roomCode = null;
      if (!room) return send(ws, { type: 'left' });
      const slot = slotOf(room, player.id);
      if (slot) slot.left = true;
      if (room.state === 'waiting') {
        deleteRoom(room);
      } else if (room.state === 'countdown' || room.state === 'active') {
        finishDuel(room, opponentOf(room, player.id)?.id || null, 'forfeit');
      } else if (room.players.every((entry) => entry.left || !entry.connected)) {
        deleteRoom(room);
      }
      return send(ws, { type: 'left' });
    }

    default:
      return send(ws, { type: 'error', message: 'Unknown message type.' });
  }
}

if (require.main === module) {
  httpServer.listen(PORT, () => {
    console.log(`⚔️  Code Duel Arena running at http://localhost:${PORT}`);
    console.log(`   Duel length: ${DUEL_SECONDS}s · Database: ${DB_PATH}`);
  });
}

module.exports = { httpServer, rooms, queue, db };
