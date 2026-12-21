import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import * as icons from 'simple-icons';
import subsetFont from 'subset-font';
import { dayMs, languageShares, sampleData, streaks } from './data-view.mjs';

const root = new URL('../', import.meta.url);
const config = JSON.parse(await readFile(new URL('profile/config.json', root)));
const fetched = await readFile(new URL('profile/data/github.json', root), 'utf8').then(JSON.parse).catch(error => {
  if (error.code !== 'ENOENT') throw error;
});
const data = fetched?.username === config.username ? fetched : sampleData();
const font = await readFile(new URL('profile/JetBrainsMono-Regular.ttf', root));
const cardsDir = new URL('profile/cards/', root);
const number = new Intl.NumberFormat('en-US');
const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]);
const safeColor = color => /^#[0-9a-f]{6}$/i.test(color);
const dayLabel = date => dateFormat.format(new Date(date));
const dateRange = days => days.length ? `${dayLabel(days[0].date)} – ${dayLabel(days.at(-1).date)}` : 'No active days';
const logDates = [...config.about].sort((a, b) => b.date.localeCompare(a.date));
const sizes = { full: 1280, half: 630, button: 300 };

if (!/^[A-Z]{1,8}$/i.test(config.name)) throw new Error('Use 1–8 letters A–Z for the pixel name.');
if (!safeColor(config.accent)) throw new Error('Expected a six-digit accent hex color.');
if (config.stack.length > 16 || config.projects.length !== 4 || config.links.length !== 4) throw new Error('Use up to 16 stack tiles, four projects, and four links.');
for (const { url } of [...config.projects, ...config.links]) {
  if (!['https:', 'mailto:'].includes(new URL(url).protocol)) throw new Error('Use an HTTPS or email link.');
}

function mix(first, second, weight) {
  const a = first.slice(1).match(/../g).map(hex => parseInt(hex, 16));
  const b = second.slice(1).match(/../g).map(hex => parseInt(hex, 16));
  return '#' + a.map((channel, i) => Math.round(channel * (1 - weight) + b[i] * weight).toString(16).padStart(2, '0')).join('');
}

function palette(dark) {
  const accent = config.accent;
  const base = dark ? '#07130E' : '#F4FBF7';
  const ink = dark ? '#E3F8ED' : '#102C21';
  const edge = mix(base, accent, dark ? .27 : .25);
  const shades = dark ?
    [mix(base, accent, .14), mix(base, accent, .34), mix(base, accent, .57), accent, mix(accent, ink, .46)] :
    [mix(base, accent, .10), mix(base, accent, .34), mix(base, accent, .61), accent, mix(accent, ink, .64)];
  return {
    base, ink, edge, shades, accent,
    muted: dark ? '#9ABCA9' : '#49685B',
    label: mix(accent, ink, dark ? .36 : .71),
    portrait: Array.from({ length: 7 }, (_, i) => mix(base, dark ? mix(accent, ink, .45) : mix(accent, ink, .83), .20 + i * .13)),
    language: [...shades.slice(1), mix(ink, accent, .30), mix(ink, edge, .52)].reverse()
  };
}

