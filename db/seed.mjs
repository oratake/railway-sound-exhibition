import Database from 'better-sqlite3';
import { parse } from 'yaml';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dbPath = fileURLToPath(new URL('./exhibition.sqlite', import.meta.url));
if (!existsSync(dbPath)) {
  console.error('DBファイルがありません。先に `npm run migrate` を実行してください。');
  process.exit(1);
}

const db = new Database(dbPath);
db.pragma('foreign_keys = ON');

// Read YAML source file
const yamlPath = fileURLToPath(new URL('../exhibition.yaml', import.meta.url));
if (!existsSync(yamlPath)) {
  console.error('exhibition.yaml が見つかりません。移行元ファイルを確認してください。');
  process.exit(1);
}
const config = parse(await readFile(yamlPath, 'utf8'));

const transaction = db.transaction(() => {
  // Clear existing data
  db.exec('DELETE FROM marquee_texts; DELETE FROM exhibits; DELETE FROM settings;');

  // Insert global settings
  const setSetting = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)');
  const globalKeys = ['playbackOrder', 'audioStartDelay', 'playbackEndDelay', 'flap', 'imageTransitionDelay', 'contentTransition', 'audio'];
  for (const key of globalKeys) {
    if (config[key] !== undefined) {
      setSetting.run(key, JSON.stringify(config[key]));
    }
  }

  // Insert exhibits and their marquee texts
  const insertExhibit = db.prepare(`
    INSERT INTO exhibits (id, platform, vehicle, route, sound_label, image, sound, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertMarquee = db.prepare(`
    INSERT INTO marquee_texts (exhibit_id, text, color, mode, blink, sort_order)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const exhibits = config.exhibits ?? [];
  exhibits.forEach((ex, i) => {
    insertExhibit.run(
      ex.id,
      ex.platform,
      ex.vehicle,
      ex.route,
      ex.soundLabel,
      ex.image ?? null,
      ex.sound,
      i
    );
    const texts = ex.marquee?.texts ?? [];
    texts.forEach((t, j) => {
      insertMarquee.run(
        ex.id,
        t.text,
        t.color ?? 'white',
        t.mode ?? null,
        t.blink ? 1 : 0,
        j
      );
    });
  });
});

transaction();

const exhibitCount = db.prepare('SELECT COUNT(*) AS n FROM exhibits').get().n;
const marqueeCount = db.prepare('SELECT COUNT(*) AS n FROM marquee_texts').get().n;
const settingCount = db.prepare('SELECT COUNT(*) AS n FROM settings').get().n;
db.close();

console.log(`インポート完了: 演目 ${exhibitCount} 件, お知らせ ${marqueeCount} 件, 設定 ${settingCount} 件`);
console.log('exhibition.yaml は移行が完了したので削除できます。');
