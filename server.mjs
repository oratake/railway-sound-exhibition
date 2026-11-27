import { fileURLToPath } from 'node:url';
import express from 'express';

const app = express();
const dist = fileURLToPath(new URL('./dist/', import.meta.url));
app.get('/api/config', (_req, res) => res.sendFile('api/config.json', { root: dist }));
app.use(express.static(dist));
app.listen(Number(process.env.PORT ?? 3000), process.env.HOST ?? '0.0.0.0', () => {
  console.log('鉄道音展示アプリを起動しました');
});
