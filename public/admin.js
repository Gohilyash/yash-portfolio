import { SCHEMA, clean } from '/shared/schema.js';

const $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };
const status = $('#status'), main = $('#main'), frame = $('#preview');
let S, tab = 'site', timer, saving = Promise.resolve(), edits = 0, saved = 0;

async function api(method, path, body, type = 'application/json') {
  let r;
  try { r = await fetch('/api/' + path, { method, headers: body === undefined ? {} : { 'Content-Type': type }, body: type === 'application/json' && body !== undefined ? JSON.stringify(body) : body }); }
  catch { throw new Error('Cannot reach the server. Your last change is still on this page.'); }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== 'login') showLogin();
  if (!r.ok) throw Object.assign(new Error(d.error || `The server answered ${r.status}.`), { errors: d.errors });
  return d;
}
const say = (text, bad = false) => { status.textContent = text; status.className = bad ? 'bad' : ''; };
const when = t => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const describe = () => { say(S.changed ? 'Draft saved. Not published yet.' : `Live since ${when(S.publishedAt)}`); $('#publish').disabled = !S.changed; };

// ---------- Saving: each edit saves the draft after a short pause, one request at a time ----------
function edited() { edits++; say('Saving'); $('#publish').disabled = true; clearTimeout(timer); timer = setTimeout(save, 700); }
function save() { clearTimeout(timer); return saving = saving.then(saveNow); }
async function saveNow() {
  if (saved === edits) return true;
  const at = edits, { value, errors } = clean(S.content);
  showErrors(errors);
  if (errors.length) { say('Not saved: fix the marked fields.', true); return false; }
  try {
    const d = await api('PUT', 'admin/draft', { rev: S.rev, content: value });
    saved = at;
    S = { ...d, content: S.content }; // keep the object the form fields write to
    if (saved === edits) describe();
    refresh(); return true;
  } catch (e) { say(e.message, true); if (e.errors) showErrors(e.errors); return false; }
}
function showErrors(errors) {
  document.querySelectorAll('.err').forEach(n => n.remove());
  document.querySelectorAll('[aria-invalid]').forEach(n => n.removeAttribute('aria-invalid'));
  let elsewhere = null;
  for (const e of errors) {
    const box = document.querySelector(`[data-path="${e.path}"]`);
    if (!box) { elsewhere ??= e; continue; }
    for (let d = box.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
    box.querySelector('input,textarea')?.setAttribute('aria-invalid', 'true');
    box.append(el('p', { className: 'bad err', textContent: e.message }));
  }
  if (elsewhere) main.prepend(el('p', { className: 'bad err', textContent: `${SCHEMA[elsewhere.path.split('.')[0]].label}: ${elsewhere.message}` }));
}
addEventListener('beforeunload', e => { if (saved !== edits) e.preventDefault(); });

// ---------- Preview ----------
function refresh(hash) {
  if (!frame.offsetWidth) return;
  let y = 0; try { y = frame.contentWindow.scrollY; } catch {}
  frame.onload = () => { const w = frame.contentWindow, target = hash && w.document.getElementById(hash); target ? target.scrollIntoView() : w.scrollTo(0, hash ? 0 : y); };
  frame.src = '/api/admin/preview';
}

// ---------- Forms, built from shared/schema.js ----------
let ids = 0;
function field(f, obj, key, path, onName) {
  const id = 'f' + ++ids, box = el('div', { className: 'field' }); box.dataset.path = path;
  if (f.type === 'list') { box.append(el('strong', { textContent: f.label }), list(f, obj, key, path)); return box; }
  if (f.type === 'order') { box.append(el('strong', { textContent: f.label }), order(obj, key)); return box; }
  if (f.type === 'bool') {
    const c = el('input', { id, type: 'checkbox', checked: obj[key] }); c.onchange = () => { obj[key] = c.checked; edited(); };
    box.append(el('label', { className: 'check' }, c, f.label)); return box;
  }
  let input;
  if (f.type === 'select') { input = el('select', { id }); for (const [v, t] of Object.entries(f.options)) input.append(el('option', { value: v, textContent: t })); }
  else if (f.type === 'area') input = el('textarea', { id, rows: f.mono ? 4 : 3, className: f.mono ? 'mono' : '', spellcheck: !f.mono });
  else input = el('input', { id, type: f.type === 'color' ? 'color' : 'text', inputMode: { url: 'url', email: 'email' }[f.type] ?? '' });
  input.value = obj[key];
  input.addEventListener('input', () => { obj[key] = input.value; onName?.(); edited(); });
  box.append(el('label', { htmlFor: id, textContent: f.label }), input, ...(f.help ? [el('small', { textContent: f.help })] : []));
  return box;
}
const swap = (a, i, j) => { [a[i], a[j]] = [a[j], a[i]]; edited(); };
const blank = fields => Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.type === 'select' ? Object.keys(f.options)[0] : f.type === 'bool' ? false : '']));

