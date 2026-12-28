// Writes a consistent copy of the live database, keeps the newest 14, and prints the file path.
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { openStore } from '../server/db.js';

const dataDir = process.env.DATA_DIR || './data', dir = join(dataDir, 'backups');
mkdirSync(dir, { recursive: true });
const file = join(dir, `portfolio-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
openStore(dataDir).backupTo(file);
readdirSync(dir).filter(f => f.endsWith('.db')).sort().slice(0, -14).forEach(f => rmSync(join(dir, f)));
console.log(file);