const photo = sharp(await readFile(new URL(config.photo.path, root))).rotate();
if (config.photo.crop) photo.extract(config.photo.crop);
photo.resize(40, 40, { fit: 'cover' }).flatten({ background: '#101410' }).ensureAlpha();
if (config.photo.outline) {
  const points = config.photo.outline.map(([x, y]) => `${Number(x)},${Number(y)}`).join(' ');
  photo.composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><polygon points="${points}"/></svg>`), blend: 'dest-in' }]);
}
const pixels = await photo.raw().toBuffer();

const glyphs = {
  A: 'ehhvhhh', B: 'uhhuhhu', C: 'fgggggf', D: 'uhhhhhu', E: 'vgguggv', F: 'vgguggg',
  G: 'fggnhhf', H: 'hhhvhhh', I: 'v44444v', J: '72222ic', K: 'hikokih', L: 'ggggggv',
  M: 'hrlhhhh', N: 'hpljhhh', O: 'ehhhhhe', P: 'uhhuggg', Q: 'ehhhlid', R: 'uhhukih',
  S: 'fgge11u', T: 'v444444', U: 'hhhhhhe', V: 'hhhhha4', W: 'hhhhhqr',
  X: 'hha4ahh', Y: 'hha4444', Z: 'v1248gv'
};

const css = `
  text{font-family:CardMono,monospace}
  .a{transform-box:fill-box;transform-origin:center}
  .idle{opacity:.17}
  @media(prefers-reduced-motion:no-preference){
    .pop{animation:pop 12s var(--d,0s) infinite both}
    .flip{animation:flip 12s var(--d,0s) infinite both}
    .drop{animation:drop 12s var(--d,0s) infinite both}
    .sweep{animation:sweep 12s infinite both}
    .idle{animation:idle 12s infinite both}
  }
  @keyframes pop{0%,3%,86%,100%{opacity:0;transform:scale(.35)} 11%,80%{opacity:1;transform:scale(1)}}
  @keyframes flip{0%,3%,86%,100%{opacity:0;transform:scaleX(.06)} 12%,80%{opacity:1;transform:scaleX(1)}}
  @keyframes drop{0%,3%{opacity:0;transform:translateY(-22px)} 11%,80%{opacity:1;transform:translateY(0)} 86%,100%{opacity:0;transform:translateY(8px)}}
  @keyframes sweep{0%,19%{opacity:0;transform:translateX(0)} 22%,28%{opacity:.65} 34%,100%{opacity:0;transform:translateX(840px)}}
  @keyframes idle{0%,10%,88%,100%{opacity:.85} 23%,79%{opacity:.17}}
  .sweep{opacity:0}
`;

function rect(x, y, width, height, color, radius = 0, animation = '', delay = 0) {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${color}"${animation ? ` class="a ${animation}" style="--d:${delay.toFixed(2)}s"` : ''}/>`;
}

function square(x, y, size, color, animation = '', delay = 0) {
  return rect(x, y, size, size, color, 2, animation, delay);
}

function grid(columns, rows, draw) {
  return Array.from({ length: columns * rows }, (_, i) => draw(i % columns, Math.floor(i / columns), i)).join('');
}

function group(markup, animation = 'pop', delay = 0) {
  return `<g class="a ${animation}" style="--d:${delay.toFixed(2)}s">${markup}</g>`;
}

function wrap(value, max) {
  const lines = [];
  for (const word of value.split(/\s+/)) {
    const last = lines.at(-1);
    if (last && last.length + word.length < max) lines[lines.length - 1] += ' ' + word;
    else lines.push(word);
  }
  return lines;
}

function text(x, y, value, color, size = 25, anchor = 'start') {
  return `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" text-anchor="${anchor}">${escape(value)}</text>`;
}

function rule(x, y, width, color) {
  return rect(x, y, width, 1, color);
}

function title(label, p, width, suffix = '') {
  return square(30, 30, 12, p.accent) + text(56, 43, label, p.ink, 28) +
    (suffix ? text(width - 30, 42, suffix, p.muted, 20, 'end') : '');
}

