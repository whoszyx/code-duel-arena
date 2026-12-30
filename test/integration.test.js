'use strict';

/**
 * Integration test: boots the real server on a test port with a temp DB,
 * then drives it with scripted WebSocket clients through the real protocol:
 * quick-match -> duel -> submit -> winner -> Elo -> leaderboard,
 * plus private room create/join/spectate/forfeit/rematch.
 */
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const WebSocket = require('ws');

const PORT = 3210;
const BASE = `http://localhost:${PORT}`;
const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cda-test-'));

let failures = 0;
function check(label, condition) {
  if (condition) console.log('PASS', label);
  else {
    failures += 1;
    console.error('FAIL', label);
  }
}

class Client {
  constructor(name) {
    this.name = name;
    this.messages = [];
    this.waiters = [];
    this.ws = new WebSocket(`ws://localhost:${PORT}`);
    this.ws.on('message', (raw) => {
      const message = JSON.parse(raw.toString());
      const waiterIndex = this.waiters.findIndex((waiter) => waiter.type === message.type);
      if (waiterIndex !== -1) {
        const [waiter] = this.waiters.splice(waiterIndex, 1);
        waiter.resolve(message);
      } else {
        this.messages.push(message);
      }
    });
  }

  async open() {
    if (this.ws.readyState === WebSocket.OPEN) return;
    await new Promise((resolve, reject) => {
      this.ws.once('open', resolve);
      this.ws.once('error', reject);
    });
  }

  send(message) {
    this.ws.send(JSON.stringify(message));
  }

  waitFor(type, timeoutMs = 8000) {
    const existing = this.messages.find((message) => message.type === type);
    if (existing) {
      this.messages.splice(this.messages.indexOf(existing), 1);
      return Promise.resolve(existing);
    }
    return new Promise((resolve, reject) => {
      const waiter = { type, resolve };
      this.waiters.push(waiter);
      setTimeout(() => reject(new Error(`${this.name} timed out waiting for ${type}`)), timeoutMs);
    });
  }

  async hello(token) {
    await this.open();
    this.send({ type: 'hello', token, name: this.name });
    return this.waitFor('welcome');
  }

  close() {
    this.ws.close();
  }
}

