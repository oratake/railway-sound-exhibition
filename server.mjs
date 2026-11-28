import { fileURLToPath } from 'node:url';
import express from 'express';
import Database from 'better-sqlite3';
import multer from 'multer';
import { existsSync, mkdirSync, unlinkSync, renameSync } from 'node:fs';
import path from 'node:path';

const dbPath = fileURLToPath(new URL('./db/exhibition.sqlite', import.meta.url));
if (!existsSync(dbPath)) {
  console.error('DBファイルが見つかりません。`npm run migrate` を実行してください。');
  process.exit(1);
}

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const app = express();
app.use(express.json());
const dist = fileURLToPath(new URL('./dist/', import.meta.url));
const mediaDir = path.join(dist, 'media');
mkdirSync(mediaDir, { recursive: true });

// ─── Upload ───

const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif']);
const AUDIO_EXTS = new Set(['.mp3']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, mediaDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const name = `upload_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;
    cb(null, name);
  }
});

const upload = multer({
  storage,
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (IMAGE_EXTS.has(ext) || AUDIO_EXTS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`許可されていないファイル形式: ${ext}（画像: jpg/png/webp/avif、音声: mp3）`));
    }
  },
  limits: { fileSize: 50 * 1024 * 1024 }
});

app.post('/api/admin/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'ファイルが送信されていません' });
  }
  res.json({ path: `media/${req.file.filename}` });
});

app.post('/api/admin/media/rename', (req, res) => {
  const { from, to } = req.body;
  if (!from || !to) {
    return res.status(400).json({ error: 'from と to を指定してください' });
  }
  const src = path.join(dist, from);
  const dest = path.join(dist, to);
  if (!existsSync(src)) {
    return res.status(404).json({ error: `ファイルが見つかりません: ${from}` });
  }
  if (existsSync(dest)) {
    return res.status(409).json({ error: `ファイルが既に存在します: ${to}` });
  }
  renameSync(src, dest);
  res.json({ path: to });
});

// ─── Read: /api/config (used by main app) ───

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

// ─── Admin: /api/admin ───

function deleteMediaFile(relPath) {
  if (!relPath) return;
  const abs = path.join(dist, relPath);
  if (existsSync(abs)) {
    unlinkSync(abs);
  }
}

app.get('/api/admin/exhibits', (_req, res) => {
  const exhibits = db.prepare(`
    SELECT e.*,
      (SELECT json_group_array(json_object(
        'id', t.id,
        'text', t.text,
        'color', t.color,
        'mode', t.mode,
        'blink', t.blink,
        'sort_order', t.sort_order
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
    settings,
    exhibits: exhibits.map(e => ({
      id: e.id,
      platform: e.platform,
      vehicle: e.vehicle,
      route: e.route,
      soundLabel: e.sound_label,
      image: e.image,
      sound: e.sound,
      sortOrder: e.sort_order,
      marquee: typeof e.marquee_texts === 'string' ? JSON.parse(e.marquee_texts) : (e.marquee_texts ?? [])
    }))
  });
});

app.post('/api/admin/exhibits', (req, res) => {
  const { id, platform, vehicle, route, soundLabel, image, sound, marquee } = req.body;
  if (!id || platform === undefined || !vehicle || !route || !soundLabel || !sound) {
    return res.status(400).json({ error: 'id, platform, vehicle, route, soundLabel, sound は必須です' });
  }
  const existing = db.prepare('SELECT 1 FROM exhibits WHERE id = ?').get(id);
  if (existing) {
    return res.status(409).json({ error: `id "${id}" は既に存在します` });
  }
  const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM exhibits').get().m;

  const transaction = db.transaction(() => {
    db.prepare(`
      INSERT INTO exhibits (id, platform, vehicle, route, sound_label, image, sound, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, platform, vehicle, route, soundLabel, image ?? null, sound, maxOrder + 1);

    if (Array.isArray(marquee)) {
      marquee.forEach((t, i) => {
        db.prepare(`
          INSERT INTO marquee_texts (exhibit_id, text, color, mode, blink, sort_order)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(id, t.text, t.color ?? 'white', t.mode ?? null, t.blink ? 1 : 0, i);
      });
    }
  });
  transaction();
  res.status(201).json({ ok: true });
});

