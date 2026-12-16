// Consistent copy of the live database, safe while the app runs.
// Usage (in the container): node server/backup.mjs /data/backup.db
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const target = process.argv[2];
if (!target) {
  console.error('Usage: node server/backup.mjs <target file>');
  process.exit(1);
}
if (fs.existsSync(target)) {
  console.error(`${target} already exists.`);
  process.exit(1);
}
const db = new DatabaseSync(path.join(process.env.DATA_DIR || 'data', 'tarefas.db'), { readOnly: true });
db.prepare('VACUUM INTO ?').run(target);
db.close();
console.log(`Wrote ${target}`);
