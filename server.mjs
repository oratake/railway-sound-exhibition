import { fileURLToPath } from 'node:url';
import express from 'express';
import Database from 'better-sqlite3';
import { existsSync } from 'node:fs';

const dbPath = fileURLToPath(new URL('./db/exhibition.sqlite', import.meta.url));
if (!existsSync(dbPath)) {
  console.error('DBファイルが見つかりません。`npm run migrate` を実行してください。');
  process.exit(1);
}

const db = new Database(dbPath, { readonly: true });
db.pragma('foreign_keys = ON');

const app = express();
const dist = fileURLToPath(new URL('./dist/', import.meta.url));

app.get('/api/config', (_req, res) => {
  const exhibits = db.prepare(`
    SELECT e.*,
      (SELECT json_group_array(json_object(
        'text', t.text,
        'color', t.color,
        'mode', t.mode,
        'blink', t.blink
      ) ORDER BY t.sort_order)
       FROM marquee_texts t WHERE t.exhibit_id = e.id
      ) AS marquee_texts
    FROM exhibits e
    ORDER BY e.sort_order
  `).all();

  const settings = Object.fromEntries(
    db.prepare('SELECT key, value FROM settings').all()
      .map(row => [row.key, JSON.parse(row.value)])
  );

  res.json({
    ...settings,
    exhibits: exhibits.map(e => ({
      id: e.id,
      platform: e.platform,
      vehicle: e.vehicle,
      route: e.route,
      soundLabel: e.sound_label,
      image: e.image,
      sound: e.sound,
      marquee: {
        type: settings.marqueeType ?? 'sequential',
        texts: typeof e.marquee_texts === 'string' ? JSON.parse(e.marquee_texts) : (e.marquee_texts ?? [])
      }
    }))
  });
});

app.use(express.static(dist));
app.listen(Number(process.env.PORT ?? 3000), process.env.HOST ?? '0.0.0.0', () => {
  console.log('鉄道音展示アプリを起動しました');
});
