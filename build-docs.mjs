// Writes docs/index.html from the Markdown in the main branch's docs folder, so the two never differ.
// Also stamps script and style links in both pages, so caches never mix old files with new ones.
// Run in the project's web folder before every publish: node build-docs.mjs
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const REPO = 'https://github.com/Shashwat-Gupta57/Vision';
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const GROUPS = [
  ['Start', [['install', 'Install'], ['usage', 'User guide'], ['android', 'Android'], ['troubleshooting', 'Troubleshooting']]],
  ['Understand', [['how-it-works', 'How it works'], ['privacy', 'Privacy']]],
  ['Project', [['open-source', 'Open source'], ['development', 'Development'], ['changelog', 'Changelog']]],
];
const DOCS = GROUPS.flatMap(([, docs]) => docs.map(([id]) => id));
const FROM_V5 = ['usage-vision-window', 'usage-select-and-download', 'usage-on-this-day']; // drop once version 5 is released

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (s) => s.toLowerCase().replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-');

function link(href) {
  if (/^https:/.test(href)) return href;
  const id = href.match(/([\w-]+)\.md$/)?.[1].toLowerCase();
  if (DOCS.includes(id)) return `#${id}`;
  if (href === '../LICENSE') return `${REPO}/blob/main/LICENSE`;
  throw new Error(`Unknown link: ${href}`);
}

// Code spans are set aside first, so nothing inside them is formatted.
function inline(text) {
  const code = [];
  return escape(text.replace(/`([^`]+)`/g, (_, c) => `\0${code.push(c) - 1}\0`))
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t, href) => `<a href="${link(href)}">${t}</a>`)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\0(\d+)\0/g, (_, n) => `<code>${escape(code[n])}</code>`);
}

const FIGURES = {
  'install-set-up': '<figure><img class="shot" src="../img/settings.png" width="456" height="680" loading="lazy" alt="Vision’s popup: a list of accounts with three of four ticked, a Save button, and a switch for opening photos in the same tab"><figcaption>The popup, with three of four accounts ticked.</figcaption></figure>',
  'how-it-works-where-everything-happens': `<figure><svg viewBox="0 0 720 300" role="img" aria-label="Vision runs inside your browser. Four accounts connect the browser directly to Google. There is no Vision server between them.">
    <rect x="1" y="21" width="300" height="258" rx="16" class="box"/><text x="24" y="54" class="b">Your browser</text>
    <rect x="24" y="76" width="254" height="180" rx="10" class="page"/><text x="42" y="106">Google Photos page</text>
    <rect x="42" y="126" width="218" height="112" rx="8" class="ink"/><text x="62" y="162" class="w b">Vision</text><text x="62" y="188" class="w">joins the answers</text><text x="62" y="210" class="w">on your screen</text>
    <g class="lines"><path d="M260 146C400 146 420 90 520 90"/><path d="M260 170C400 170 420 130 520 130"/><path d="M260 194C400 194 420 170 520 170"/><path d="M260 218C400 218 420 210 520 210"/></g>
    <rect x="520" y="61" width="199" height="178" rx="16" class="box"/><text x="544" y="96" class="b">Google</text><text x="544" y="136">Account 1</text><text x="544" y="160">Account 2</text><text x="544" y="184">Account 3</text><text x="544" y="208">Account 4</text>
  </svg><figcaption>Every request goes straight from your browser to Google.</figcaption></figure>`,
  'how-it-works-two-ways-to-join-by-date': (() => {
    const bars = (order, y) => [...order].map((n, i) => `<rect x="${i * 45}" y="${y}" width="39" height="52" class="k${n}"/>`).join('');
    return `<figure><svg viewBox="0 0 720 230" role="img" aria-label="In the timeline, the photos of each account form one block after another. In the Vision window, photos of all accounts are mixed by date.">
    <text x="0" y="18" class="b">Timeline</text>${bars('1111122222333444', 32)}<text x="0" y="134" class="b">Vision window</text>${bars('1213121324231434', 148)}<text x="0" y="224">Newest</text><text x="714" y="224" text-anchor="end">Oldest</text>
  </svg><figcaption>Each colour is an account, each block a photo.</figcaption></figure>`;
  })(),
};

function toHtml(markdown, doc) {
  const out = [];
  let figure = '';
  for (const block of markdown.trim().split(/\n{2,}(?![^`]*```\n(?!```))/)) {
    const lines = block.split('\n');
    const heading = block.match(/^(#{1,3}) (.+)$/);
    const cells = (row) => row.replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim()));
    if (heading) {
      out.push(figure);
      const level = heading[1].length, id = level === 1 ? doc : `${doc}-${slug(heading[2])}`;
      figure = FIGURES[id] ?? '';
      const badge = FROM_V5.includes(id) ? ' <span class="badge">Version 5</span>' : '';
      out.push(`<h${level + 1} id="${id}"><a href="#${id}">${inline(heading[2])}</a>${badge}</h${level + 1}>`);
    } else if (block.startsWith('```')) out.push(`<pre tabindex="0"><code>${escape(lines.slice(1, -1).join('\n'))}</code></pre>`);
    else if (/^\|/.test(block)) out.push(`<div class="table"><table><thead><tr>${cells(lines[0]).map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${lines.slice(2).map((l) => `<tr>${cells(l).map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
    else if (/^(- |\d+\. )/.test(block)) {
      const tag = block.startsWith('-') ? 'ul' : 'ol';
      out.push(`<${tag}>${lines.map((l) => { if (!/^(- |\d+\. )/.test(l)) throw new Error(`Unsupported list line: ${l}`); return `<li>${inline(l.replace(/^(- |\d+\. )/, ''))}</li>`; }).join('')}</${tag}>`);
    } else out.push(`<p>${inline(block.replace(/\n/g, ' '))}</p>`);
    if (figure && !heading && /^<p>/.test(out.at(-1))) { out.push(figure); figure = ''; }
  }
  return out.concat(figure).join('\n');
}

const source = (id) => (id === 'changelog' ? '../CHANGELOG.md' : `../docs/${id}.md`);
const articles = DOCS.map((id) => {
  let text = read(source(id));
  if (id === 'development') text = text.split('\n## Release\n')[0]; // only the maintainer needs that part
  return `<article>\n${toHtml(text, id)}\n<p class="source"><a href="${REPO}/blob/main/${source(id).slice(3)}">Read or improve this page on GitHub</a></p>\n</article>`;
}).join('\n\n');
const nav = GROUPS.map(([name, docs]) => `<div><h2>${name}</h2><ul>${docs.map(([id, title]) => `<li><a href="#${id}">${title}</a></li>`).join('')}</ul></div>`).join('\n');

const stamp = (html) => html.replace(/((?:href|src)="(?:\.\.\/)?)([\w-]+\.(?:js|css))(?:\?v=\w+)?"/g, (_, start, file) => `${start}${file}?v=${createHash('sha256').update(read(`./${file}`)).digest('hex').slice(0, 8)}"`);

const page = stamp(read('./docs.template.html')).replace('{{nav}}', () => nav).replace('{{articles}}', () => articles);
const ids = new Set([...page.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
for (const [, to] of page.matchAll(/href="#([^"]+)"/g)) if (!ids.has(to)) throw new Error(`Broken link: #${to}`);
writeFileSync(new URL('./docs/index.html', import.meta.url), page);
writeFileSync(new URL('./index.html', import.meta.url), stamp(read('./index.html')));
console.log(`docs/index.html: ${DOCS.length} documents, ${ids.size} anchors`);
