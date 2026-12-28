// Turns saved content into the public page. Every value goes through esc().
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const each = (rows, fn) => rows.map(fn).join('');
const para = (cls, v) => v ? `<p class="${cls}">${esc(v)}</p>` : '';
const out = (href, label, cls = '') => href ? `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${label}</a>` : '';
const top = s => `<h2>${esc(s.heading)}</h2>${para('lead', s.intro)}`;
const COLOURS = ['var(--pink)', 'var(--gold)', '#7df0c8', '#8f7bff'];

const SECTIONS = {
  projects: s => {
    let opened = false; // the first project with details starts open
    return top(s) + `<div class="jobs">${each(s.items, (j, i) => {
    const facts = [['My role', j.role], ['What I did', j.work], ['Tools', j.tools], ['Result', j.result]].filter(f => f[1]);
    if (!facts.length && !j.about && !j.link) return `<div class="job"><h3><span class="big">${esc(j.name)}</span></h3></div>`;
    const open = !opened; opened = true;
    return `<div class="job"><h3><button class="big" aria-expanded="${open}" aria-controls="job-${i}"><span>${esc(j.name)}</span><i></i></button></h3>
      <div class="more" id="job-${i}"${open ? '' : ' hidden'}><div class="pad">${para('about', j.about)}${facts.length ? `<dl>${each(facts, f => `<div><dt>${f[0]}</dt><dd>${esc(f[1])}</dd></div>`)}</dl>` : ''}${out(j.link, 'Open project link', 'btn on-bg')}</div></div></div>`;
    })}</div>`;
  },

  infra: s => top(s) + `<ul class="duty">${each(s.items, d => `<li><h3>${esc(d.title)}</h3><p>${esc(d.text)}</p></li>`)}</ul>${para('note', s.note)}`,

  pipeline: s => top(s) + `<ol class="pipe" id="pipe">${each(s.items, p => `<li><div><h3>${esc(p.title)}</h3><p>${esc(p.text)}</p></div>${p.code ? `<pre><code>${esc(p.code)}</code></pre>` : ''}</li>`)}</ol>`,

  stack: s => top(s) + `<div class="panels" id="panels">${each([['using', ''], ['learning', 'half'], ['next', 'none']], ([level, cls], g) => {
    const tools = s.items.filter(t => t.level === level);
    return tools.length ? `<div class="panel"><h3>${esc(s[level])}</h3><div class="ports ${cls}">${each(tools, (t, i) =>
      `<button class="port" aria-pressed="false" data-text="${esc(t.text)}"><span class="jack"><span class="plug" style="--c:${COLOURS[(g + i) % 4]}"></span></span><span class="tool">${esc(t.name)}</span></button>`)}</div></div>` : '';
  })}</div>${para('note', s.note)}`,

  lab: s => top(s) + `<ol class="labs">${each(s.items, b => `<li><div><h3>${esc(b.title)}</h3><p class="status ${b.status}">${{ planned: 'Planned', building: 'Building now', done: 'Done' }[b.status]}</p>${para('', b.text)}${b.link ? `<p>${out(b.link, 'See the code')}</p>` : ''}</div>
    <div class="flow">${each(b.steps.split(',').map(x => x.trim()).filter(Boolean), x => `<span>${esc(x)}</span>`)}</div></li>`)}</ol>`,

  contact: (s, x) => top(s) + (s.email ? `<a class="mail" id="mail" href="mailto:${esc(s.email)}">${esc(s.email)}</a>` : '') +
    `<div class="row">${s.email ? '<button class="btn f" id="copy">Copy email</button>' : ''}${out(s.github, 'GitHub', 'btn')}${out(s.linkedin, 'LinkedIn', 'btn')}${x.resume ? '<a class="btn" href="/resume.pdf">Download resume</a>' : ''}</div>` +
    (s.form ? `<form id="msg"><label>Your name<input id="msg-name" name="name" autocomplete="name" maxlength="80" required></label>
      <label>Your email<input id="msg-email" name="email" type="email" autocomplete="email" maxlength="120" required></label>
      <label class="wide">Message<textarea id="msg-body" name="body" rows="5" maxlength="3000" required></textarea></label>
      <label class="trap" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
      <div class="wide row"><button class="btn f">Send message</button><p id="msg-said" role="status"></p></div></form>` : '') + para('note', s.note)
};

const NODES = [1, 2, 3, 4];
const rack = `<div class="stage"><p class="say" id="say" aria-live="polite">Go on, pull a server out of the rack. The twelve coloured pods will find a new home.</p>
<div class="rack" id="rack"><div class="u sw">${'<i></i>'.repeat(9)}<b>Switch</b></div><div class="u gap"></div>
${each(NODES, n => `<button class="u srv" aria-pressed="false" data-n="${n}"><span><span class="led"></span>node-${n}</span><span class="slots"></span><span class="act">Pull out</span></button>`)}
<div class="u disk">${'<i></i>'.repeat(6)}<b>Storage</b></div><div class="u sw ups"><s></s><b>Battery backup</b></div><svg class="cab" id="cab" aria-hidden="true"></svg></div></div>`;

export function renderSite(c, { resume = false, preview = false } = {}) {
  const shown = c.look.sections.filter(s => s.visible).map(s => s.id);
  const words = c.site.name.split(/\s+/), longest = Math.max(4, ...words.map(w => [...w].length));
  const first = shown.find(id => id !== 'contact');
  const link = id => `<a href="#${id}">${esc(c[id].nav)}</a>`;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(c.site.title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="${esc(c.site.description)}">
<meta property="og:title" content="${esc(c.site.title)}"><meta property="og:description" content="${esc(c.site.description)}"><meta property="og:type" content="website">
${preview ? '<meta name="robots" content="noindex">' : ''}<link rel="icon" href="/icon.svg"><link rel="stylesheet" href="/font/standard.css"><link rel="stylesheet" href="/site.css">
<style>:root{--gold:${esc(c.look.main)};--indigo:${esc(c.look.dark)};--pink:${esc(c.look.accent)}}
${c.look.css}</style></head><body>
<header class="hero" id="top"><div class="in"><nav aria-label="Main"><a href="#top">${esc(c.site.name)}</a>${each(shown, link)}</nav>
<div class="who"><h1 aria-label="${esc(c.site.name)}" style="--n:${longest}">${each(words, w => `<span class="word" aria-hidden="true">${each([...w], l => `<span class="l">${esc(l)}</span>`)}</span>`)}</h1>
<p>${esc(c.site.tagline)}</p><div>${first ? `<a class="btn f" href="#${first}">See ${esc(c[first].nav.toLowerCase())}</a>` : ''}${shown.includes('contact') ? '<a class="btn" href="#contact">Get in touch</a>' : ''}</div></div>
${rack}</div></header>
<main>${each(shown, id => `<section class="band" id="${id}"><div class="in">${SECTIONS[id](c[id], { resume })}</div></section>`)}</main>
<footer><div class="in"><p>${esc(c.site.footer)}</p><a href="#top">Back to top</a></div></footer>
<script src="/gsap/gsap.min.js"></script><script src="/gsap/ScrollTrigger.min.js"></script><script src="/site.js"></script></body></html>`;
}