app.put('/api/admin/exhibits/:id', (req, res) => {
  const { id } = req.params;
  const { platform, vehicle, route, soundLabel, image, sound, marquee, sortOrder } = req.body;
  const existing = db.prepare('SELECT image, sound FROM exhibits WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: `id "${id}" が見つかりません` });
  }

  const transaction = db.transaction(() => {
    db.prepare(`
      UPDATE exhibits SET platform = ?, vehicle = ?, route = ?, sound_label = ?, image = ?, sound = ?, sort_order = ?
      WHERE id = ?
    `).run(platform, vehicle, route, soundLabel, image ?? null, sound, sortOrder, id);

    if (Array.isArray(marquee)) {
      db.prepare('DELETE FROM marquee_texts WHERE exhibit_id = ?').run(id);
      marquee.forEach((t, i) => {
        db.prepare(`
          INSERT INTO marquee_texts (exhibit_id, text, color, mode, blink, sort_order)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(id, t.text, t.color ?? 'white', t.mode ?? null, t.blink ? 1 : 0, i);
      });
    }
  });
  transaction();

  // Delete replaced media files
  if (existing.image && existing.image !== image) deleteMediaFile(existing.image);
  if (existing.sound && existing.sound !== sound) deleteMediaFile(existing.sound);

  res.json({ ok: true });
});

app.delete('/api/admin/exhibits/:id', (req, res) => {
  const { id } = req.params;
  const existing = db.prepare('SELECT image, sound FROM exhibits WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: `id "${id}" が見つかりません` });
  }
  const result = db.prepare('DELETE FROM exhibits WHERE id = ?').run(id);
  if (result.changes === 0) {
    return res.status(404).json({ error: `id "${id}" が見つかりません` });
  }
  deleteMediaFile(existing.image);
  deleteMediaFile(existing.sound);
  res.json({ ok: true });
});

app.post('/api/admin/exhibits/:id/move', (req, res) => {
  const { id } = req.params;
  const { direction } = req.body;
  if (direction !== -1 && direction !== 1) {
    return res.status(400).json({ error: 'direction は -1 または 1 です' });
  }
  const current = db.prepare('SELECT sort_order FROM exhibits WHERE id = ?').get(id);
  if (!current) {
    return res.status(404).json({ error: `id "${id}" が見つかりません` });
  }
  const target = db.prepare(
    direction === 1
      ? 'SELECT id, sort_order FROM exhibits WHERE sort_order = ? ORDER BY sort_order ASC LIMIT 1'
      : 'SELECT id, sort_order FROM exhibits WHERE sort_order = ? ORDER BY sort_order DESC LIMIT 1'
  ).get(current.sort_order + direction);
  if (!target) return res.json({ ok: true });

  const transaction = db.transaction(() => {
    db.prepare('UPDATE exhibits SET sort_order = ? WHERE id = ?').run(target.sort_order, id);
    db.prepare('UPDATE exhibits SET sort_order = ? WHERE id = ?').run(current.sort_order, target.id);
  });
  transaction();
  res.json({ ok: true });
});

app.get('/api/admin/settings', (_req, res) => {
  const settings = Object.fromEntries(
    db.prepare('SELECT key, value FROM settings').all()
      .map(row => [row.key, JSON.parse(row.value)])
  );
  res.json(settings);
});

app.put('/api/admin/settings', (req, res) => {
  const entries = Object.entries(req.body);
  const upsert = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  const transaction = db.transaction(() => {
    for (const [key, value] of entries) {
      upsert.run(key, JSON.stringify(value));
    }
  });
  transaction();
  res.json({ ok: true });
});

app.use(express.static(dist));

// Error handler (multer fileFilter errors etc.)
app.use((err, _req, res, _next) => {
  const status = err.status || 400;
  res.status(status).json({ error: err.message || 'Internal error' });
});

app.listen(Number(process.env.PORT ?? 3000), process.env.HOST ?? '0.0.0.0', () => {
  console.log('鉄道音展示アプリを起動しました');
});
