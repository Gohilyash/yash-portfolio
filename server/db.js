import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { clean } from '../shared/schema.js';
import { SEED } from './seed.js';

const now = () => new Date().toISOString();
const sha = s => createHash('sha256').update(s).digest('hex');
const SESSION_DAYS = 7;
export const MIN_PASSWORD = 12;

export function openStore(dir) {
  mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(join(dir, 'portfolio.db'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS draft (id INTEGER PRIMARY KEY CHECK (id = 1), rev INTEGER NOT NULL, content TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS versions (id INTEGER PRIMARY KEY AUTOINCREMENT, content TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL, body TEXT NOT NULL, is_read INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
  `);
  const get = (sql, ...a) => db.prepare(sql).get(...a);
  const all = (sql, ...a) => db.prepare(sql).all(...a);
  const run = (sql, ...a) => db.prepare(sql).run(...a);

  if (!get('SELECT 1 FROM draft')) {
    const seed = JSON.stringify(clean(SEED).value);
    run('INSERT INTO draft VALUES (1, 1, ?)', seed);
    run('INSERT INTO versions (content, created_at) VALUES (?, ?)', seed, now());
  }
  // clean() also fills in fields that were added to the schema after the content was saved
  const parse = row => clean(JSON.parse(row.content)).value;
  const liveRow = () => get('SELECT * FROM versions ORDER BY id DESC LIMIT 1');

  const store = {
    live: () => parse(liveRow()),
    draft() {
      const d = get('SELECT * FROM draft'), l = liveRow();
      return { rev: d.rev, content: parse(d), changed: JSON.stringify(parse(d)) !== JSON.stringify(parse(l)), publishedAt: l.created_at };
    },
    // Returns null when another tab saved first
    saveDraft(content, rev) {
      return run('UPDATE draft SET content = ?, rev = rev + 1 WHERE rev = ?', JSON.stringify(content), rev).changes ? store.draft() : null;
    },
    publish() {
      run('INSERT INTO versions (content, created_at) SELECT content, ? FROM draft', now());
      run('DELETE FROM versions WHERE id NOT IN (SELECT id FROM versions ORDER BY id DESC LIMIT 100)');
      return store.draft();
    },
    versions: () => all('SELECT id, created_at FROM versions ORDER BY id DESC'),
    restore(id) {
      const v = get('SELECT content FROM versions WHERE id = ?', id);
      if (!v) return null;
      run('UPDATE draft SET content = ?, rev = rev + 1', v.content);
      return store.draft();
    },

    addMessage: m => run('INSERT INTO messages (name, email, body, created_at) VALUES (?, ?, ?, ?)', m.name, m.email, m.body, now()),
    messages: () => all('SELECT * FROM messages ORDER BY id DESC LIMIT 500'),
    unread: () => get('SELECT count(*) AS n FROM messages WHERE is_read = 0').n,
    markMessage: (id, read) => run('UPDATE messages SET is_read = ? WHERE id = ?', read ? 1 : 0, id).changes > 0,
    deleteMessage: id => run('DELETE FROM messages WHERE id = ?', id).changes > 0,

    hasPassword: () => !!get("SELECT 1 FROM settings WHERE key = 'password'"),
    setPassword(password) {
      if (typeof password !== 'string' || password.length < MIN_PASSWORD || password.length > 200) throw new Error(`Use a password of ${MIN_PASSWORD} to 200 characters.`);
      const salt = randomBytes(16);
      run("INSERT INTO settings VALUES ('password', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", `${salt.toString('hex')}:${scryptSync(password, salt, 64).toString('hex')}`);
      run('DELETE FROM sessions');
    },
    checkPassword(password) {
      const row = get("SELECT value FROM settings WHERE key = 'password'");
      if (!row || typeof password !== 'string' || password.length > 200) return false;
      const [salt, hash] = row.value.split(':').map(x => Buffer.from(x, 'hex'));
      return timingSafeEqual(hash, scryptSync(password, salt, 64));
    },
    // Only a hash of each session token is stored, so a copied database holds no usable login
    newSession() {
      run('DELETE FROM sessions WHERE expires < ?', Date.now());
      const token = randomBytes(32).toString('hex');
      run('INSERT INTO sessions VALUES (?, ?)', sha(token), Date.now() + SESSION_DAYS * 864e5);
      return { token, maxAge: SESSION_DAYS * 864e5 };
    },
    hasSession: token => !!token && !!get('SELECT 1 FROM sessions WHERE token = ? AND expires > ?', sha(token), Date.now()),
    endSession: token => run('DELETE FROM sessions WHERE token = ?', sha(token)),

    ping: () => get('SELECT 1 AS ok').ok === 1,
    backupTo: file => run('VACUUM INTO ?', file),
    close: () => db.close()
  };
  return store;
}