function logo(key, name, x, y, size, p) {
  const path = icons[key]?.path;
  const lines = {
    email: 'M3 5h18v14H3z M3 6l9 7 9-7',
    linkedin: 'M5 9v10 M5 5v1 M10 19V9m0 5a4 4 0 018 0v5',
    signalr: 'M3 19h18 M5 15v-3m5 3V9m5 6V6m5 9V3'
  };
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24">${
    path ? `<path fill="${p.label}" d="${path}"/>` :
    `<path fill="none" stroke="${p.label}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="${lines[name.toLowerCase()] ?? 'M8 6l-6 6 6 6m8-12l6 6-6 6m-3-14l-2 16'}"/>`
  }</svg>`;
}

const cards = [];
function card(id, size, height, alt, draw, url) {
  cards.push({ id, width: sizes[size], height, alt, draw, url, size });
}

card('header', 'full', 420, `${config.name}, @${config.username}. ${config.role}. ${config.location}.`, p => {
  const dark = p.base === '#07130E';
  const portrait = grid(40, 40, (x, y, i) => {
    const [red, green, blue, alpha] = pixels.subarray(i * 4, i * 4 + 4);
    const luminance = (red * .21 + green * .72 + blue * .07) / 255;
    const shade = Math.round(Math.max(0, Math.min(1, (luminance - .04) / .74)) * 6);
    return square(47 + x * 8, 49 + y * 8, 6.8, alpha >= 112 ? p.portrait[dark ? shade : 6 - shade] : p.shades[0], 'pop', (x + y) * .014);
  });
  const panel = grid(47, 12, (x, y) => {
    const hash = Math.imul(x + 41, 374761393) ^ Math.imul(y + 7, 668265263);
    const value = (Math.imul(hash ^ (hash >>> 13), 1274126177) >>> 0) % 23;
    return square(443 + x * 16, 91 + y * 16, 12, p.shades[value < 3 ? value + 2 : value < 8 ? 1 : 0]);
  });
  const name = [...config.name.toUpperCase()].map((letter, index) => grid(5, 7, (x, y) =>
    parseInt(glyphs[letter][y], 32) & (16 >> x) ?
      square(443 + (index * 6 + x) * 16, 123 + y * 16, 12, p.shades[dark ? 4 : 3], 'pop', .49 + (index * 6 + x) * .037) : '')).join('');
  const clipping = name.replace(/ class="[^"]*" style="[^"]*"/g, '');
  const role = wrap(config.role, 47).slice(0, 2);
  return rect(30, 32, 352, 354, p.shades[0], 8) + portrait +
    square(443, 45, 10, p.accent) + text(463, 57, 'PROFILE / @' + config.username, p.label, 22) +
    `<g class="idle">${panel}</g><defs><clipPath id="letters">${clipping}</clipPath>
    <linearGradient id="light"><stop stop-color="${p.ink}" stop-opacity="0"/><stop offset=".5" stop-color="${p.ink}"/><stop offset="1" stop-color="${p.ink}" stop-opacity="0"/></linearGradient></defs>${name}
    <g clip-path="url(#letters)"><rect class="sweep" x="280" y="119" width="170" height="122" fill="url(#light)"/></g>` +
    role.map((line, i) => group(text(443, 304 + i * 34, line, p.ink, 27), 'pop', 1.0)).join('') +
    group(square(443, 365, 10, p.accent) + text(465, 377, config.location, p.muted, 22), 'pop', 1.22);
});

card('about', 'full', 106 + logDates.length * 51, 'About · git log · ' + logDates.map(item => `${item.date} ${item.message}`).join(' · '), p => {
  return title('About', p, 1280, 'git log --graph') + rule(30, 64, 1220, p.edge) +
    logDates.map(({ message, date }, index) => {
      const y = 104 + index * 51;
      const delay = index * .25;
      const hash = createHash('sha256').update(message).digest('hex').slice(0, 7);
      const copySize = Math.min(24, 795 / (Math.max(1, [...message].length) * .61));
      return (index < logDates.length - 1 ? rect(40, y + 4, 3, 51, p.shades[2], 1, 'pop', delay + .13) : '') +
        group(square(34, y - 12, 15, index ? p.shades[2] : p.accent) +
          text(65, y + 2, hash, p.label, 22) + text(173, y + 2, message, p.ink, copySize) +
          (index === 0 ? text(1120, y + 2, '(HEAD -> main)', p.label, 17, 'end') : '') +
          text(1248, y + 2, date, p.muted, 17, 'end'), 'pop', delay);
    }).join('');
});

card('stack', 'full', 88 + Math.ceil(config.stack.length / 8) * 124, 'Stack · ' + config.stack.map(item => item.name).join(', '), p =>
  title('Stack', p, 1280) + config.stack.map(({ name, icon }, i) => {
    const x = 30 + i % 8 * 154;
    const y = 71 + Math.floor(i / 8) * 124;
    return group(rect(x, y, 141, 111, p.shades[0], 7) + square(x + 10, y + 10, 5, p.shades[2]) +
      logo(icon, name, x + 54, y + 20, 33, p) +
      text(x + 70.5, y + 84, name, p.ink, Math.min(20, 188 / name.length), 'middle'), 'flip', i * .077);
  }).join(''));

const stats = [['Commits', 'commits'], ['PRs', 'prs'], ['Issues', 'issues'], ['Stars', 'stars'], ['Repos', 'repos']];
const shares = languageShares(data.languages);
const sampleLabel = data.sample ? 'Sample data' : '';
const chartHeight = 330;
card('stats', 'half', chartHeight, 'GitHub stats · ' + stats.map(([label, key]) => `${label} ${number.format(data.stats[key])}`).join(', ') + (sampleLabel ? ' · Sample data' : ''), p => {
  const max = Math.max(1, ...stats.map(([, key]) => data.stats[key]));
  return title('GitHub stats', p, 630, sampleLabel) + text(30, 76, 'Past year activity / public repos', p.muted, 19) +
    stats.map(([label, key], i) => {
      const count = data.stats[key];
      const blocks = count ? Math.max(1, Math.round(Math.log1p(count) / Math.log1p(max) * 8)) : 0;
      const x = 80 + i * 117;
      return grid(1, 8, (_column, index) => {
        const y = 249 - index * 19;
        const active = index < blocks;
        return rect(x - 27, y, 54, 15, p.shades[0], 2) +
          (active ? rect(x - 27, y, 54, 15, p.shades[1 + Math.min(3, Math.floor(index / 2))], 2, 'drop', i * .14 + index * .09) : '');
      }) + group(text(x, 238 - Math.max(0, blocks - 1) * 19, number.format(count), p.ink, 22, 'middle'), 'pop', .6 + i * .14) +
        text(x, 294, label, p.muted, 20, 'middle');
    }).join('');
});

card('languages', 'half', chartHeight, 'Repository language sizes · ' + (shares.map(item => `${item.name} ${item.percent}%`).join(', ') || 'No languages recorded') + (sampleLabel ? ' · Sample data' : ''), p => {
  const cells = shares.flatMap(({ percent }, i) => Array(percent).fill(p.language[i]));
  return title('Languages', p, 630, sampleLabel) + text(30, 76, 'Public non-fork repos / bytes', p.muted, 19) +
    grid(10, 10, (x, y, i) => square(31 + x * 20, 100 + y * 20, 16, p.shades[0]) +
      (cells[i] ? square(31 + x * 20, 100 + y * 20, 16, cells[i], 'pop', i * .016) : '')) +
    (shares.length ? shares.map(({ name, percent }, i) => {
      const y = 119 + i * 34;
      return group(square(269, y - 15, 15, p.language[i]) + text(296, y, name, p.ink, Math.min(22, 395 / name.length)) +
        text(599, y, `${percent}%`, p.muted, 21, 'end'), 'pop', i * .20);
    }).join('') : text(269, 126, 'No languages recorded', p.muted, 20));
});

const { current, longest } = streaks(data.calendar);
const longestDays = new Map(longest.map((day, i) => [day.date, i]));
const first = new Date(data.calendar[0].date);
const graphDay = day => (Date.parse(day.date) - Number(first)) / dayMs + first.getUTCDay();
const streakMetrics = [
  ['Contributions', number.format(data.totalContributions), dateRange(data.calendar)],
  ['Current streak', `${current.length} ${current.length === 1 ? 'day' : 'days'}`, dateRange(current)],
  ['Longest streak', `${longest.length} ${longest.length === 1 ? 'day' : 'days'}`, dateRange(longest)]
];
card('streak', 'full', 296, streakMetrics.map(values => values.join(' ')).join(' · ') + (sampleLabel ? ' · Sample data' : ''), p => {
  let monthColumn = -4;
  const chart = data.calendar.map(day => {
    const i = graphDay(day);
    const column = Math.floor(i / 7);
    const x = 68 + column * 14;
    const y = 116 + (i % 7) * 16;
    const date = new Date(day.date);
    const month = date.getUTCDate() <= 7 && column - monthColumn >= 4;
    if (month) monthColumn = column;
    const streakIndex = longestDays.get(day.date);
    return (month ? text(x, 103, monthFormat.format(date), p.muted, 15) : '') +
      square(x, y, 11, p.shades[0]) +
      (day.count ? square(x, y, 11, p.shades[Math.max(1, Math.min(4, day.level))], 'pop', column * .022) : '') +
      (streakIndex === undefined ? '' : square(x, y, 11, p.label, 'pop', 1.1 + streakIndex * 1.75 / longest.length));
  }).join('');
  return title('Contribution streak', p, 1280, sampleLabel || 'Last 365 days') + rule(30, 65, 1220, p.edge) +
    chart + [1, 3, 5].map((row, i) => text(31, 126 + row * 16, ['Mon', 'Wed', 'Fri'][i], p.muted, 14)).join('') +
    text(68, 261, 'Less', p.muted, 17) + grid(5, 1, (x) => square(120 + x * 19, 249, 14, p.shades[x])) +
    text(219, 261, 'More', p.muted, 17) + square(317, 249, 14, p.label) + text(342, 261, 'Longest streak', p.muted, 17) +
    rect(853, 90, 1, 172, p.edge) + streakMetrics.map(([label, value, dates], i) => {
      const y = 115 + i * 61;
      return group(text(880, y, label, p.muted, 18) + text(1244, y, value, p.ink, 26, 'end') +
        text(880, y + 24, dates, p.muted, 17), 'pop', .28 * i);
    }).join('');
});

card('projects', 'full', 76, 'Projects', p => group(title('Projects', p, 1280, 'Selected repositories'), 'pop', .15));
const projectLines = config.projects.map(({ description }) => wrap(description, 40));
const tagsY = 148 + (Math.max(2, ...projectLines.map(lines => lines.length)) - 2) * 29;
for (const [index, project] of config.projects.entries()) {
  const { name, description, language, tags, url } = project;
  card(`project-${index + 1}`, 'half', tagsY + 58, `${name} · ${description} · ${language} · ${tags.join(', ')}`, p => {
    let x = 30;
    const tagMarkup = tags.map(tag => {
      const width = [...tag].length * 11 + 22;
      const svg = rect(x, tagsY, width, 31, p.shades[0], 4) + text(x + 11, tagsY + 21, tag, p.label, 17);
      x += width + 9;
      return svg;
    }).join('');
    return group(logo('siGithub', 'GitHub', 30, 27, 23, p) + text(66, 48, name, p.ink, Math.min(31, 840 / name.length)) +
      text(595, 45, '↗', p.label, 26, 'end'), 'pop', .14) +
      group(projectLines[index].map((line, i) => text(30, 90 + i * 29, line, p.muted, 23)).join(''), 'pop', .38) +
      group(tagMarkup + square(604 - [...language].length * 12 - 24, tagsY + 7, 12, p.accent) +
        text(602, tagsY + 22, language, p.ink, 19, 'end'), 'pop', .65);
  }, url);
}

for (const [index, link] of config.links.entries()) {
  const { name, icon, url } = link;
  card(`link-${index + 1}`, 'button', 89, name, p =>
    group(logo(icon, name, 24, 27, 30, p) + text(68, 54, name, p.ink, Math.min(27, 260 / name.length)) +
      text(275, 52, '↗', p.label, 22, 'end'), 'flip', .12 * index), url);
}

card('footer', 'full', 104, 'git push origin main · Everything up-to-date', p =>
  text(30, 62, 'git push origin main', p.ink, 26) +
  grid(25, 1, (x) => square(371 + x * 19, 45, 14, p.shades[0]) +
    square(371 + x * 19, 45, 14, p.shades[1 + Math.floor(x / 7)], 'pop', .30 + x * .067)) +
  group(text(1250, 62, 'Everything up-to-date', p.label, 25, 'end'), 'pop', 2.05));

function displayCard({ id, alt, url, size }) {
  const path = `profile/cards/${id}`;
  const width = { full: '100%', half: '49%', button: '23%' }[size];
  const picture = `<picture><source media="(prefers-color-scheme: dark)" srcset="${path}-dark.svg"><img src="${path}-light.svg" width="${width}" alt="${escape(alt)}"></picture>`;
  return url ? `<a href="${escape(url)}">${picture}</a>` : picture;
}

await mkdir(cardsDir, { recursive: true });
for (const { id, width, height, alt, draw } of cards) {
  const lightBody = draw(palette(false));
  // Extract rendered text so embedded glyphs include the actual labels and numbers only.
  const chars = [...new Set([...lightBody.matchAll(/<text\b[^>]*>([^<]*)<\/text>/g)]
    .map(match => match[1].replace(/&(amp|lt|gt|quot|apos);/g, (_, entity) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[entity]))
    .join(''))].join('');
  const embedded = (await subsetFont(font, chars, { targetFormat: 'woff2' })).toString('base64');
  await Promise.all(['light', 'dark'].map(async mode => {
    const p = palette(mode === 'dark');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title">
<title id="title">${escape(alt)}</title>
<style>@font-face{font-family:CardMono;src:url(data:font/woff2;base64,${embedded}) format("woff2")}${css}</style>
<rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="12" fill="${p.base}" stroke="${p.edge}" stroke-width="2"/>
${mode === 'light' ? lightBody : draw(p)}</svg>
`;
    await writeFile(new URL(`${id}-${mode}.svg`, cardsDir), svg);
  }));
}

const layout = [
  ['header'], ['about'], ['stack'], ['stats', 'languages'], ['streak'], ['projects'],
  ['project-1', 'project-2'], ['project-3', 'project-4'],
  ['link-1', 'link-2', 'link-3', 'link-4'], ['footer']
];
const readme = '<!-- Generated by profile/render.mjs. Edit profile/config.json. -->\n\n' +
  layout.map(row => `<p align="center">\n${row.map(id => '  ' + displayCard(cards.find(item => item.id === id))).join('\n')}\n</p>`).join('\n\n') + '\n';
await writeFile(new URL('README.md', root), readme);
console.log(`Rendered ${cards.length * 2} SVGs${data.sample ? ' with labeled sample data' : ''}.`);
