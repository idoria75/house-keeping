// Forgotten password: go back to the one in .env and end that person's sessions.
// Usage (in the container): node server/reset-password.mjs ivan|thai
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';

const user = process.argv[2];
if (!['ivan', 'thai'].includes(user)) {
  console.error('Usage: node server/reset-password.mjs ivan|thai');
  process.exit(1);
}
const db = new DatabaseSync(path.join(process.env.DATA_DIR || 'data', 'tarefas.db'));
db.exec('PRAGMA busy_timeout = 5000');
db.prepare(
  `INSERT INTO users (name, pass_hash, version, changed_at) VALUES (?, NULL, 1, ?)
   ON CONFLICT (name) DO UPDATE SET pass_hash = NULL, version = version + 1, changed_at = excluded.changed_at`,
).run(user, new Date().toISOString());
db.close();
console.log(`${user}: password reset to the one in .env; open sessions ended.`);
