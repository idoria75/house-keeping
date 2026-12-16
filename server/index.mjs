// Entry point. Settings come from the environment (see .env.example).
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.mjs';
import { createApp } from './app.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

function need(name, minLength = 1) {
  const v = process.env[name];
  if (!v || v.length < minLength) {
    console.error(`${name} is missing or shorter than ${minLength} characters. See .env.example.`);
    process.exit(1);
  }
  return v;
}

const port = Number(process.env.PORT || 8100);
const dataDir = process.env.DATA_DIR || path.join(here, '..', 'data');
const staticDir = process.env.STATIC_DIR || path.join(here, '..', 'web', 'dist');

fs.mkdirSync(dataDir, { recursive: true });
const store = openDb(path.join(dataDir, 'tarefas.db'), path.join(here, 'seed-tasks.json'));

const server = createApp({
  store,
  passwords: { ivan: need('IVAN_PASSWORD', 8), thai: need('THAI_PASSWORD', 8) },
  secret: need('SESSION_SECRET', 32),
  staticDir,
});

server.listen(port, () => console.log(`tarefas listening on :${port}`));

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, async () => {
    await server.shutdown();
    store.close();
    process.exit(0);
  });
}
