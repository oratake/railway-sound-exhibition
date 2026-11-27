import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { parse } from 'yaml';

const config = parse(await readFile(new URL('./exhibition.yaml', import.meta.url), 'utf8'));
await mkdir(new URL('./dist/api/', import.meta.url), { recursive: true });
await writeFile(new URL('./dist/api/config.json', import.meta.url), JSON.stringify(config, null, 2));
