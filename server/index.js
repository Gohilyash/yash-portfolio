import { createApp } from './app.js';
import { openStore } from './db.js';
import { serveMetrics } from './metrics.js';

const dataDir = process.env.DATA_DIR || './data';
const port = Number(process.env.PORT) || 8080;
const store = openStore(dataDir);
const server = createApp(store, dataDir).listen(port, () => {
  console.log(`Portfolio running on port ${port}`);
  if (!store.hasPassword()) console.log('No admin password yet. Run: npm run set-password');
});
if (process.env.METRICS_PORT) serveMetrics(Number(process.env.METRICS_PORT));
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => {
  server.close(() => { store.close(); process.exit(0); });
  server.closeIdleConnections();
  setTimeout(() => process.exit(0), 5000).unref();
});
