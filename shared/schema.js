// One description of everything that can be edited.
// The admin console builds its forms from it, and the server checks every save against it.
// To add a field: add it here, give it a value in server/seed.js, and show it in server/render.js.

const text = (label, max = 160, extra = {}) => ({ type: 'text', label, max, ...extra });
const area = (label, max = 1200, extra = {}) => ({ type: 'area', label, max, ...extra });
const url = label => ({ type: 'url', label, max: 400 });
const list = (label, noun, fields, max = 40) => ({ type: 'list', label, noun, fields, max });
const head = { nav: text('Menu label', 24, { required: true }), heading: text('Heading', 100, { required: true }), intro: area('Intro', 400) };

export const SECTION_IDS = ['projects', 'infra', 'pipeline', 'stack', 'lab', 'contact'];

export const SCHEMA = {
  site: { label: 'Top of page', fields: {
    name: text('Your name', 40, { required: true, help: 'Each word goes on its own line.' }),
    tagline: text('One line about you', 160),
    footer: text('Footer text', 160),
    title: text('Browser tab title', 70, { required: true }),
    description: area('Description for Google and link previews', 300)
  } },
  projects: { label: 'Projects', fields: { ...head,
    items: list('Projects', 'project', {
      name: text('Project name', 60, { required: true }),
      about: area('About the project', 600),
      role: text('My role'), work: area('What I did'), tools: text('Tools', 300), result: area('Result', 600), link: url('Link')
    })
  } },
  infra: { label: 'Infra work', fields: { ...head,
    items: list('Areas of work', 'area', { title: text('Title', 80, { required: true }), text: area('Text', 500) }),
    note: text('Small note under the section', 200)
  } },
  pipeline: { label: 'Pipeline', fields: { ...head,
    items: list('Steps', 'step', { title: text('Title', 60, { required: true }), text: area('Text', 300), code: area('Command', 600, { mono: true }) }, 12)
  } },
  stack: { label: 'Tools', fields: { ...head,
    using: text('Title for tools you use', 80), learning: text('Title for tools you are learning', 80), next: text('Title for tools that come next', 80),
    items: list('Tools', 'tool', {
      name: text('Name', 40, { required: true }),
      level: { type: 'select', label: 'Level', options: { using: 'I use it', learning: 'I am learning it', next: 'Comes next' } },
      text: area('What it does', 300)
    }, 80),
    note: text('Small note under the section', 200)
  } },
  lab: { label: 'Lab', fields: { ...head,
    items: list('Lab builds', 'build', {
      title: text('Title', 80, { required: true }),
      status: { type: 'select', label: 'Status', options: { planned: 'Planned', building: 'Building now', done: 'Done' } },
      text: area('Text', 500), steps: text('Steps, separated by commas', 300), link: url('Link, such as the GitHub repo')
    })
  } },
  contact: { label: 'Contact', fields: { ...head,
    email: { type: 'email', label: 'Email', max: 120 }, github: url('GitHub'), linkedin: url('LinkedIn'),
    form: { type: 'bool', label: 'Show the message form' },
    note: text('Small note under the section', 200)
  } },
  look: { label: 'Look', fields: {
    main: { type: 'color', label: 'Main colour' }, dark: { type: 'color', label: 'Dark colour' }, accent: { type: 'color', label: 'Accent colour' },
    sections: { type: 'order', label: 'Sections: order and visibility' },
    css: area('Custom CSS', 20000, { mono: true, help: 'Added after the built-in styles. Leave empty if unsure.' })
  } }
};

const check = {
  url: v => !v || /^https?:\/\/[^\s"'<>]+$/i.test(v) || 'Start the link with https://',
  email: v => !v || /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(v) || 'Enter a full email address',
  color: v => /^#[0-9a-f]{6}$/i.test(v) || 'Use a colour such as #ffb700'
};

function cleanField(f, v, path, errors) {
  const fail = message => { errors.push({ path, message }); };
  if (f.type === 'bool') return v === true;
  if (f.type === 'select') return Object.hasOwn(f.options, v) ? v : Object.keys(f.options)[0];
  if (f.type === 'order') {
    const seen = new Map((Array.isArray(v) ? v : []).filter(x => SECTION_IDS.includes(x?.id)).map(x => [x.id, { id: x.id, visible: x.visible !== false }]));
    for (const id of SECTION_IDS) if (!seen.has(id)) seen.set(id, { id, visible: true });
    return [...seen.values()];
  }
  if (f.type === 'list') {
    const rows = Array.isArray(v) ? v : [];
    if (rows.length > f.max) fail(`Keep this to ${f.max} or fewer`);
    return rows.slice(0, f.max).map((row, i) => cleanFields(f.fields, row, `${path}.${i}`, errors));
  }
  const s = typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim() : '';
  if (f.required && !s) fail('Fill this in');
  if (s.length > f.max) fail(`Keep this under ${f.max} characters`);
  const result = check[f.type]?.(s);
  if (typeof result === 'string') fail(result);
  if (path === 'look.css' && s.includes('</')) fail('CSS cannot contain "</"');
  return s;
}
function cleanFields(fields, value, path, errors) {
  const out = {};
  for (const [key, f] of Object.entries(fields)) out[key] = cleanField(f, value?.[key], path ? `${path}.${key}` : key, errors);
  return out;
}
export function clean(content) {
  const errors = [], value = {};
  for (const [key, group] of Object.entries(SCHEMA)) value[key] = cleanFields(group.fields, content?.[key], key, errors);
  return { value, errors };
}
