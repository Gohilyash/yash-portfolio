// Numbers for Prometheus. Served on a separate port that Nginx never exposes.
import { createServer } from 'node:http';
import client from 'prom-client';

client.collectDefaultMetrics();
const requests = new client.Counter({ name: 'http_requests_total', help: 'Requests answered', labelNames: ['method', 'status'] });
const duration = new client.Histogram({ name: 'http_request_duration_seconds', help: 'Time to answer', buckets: [.005, .01, .025, .05, .1, .25, .5, 1, 2.5] });

export function countRequests(req, res, next) {
  if (req.path === '/healthz') return next();
  const done = duration.startTimer();
  res.on('finish', () => { done(); requests.inc({ method: req.method, status: res.statusCode }); });
  next();
}

export const serveMetrics = port => createServer(async (req, res) => {
  res.setHeader('Content-Type', client.register.contentType);
  res.end(await client.register.metrics());
}).listen(port);