function list(f, obj, key, path) {
  const wrap = el('div'), rows = obj[key], nameKey = Object.keys(f.fields)[0];
  const draw = openAt => {
    wrap.replaceChildren(...rows.map((row, i) => {
      const title = el('summary'), name = () => title.textContent = row[nameKey] || `New ${f.noun}`; name();
      const body = el('div', {}, ...Object.entries(f.fields).map(([k, x]) => field(x, row, k, `${path}.${i}.${k}`, k === nameKey ? name : null)));
      const remove = el('button', { type: 'button', className: 'danger', textContent: 'Remove' });
      remove.onclick = () => { if (remove.dataset.sure) { rows.splice(i, 1); edited(); draw(); } else { remove.dataset.sure = 1; remove.textContent = `Remove this ${f.noun} for good?`; } };
      body.append(el('div', { className: 'tools' },
        el('button', { type: 'button', textContent: 'Move up', disabled: i === 0, onclick() { swap(rows, i, i - 1); draw(i - 1); } }),
        el('button', { type: 'button', textContent: 'Move down', disabled: i === rows.length - 1, onclick() { swap(rows, i, i + 1); draw(i + 1); } }), remove));
      return el('details', { className: 'item', open: i === openAt }, title, body);
    }), el('button', { type: 'button', textContent: `Add ${f.noun}`, disabled: rows.length >= f.max, onclick() {
      rows.push(blank(f.fields)); draw(rows.length - 1); wrap.querySelector('details[open] input').focus();
      // saved once the name is typed
    } }));
  };
  draw(); return wrap;
}
function order(obj, key) {
  const wrap = el('div'), rows = obj[key];
  const draw = () => wrap.replaceChildren(...rows.map((r, i) => {
    const c = el('input', { type: 'checkbox', checked: r.visible, onchange() { r.visible = c.checked; edited(); } });
    return el('div', { className: 'line' }, el('label', { className: 'check' }, c, SCHEMA[r.id].label),
      el('button', { type: 'button', textContent: 'Up', ariaLabel: `Move ${SCHEMA[r.id].label} up`, disabled: i === 0, onclick() { swap(rows, i, i - 1); draw(); } }),
      el('button', { type: 'button', textContent: 'Down', ariaLabel: `Move ${SCHEMA[r.id].label} down`, disabled: i === rows.length - 1, onclick() { swap(rows, i, i + 1); draw(); } }));
  }));
  draw(); return wrap;
}

