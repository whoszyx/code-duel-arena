'use strict';

const fs = require('node:fs');
const path = require('node:path');
// Built-in SQLite (Node 23.4+ / 24): zero native dependencies,
// so `npm install` never needs a C++ toolchain on Windows/macOS/Linux.
const { DatabaseSync } = require('node:sqlite');

const START_RATING = 1200;
const K_FACTOR = 32;

function createDb(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS players (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      rating INTEGER NOT NULL DEFAULT ${START_RATING},
      wins INTEGER NOT NULL DEFAULT 0,
      losses INTEGER NOT NULL DEFAULT 0,
      draws INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS matches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_code TEXT NOT NULL,
      problem_id TEXT NOT NULL,
      ranked INTEGER NOT NULL DEFAULT 0,
      player_a TEXT NOT NULL,
      player_b TEXT NOT NULL,
      winner TEXT,
      reason TEXT NOT NULL,
      rating_a_before INTEGER,
      rating_b_before INTEGER,
      rating_a_after INTEGER,
      rating_b_after INTEGER,
      played_at INTEGER NOT NULL
    );
  `);

  const getPlayerStmt = db.prepare('SELECT * FROM players WHERE id = ?');

  function getPlayer(id) {
    return getPlayerStmt.get(id) || null;
  }

  /** Create the player on first sight; refresh the display name after that. */
  function upsertPlayer(id, name) {
    const now = Date.now();
    db.prepare(
      `INSERT INTO players (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at`,
    ).run(id, name, now, now);
    return getPlayer(id);
  }

  function expectedScore(ratingA, ratingB) {
    return 1 / (1 + 10 ** ((ratingB - ratingA) / 400));
  }

  /**
   * Record a finished duel and, for ranked matches, apply Elo (K=32).
   * winnerId === null means a draw. Returns rating snapshots for both players.
   */
  function recordMatch({ roomCode, problemId, ranked, playerA, playerB, winnerId, reason }) {
    const a = getPlayer(playerA.id);
    const b = getPlayer(playerB.id);
    let ratingAAfter = a.rating;
    let ratingBAfter = b.rating;

    if (ranked) {
      const scoreA = winnerId === null ? 0.5 : winnerId === a.id ? 1 : 0;
      const scoreB = 1 - scoreA;
      ratingAAfter = Math.round(a.rating + K_FACTOR * (scoreA - expectedScore(a.rating, b.rating)));
      ratingBAfter = Math.round(b.rating + K_FACTOR * (scoreB - expectedScore(b.rating, a.rating)));
    }

    const now = Date.now();
    db.exec('BEGIN');
    try {
      const applyResult = (player, ratingAfter) => {
        const won = winnerId === player.id;
        const drew = winnerId === null;
        db.prepare(
          `UPDATE players SET rating = ?, wins = wins + ?, losses = losses + ?, draws = draws + ?, updated_at = ?
           WHERE id = ?`,
        ).run(ratingAfter, won ? 1 : 0, !won && !drew ? 1 : 0, drew ? 1 : 0, now, player.id);
      };
      applyResult(a, ratingAAfter);
      applyResult(b, ratingBAfter);
      db.prepare(
        `INSERT INTO matches
           (room_code, problem_id, ranked, player_a, player_b, winner, reason,
            rating_a_before, rating_b_before, rating_a_after, rating_b_after, played_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        roomCode,
        problemId,
        ranked ? 1 : 0,
        a.id,
        b.id,
        winnerId,
        reason,
        a.rating,
        b.rating,
        ratingAAfter,
        ratingBAfter,
        now,
      );
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    return {
      a: { before: a.rating, after: ratingAAfter, delta: ratingAAfter - a.rating },
      b: { before: b.rating, after: ratingBAfter, delta: ratingBAfter - b.rating },
    };
  }

  function leaderboard(limit = 20) {
    return db
      .prepare(
        `SELECT id, name, rating, wins, losses, draws FROM players
         ORDER BY rating DESC, wins DESC, name ASC LIMIT ?`,
      )
      .all(limit);
  }

  return { raw: db, getPlayer, upsertPlayer, recordMatch, leaderboard, close: () => db.close() };
}

module.exports = { createDb, START_RATING, K_FACTOR };
