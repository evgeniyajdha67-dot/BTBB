const express = require('express');
const cors = require('cors');
const path = require('path');
const Database = require('better-sqlite3');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_PATH = path.join(__dirname, 'tagen.db');

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS players (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    avatar TEXT DEFAULT '🐹',
    balance REAL DEFAULT 0,
    tap_level INTEGER DEFAULT 1,
    energy REAL DEFAULT 500,
    max_energy INTEGER DEFAULT 500,
    profit_per_hour REAL DEFAULT 0,
    level INTEGER DEFAULT 1,
    tap_count INTEGER DEFAULT 0,
    hams REAL DEFAULT 0,
    league INTEGER DEFAULT 0,
    cipher_solved INTEGER DEFAULT 0,
    combo_solved INTEGER DEFAULT 0,
    lucky_claimed INTEGER DEFAULT 0,
    boost_claimed INTEGER DEFAULT 0,
    invite_used INTEGER DEFAULT 0,
    autotap_unlocked INTEGER DEFAULT 0,
    drop_score INTEGER DEFAULT 0,
    cards_json TEXT DEFAULT '[]',
    tasks_json TEXT DEFAULT '[]',
    tx_json TEXT DEFAULT '[]',
    created_at INTEGER DEFAULT (strftime('%s','now')),
    updated_at INTEGER DEFAULT (strftime('%s','now'))
  );

  CREATE TABLE IF NOT EXISTS leaderboard (
    player_id TEXT PRIMARY KEY,
    name TEXT,
    avatar TEXT,
    balance REAL,
    level INTEGER,
    league INTEGER,
    updated_at INTEGER DEFAULT (strftime('%s','now'))
  );

  CREATE TABLE IF NOT EXISTS trades (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    player_id TEXT,
    type TEXT,
    hams REAL,
    price REAL,
    total REAL,
    created_at INTEGER DEFAULT (strftime('%s','now'))
  );

  CREATE INDEX IF NOT EXISTS idx_leaderboard_balance ON leaderboard(balance DESC);