async function waitForHealth() {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      const response = await fetch(`${BASE}/api/health`);
      if (response.ok) return response.json();
    } catch {
      /* not up yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('Server did not start');
}

async function main() {
  const server = spawn(process.execPath, ['server/index.js'], {
    cwd: path.join(__dirname, '..'),
    env: {
      ...process.env,
      PORT: String(PORT),
      DATABASE_PATH: path.join(dbDir, 'test.db'),
      DUEL_SECONDS: '30',
      COUNTDOWN_SECONDS: '0.2',
      GRACE_SECONDS: '2',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverLog = '';
  server.stdout.on('data', (chunk) => (serverLog += chunk));
  server.stderr.on('data', (chunk) => (serverLog += chunk));

  const clients = [];
  try {
    const health = await waitForHealth();
    check('server boots and health endpoint responds', health.ok === true);

    const page = await (await fetch(`${BASE}/`)).text();
    check('server serves the client page', page.includes('CODE DUEL') && page.includes('Quick Match'));

    /* ---- quick match: pairing, duel, win, Elo, leaderboard ---- */
    const alice = new Client('Alice');
    const bob = new Client('Bob');
    clients.push(alice, bob);
    const welcomeA = await alice.hello('test-token-alice-0001');
    await bob.hello('test-token-bob-000001');
    check('new player starts at 1200 Elo', welcomeA.player.rating === 1200);

    alice.send({ type: 'queue_join' });
    await alice.waitFor('queue_waiting');
    bob.send({ type: 'queue_join' });

    const [countdownA, countdownB] = await Promise.all([
      alice.waitFor('duel_countdown'),
      bob.waitFor('duel_countdown'),
    ]);
    check('quick-match pairs two players into one room', countdownA.code === countdownB.code);
    check('both players get the same problem', countdownA.problem.id === countdownB.problem.id);
    check('quick match is ranked', countdownA.ranked === true);
    check('opponent identity is shared', countdownA.opponent.name === 'Bob' && countdownB.opponent.name === 'Alice');

    await Promise.all([alice.waitFor('duel_start'), bob.waitFor('duel_start')]);
    check('duel starts after countdown', true);

    const total = countdownA.problem.tests.length;
    alice.send({ type: 'submit_result', passed: total, total, code: '// winning solution' });
    const [endA, endB] = await Promise.all([alice.waitFor('duel_end'), bob.waitFor('duel_end')]);
    check('first full pass wins immediately', endA.outcome === 'win' && endA.reason === 'solved');
    check('opponent is told they lost', endB.outcome === 'loss');
    check('Elo updates +16 / -16 at equal rating', endA.rating.delta === 16 && endB.rating.delta === -16);
    check('ratings stored on the result', endA.rating.after === 1216 && endB.rating.after === 1184);

    const leaderboard = await (await fetch(`${BASE}/api/leaderboard`)).json();
    check(
      'leaderboard reflects the match',
      leaderboard.players[0].name === 'Alice' && leaderboard.players[0].rating === 1216,
    );

    /* ---- private room: create, spectate, join, progress, forfeit, rematch ---- */
    const carol = new Client('Carol');
    const dave = new Client('Dave');
    const erin = new Client('Erin');
    clients.push(carol, dave, erin);
    await carol.hello('test-token-carol-0001');
    await dave.hello('test-token-dave-00001');
    await erin.hello('test-token-erin-00001');

    carol.send({ type: 'room_create' });
    const created = await carol.waitFor('room_created');
    check('private room gets a 6-character code', /^[A-Z0-9]{6}$/.test(created.code));
    check('private room is unranked', created.ranked === false);

    dave.send({ type: 'spectate', code: created.code });
    const spectatorWaiting = await dave.waitFor('spectator_state');
    check('spectator can join a waiting room', spectatorWaiting.state === 'waiting');

    erin.send({ type: 'room_join', code: created.code });
    const [countdownC, countdownE] = await Promise.all([
      carol.waitFor('duel_countdown'),
      erin.waitFor('duel_countdown'),
    ]);
    check('joining by code starts the duel', countdownC.code === created.code && countdownE.code === created.code);
    await Promise.all([carol.waitFor('duel_start'), erin.waitFor('duel_start')]);

    const privateTotal = countdownC.problem.tests.length;
    erin.send({
      type: 'submit_result',
      passed: 1,
      total: privateTotal,
      code: '// erin partial solution',
    });
    const opponentProgress = await carol.waitFor('opponent_progress');
    check('opponent progress is broadcast live', opponentProgress.progress.passed === 1);

    // Spectator receives state updates including the code snapshot.
    let spectatorSnapshot = null;
    for (let attempt = 0; attempt < 10 && !spectatorSnapshot; attempt++) {
      const state = await dave.waitFor('spectator_state');
      const erinState = state.players.find((player) => player.name === 'Erin');
      if (erinState && erinState.codeSnapshot.includes('erin partial')) spectatorSnapshot = state;
    }
    check('spectator sees progress + code snapshot', Boolean(spectatorSnapshot));

    carol.send({ type: 'forfeit' });
    const [endC, endE, endSpectator] = await Promise.all([
      carol.waitFor('duel_end'),
      erin.waitFor('duel_end'),
      dave.waitFor('duel_end_spectator'),
    ]);
    check('forfeit gives the opponent the win', endC.outcome === 'loss' && endE.outcome === 'win' && endE.reason === 'forfeit');
    check('private duel does not change Elo', endE.rating.delta === 0);
    check('spectator is told the result', endSpectator.winnerName === 'Erin');

    carol.send({ type: 'rematch' });
    await erin.waitFor('rematch_offered');
    erin.send({ type: 'rematch' });
    const [rematchC, rematchE] = await Promise.all([
      carol.waitFor('duel_countdown'),
      erin.waitFor('duel_countdown'),
    ]);
    check('both accepting rematch starts a new duel', rematchC.code === created.code && rematchE.code === created.code);
    check('rematch uses a different problem', rematchC.problem.id !== countdownC.problem.id);
  } finally {
    for (const client of clients) client.close();
    server.kill();
    fs.rmSync(dbDir, { recursive: true, force: true });
    if (failures > 0) console.error('\nServer log:\n' + serverLog);
  }

  assert.strictEqual(failures, 0, `${failures} integration test(s) failed`);
  console.log('\nAll integration tests passed.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
