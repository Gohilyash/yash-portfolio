{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const G = window.gsap, ST = window.ScrollTrigger, calm = matchMedia('(prefers-reduced-motion:reduce)').matches, move = G && !calm;
if (G && ST) G.registerPlugin(ST);

/* projects: open and close */
$$('.job button').forEach(b => {
  const more = document.getElementById(b.getAttribute('aria-controls')), name = $('span', b);
  if (b.getAttribute('aria-expanded') === 'true') name.style.setProperty('--w', 112);
  b.addEventListener('click', () => {
    const open = b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', open);
    if (!move) { more.hidden = !open; name.style.setProperty('--w', open ? 112 : 82); return; }
    const from = open ? 0 : more.offsetHeight;
    more.hidden = false;
    G.to(name, { '--w': open ? 112 : 82, duration: .5, ease: 'power3.out' });
    G.fromTo(more, { height: from }, { height: open ? more.scrollHeight : 0, duration: .4, ease: 'power3.inOut', overwrite: true, onComplete() { more.hidden = !open; more.style.height = ''; ST?.refresh(); } });
  });
});

/* contact */
const mail = $('#mail');
$('#copy')?.addEventListener('click', async e => {
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText(mail.textContent); b.textContent = 'Email copied'; }
  catch { getSelection().selectAllChildren(mail); b.textContent = 'Selected, press Ctrl+C'; }
  setTimeout(() => b.textContent = 'Copy email', 2200);
});
$('#msg')?.addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.currentTarget, said = $('#msg-said'), send = $('button', form);
  send.disabled = true; said.textContent = 'Sending';
  try {
    const r = await fetch('/api/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    const d = await r.json();
    said.textContent = r.ok ? 'Message sent. Thank you.' : d.error;
    if (r.ok) form.reset();
  } catch { said.textContent = 'Not sent. Check your connection and try again.'; }
  send.disabled = false;
});

/* patch panel */
const ports = $$('.port');
if (ports.length) {
  const tell = document.createElement('p'), b = document.createElement('b');
  tell.className = 'tell'; tell.setAttribute('aria-live', 'polite');
  const pick = p => {
    ports.forEach(x => x.setAttribute('aria-pressed', x === p));
    b.textContent = $('.tool', p).textContent + '. ';
    tell.replaceChildren(b, p.dataset.text); p.closest('.panel').append(tell);
  };
  ports.forEach(p => p.addEventListener('click', () => {
    pick(p);
    if (move) { G.fromTo($('.plug', p), { y: -34 }, { y: 0, duration: .5, ease: 'back.out(2.5)' }); G.fromTo(tell, { scaleY: .7, transformOrigin: 'top' }, { scaleY: 1, duration: .3 }); }
  }));
  pick(ports[0]);
}

/* rack: pods move when a node is pulled */
const srv = $$('.srv'), say = $('#say'), pods = [];
srv.forEach(s => $('.slots', s).innerHTML = '<i></i>'.repeat(6));
for (let i = 0; i < 12; i++) { const p = document.createElement('span'); p.className = 'pod ' + ['', 'b', 'c'][i % 3]; pods.push(p); $('.slots', srv[i % 4]).children[Math.floor(i / 4)].append(p); }
const out = s => s.getAttribute('aria-pressed') === 'true', count = s => $$('.pod', s).length;
const put = (p, s) => [...$('.slots', s).children].find(x => !x.firstChild).append(p);
const least = () => srv.filter(s => !out(s)).sort((a, b) => count(a) - count(b))[0];
const fly = change => {
  const from = pods.map(p => p.getBoundingClientRect());
  if (G) G.set(pods, { x: 0, y: 0 });
  change();
  if (move) pods.forEach((p, i) => {
    const r = p.getBoundingClientRect(), x = from[i].x - r.x, y = from[i].y - r.y;
    if (Math.abs(x) + Math.abs(y) > 2) G.fromTo(p, { x, y }, { x: 0, y: 0, duration: .75, delay: (i % 4) * .07, ease: 'power3.inOut', overwrite: true });
  });
};
let intro;
srv.forEach(s => s.addEventListener('click', () => {
  intro?.progress(1);
  const n = 'node-' + s.dataset.n, label = $('.act', s);
  if (!out(s)) {
    if (srv.filter(out).length === 2) { say.textContent = 'Not that one. Two nodes must stay in to hold all twelve pods.'; if (move) G.fromTo(s, { x: -7 }, { x: 0, duration: .6, ease: 'elastic.out(1.4,.2)' }); return; }
    const moved = count(s);
    fly(() => { s.setAttribute('aria-pressed', 'true'); $$('.pod', s).forEach(p => put(p, least())); });
    label.textContent = 'Put back';
    if (G) G.to(s, { xPercent: innerWidth < 820 ? -5 : -11, rotation: -2.5, duration: calm ? 0 : .6, ease: 'back.out(1.6)', overwrite: true });
    say.textContent = `${n} is out. ${moved} pods moved, and all twelve are still running. Kubernetes does this for real.`;
  } else {
    if (G) G.to(s, { xPercent: 0, x: 0, rotation: 0, duration: calm ? 0 : .45, ease: 'power3.out', overwrite: true });
    fly(() => {
      s.setAttribute('aria-pressed', 'false');
      for (;;) { const m = srv.filter(x => !out(x)).sort((a, b) => count(b) - count(a))[0]; if (count(m) - count(s) < 2) break; put($$('.pod', m).pop(), s); }
    });
    label.textContent = 'Pull out'; say.textContent = `${n} is back in the rack, and the pods are spread out again.`;
  }
}));
const cab = $('#cab'), rack = $('#rack'), cols = ['var(--pink)', 'var(--gold)', '#7df0c8', '#8f7bff'];
const wires = () => {
  const r = rack.getBoundingClientRect(), jacks = $$('.sw i').filter(x => x.offsetWidth);
  if (jacks.length <= srv.length) return; // page is hidden
  cab.innerHTML = srv.map((s, i) => {
    const p = jacks[i + 1].getBoundingClientRect(), x = p.x - r.x + p.width / 2, y = p.y - r.y + 9, side = i % 2 ? r.width - 13 : 13;
    return `<path pathLength="1" style="stroke:${cols[i]}" d="M${x} ${y}C${x} ${y + 58} ${side} ${y + 26} ${side} ${y + 74}L${side} ${s.offsetTop + s.offsetHeight / 2}"/>`;
  }).join('');
};
wires(); new ResizeObserver(wires).observe(rack);