`);

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

function getPlayerId(req) {
  return req.headers['x-player-id'] || req.query.playerId || null;
}

function requirePlayer(req, res, next) {
  const id = getPlayerId(req);
  if (!id) return res.status(401).json({ error: 'no player id' });
  const player = db.prepare('SELECT * FROM players WHERE id = ?').get(id);
  if (!player) return res.status(404).json({ error: 'player not found' });
  req.player = player;
  req.playerId = id;
  next();
}

// Регистрация / получение игрока
app.post('/api/register', (req, res) => {
  const { id, name, avatar } = req.body;
  if (!id) return res.status(400).json({ error: 'id required' });

  let player = db.prepare('SELECT * FROM players WHERE id = ?').get(id);
  if (player) return res.json({ player, created: false });

  const defaultCards = JSON.stringify([
    { id: 'c1', name: 'Стейкинг', icon: '📈', desc: '+500/час', price: 1000, profit: 500, bought: false },
    { id: 'c2', name: 'DeFi 2.0', icon: '🏦', desc: '+1500/час', price: 3000, profit: 1500, bought: false },
    { id: 'c3', name: 'Трейдинг-бот', icon: '🤖', desc: '+4000/час', price: 8000, profit: 4000, bought: false },
    { id: 'c4', name: 'Лицензия SEC', icon: '📜', desc: '+10000/час', price: 20000, profit: 10000, bought: false },
    { id: 'c5', name: 'Крипто-фонд', icon: '💼', desc: '+25000/час', price: 50000, profit: 25000, bought: false },
    { id: 'c6', name: 'Хедж-фонд', icon: '🏛️', desc: '+60000/час', price: 120000, profit: 60000, bought: false }
  ]);
  const defaultTasks = JSON.stringify([
    { id: 't1', name: 'Сделай 100 тапов', icon: '👆', done: false },
    { id: 't2', name: 'Купи карточку', icon: '🃏', done: false },
    { id: 't3', name: 'Пригласи друга', icon: '👥', done: false },
    { id: 't4', name: 'Забери daily', icon: '🎁', done: false },
    { id: 't5', name: '10000 монет', icon: '💰', done: false },
    { id: 't6', name: 'Первая сделка', icon: '📈', done: false },
    { id: 't7', name: 'Реши шифр', icon: '🔐', done: false }
  ]);

  db.prepare(`INSERT INTO players (id, name, avatar, cards_json, tasks_json)
    VALUES (?, ?, ?, ?, ?)`).run(id, name || 'Игрок', avatar || '🐹', defaultCards, defaultTasks);

  db.prepare(`INSERT OR REPLACE INTO leaderboard (player_id, name, avatar, balance, level, league)
    VALUES (?, ?, ?, 0, 1, 0)`).run(id, name || 'Игрок', avatar || '🐹');

  player = db.prepare('SELECT * FROM players WHERE id = ?').get(id);
  res.json({ player, created: true });
});

// Получить игрока
app.get('/api/player', requirePlayer, (req, res) => {
  const p = req.player;
  res.json({
    ...p,
    cards: JSON.parse(p.cards_json || '[]'),
    tasks: JSON.parse(p.tasks_json || '[]'),
    txHistory: JSON.parse(p.tx_json || '[]'),
  });
});

// Сохранить прогресс
app.post('/api/save', requirePlayer, (req, res) => {
  const b = req.body || {};
  const p = req.player;

  const safeBalance = Math.min(Math.max(0, Number(b.balance) || p.balance), 1e12);
  const safeHams = Math.min(Math.max(0, Number(b.hams) || p.hams), 1e12);

  db.prepare(`UPDATE players SET
    name = COALESCE(?, name),
    avatar = COALESCE(?, avatar),
    balance = ?,
    tap_level = COALESCE(?, tap_level),
    energy = COALESCE(?, energy),
    max_energy = COALESCE(?, max_energy),
    profit_per_hour = COALESCE(?, profit_per_hour),
    level = COALESCE(?, level),
    tap_count = COALESCE(?, tap_count),
    hams = ?,
    league = COALESCE(?, league),
    cipher_solved = COALESCE(?, cipher_solved),
    combo_solved = COALESCE(?, combo_solved),
    lucky_claimed = COALESCE(?, lucky_claimed),
    boost_claimed = COALESCE(?, boost_claimed),
    invite_used = COALESCE(?, invite_used),
    autotap_unlocked = COALESCE(?, autotap_unlocked),
    drop_score = COALESCE(?, drop_score),
    cards_json = COALESCE(?, cards_json),
    tasks_json = COALESCE(?, tasks_json),
    tx_json = COALESCE(?, tx_json),
    updated_at = strftime('%s','now')
    WHERE id = ?`).run(
    b.name ?? null,
    b.avatar ?? null,
    safeBalance,
    b.tapLevel ?? null,
    b.energy ?? null,
    b.maxEnergy ?? null,
    b.profitPerHour ?? null,
    b.level ?? null,
    b.tapCount ?? null,
    safeHams,
    b.league ?? null,
    b.cipherSolved !== undefined ? (b.cipherSolved ? 1 : 0) : null,
    b.comboSolved !== undefined ? (b.comboSolved ? 1 : 0) : null,
    b.luckyClaimed !== undefined ? (b.luckyClaimed ? 1 : 0) : null,
    b.boostClaimed !== undefined ? (b.boostClaimed ? 1 : 0) : null,
    b.inviteUsed !== undefined ? (b.inviteUsed ? 1 : 0) : null,
    b.autotapUnlocked !== undefined ? (b.autotapUnlocked ? 1 : 0) : null,
    b.dropScore ?? null,
    b.cards ? JSON.stringify(b.cards) : null,
    b.tasks ? JSON.stringify(b.tasks) : null,
    b.txHistory ? JSON.stringify(b.txHistory.slice(0, 30)) : null,
    req.playerId
  );

  db.prepare(`INSERT OR REPLACE INTO leaderboard (player_id, name, avatar, balance, level, league, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, strftime('%s','now'))`).run(
    req.playerId,
    b.name || p.name,
    b.avatar || p.avatar,
    safeBalance,
    b.level || p.level,
    b.league ?? p.league
  );

  res.json({ ok: true });
});

// Таблица лидеров
app.get('/api/leaderboard', (req, res) => {
  const rows = db.prepare(`SELECT player_id, name, avatar, balance, level, league
    FROM leaderboard ORDER BY balance DESC LIMIT 100`).all();
  res.json(rows);
});

// Трейд
app.post('/api/trade', requirePlayer, (req, res) => {
  const { type, hams, price, total } = req.body;
  if (!['buy', 'sell'].includes(type)) return res.status(400).json({ error: 'bad type' });
  db.prepare(`INSERT INTO trades (player_id, type, hams, price, total) VALUES (?, ?, ?, ?, ?)`)
    .run(req.playerId, type, Number(hams) || 0, Number(price) || 0, Number(total) || 0);
  res.json({ ok: true });
});

// История трейдов
app.get('/api/trades', requirePlayer, (req, res) => {
  const rows = db.prepare(`SELECT * FROM trades WHERE player_id = ? ORDER BY id DESC LIMIT 50`).all(req.playerId);
  res.json(rows);
});

// Глобальная статистика
app.get('/api/stats', (req, res) => {
  const players = db.prepare('SELECT COUNT(*) as c FROM players').get().c;
  const total = db.prepare('SELECT COALESCE(SUM(balance),0) as s FROM players').get().s;
  res.json({ players, totalBalance: total });
});

// SPA-фолбэк
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`🎮 Таген сервер: http://localhost:${PORT}`);
  console.log(`📦 БД: ${DB_PATH}`);
});
