/* The docs page. base.js loads first. */
const lines = $('.docs-top .strands'), find = $('.find'), box = $('.find input'), found = $('.found');
const draw = strands(lines, [[-.05, .1, .25, .3, 0, .9], [-.05, 1, .3, 1.05, 0, .6], [1.05, .1, .85, -.1, 0, .9]], middle(find, lines));
if (!still) {
  requestAnimationFrame(() => requestAnimationFrame(() => register($('h1'))));
  requestAnimationFrame(function loop(ms) {
    pointer.sx = mix(pointer.sx, pointer.x, .06);
    pointer.sy = mix(pointer.sy, pointer.y, .06);
    draw(ms);
    requestAnimationFrame(loop);
  });
}

/* Mark the document being read */
const articles = $$('article'), links = $$('.side a');
const spy = () => {
  const now = articles.findLast((a) => a.getBoundingClientRect().top < innerHeight * .35) ?? articles[0];
  links.forEach((a) => (a.hash === `#${now.firstElementChild.id}` ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
};
addEventListener('scroll', spy, { passive: true });
spy();

/* Search: every heading with the text below it is one entry */
const entries = articles.flatMap((article) => {
  const title = article.firstElementChild.firstElementChild.textContent, list = [];
  for (const el of article.children) {
    if (/^H[234]$/.test(el.tagName)) list.push({ id: el.id, title, heading: el.firstElementChild.textContent, text: '' });
    else if (!el.matches('.source, figure')) list.at(-1).text += ` ${[...el.querySelectorAll('td, th, li')].map((c) => c.textContent.replace(/\.$/, '')).join('. ') || el.textContent}`;
  }
  return list;
});
function search() {
  const words = box.value.toLowerCase().split(/\s+/).filter(Boolean);
  document.body.classList.toggle('searching', words.length > 0);
  found.hidden = !words.length;
  if (!words.length) return;
  const score = (e) => words.reduce((s, w) => s + (e.heading.toLowerCase().includes(w) ? 3 : 0), 0);
  const hits = entries.filter((e) => words.every((w) => `${e.title} ${e.heading} ${e.text}`.toLowerCase().includes(w))).sort((a, b) => score(b) - score(a)).slice(0, 12);
  found.replaceChildren(...hits.map((e) => {
    const a = document.createElement('a'), near = e.text.toLowerCase().indexOf(words[0]) - 50, at = near > 0 ? e.text.indexOf(' ', near) + 1 : 0;
    a.href = `#${e.id}`;
    make('strong', '', a).textContent = e.heading;
    if (e.heading !== e.title) make('small', '', a).textContent = e.title;
    make('span', '', a).textContent = `${at ? '…' : ''}${e.text.slice(at, at + 160).replace(/\s\S*$/, '').trim()}…`;
    return a;
  }));
  if (!hits.length) make('p', '', found).textContent = `Nothing matches “${box.value.trim()}”. Try a single word, such as “album” or “slider”.`;
}
box.addEventListener('input', () => { search(); if (box.value) $('.docs-body').scrollIntoView({ block: 'start' }); });
const leave = () => { box.value = ''; search(); };
found.addEventListener('click', (e) => { if (e.target.closest('a')) leave(); }); // before the browser follows the link
$('.side').addEventListener('click', leave);
addEventListener('keydown', (e) => {
  if (e.key === '/' && document.activeElement !== box && !e.ctrlKey && !e.metaKey) { e.preventDefault(); box.focus(); box.select(); }
  if (e.key === 'Escape' && document.activeElement === box) leave();
});
