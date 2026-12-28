// Sets the admin password and logs out every session. Reads one line: typed, or piped in.
// With --check it changes nothing, and succeeds only if a password is already set.
import { createInterface } from 'node:readline';
import { openStore } from '../server/db.js';

const store = openStore(process.env.DATA_DIR || './data');
if (process.argv.includes('--check')) process.exit(store.hasPassword() ? 0 : 1);

const rl = createInterface({ input: process.stdin });
if (process.stdin.isTTY) process.stdout.write('New admin password (12 or more characters, shown as you type): ');
rl.once('line', line => {
  rl.close();
  try { store.setPassword(line); console.log('Password saved.'); process.exit(0); }
  catch (e) { console.error(e.message); process.exit(1); }
});