/* pipeline cable */
const pipe = $('#pipe'), steps = pipe ? $$('li', pipe) : [];
if (steps.length) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = '<path style="stroke:var(--edge)"/><path style="stroke:var(--pink)"/><g></g><rect width="30" height="22" x="-15" y="-11" rx="4" style="fill:var(--gold);stroke:var(--indigo)" stroke-width="4"/>';
  pipe.append(svg);
  const [base, lit] = $$('path', svg), pack = $('rect', svg); let len = 0, prog = move && ST ? 0 : 1;
  const run = p => {
    prog = p; lit.style.strokeDashoffset = len * (1 - p);
    const q = lit.getPointAtLength(len * p); pack.setAttribute('transform', `translate(${q.x} ${q.y})`);
    steps.forEach(l => l.classList.toggle('on', q.y >= l.offsetTop + l.offsetHeight / 2 - 24));
  };
  const lay = () => {
    const w = svg.clientWidth || 80, ys = steps.map(l => l.offsetTop + l.offsetHeight / 2); let d = `M${w / 2} 0`, py = 0, px = w / 2;
    ys.forEach((y, i) => { const x = i % 2 ? w - 14 : 14, m = (py + y) / 2; d += `C${px} ${m} ${x} ${m} ${x} ${y}`; px = x; py = y; });
    base.setAttribute('d', d); lit.setAttribute('d', d); len = lit.getTotalLength(); lit.style.strokeDasharray = len;
    $('g', svg).innerHTML = ys.map((y, i) => `<circle cx="${i % 2 ? w - 14 : 14}" cy="${y}" r="10" style="fill:var(--indigo)" stroke="#fff" stroke-width="4"/>`).join('');
    run(prog);
  };
  lay(); new ResizeObserver(lay).observe(pipe);
  if (move && ST) { const st = { v: 0 }; G.to(st, { v: 1, ease: 'none', onUpdate: () => run(st.v), scrollTrigger: { trigger: pipe, start: 'top 65%', end: 'bottom 70%', scrub: .5 } }); }
}

if (move && ST) {
  /* headings stretch as they pass: Anek Latin is a variable-width typeface */
  $$('h2').forEach(h => G.fromTo(h, { '--w': '78%' }, { '--w': '108%', ease: 'none', scrollTrigger: { trigger: h, start: 'top bottom', end: 'top 35%', scrub: .4 } }));
  $$('.ports').forEach(p => { const q = $$('.plug', p).filter(x => x.offsetWidth); if (q.length) G.from(q, { y: -40, duration: .45, stagger: .06, ease: 'back.out(2)', scrollTrigger: { trigger: p, start: 'top 80%' } }); });
  intro = G.timeline().from(srv, { x: -90, duration: .6, stagger: .09, ease: 'back.out(1.3)', clearProps: 'transform' })
    .fromTo('#cab path', { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: .8, stagger: .1, ease: 'power2.inOut' }, .35)
    .from(pods, { scale: 0, duration: .35, stagger: .035, ease: 'back.out(3)' }, .7);
  const L = $$('h1 .l'), hero = $('.hero');
  G.fromTo(L, { '--w': 75, '--g': 300 }, { '--w': 88, '--g': 800, duration: .9, stagger: .06, ease: 'power3.out' });
  hero.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    L.forEach(s => { const r = s.getBoundingClientRect(), k = Math.max(0, 1 - Math.hypot(e.clientX - r.x - r.width / 2, e.clientY - r.y - r.height / 2) / 320); G.to(s, { '--w': 84 + k * 30, '--g': 800 - k * 420, duration: .5, overwrite: 'auto' }); });
  });
  hero.addEventListener('pointerleave', () => G.to(L, { '--w': 88, '--g': 800, duration: .6, overwrite: 'auto' }));
  document.fonts?.ready.then(() => ST.refresh());
}
}
