import express from 'express';
import { existsSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clean } from '../shared/schema.js';
import { countRequests } from './metrics.js';
import { renderSite } from './render.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const modules = join(root, 'node_modules');

// Counts attempts per visitor in memory. Enough for one server.
function limiter(max, minutes) {
  const hits = new Map();
  const fresh = ip => (hits.get(ip) ?? []).filter(t => t > Date.now() - minutes * 6e4);
  return {
    full: ip => fresh(ip).length >= max,
    hit(ip) { if (hits.size > 5000) hits.clear(); hits.set(ip, [...fresh(ip), Date.now()]); },
    clear: ip => hits.delete(ip)
  };
}

export function createApp(store, dataDir) {
  const app = express();
  const resume = resolve(dataDir, 'resume.pdf');
  const logins = limiter(5, 15), notes = limiter(5, 60);
  app.disable('x-powered-by');
  app.set('trust proxy', ['loopback', 'linklocal', 'uniquelocal']); // Nginx on the private Docker network

  app.use(countRequests);
  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'",
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
    });
    if (req.secure) res.set('Strict-Transport-Security', 'max-age=15552000');
    // Refuse changes sent from another website
    if (!['GET', 'HEAD'].includes(req.method)) {
      let from = null;
      try { from = req.get('origin') && new URL(req.get('origin')).host; } catch { from = 'invalid'; }
      if (from && from !== req.host) return res.status(403).json({ error: 'This request came from another site.' });
    }
    next();
  });

  // ---------- Public ----------
  app.get('/healthz', (req, res) => res.json({ ok: store.ping() }));
  app.get('/', (req, res) => res.set('Cache-Control', 'no-cache').send(renderSite(store.live(), { resume: existsSync(resume) })));
  app.get('/resume.pdf', (req, res) => existsSync(resume) ? res.sendFile(resume, { dotfiles: 'allow', headers: { 'Cache-Control': 'no-cache' } }) : res.status(404).send('No resume yet.'));
  app.use('/gsap', express.static(join(modules, 'gsap/dist'), { maxAge: '7d' }));
  app.use('/font', express.static(join(modules, '@fontsource-variable/anek-latin'), { maxAge: '7d' }));
  app.use('/shared', express.static(join(root, 'shared')));
  app.use(express.static(join(root, 'public'), { extensions: ['html'], redirect: false }));

  const json = express.json({ limit: '1mb' });
  app.post('/api/messages', json, (req, res) => {
    const { name, email, body, website } = req.body ?? {};
    if (website) return res.json({ ok: true }); // hidden field: only bots fill it in
    const ok = (v, max) => typeof v === 'string' && v.trim() && v.length <= max;
    if (!store.live().contact.form) return res.status(404).json({ error: 'The message form is closed.' });
    if (!ok(name, 80) || !ok(email, 120) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || !ok(body, 3000)) return res.status(400).json({ error: 'Fill in your name, a full email address and a message.' });
    if (notes.full(req.ip)) return res.status(429).json({ error: 'That is a lot of messages. Try again in an hour.' });
    notes.hit(req.ip);
    store.addMessage({ name: name.trim(), email: email.trim(), body: body.trim() });
    res.json({ ok: true });
  });

  // ---------- Login ----------
  const cookie = req => /(?:^|;\s*)sid=([0-9a-f]{64})(?:;|$)/.exec(req.get('cookie') ?? '')?.[1];
  const local = req => ['localhost', '127.0.0.1', '[::1]'].includes(req.hostname);
  const options = req => ({ httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/' });
  app.post('/api/login', json, (req, res) => {
    if (!req.secure && !local(req)) return res.status(403).json({ error: 'Open the admin over https, or through an SSH tunnel. Plain http would expose your password.' });
    if (!store.hasPassword()) return res.status(409).json({ error: 'No admin password is set yet. Run the set-password command in the README.' });
    if (logins.full(req.ip)) return res.status(429).json({ error: 'Too many wrong passwords. Try again in 15 minutes.' });
    if (!store.checkPassword(req.body?.password)) { logins.hit(req.ip); return res.status(401).json({ error: 'Wrong password.' }); }
    logins.clear(req.ip);
    const s = store.newSession();
    res.cookie('sid', s.token, { ...options(req), maxAge: s.maxAge }).json({ ok: true });
  });

  // ---------- Admin: everything below needs a login ----------
  const admin = express.Router();
  admin.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (store.hasSession(cookie(req))) return next();
    res.status(401).json({ error: 'Log in first.' });
  });
  admin.use(json);
  const state = () => ({ ...store.draft(), unread: store.unread(), resume: existsSync(resume) });
  const id = req => Number.parseInt(req.params.id, 10) || 0;

  admin.get('/state', (req, res) => res.json(state()));
  admin.get('/preview', (req, res) => res.send(renderSite(store.draft().content, { resume: existsSync(resume), preview: true })));
  admin.put('/draft', (req, res) => {
    const { value, errors } = clean(req.body?.content);
    if (errors.length) return res.status(400).json({ error: 'Some fields need fixing.', errors });
    if (!store.saveDraft(value, Number(req.body.rev))) return res.status(409).json({ error: 'The draft changed in another tab. Reload this page to get it.' });
    res.json(state());
  });
  admin.post('/publish', (req, res) => {
    if (Number(req.body?.rev) !== store.draft().rev) return res.status(409).json({ error: 'The draft changed in another tab. Reload this page to get it.' });
    store.publish(); res.json(state());
  });
  admin.get('/versions', (req, res) => res.json(store.versions()));
  admin.post('/versions/:id/restore', (req, res) => store.restore(id(req)) ? res.json(state()) : res.status(404).json({ error: 'That version is gone.' }));
  admin.get('/messages', (req, res) => res.json(store.messages()));
  admin.patch('/messages/:id', (req, res) => res.status(store.markMessage(id(req), req.body?.read === true) ? 200 : 404).json({ unread: store.unread() }));
  admin.delete('/messages/:id', (req, res) => res.status(store.deleteMessage(id(req)) ? 200 : 404).json({ unread: store.unread() }));
  admin.put('/resume', express.raw({ type: 'application/pdf', limit: '10mb' }), (req, res) => {
    if (!Buffer.isBuffer(req.body) || req.body.subarray(0, 5).toString() !== '%PDF-') return res.status(400).json({ error: 'Choose a PDF file.' });
    writeFileSync(resume + '.new', req.body); renameSync(resume + '.new', resume);
    res.json(state());
  });
  admin.delete('/resume', (req, res) => { rmSync(resume, { force: true }); res.json(state()); });
  admin.post('/password', (req, res) => {
    if (logins.full(req.ip)) return res.status(429).json({ error: 'Too many wrong passwords. Try again in 15 minutes.' });
    if (!store.checkPassword(req.body?.current)) { logins.hit(req.ip); return res.status(403).json({ error: 'The current password is wrong.' }); }
    try { store.setPassword(req.body?.next); } catch (e) { return res.status(400).json({ error: e.message }); }
    const s = store.newSession();
    res.cookie('sid', s.token, { ...options(req), maxAge: s.maxAge }).json({ ok: true });
  });
  admin.post('/logout', (req, res) => { store.endSession(cookie(req)); res.clearCookie('sid', options(req)).json({ ok: true }); });
  app.use('/api/admin', admin);

  app.use((req, res) => res.status(404).send('Page not found.'));
  app.use((err, req, res, next) => {
    const status = err.status >= 400 && err.status < 500 ? err.status : 500;
    if (status === 500) console.error(err);
    if (res.headersSent) return next(err);
    res.status(status).json({ error: status === 413 ? 'That file is too large.' : status === 500 ? 'The server hit an error. Check its logs.' : 'That request could not be read.' });
  });
  return app;
}
