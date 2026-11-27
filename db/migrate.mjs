import Database from 'better-sqlite3';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';

const dbPath = fileURLToPath(new URL('./exhibition.sqlite', import.meta.url));
mkdirSync(fileURLToPath(new URL('.', import.meta.url)), { recursive: true });

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const current = db.pragma('user_version', { simple: true });
const target = 1;

if (current < 1) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS exhibits (
      id          TEXT PRIMARY KEY,
      platform    INTEGER NOT NULL,
      vehicle     TEXT NOT NULL,
      route       TEXT NOT NULL,
      sound_label TEXT NOT NULL,
      image       TEXT,
      sound       TEXT NOT NULL,
      sort_order  INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS marquee_texts (
      id         INTEGER PRIMARY KEY,
      exhibit_id TEXT NOT NULL REFERENCES exhibits(id) ON DELETE CASCADE,
      text       TEXT NOT NULL,
      color      TEXT NOT NULL DEFAULT 'white',
      mode       TEXT,
      blink      INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
  db.pragma('user_version = 1');
  console.log('スキーマ v1 を作成しました');
} else if (current === target) {
  console.log(`スキーマは最新です (v${current})`);
} else {
  console.error(`スキーマバージョンが予期しない値です: v${current} (期待: v${target})`);
  process.exit(1);
}

db.close();
