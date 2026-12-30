# ⚔️ Code Duel Arena

**1v1 real-time coding battles.** Same problem, two developers, ten minutes on the clock — first correct solution wins.

![Code Duel Arena banner](assets/banner.svg)

<!-- TODO: replace the banner above with a real screenshot of a duel in progress (docs/screenshot.png). -->

Quick-match into a ranked duel against the next player in queue, or open a private
room and send the 6-character code to a friend. Watch your opponent's test progress
live, climb the Elo leaderboard, and let spectators follow the race.

## Features

- ⚡ **Quick Match** — FIFO matchmaking, ranked duels with Elo ratings (start 1200, K=32)
- 🔒 **Private rooms** — shareable room codes, unranked, perfect for challenging a friend
- 👁 **Spectator mode** — join any room by code and watch both players' progress, timer, and code snapshots on every run/submit
- 🧩 **13 JavaScript problems** across easy / medium / hard, each verified by a reference solution in the test suite
- ▶ **Run vs Submit** — run the visible sample tests while you work; submit runs the full suite. First full pass wins instantly
- ⏱ **10-minute clock** — time out with more tests passed than your opponent and you still take the duel; equal tests is a draw
- 📊 **Live opponent progress** — test counts update in real time as they run and submit
- 🔁 **Rematch** — both players accept, new random problem, same room
- 🏆 **Leaderboard** — top players by rating, persisted in SQLite
- 🔌 **Reconnect grace** — drop your connection mid-duel and you have 15 seconds to come back before you forfeit
- 🪶 **Almost zero dependencies** — one npm package (`ws`); SQLite is Node's built-in `node:sqlite`, so installs never need a C++ toolchain

## Quick start

Requires **Node.js 23.4 or newer** (24 recommended — the built-in SQLite needs it).

```bash
git clone https://github.com/whoszyx/code-duel-arena.git
cd code-duel-arena
npm install
npm start
```

Open <http://localhost:3000>, pick a display name, and hit **Quick Match**.
To duel a friend on the same network, share your machine's LAN address
(e.g. `http://192.168.1.20:3000`) or deploy it anywhere Node runs.

Configuration is via environment variables (see `.env.example`): `PORT`,
`DATABASE_PATH`, `DUEL_SECONDS`, `COUNTDOWN_SECONDS`, `GRACE_SECONDS`.

## How a duel works

1. **Match** — quick-match pairs the first two players in queue; private rooms wait for a second player to join by code.
2. **Countdown** — both players receive the same random problem at the same moment.
3. **Race** — write your solution in the editor. **Run** checks the sample tests; **Submit** runs the full suite and broadcasts your progress.
4. **Win** — first to pass every test on submit wins immediately. If the clock runs out, more tests passed wins; a tie is a draw. Forfeiting or disconnecting past the grace window loses.
5. **Rating** — ranked (quick-match) results update both players' Elo and are stored with the match history. Private rooms never affect rating.

## Architecture

```
public/          Browser client (no build step, no CDN)
  index.html     Lobby / waiting / duel / spectate views
  app.js         WebSocket client, editor, timers, progress UI
  judge-core.js  Test runner + deep-equal (shared with Node tests)
  judge-worker.js Web Worker wrapper — page kills it on timeout
server/
  index.js       HTTP static/API server + WebSocket game server
                 (matchmaking, rooms, timers, progress, spectators)
  db.js          SQLite via node:sqlite — players, Elo, match history
shared/
  problems.js    The problem bank (statement, examples, tests)
test/
  problems.test.js     Every reference solution passes every test
  reference-solutions.js  Test-only solutions, never served to clients
  integration.test.js  Two scripted WebSocket clients play real duels
```

The server is authoritative for matchmaking, room state, the clock, win
detection, and ratings. Clients report their own test results after running
them locally (see the trust note below).

### ⚠️ Judging trust model (MVP)

In this MVP, code is judged **in the player's own browser** inside a Web
Worker (with a hard timeout, so infinite loops can't freeze the page). The
server never executes player code. That makes the MVP safe to self-host and
great for friendly duels — but a determined cheater could forge a result
report. **A server-side sandboxed judge is roadmap item #1** and is required
before running public ranked ladders with strangers.

## Tests

```bash
npm test
```

- **Problem tests** — every problem's reference solution passes all of its tests through the same judge core the browser uses.
- **Integration tests** — boots the real server and plays scripted duels over WebSockets: quick-match pairing, win + Elo + leaderboard, private room create/join, spectator snapshots, forfeit, and rematch.

## Roadmap

- [ ] **Server-side sandboxed judge** (Docker-isolated workers) + more languages (Python first)
- [ ] GitHub OAuth accounts (guest tokens today)
- [ ] Seasons, tournaments, and best-of-3 duel formats
- [ ] Anti-cheat: paste detection, submission rate limits, result verification
- [ ] Spectator chat and live code streaming (opt-in)
- [ ] Problem packs and a contribution format for community problems
- [ ] Matchmaking by rating band instead of pure FIFO
- [ ] Dockerfile + one-click deploy guides

## Contributing

Issues and pull requests are welcome.

- **New problems** are the easiest contribution: add an entry to `shared/problems.js` (statement, examples, starter code, tests) **and** a reference solution in `test/reference-solutions.js`, then make sure `npm test` passes. Problems must be original — don't copy statements from other platforms.
- Keep dependencies minimal; the one-dependency install is a feature.
- Run `npm test` before opening a PR.

## License

[MIT](LICENSE) © zyx
