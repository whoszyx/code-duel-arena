'use strict';

/* Code Duel Arena client.
   Judging runs in a Web Worker (judge-worker.js) so player code can be
   killed on timeout and never freezes the page. The server coordinates
   matchmaking, rooms, timers, progress, Elo and spectators. */

const $ = (id) => document.getElementById(id);

const els = {
  conn: $('connection-status'),
  playerChip: $('player-chip'),
  playerChipName: $('player-chip-name'),
  playerChipRating: $('player-chip-rating'),
  views: {
    lobby: $('view-lobby'),
    waiting: $('view-waiting'),
    duel: $('view-duel'),
    spectate: $('view-spectate'),
  },
  nameInput: $('name-input'),
  joinCode: $('join-code'),
  lobbyError: $('lobby-error'),
  leaderboardList: $('leaderboard-list'),
  waitingTitle: $('waiting-title'),
  waitingSub: $('waiting-sub'),
  waitingCodeWrap: $('waiting-code-wrap'),
  waitingCode: $('waiting-code'),
  countdownOverlay: $('countdown-overlay'),
  countdownVs: $('countdown-vs'),
  countdownNumber: $('countdown-number'),
  toast: $('toast'),
};

/* ---------- identity ---------- */
function getToken() {
  let token = localStorage.getItem('cda_token');
  if (!token) {
    token = crypto.randomUUID ? crypto.randomUUID() : 'guest-' + Math.random().toString(36).slice(2) + Date.now();
    localStorage.setItem('cda_token', token);
  }
  return token;
}
const token = getToken();
els.nameInput.value = localStorage.getItem('cda_name') || '';
els.nameInput.addEventListener('change', () => {
  localStorage.setItem('cda_name', els.nameInput.value.trim());
  sendHello();
});

function displayName() {
  return els.nameInput.value.trim().slice(0, 24) || 'Player';
}

/* ---------- state ---------- */
let ws = null;
let reconnectTimer = null;
let serverOffsetMs = 0; // serverNow - Date.now()
let duel = null; // { code, ranked, problem, you, opponent, endsAt, active, finished }
let spectating = null;
let judging = false;
let toastTimer = null;

function showView(name) {
  for (const [key, el] of Object.entries(els.views)) {
    el.classList.toggle('hidden', key !== name);
  }
  window.scrollTo({ top: 0 });
}

function toast(message) {
  els.toast.textContent = message;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 4200);
}

function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function renderInlineCode(text) {
  return escapeHtml(text).replace(/`([^`]+)`/g, '<code>$1</code>');
}

function formatClock(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function serverNow() {
  return Date.now() + serverOffsetMs;
}

/* ---------- websocket ---------- */
function connect() {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(`${protocol}//${location.host}`);
  setConn('connecting');

  ws.addEventListener('open', () => {
    setConn('online');
    sendHello();
  });
  ws.addEventListener('message', (event) => {
    let message;
    try {
      message = JSON.parse(event.data);
    } catch {
      return;
    }
    if (message.serverNow) serverOffsetMs = message.serverNow - Date.now();
    handleMessage(message);
  });
  ws.addEventListener('close', () => {
    setConn('offline');
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(connect, 2000);
  });
  ws.addEventListener('error', () => ws.close());
}

function setConn(state) {
  els.conn.textContent = state === 'online' ? '● online' : state === 'offline' ? '● reconnecting…' : '● connecting';
  els.conn.className = 'conn ' + (state === 'online' ? 'conn-online' : state === 'offline' ? 'conn-offline' : 'conn-connecting');
}

function send(message) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
    return true;
  }
  toast('Not connected yet — try again in a second.');
  return false;
}

function sendHello() {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'hello', token, name: displayName() }));
  }
}

/* ---------- leaderboard ---------- */
async function loadLeaderboard() {
  try {
    const response = await fetch('/api/leaderboard');
    const data = await response.json();
    if (!data.players.length) {
      els.leaderboardList.innerHTML = '<li class="muted">No ranked duels yet. Win the first one and take the crown.</li>';
      return;
    }
    els.leaderboardList.innerHTML = data.players
      .map(
        (player, index) => `
        <li>
          <span class="lb-rank ${index < 3 ? 'top' : ''}">${index + 1}</span>
          <span class="lb-name">${escapeHtml(player.name)}</span>
          <span class="lb-record">${player.wins}W · ${player.losses}L · ${player.draws}D</span>
          <span class="lb-rating">${player.rating}</span>
        </li>`,
      )
      .join('');
  } catch {
    els.leaderboardList.innerHTML = '<li class="muted">Leaderboard unavailable right now.</li>';
  }
}
$('btn-refresh-leaderboard').addEventListener('click', loadLeaderboard);