// ---------- Messages, history, settings ----------
const guard = fn => async (...a) => { try { await fn(...a); } catch (e) { say(e.message, true); } };
const PAGES = {
  messages: { label: 'Messages', async open(box) {
    const rows = await api('GET', 'admin/messages');
    if (!rows.length) box.append(el('p', { textContent: 'No messages yet. They arrive here when someone uses the form on your site.' }));
    for (const m of rows) box.append(el('article', { className: 'msg' + (m.is_read ? '' : ' new') },
      el('strong', { textContent: m.name }), el('div', {}, el('a', { href: 'mailto:' + encodeURIComponent(m.email).replace('%40', '@'), textContent: m.email }), `, ${when(m.created_at)}`), el('p', { textContent: m.body }),
      el('div', { className: 'tools' },
        el('button', { textContent: m.is_read ? 'Mark as new' : 'Mark as read', onclick: guard(async () => { S.unread = (await api('PATCH', `admin/messages/${m.id}`, { read: !m.is_read })).unread; show('messages'); }) }),
        el('button', { className: 'danger', textContent: 'Delete', onclick: guard(async e => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Delete for good?'; return; } S.unread = (await api('DELETE', `admin/messages/${m.id}`)).unread; show('messages'); }) }))));
  } },
  history: { label: 'History', async open(box) {
    box.append(el('p', { textContent: 'Each publish is kept, up to 100. Restoring one replaces your draft. The live site changes only when you publish.' }));
    (await api('GET', 'admin/versions')).forEach((v, i) => box.append(el('div', { className: 'line' }, el('span', { textContent: when(v.created_at) + (i ? '' : ' (live now)') }),
      el('button', { textContent: 'Restore to draft', onclick: guard(async () => { if (!await save()) return; load(await api('POST', `admin/versions/${v.id}/restore`)); show('history'); refresh(); }) }))));
  } },
  settings: { label: 'Settings', open(box) {
    const file = el('input', { type: 'file', accept: 'application/pdf', id: 'resume' });
    file.onchange = guard(async () => { if (!file.files[0]) return; const d = await api('PUT', 'admin/resume', file.files[0], 'application/pdf'); S.resume = d.resume; show('settings'); refresh(); say('Resume is live.'); });
    box.append(el('section', { className: 'box' }, el('h3', { textContent: 'Resume' }),
      el('p', { textContent: S.resume ? 'A resume is on your site. Choosing a new PDF replaces it right away.' : 'Choose a PDF of up to 10 MB. The download button appears on your site right away.' }), file,
      S.resume ? el('button', { className: 'danger', textContent: 'Remove resume', onclick: guard(async () => { S.resume = (await api('DELETE', 'admin/resume')).resume; show('settings'); refresh(); say('Resume removed.'); }) }) : null));

    const load1 = el('input', { type: 'file', accept: 'application/json', id: 'import' });
    load1.onchange = guard(async () => {
      let content; try { content = JSON.parse(await load1.files[0].text()); } catch { throw new Error('That file is not a content export.'); }
      if (!content?.site?.name) throw new Error('That file is not a content export.');
      if (!await save()) return;
      load(await api('PUT', 'admin/draft', { rev: S.rev, content })); refresh();
    });
    box.append(el('section', { className: 'box' }, el('h3', { textContent: 'Copy of your content' }),
      el('button', { textContent: 'Download content', onclick() { const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(S.content, null, 2)], { type: 'application/json' })), download: 'portfolio-content.json' }); a.click(); URL.revokeObjectURL(a.href); } }),
      el('p', { textContent: 'Load a downloaded copy into the draft:' }), load1));

    const cur = el('input', { type: 'password', id: 'cur', autocomplete: 'current-password', required: true }), next = el('input', { type: 'password', id: 'next', autocomplete: 'new-password', minLength: 12, required: true });
    box.append(el('form', { className: 'box', onsubmit: guard(async e => { e.preventDefault(); await api('POST', 'admin/password', { current: cur.value, next: next.value }); e.target.reset(); say('Password changed. Other devices are logged out.'); }) },
      el('h3', { textContent: 'Password' }), el('div', { className: 'field' }, el('label', { htmlFor: 'cur', textContent: 'Current password' }), cur),
      el('div', { className: 'field' }, el('label', { htmlFor: 'next', textContent: 'New password, 12 or more characters' }), next), el('button', { textContent: 'Change password' })));
    box.append(el('section', { className: 'box' }, el('button', { textContent: 'Log out', onclick: guard(async () => { if (!await save()) return; await api('POST', 'admin/logout'); location.reload(); }) })));
  } }
};

// ---------- Screens ----------
function tabs() {
  $('#tabs').replaceChildren(...[...Object.entries(SCHEMA), ...Object.entries(PAGES)].map(([k, p]) => {
    const b = el('button', { type: 'button', onclick: () => show(k, true) }, p.label, k === 'messages' && S.unread ? el('b', { textContent: S.unread }) : null);
    if (k === tab) b.setAttribute('aria-current', 'page'); return b;
  }));
}
async function show(k, jump) {
  tab = k; tabs();
  const box = el('div', {}, el('h2', { textContent: (SCHEMA[k] ?? PAGES[k]).label }));
  main.replaceChildren(box); main.scrollTop = 0;
  if (SCHEMA[k]) {
    for (const [key, f] of Object.entries(SCHEMA[k].fields)) box.append(field(f, S.content[k], key, `${k}.${key}`));
    if (jump) refresh(k === 'site' || k === 'look' ? 'top' : k);
  } else await guard(PAGES[k].open)(box);
}
function load(d) { S = d; edits = saved = 0; describe(); tabs(); }
function showLogin() { $('#app').hidden = true; $('#login').hidden = false; $('#password').focus(); }
async function start() {
  load(await api('GET', 'admin/state'));
  $('#login').hidden = true; $('#app').hidden = false; show(tab, true);
}
$('#publish').onclick = guard(async () => { if (!await save()) return; const d = await api('POST', 'admin/publish', { rev: S.rev }); S = { ...d, content: S.content }; describe(); if (tab === 'history') show('history'); });
$('#login').onsubmit = async e => {
  e.preventDefault(); const said = $('#login-said'); said.textContent = '';
  try {
    await api('POST', 'login', { password: $('#password').value }); $('#password').value = '';
    // After an expired session, keep unsaved edits instead of loading over them
    if (S && saved !== edits) { $('#login').hidden = true; $('#app').hidden = false; save(); } else await start();
  } catch (err) { said.textContent = err.message; }
};
start().catch(e => { showLogin(); if (e.message !== 'Log in first.') $('#login-said').textContent = e.message; });
