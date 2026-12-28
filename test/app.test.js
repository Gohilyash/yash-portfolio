import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/app.js';
import { openStore } from '../server/db.js';

const dir = mkdtempSync(join(tmpdir(), 'portfolio-')), PASSWORD = 'a-long-test-password';
let store, server, base, sid = '';
const call = async (method, path, body, headers = {}) => {
  const r = await fetch(base + path, { method, headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), cookie: sid, ...headers }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
  const text = await r.text(); let json; try { json = JSON.parse(text); } catch {}
  return { status: r.status, text, json, headers: r.headers };
};
before(async () => {
  store = openStore(dir); store.setPassword(PASSWORD);
  server = createApp(store, dir).listen(0); await new Promise(r => server.once('listening', r));
  base = `http://localhost:${server.address().port}`;
});
after(() => { server.close(); server.closeAllConnections(); store.close(); rmSync(dir, { recursive: true }); });

test('public page shows the projects', async () => {
  const r = await call('GET', '/');
  assert.equal(r.status, 200);
  for (const name of ['AJL', 'MSRDC', 'NDLS']) assert.match(r.text, new RegExp(name));
});
test('every admin route is closed without a login', async () => {
  for (const [m, p] of [['GET', 'state'], ['GET', 'preview'], ['PUT', 'draft'], ['POST', 'publish'], ['GET', 'versions'], ['POST', 'versions/1/restore'], ['GET', 'messages'], ['DELETE', 'messages/1'], ['PUT', 'resume'], ['DELETE', 'resume'], ['POST', 'password']])
    assert.equal((await call(m, '/api/admin/' + p)).status, 401, `${m} ${p}`);
});
test('source files and the database are not served', async () => {
  for (const p of ['/data/portfolio.db', '/server/app.js', '/package.json', '/.env', '/%2e%2e/package.json', '/shared/..%2fpackage.json']) assert.notEqual((await call('GET', p)).status, 200, p);
});
test('login needs the right password, a safe connection and the same site', async () => {
  assert.equal((await call('POST', '/api/login', { password: 'wrong' })).status, 401);
  assert.equal((await call('POST', '/api/login', { password: PASSWORD }, { 'X-Forwarded-Host': 'example.com' })).status, 403);
  assert.equal((await call('POST', '/api/login', { password: PASSWORD }, { Origin: 'https://evil.example' })).status, 403);
  const r = await call('POST', '/api/login', { password: PASSWORD });
  assert.equal(r.status, 200);
  const c = r.headers.get('set-cookie'); assert.match(c, /HttpOnly/); assert.match(c, /SameSite=Strict/);
  sid = c.split(';')[0];
  const https = await call('POST', '/api/login', { password: PASSWORD }, { 'X-Forwarded-Host': 'example.com', 'X-Forwarded-Proto': 'https' });
  assert.match(https.headers.get('set-cookie'), /Secure/);
});
test('a draft stays private until it is published, and text is escaped', async () => {
  const s = (await call('GET', '/api/admin/state')).json;
  s.content.projects.items[1].role = '<script>alert(1)</script>';
  const saved = await call('PUT', '/api/admin/draft', { rev: s.rev, content: s.content });
  assert.equal(saved.status, 200); assert.equal(saved.json.changed, true);
  assert.doesNotMatch((await call('GET', '/')).text, /alert\(1\)/);
  assert.equal((await call('PUT', '/api/admin/draft', { rev: s.rev, content: s.content })).status, 409, 'old revision');
  assert.equal((await call('POST', '/api/admin/publish', { rev: saved.json.rev })).json.changed, false);
  const page = (await call('GET', '/')).text;
  assert.match(page, /&lt;script&gt;alert\(1\)/); assert.doesNotMatch(page, /<script>alert/);
});
test('an older version can be restored', async () => {
  const v = (await call('GET', '/api/admin/versions')).json; assert.equal(v.length, 2);
  const r = await call('POST', `/api/admin/versions/${v[1].id}/restore`, {});
  assert.equal(r.json.content.projects.items[1].role, ''); assert.equal(r.json.changed, true);
});
test('bad links and broken CSS are refused', async () => {
  const s = (await call('GET', '/api/admin/state')).json;
  s.content.contact.github = 'javascript:alert(1)'; s.content.look.css = '</style>';
  const r = await call('PUT', '/api/admin/draft', { rev: s.rev, content: s.content });
  assert.deepEqual(r.json.errors.map(e => e.path), ['contact.github', 'look.css']);
});
test('messages arrive, bots are ignored, and floods are stopped', async () => {
  const m = { name: 'Asha', email: 'asha@example.com', body: 'Hello' };
  assert.equal((await call('POST', '/api/messages', { ...m, email: 'nope' })).status, 400);
  await call('POST', '/api/messages', { ...m, website: 'spam' });
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/api/messages', m)).status, 200);
  assert.equal((await call('POST', '/api/messages', m)).status, 429);
  const rows = (await call('GET', '/api/admin/messages')).json; assert.equal(rows.length, 5);
  assert.equal((await call('PATCH', `/api/admin/messages/${rows[0].id}`, { read: true })).json.unread, 4);
  assert.equal((await call('DELETE', `/api/admin/messages/${rows[1].id}`)).json.unread, 3);
});
test('only a PDF is accepted as a resume', async () => {
  assert.equal((await call('PUT', '/api/admin/resume', 'hello', { 'Content-Type': 'application/pdf' })).status, 400);
  assert.equal((await call('PUT', '/api/admin/resume', '%PDF-1.7 test', { 'Content-Type': 'application/pdf' })).status, 200);
  assert.equal((await call('GET', '/resume.pdf')).status, 200);
  await call('DELETE', '/api/admin/resume'); assert.equal((await call('GET', '/resume.pdf')).status, 404);
});
test('changing the password ends other sessions', async () => {
  const old = sid;
  assert.equal((await call('POST', '/api/admin/password', { current: PASSWORD, next: 'short' })).status, 400);
  const r = await call('POST', '/api/admin/password', { current: PASSWORD, next: 'another-long-password' });
  assert.equal(r.status, 200);
  assert.equal((await call('GET', '/api/admin/state')).status, 401, 'old session');
  sid = r.headers.get('set-cookie').split(';')[0]; assert.notEqual(sid, old);
  assert.equal((await call('POST', '/api/admin/logout', {})).status, 200);
  assert.equal((await call('GET', '/api/admin/state')).status, 401, 'after logout');
});
test('repeated wrong passwords are locked out', async () => {
  for (let i = 0; i < 5; i++) await call('POST', '/api/login', { password: 'wrong' });
  assert.equal((await call('POST', '/api/login', { password: 'another-long-password' })).status, 429);
});