/* ---------- lobby actions ---------- */
function lobbyError(message) {
  els.lobbyError.textContent = message;
  els.lobbyError.classList.toggle('hidden', !message);
}

function requireName() {
  if (!els.nameInput.value.trim()) {
    lobbyError('Pick a display name first.');
    els.nameInput.focus();
    return false;
  }
  lobbyError('');
  localStorage.setItem('cda_name', displayName());
  sendHello();
  return true;
}

$('btn-quick').addEventListener('click', () => {
  if (!requireName()) return;
  if (!send({ type: 'queue_join' })) return;
  els.waitingTitle.textContent = 'Searching for an opponent…';
  els.waitingSub.textContent = 'Ranked duel · Elo on the line. First-come-first-served.';
  els.waitingCodeWrap.classList.add('hidden');
  showView('waiting');
});

$('btn-create').addEventListener('click', () => {
  if (!requireName()) return;
  if (!send({ type: 'room_create' })) return;
  els.waitingTitle.textContent = 'Private room created';
  els.waitingSub.textContent = 'Waiting for your opponent to join…';
  els.waitingCodeWrap.classList.remove('hidden');
  els.waitingCode.textContent = '------';
  showView('waiting');
});

function roomCodeInput() {
  const code = els.joinCode.value.trim().toUpperCase();
  if (code.length !== 6) {
    lobbyError('Room codes are 6 characters.');
    els.joinCode.focus();
    return null;
  }
  lobbyError('');
  return code;
}

$('btn-join').addEventListener('click', () => {
  if (!requireName()) return;
  const code = roomCodeInput();
  if (!code) return;
  send({ type: 'room_join', code });
});

$('btn-spectate').addEventListener('click', () => {
  if (!requireName()) return;
  const code = roomCodeInput();
  if (!code) return;
  send({ type: 'spectate', code });
});

els.joinCode.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') $('btn-join').click();
});
els.nameInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') $('btn-quick').click();
});

$('btn-cancel-wait').addEventListener('click', () => {
  send({ type: 'queue_leave' });
  send({ type: 'leave' });
  showView('lobby');
});

