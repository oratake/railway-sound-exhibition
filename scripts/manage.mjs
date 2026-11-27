#!/usr/bin/env node
import Database from 'better-sqlite3';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

const dbPath = fileURLToPath(new URL('../db/exhibition.sqlite', import.meta.url));
if (!existsSync(dbPath)) {
  console.error('DBファイルがありません。先に `npm run migrate` を実行してください。');
  process.exit(1);
}

const db = new Database(dbPath);
db.pragma('foreign_keys = ON');

const [command, ...args] = process.argv.slice(2);

function parseArgs(flags) {
  const result = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--')) {
      const key = args[i].slice(2);
      if (i + 1 < args.length && !args[i + 1].startsWith('--')) {
        result[key] = args[++i];
      } else {
        result[key] = true;
      }
    }
  }
  return result;
}

function usage() {
  console.log(`使い方:
  node scripts/manage.mjs list
  node scripts/manage.mjs add --id 05 --platform 5 --vehicle "車両名" --route "区間" --sound-label "音" --image media/x.jpg --sound media/x.mp3 [--marquee-text "お知らせ"] [--marquee-color orange] [--marquee-mode marquee] [--marquee-blink]
  node scripts/manage.mjs remove <id>
  node scripts/manage.mjs set --key <key> --value <json>
  node scripts/manage.mjs get [--key <key>]`);
}

switch (command) {
  case 'list': {
    const exhibits = db.prepare(`
      SELECT e.*,
        (SELECT COUNT(*) FROM marquee_texts t WHERE t.exhibit_id = e.id) AS marquee_count
      FROM exhibits e ORDER BY e.sort_order
    `).all();
    if (exhibits.length === 0) {
      console.log('演目がありません。');
      break;
    }
    for (const e of exhibits) {
      console.log(`\n[${e.id}] 番線${e.platform}  順${e.sort_order}`);
      console.log(`  車両: ${e.vehicle}`);
      console.log(`  区間: ${e.route.replace(/<br>/g, ' / ')}`);
      console.log(`  音:   ${e.sound_label.replace(/<br>/g, ' / ')}`);
      console.log(`  写真: ${e.image ?? '(なし)'}`);
      console.log(`  音声: ${e.sound}`);
      if (e.marquee_count > 0) {
        const texts = db.prepare('SELECT text, color, mode, blink FROM marquee_texts WHERE exhibit_id = ? ORDER BY sort_order').all(e.id);
        for (const t of texts) {
          console.log(`  お知らせ: "${t.text.slice(0, 40)}${t.text.length > 40 ? '…' : ''}" (${t.color}${t.mode ? ', marquee' : ''}${t.blink ? ', blink' : ''})`);
        }
      }
    }
    const settings = db.prepare('SELECT key, value FROM settings ORDER BY key').all();
    console.log('\n--- 全体設定 ---');
    for (const s of settings) {
      console.log(`  ${s.key}: ${s.value}`);
    }
    break;
  }

  case 'add': {
    const a = parseArgs();
    const required = ['id', 'platform', 'vehicle', 'route', 'sound-label', 'sound'];
    for (const key of required) {
      if (!a[key]) {
        console.error(`--${key} が指定されていません。`);
        usage();
        process.exit(1);
      }
    }
    const id = a.id;
    const platform = Number(a.platform);
    if (!Number.isInteger(platform) || platform < 0 || platform > 99) {
      console.error('platform は 0〜99 の整数を指定してください。');
      process.exit(1);
    }
    const existing = db.prepare('SELECT 1 FROM exhibits WHERE id = ?').get(id);
    if (existing) {
      console.error(`id "${id}" は既に存在します。`);
      process.exit(1);
    }
    const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM exhibits').get().m;

    const transaction = db.transaction(() => {
      db.prepare(`
        INSERT INTO exhibits (id, platform, vehicle, route, sound_label, image, sound, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, platform, a.vehicle, a.route, a['sound-label'], a.image ?? null, a.sound, maxOrder + 1);

      if (a['marquee-text']) {
        db.prepare(`
          INSERT INTO marquee_texts (exhibit_id, text, color, mode, blink, sort_order)
          VALUES (?, ?, ?, ?, ?, 0)
        `).run(id, a['marquee-text'], a['marquee-color'] ?? 'white', a['marquee-mode'] ?? null, a['marquee-blink'] ? 1 : 0);
      }
    });
    transaction();
    console.log(`演目 "${id}" を追加しました。`);
    break;
  }

  case 'remove': {
    const id = args[0];
    if (!id) {
      console.error('id を指定してください。');
      usage();
      process.exit(1);
    }
    const result = db.prepare('DELETE FROM exhibits WHERE id = ?').run(id);
    if (result.changes === 0) {
      console.error(`id "${id}" が見つかりません。`);
      process.exit(1);
    }
    console.log(`演目 "${id}" を削除しました。`);
    break;
  }

  case 'set': {
    const a = parseArgs();
    if (!a.key || a.value === undefined) {
      console.error('--key と --value を指定してください。');
      usage();
      process.exit(1);
    }
    let jsonValue;
    try {
      jsonValue = JSON.parse(a.value);
    } catch {
      jsonValue = a.value;
    }
    db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run(a.key, JSON.stringify(jsonValue));
    console.log(`設定 "${a.key}" を更新しました。`);
    break;
  }

  case 'get': {
    const a = parseArgs();
    if (a.key) {
      const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(a.key);
      if (!row) {
        console.error(`設定 "${a.key}" が見つかりません。`);
        process.exit(1);
      }
      console.log(row.value);
    } else {
      const rows = db.prepare('SELECT key, value FROM settings ORDER BY key').all();
      for (const r of rows) {
        console.log(`${r.key}: ${r.value}`);
      }
    }
    break;
  }

  default:
    usage();
    if (command) process.exit(1);
}

db.close();
