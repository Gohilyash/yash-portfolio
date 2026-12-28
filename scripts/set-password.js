// Sets the admin password and logs out every session. Reads one line: typed, or piped in.
import { createInterface } from 'node:readline';
import { openStore } from '../server/db.js';

const rl = createInterface({ input: process.stdin });
if (process.stdin.isTTY) process.stdout.write('New admin password (12 or more characters, shown as you type): ');
rl.once('line', line => {
  rl.close();
  try { openStore(process.env.DATA_DIR || './data').setPassword(line); console.log('Password saved.'); process.exit(0); }
  catch (e) { console.error(e.message); process.exit(1); }
});