async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${label} copied: ${text}`);
  } catch {
    toast(`${label}: ${text}`);
  }
}
$('btn-copy-code').addEventListener('click', () => copyText(els.waitingCode.textContent, 'Room code'));
$('btn-copy-room').addEventListener('click', () => duel && copyText(duel.code, 'Room code'));
$('brand-home').addEventListener('click', () => {
  if (!duel || duel.finished) showView('lobby');
});

/* ---------- editor ---------- */
const editor = $('code-editor');
const lineNumbers = $('line-numbers');

function refreshLineNumbers() {
  const lines = editor.value.split('\n').length;
  lineNumbers.textContent = Array.from({ length: lines }, (_, i) => i + 1).join('\n');
  lineNumbers.scrollTop = editor.scrollTop;
}
editor.addEventListener('input', refreshLineNumbers);
editor.addEventListener('scroll', () => {
  lineNumbers.scrollTop = editor.scrollTop;
});
editor.addEventListener('keydown', (event) => {
  if (event.key === 'Tab') {
    event.preventDefault();
    const { selectionStart, selectionEnd } = editor;
    editor.setRangeText('  ', selectionStart, selectionEnd, 'end');
    refreshLineNumbers();
  }
});

/* ---------- judging (Web Worker with timeout) ---------- */
let judgeSeq = 0;
function runJudge(tests) {
  return new Promise((resolve) => {
    const id = ++judgeSeq;
    const worker = new Worker('judge-worker.js');
    const timer = setTimeout(() => {
      worker.terminate();
      resolve({
        passed: 0,
        total: tests.length,
        timedOut: true,
        results: tests.map((test) => ({
          passed: false,
          expected: JSON.stringify(test.expected),
          actual: null,
          error: 'Time limit exceeded (3s) — possible infinite loop.',
        })),
      });
    }, 3000);

    worker.onmessage = (event) => {
      if (event.data.id !== id) return;
      clearTimeout(timer);
      worker.terminate();
      resolve(event.data);
    };
    worker.onerror = (error) => {
      clearTimeout(timer);
      worker.terminate();
      resolve({
        passed: 0,
        total: tests.length,
        results: tests.map((test) => ({
          passed: false,
          expected: JSON.stringify(test.expected),
          actual: null,
          error: error.message || 'Judge worker failed.',
        })),
      });
    };
    worker.postMessage({
      id,
      code: editor.value,
      functionName: duel.problem.functionName,
      tests,
    });
  });
}

function renderResults(outcome, label) {
  const allPass = outcome.passed === outcome.total;
  $('test-results').innerHTML =
    `<div class="test-summary ${allPass ? 'all-pass' : ''}">${label}: ${outcome.passed}/${outcome.total} passed${allPass ? ' 🎉' : ''}</div>` +
    outcome.results
      .map(
        (result, index) => `
        <div class="test-row ${result.passed ? 'pass' : 'fail'}">
          <span class="t-status">${result.passed ? '✓' : '✗'} Test ${index + 1}</span>
          <span class="t-detail">${
            result.error
              ? escapeHtml(result.error)
              : `expected ${escapeHtml(result.expected)} · got ${escapeHtml(result.actual)}`
          }</span>
        </div>`,
      )
      .join('');
}

async function judgeAndReport(kind) {
  if (!duel || !duel.active || duel.finished || judging) return;
  judging = true;
  $('btn-run').disabled = true;
  $('btn-submit').disabled = true;
  try {
    const tests =
      kind === 'run' ? duel.problem.tests.slice(0, duel.problem.sampleTestCount) : duel.problem.tests;
    const outcome = await runJudge(tests);
    renderResults(outcome, kind === 'run' ? 'Sample tests' : 'Submit');
    if (kind === 'submit') {
      duel.yourPassed = Math.max(duel.yourPassed || 0, outcome.passed);
      updateProgress('you', duel.yourPassed, duel.problem.tests.length);
    }
    send({
      type: kind === 'run' ? 'progress' : 'submit_result',
      passed: outcome.passed,
      total: outcome.total,
      code: editor.value,
    });
  } finally {
    judging = false;
    $('btn-run').disabled = false;
    $('btn-submit').disabled = false;
  }
}
$('btn-run').addEventListener('click', () => judgeAndReport('run'));
$('btn-submit').addEventListener('click', () => judgeAndReport('submit'));

/* ---------- duel UI ---------- */
function updateProgress(who, passed, total) {
  const fill = $(who === 'you' ? 'you-progress' : 'opp-progress');
  const text = $(who === 'you' ? 'you-progress-text' : 'opp-progress-text');
  fill.style.width = total ? `${(passed / total) * 100}%` : '0%';
  text.textContent = `${passed} / ${total} tests`;
}

function renderProblem(problem, prefix = 'problem') {
  $(`${prefix}-title`).textContent = problem.title;
  const difficulty = $(`${prefix}-difficulty`);
  difficulty.textContent = problem.difficulty;
  difficulty.className = 'difficulty ' + problem.difficulty;
  $(`${prefix}-statement`).innerHTML = renderInlineCode(problem.statement);
  if (prefix === 'problem') {
    $('problem-examples').innerHTML = problem.examples
      .map(
        (example) =>
          `<div class="example"><span class="ex-label">Input:</span> ${escapeHtml(example.input)}<br /><span class="ex-label">Output:</span> ${escapeHtml(example.output)}</div>`,
      )
      .join('');
    $('problem-constraints').innerHTML = problem.constraints
      .map((constraint) => `<li>${renderInlineCode(constraint)}</li>`)
      .join('');
  }
}

function setupDuel(message, { resumed = false } = {}) {
  duel = {
    code: message.code,
    ranked: message.ranked,
    problem: message.problem,
    you: message.you,
    opponent: message.opponent,
    endsAt: message.endsAt || null,
    startsAt: message.startsAt || null,
    active: message.state === 'active',
    finished: false,
    yourPassed: message.yourPassed || 0,
  };
  spectating = null;

  $('you-name').textContent = message.you.name + ' (you)';
  $('you-rating').textContent = message.you.rating;
  $('opp-name').textContent = message.opponent ? message.opponent.name : 'Opponent';
  $('opp-rating').textContent = message.opponent ? message.opponent.rating : '';
  $('duel-ranked').textContent = message.ranked ? '⚡ Ranked · Elo' : '🔒 Private · unranked';
  $('duel-code').textContent = message.code;
  $('result-banner').classList.add('hidden');
  $('btn-rematch').disabled = false;
  $('btn-rematch').textContent = '🔁 Rematch';
  renderProblem(message.problem);
  editor.value = resumed && message.codeSnapshot ? message.codeSnapshot : message.problem.starterCode;
  refreshLineNumbers();
  $('test-results').innerHTML = '<p class="muted">Test results will appear here.</p>';
  updateProgress('you', duel.yourPassed, message.problem.tests.length);
  const oppPassed = message.opponentProgress ? message.opponentProgress.passed : 0;
  updateProgress('opp', oppPassed, message.problem.tests.length);
  $('duel-status').textContent = duel.active ? 'Duel live — good luck!' : 'Get ready…';
  showView('duel');
}

function showCountdown(message) {
  els.countdownVs.textContent = `${message.you.name}  vs  ${message.opponent ? message.opponent.name : '?'}`;
  els.countdownOverlay.classList.remove('hidden');
}

function hideCountdown() {
  els.countdownOverlay.classList.add('hidden');
}

/* timers (duel + spectate + countdown share one tick) */
setInterval(() => {
  const now = serverNow();

  if (duel && duel.startsAt && !duel.active && !duel.finished) {
    const remaining = Math.ceil((duel.startsAt - now) / 1000);
    els.countdownNumber.textContent = remaining > 0 ? remaining : 'GO!';
    if (remaining <= 0) hideCountdown();
  }
  if (duel && duel.endsAt && !duel.finished) {
    const remainingMs = duel.endsAt - now;
    const timer = $('duel-timer');
    timer.textContent = formatClock(remainingMs);
    timer.classList.toggle('low', remainingMs < 60000);
  }
  if (spectating && spectating.endsAt) {
    $('spec-timer').textContent = formatClock(spectating.endsAt - now);
  }
}, 200);

/* ---------- duel actions ---------- */
$('btn-forfeit').addEventListener('click', () => {
  if (!duel || duel.finished) return;
  if (confirm('Forfeit this duel? Your opponent wins immediately.')) {
    send({ type: 'forfeit' });
  }
});
$('btn-leave-duel').addEventListener('click', () => {
  send({ type: 'leave' });
  duel = null;
  hideCountdown();
  showView('lobby');
  loadLeaderboard();
});
$('btn-result-lobby').addEventListener('click', () => {
  send({ type: 'leave' });
  duel = null;
  showView('lobby');
  loadLeaderboard();
});
$('btn-rematch').addEventListener('click', () => {
  $('btn-rematch').disabled = true;
  $('btn-rematch').textContent = '⏳ Waiting for opponent…';
  send({ type: 'rematch' });
});
$('btn-leave-spectate').addEventListener('click', () => {
  send({ type: 'leave' });
  spectating = null;
  showView('lobby');
});

/* ---------- spectator UI ---------- */
function renderSpectator(state) {
  spectating = state;
  duel = null;
  $('spec-code').textContent = state.code;
  const [a, b] = state.players;
  const total = state.problem ? state.problem.tests.length : 0;

  const renderSide = (side, player) => {
    $(`spec-${side}-name`).textContent = player
      ? `${player.name} · ${player.rating}${player.connected ? '' : ' (disconnected)'}`
      : 'Waiting…';
    $(`spec-${side}-progress`).style.width = total && player ? `${(player.passed / total) * 100}%` : '0%';
    $(`spec-${side}-text`).textContent = player ? `${player.passed} / ${total} tests` : '—';
    $(`spec-${side}-code-title`).textContent = player
      ? `${player.name} — last run/submit`
      : 'Player — last run/submit';
    $(`spec-${side}-code`).textContent =
      player && player.codeSnapshot ? player.codeSnapshot : 'No code snapshot yet.';
  };
  renderSide('a', a);
  renderSide('b', b);

  if (state.problem) {
    renderProblem(state.problem, 'spec-problem');
  }
  $('spec-status').textContent =
    state.state === 'waiting'
      ? 'Waiting for a second player…'
      : state.state === 'countdown'
        ? 'Starting…'
        : state.state === 'active'
          ? 'Duel live'
          : 'Duel finished';
  if (!state.endsAt) $('spec-timer').textContent = '--:--';
  showView('spectate');
}

/* ---------- server messages ---------- */
function handleMessage(message) {
  switch (message.type) {
    case 'welcome': {
      els.playerChip.classList.remove('hidden');
      els.playerChipName.textContent = message.player.name;
      els.playerChipRating.textContent = message.player.rating;
      loadLeaderboard();
      break;
    }
    case 'queue_waiting':
      break;
    case 'queue_left':
    case 'room_closed':
    case 'left':
      break;
    case 'room_created':
      els.waitingCode.textContent = message.code;
      break;
    case 'duel_countdown':
      setupDuel(message);
      showCountdown(message);
      break;
    case 'duel_resume':
      setupDuel(message, { resumed: true });
      if (message.state === 'countdown') showCountdown(message);
      toast('Reconnected to your duel.');
      break;
    case 'duel_start':
      if (duel) {
        duel.active = true;
        duel.endsAt = message.endsAt;
        $('duel-status').textContent = 'Duel live — good luck!';
      }
      hideCountdown();
      editor.focus();
      break;
    case 'opponent_progress': {
      if (!duel) break;
      updateProgress('opp', message.progress.passed, message.progress.total);
      $('duel-status').textContent =
        message.kind === 'submit'
          ? `${message.progress.name} submitted: ${message.progress.passed}/${message.progress.total} tests`
          : `${message.progress.name} ran the samples (${message.progress.lastRunPassed} passed)`;
      break;
    }
    case 'opponent_disconnected':
      $('duel-status').textContent = `${message.name} disconnected — they have ${message.graceSeconds}s to reconnect or they forfeit.`;
      toast(`${message.name} disconnected (${message.graceSeconds}s grace).`);
      break;
    case 'opponent_reconnected':
      $('duel-status').textContent = `${message.name} reconnected. Duel live!`;
      break;
    case 'duel_end': {
      if (!duel) break;
      duel.finished = true;
      duel.active = false;
      hideCountdown();
      const banner = $('result-banner');
      banner.className = 'result-banner' + (message.outcome === 'loss' ? ' loss' : message.outcome === 'draw' ? ' draw' : '');
      $('result-title').textContent =
        message.outcome === 'win' ? '🏆 Victory!' : message.outcome === 'loss' ? '💀 Defeat' : '🤝 Draw';
      const reasons = {
        solved: 'first to pass every test',
        time: 'time expired — more tests passed wins',
        forfeit: 'forfeit',
        disconnect: 'opponent disconnected',
      };
      let detail = `${message.yourPassed}/${message.total} tests vs ${message.opponentPassed}/${message.total} · ${reasons[message.reason] || message.reason}.`;
      if (message.ranked && message.rating) {
        const sign = message.rating.delta >= 0 ? '+' : '';
        detail += ` Rating ${message.rating.before} → ${message.rating.after} (${sign}${message.rating.delta}).`;
        els.playerChipRating.textContent = message.rating.after;
      } else if (!message.ranked) {
        detail += ' Private room — rating unchanged.';
      }
      $('result-detail').textContent = detail;
      $('duel-status').textContent = 'Duel finished.';
      updateProgress('you', message.yourPassed, message.total);
      updateProgress('opp', message.opponentPassed, message.total);
      loadLeaderboard();
      break;
    }
    case 'rematch_offered':
      $('btn-rematch').disabled = false;
      $('btn-rematch').textContent = '✅ Accept rematch';
      toast(`${message.name} wants a rematch!`);
      break;
    case 'rematch_waiting':
      $('duel-status').textContent = 'Rematch offered — waiting for your opponent.';
      break;
    case 'spectator_state':
      renderSpectator(message);
      break;
    case 'duel_end_spectator':
      $('spec-status').textContent = message.winnerName
        ? `🏆 ${message.winnerName} wins (${message.reason})`
        : `🤝 Draw (${message.reason})`;
      break;
    case 'error':
      if (!els.views.lobby.classList.contains('hidden')) lobbyError(message.message);
      else toast(message.message);
      if (!els.views.waiting.classList.contains('hidden')) showView('lobby');
      break;
    default:
      break;
  }
}

connect();
loadLeaderboard();
