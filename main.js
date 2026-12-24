const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const make = (tag, className, parent) => { const n = document.createElement(tag); n.className = className; parent.append(n); return n; };
const photo = (id, parent) => { const img = new Image(); img.alt = ''; img.src = `img/${id}.webp`; parent.append(img); return img; };
const PLATES = ['#0ff', '#f0f', '#ff0'];

/* Whether an element is on screen; runs `change` when that flips. */
const watch = (el, change, options) => new IntersectionObserver(([e]) => change(e.isIntersecting), options).observe(el);

/* Headings printed in three plates that slide into register once seen */
for (const h of $$('.reg')) {
  const text = h.textContent;
  for (let i = 0; i < 2; i++) { const s = make('span', 'plate', h); s.textContent = text; s.ariaHidden = 'true'; }
  h.classList.add('split');
  if (!still) h.style.setProperty('--k', .16);
}
const register = (h) => h.style.setProperty('--k', 0);
if (!still) {
  for (const h of $$('.reg:not(h1, .cap)')) watch(h, (seen) => seen && register(h), { rootMargin: '0px 0px -18% 0px' });
  requestAnimationFrame(() => requestAnimationFrame(() => register($('h1'))));
}
for (const el of $$('.mosaic article')) watch(el, (seen) => seen && el.classList.add('in'), { threshold: .45 });

/* Pointer, shared by the parallax pieces */
const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
if (!still && matchMedia('(hover: hover)').matches) {
  addEventListener('pointermove', (e) => { pointer.x = e.clientX / innerWidth * 2 - 1; pointer.y = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  for (const b of $$('.btn')) {
    b.addEventListener('pointermove', (e) => {
      const r = b.getBoundingClientRect(), x = e.clientX - r.x - r.width / 2, y = e.clientY - r.y - r.height / 2;
      b.style.translate = `${x * .12}px ${y * .22}px`;
      b.firstElementChild.style.translate = `${x * .06}px ${y * .1}px`;
    });
    b.addEventListener('pointerleave', () => { b.style.translate = b.firstElementChild.style.translate = ''; });
  }
}

/* Background paths: three bundles that end as one line at `target()` */
function strands(canvas, sources, target) {
  const g = canvas.getContext('2d');
  const COLORS = ['0,174,239', '236,0,140', '255,214,0'];
  const COUNT = innerWidth < 820 ? 9 : 16;
  let w, h, visible = true;
  const size = () => {
    const d = Math.min(devicePixelRatio, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * d; canvas.height = h * d;
    g.setTransform(d, 0, 0, d, 0, 0);
  };
  new ResizeObserver(() => { size(); draw(performance.now()); }).observe(canvas);
  watch(canvas, (v) => { visible = v; });
  function draw(ms) {
    const t = ms / 1000, [tx, ty] = target(w, h);
    g.clearRect(0, 0, w, h);
    g.globalCompositeOperation = 'multiply';
    sources.forEach(([x, y, cx, cy, spreadX, spreadY], b) => {
      for (let i = 0; i < COUNT; i++) {
        const s = i / (COUNT - 1) - .5, sway = Math.sin(t * .45 + i * .32 + b * 2);
        const path = new Path2D();
        path.moveTo((x + s * spreadX) * w, (y + s * spreadY) * h + sway * 14);
        path.bezierCurveTo(
          (cx + s * spreadX * .7) * w + pointer.sx * 26, (cy + s * spreadY * .9) * h + sway * 46 + pointer.sy * 26,
          mix(cx * w, tx, .62), ty + s * h * .16 + Math.cos(t * .5 + i * .3 + b) * 16,
          tx, ty + s * 5);
        g.setLineDash([]);
        g.lineWidth = 1;
        g.strokeStyle = `rgba(${COLORS[b]},.42)`;
        g.stroke(path);
        if (i % 3 === b && !still) { // a photo's worth of light travelling along
          g.setLineDash([70, 1700]);
          g.lineDashOffset = 70 - ((t * (120 + i * 7) + i * 330 + b * 500) % 1770);
          g.lineWidth = 3;
          g.strokeStyle = `rgba(${COLORS[b]},1)`;
          g.stroke(path);
        }
      }
    });
  }
  size();
  return (ms) => visible && draw(ms);
}
const middle = (el, canvas) => () => {
  const r = el.getBoundingClientRect(), c = canvas.getBoundingClientRect();
  return [r.x - c.x + r.width / 2, r.y - c.y + r.height / 2];
};
const plates = $('.plates'), [heroLines, endLines] = $$('.strands');
const drawings = [
  strands(heroLines, innerWidth < 820 ? [[-.05, .62, .2, .6, 0, .12], [-.05, 1, .2, 1.05, 0, .2], [1.05, .6, .9, .6, 0, .16]] : [[-.05, .16, .3, -.05, 0, .3], [-.05, .98, .32, 1.12, 0, .34], [1.05, .95, .98, 1.1, 0, .4]], middle(plates, heroLines)),
  strands(endLines, [[-.05, .2, .2, .1, 0, .5], [1.05, .25, .8, .1, 0, .5], [.5, 1.1, .5, .95, 1.1, 0]], middle($('.end .btn'), endLines)),
];

/* The story, drawn from one number: how far through it the reader has scrolled (0 to LENGTH) */
const LENGTH = 10.4;
const CAPTIONS = [0, 1.2, 2.1, 3.2, 4.1, 5, 6.5, 7.4, 9, 11]; // when each caption takes over from the last
const story = $('.story'), stage = $('.stage'), captions = $$('.cap');
const ACCOUNTS = [
  { name: 'my.photos', day: 'December 2026', fills: [-.45, 1.35], verdict: 'Not here', photos: [[164, .8], [174, 2.718], [146, 1.5], [40, 1], [133, 1.5]] },
  { name: 'my.photos2', day: 'August 2024', fills: [2.4, .65], verdict: 'Not here', photos: [[49, 1.615], [159, .8], [200, 1.5], [946, .8], [124, 1.5]] },
  { name: 'my.photos.new', day: 'May 2022', fills: [3.4, .55], verdict: 'Not here either', photos: [[976, .8], [913, 1.5], [75, .667], [128, 1.5], [918, 1.505]] },
  { name: 'my.photos.final', day: 'March 2020', fills: [4.3, .55], full: 7.8, verdict: 'Still looking', photos: [[947, 1.5], [63, 1.776], [901, 1], [76, 1.505], [896, 1.5]] },
];
const INKS = ['var(--c)', 'var(--m)', 'var(--y)', 'var(--ink)'];
const frame = make('div', 'frame', stage), rail = make('div', 'rail', stage);
ACCOUNTS.forEach((a, n) => {
  a.dayEl = make('div', 'day', stage); a.dayEl.textContent = a.day;
  a.meter = make('div', 'meter', stage);
  a.meter.style.setProperty('--ink-c', INKS[n]);
  make('span', '', a.meter).textContent = a.name;
  a.gb = make('span', '', a.meter);
  make('i', '', a.meter);
  a.tag = make('div', 'tag', stage);
  a.tiles = a.photos.map(([id, ratio]) => {
    const el = make('div', 'tile', stage);
    el.style.setProperty('--plate', PLATES[n] ?? '#fff');
    if (n === 3) el.style.setProperty('--blend', 'saturation'); // the black plate is the photo without colour
    photo(id, el);
    return { el, ratio };
  });
  make('i', '', rail).style.cssText = `top:${n * 25}%;height:23%;background:${INKS[n]}`;
});
const thumb = make('b', '', rail);
let small, spots; // spots[how many accounts exist][account] = [x, y, size] of its pile

function layoutStory() {
  const W = stage.clientWidth, H = stage.clientHeight;
  small = W < 700;
  const count = small ? 3 : 5, gap = small ? 4 : 6, pad = small ? 12 : 20, head = 34;
  const room = H - (small ? 40 : 48), sums = ACCOUNTS.map((a) => a.tiles.slice(0, count).reduce((s, t) => s + t.ratio, 0));
  const heightFor = (width) => sums.reduce((s, r) => s + (width - gap * (count - 1)) / r + head, 0) + pad;
  let width = Math.min(1180, W * .9 - pad * 2 - 26);
  while (heightFor(width) > room && width > 200) width -= 10;
  const total = heightFor(width), left = (W - width - 26) / 2, top = Math.max(8, (room - total) / 2);
  Object.assign(frame.style, { left: `${left - pad}px`, top: `${top}px`, width: `${width + pad * 2 + 26}px`, height: `${total}px` });
  Object.assign(rail.style, { left: `${left + width + pad / 2}px`, top: `${top + head}px`, height: `${total - head - pad}px` });
  let y = top;
  ACCOUNTS.forEach((a, n) => {
    a.dayEl.style.left = `${left}px`; a.dayEl.style.top = `${y + 12}px`;
    y += head;
    const h = (width - gap * (count - 1)) / sums[n];
    let x = left;
    a.tiles.forEach((t, i) => {
      t.el.hidden = i >= count;
      if (t.el.hidden) return;
      t.w = h * t.ratio; t.h = h; t.to = [x, y]; t.delay = (i * .5 + n * .9) / 5;
      t.el.style.width = `${t.w}px`; t.el.style.height = `${h}px`;
      x += t.w + gap;
    });
    y += h;
  });
  const row = (xs, size) => xs.map((x) => [x * W, H * .42, size]);
  const s = Math.min(W * .37, H * .27), pair = [[.26, .22], [.74, .22]];
  spots = small
    ? [0, row([.5], Math.min(W * .62, H * .48)), row([.26, .74], W * .37), [...pair, [.5, .7]].map(([x, y2]) => [x * W, y2 * H, s]), [...pair, [.26, .7], [.74, .7]].map(([x, y2]) => [x * W, y2 * H, s])]
    : [0, row([.5], Math.min(W * .34, H * .62)), row([.31, .69], Math.min(W * .29, H * .6)), row([.19, .5, .81], Math.min(W * .235, H * .57)), row([.14, .38, .62, .86], Math.min(W * .185, H * .54))];
}

const ramp = (u, from, to) => clamp((u - from) / (to - from));
const settleIn = (t) => 1 - (1 - t) ** 3;
const pop = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2; // overshoots, then rests
const SCATTER = [[-.24, -.27, -9], [.2, -.19, 7], [-.2, .2, 5], [.25, .24, -6], [0, 0, 3]];

function drawStory(u) {
  captions.forEach((c, i) => {
    const inn = i ? ramp(u, CAPTIONS[i], CAPTIONS[i] + .22) : 1, out = ramp(u, CAPTIONS[i + 1] - .12, CAPTIONS[i + 1]);
    c.style.opacity = still ? 1 : inn * (1 - out);
    c.style.setProperty('--k', still ? 0 : (1 - settleIn(inn)) * .34 + out * .12);
  });
  const crowd = 1 + ease(ramp(u, 2.1, 2.6)) + ease(ramp(u, 3.2, 3.6)) + ease(ramp(u, 4.1, 4.5));
  const fly = ramp(u, 7.45, 8.9), settle = ramp(u, 8.65, 8.95);
  const searching = ramp(u, 5.1, 5.2) - ramp(u, 6.4, 6.5), muddle = ramp(u, 6.5, 6.8) * (1 - ramp(fly, 0, .2));
  ACCOUNTS.forEach((a, n) => {
    const from = spots[Math.max(Math.floor(crowd), n + 1)][n], to = spots[Math.max(Math.ceil(crowd), n + 1)][n];
    const [cx, cy, size] = from.map((v, i) => mix(v, to[i], crowd % 1));
    const asked = 5.2 + n * .3, looked = ramp(u, asked, asked + .08) - (n < 3 ? ramp(u, asked + .3, asked + .38) : 0);
    const dim = 1 - searching * (1 - looked) * .72, separate = n ? 1 : ramp(u, 2.1, 2.7);
    a.tiles.forEach((t, i) => {
      if (t.el.hidden) return;
      const landed = settleIn(ramp(u, a.fills[0] + i * a.fills[1] / 5, a.fills[0] + i * a.fills[1] / 5 + .3));
      const e = ease(clamp((fly * 1.95 - t.delay) / .9)), lift = Math.sin(e * Math.PI);
      const [ox, oy, r] = SCATTER[i], s = size * .6 / Math.sqrt(t.w * t.h) * (small ? 1.12 : 1) * (1 + (1 - landed) * .7);
      const wobble = muddle * Math.sin(u * 14 + i * 2 + n * 3);
      const x = cx + ox * size - t.w * s / 2 + pointer.sx * -10 * (1 + i * .3) + wobble * 9;
      const y = cy + oy * size - t.h * s / 2 + pointer.sy * -7 * (1 + i * .3) - looked * searching * 14;
      t.el.style.transform = `translate3d(${mix(x, t.to[0], e)}px, ${mix(y, t.to[1], e)}px, ${lift * 160}px) rotateX(${lift * -24}deg) rotate(${mix(r + wobble * 5 + (1 - landed) * 22, 0, e)}deg) scale(${mix(s, 1, e)})`;
      t.el.style.opacity = landed * dim;
      t.el.style.zIndex = lift > .02 ? 3 : 1;
      t.el.style.setProperty('--t', separate * (1 - clamp((e - .35) / .6)));
    });
    const gb = ramp(u, a.fills[0] + .1, a.fills[0] + a.fills[1] + .1) * (a.full ?? 15), width = size * (small ? .95 : 1.05);
    a.gb.textContent = gb >= 15 ? 'Full' : `${gb.toFixed(1)} ${small ? '' : 'of 15 '}GB`;
    a.meter.style.setProperty('--fill', `${gb / .15}%`);
    a.meter.style.width = `${width}px`;
    a.meter.style.transform = `translate(${cx - width / 2}px, ${cy + size * (small ? .66 : .72)}px)`;
    a.meter.style.opacity = ramp(u, a.fills[0] - .1, a.fills[0] + .1) * (1 - ramp(fly, 0, .12)) * dim;
    const full = !n && u < 3, seen = full ? ramp(u, 1.25, 1.42) : ramp(u, asked + .06, asked + .2), gone = full ? ramp(u, 2, 2.1) : ramp(u, 7.2, 7.4);
    a.tag.textContent = full ? 'Storage full' : a.verdict;
    a.tag.style.opacity = clamp(seen * 3) * (1 - gone);
    a.tag.style.transform = `translate(${cx}px, ${cy}px) translate(-50%, -50%) rotate(${n % 2 ? 4 : -5}deg) scale(${pop(seen)})`;
    a.dayEl.style.opacity = settle;
  });
  frame.style.opacity = rail.style.opacity = settle;
  const found = ramp(u, 9.35, 9.55), { tag, tiles: { 2: lost } } = ACCOUNTS[3]; // the photo they were looking for
  if (found) {
    lost.el.style.transform = `translate(${lost.to[0]}px, ${lost.to[1]}px) translate(${lost.w / 2}px, ${lost.h / 2}px) scale(${1 + pop(found) * .32}) translate(${lost.w / -2}px, ${lost.h / -2}px)`;
    lost.el.style.zIndex = 4;
    tag.textContent = 'There it is';
    tag.style.opacity = clamp(found * 3);
    tag.style.transform = `translate(${lost.to[0] + lost.w / 2}px, ${lost.to[1] - lost.h * .16}px) translate(-50%, -50%) rotate(-4deg) scale(${pop(found)})`;
  }
  thumb.style.top = `calc(${ramp(u, 8.95, 9.4) * 88}% - 8px)`;
}

/* Date slider */
const slider = $('#year'), now = $('.years-now'), yearsPhotos = $('.years-photos');
const YEARS = [947, 174, 896, 167, 901, 943, 74].map((id) => { const i = photo(id, yearsPhotos); i.loading = 'lazy'; return i; });
const months = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' });
function showYear() {
  const v = Math.round(slider.value);
  now.textContent = months.format(new Date(2020, v, 1));
  slider.setAttribute('aria-valuetext', now.textContent);
  YEARS.forEach((img, i) => img.classList.toggle('on', i === Math.floor(v / 12)));
}
let touched = still;
for (const e of ['pointerdown', 'keydown', 'input']) slider.addEventListener(e, () => { touched = true; });
slider.addEventListener('input', showYear);
showYear();
watch($('.years'), (seen) => {
  if (!seen || touched) return;
  touched = true;
  let taken = false;
  for (const e of ['pointerdown', 'keydown']) slider.addEventListener(e, () => { taken = true; }, { once: true });
  const start = performance.now();
  (function sweep(ms) { // shows once that it can be dragged
    if (taken) return;
    const t = clamp((ms - start) / 3200);
    slider.value = mix(77, 30, ease(t));
    showYear();
    if (t < 1) requestAnimationFrame(sweep);
  })(start);
}, { threshold: .55 });

/* Search types on its own while visible */
const typed = $('.search-box span'), hits = $('.search-hits');
const SEARCHES = [['lake', [128, 124, 918]], ['flowers', [106, 976, 159]], ['old streets', [164, 946, 76]]];
const showHits = (ids) => { hits.replaceChildren(); ids.forEach((id) => photo(id, hits)); };
let searching = false;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
typed.textContent = SEARCHES[0][0];
showHits(SEARCHES[0][1]);
if (!still) {
  watch($('.search'), (seen) => { searching = seen; }, { threshold: .3 });
  (async () => {
    for (let n = 0; ; n = (n + 1) % SEARCHES.length) {
      while (!searching) await pause(300);
      const [word, ids] = SEARCHES[n];
      for (let i = 1; i <= word.length; i++) { typed.textContent = word.slice(0, i); await pause(75); }
      await pause(180);
      showHits(ids);
      await pause(3000);
    }
  })();
}

/* Storage counts up */
const used = $('.storage strong span');
if (!still) {
  used.textContent = '0.0';
  const seen = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    seen.disconnect();
    const start = performance.now();
    (function count(ms) {
      const t = clamp((ms - start) / 1500);
      used.textContent = (52.8 * (1 - (1 - t) ** 4)).toFixed(1);
      if (t < 1) requestAnimationFrame(count);
    })(start);
  }, { threshold: .45 });
  seen.observe($('.storage'));
}

/* Vision window */
const grid = $('.hub-grid'), count = $('.hub-count');
const HUB = [ // photo, shape, what it shows, tabs besides "All photos", video length
  [146, 1.5, 'Red tricycle', 'f'], [164, .8, 'Canal houses', ''], [913, 1.5, 'Island at sea', 'v', '0:24'], [40, 1, 'Cat’s nose', 'f'], [174, 2.718, 'Balloon over palms', 't'],
  [49, 1.615, 'White village', 'ft'], [159, .8, 'Leaf with a drop', ''], [128, 1.5, 'Lake and mountains', 'd'], [128, 1.5, 'Lake and mountains, copy', 'd'], [946, .8, 'Green door', ''],
  [896, 1.5, 'Sunset at sea', 'vf', '1:08'], [200, 1.5, 'Highland cow', 'f'], [976, .8, 'Tulips', 't'], [901, 1, 'Northern lights', 'v', '0:41'], [133, 1.5, 'Two classic cars', 'd'], [133, 1.5, 'Two classic cars, copy', 'd'], [63, 1.776, 'Coffee from above', ''], [75, .667, 'Grapes', ''],
];
const TABS = [['All photos', ''], ['Favourites', 'f'], ['Videos', 'v'], ['On this day', 't'], ['Duplicates', 'd']];
const cells = HUB.map(([id, ratio, label, tags, length]) => {
  const b = make('button', '', grid);
  b.type = 'button'; b.ariaLabel = `Select ${label}${length ? `, ${length}` : ''}`; b.ariaPressed = 'false'; b.style.setProperty('--r', ratio);
  photo(id, b).loading = 'lazy';
  if (length) make('span', '', b).textContent = length;
  b.onclick = () => { b.ariaPressed = String(b.ariaPressed !== 'true'); tally(); };
  return { b, tags };
});
function tally() {
  const picked = cells.filter((c) => c.b.ariaPressed === 'true').length;
  count.textContent = picked ? `${picked} selected` : `${cells.filter((c) => !c.b.hidden).length} items`;
}
const tabs = TABS.map(([name, tag], n) => {
  const t = make('button', '', $('.tabs'));
  t.type = 'button'; t.textContent = name; t.ariaPressed = String(!n);
  t.onclick = () => {
    tabs.forEach((o) => { o.ariaPressed = String(o === t); });
    const old = new Map(cells.filter((c) => !c.b.hidden).map((c) => [c, c.b.getBoundingClientRect()]));
    for (const c of cells) { c.b.hidden = !c.tags.includes(tag); if (c.b.hidden) c.b.ariaPressed = 'false'; }
    grid.classList.toggle('few', cells.filter((c) => !c.b.hidden).length < 7);
    tally();
    if (still) return;
    for (const c of cells) {
      if (c.b.hidden) continue;
      const a = old.get(c), z = c.b.getBoundingClientRect();
      c.b.animate(a
        ? [{ transformOrigin: '0 0', transform: `translate(${a.x - z.x}px, ${a.y - z.y}px) scale(${a.width / z.width}, ${a.height / z.height})` }, { transformOrigin: '0 0', transform: 'none' }]
        : [{ opacity: 0, transform: 'scale(.8)' }, { opacity: 1, transform: 'none' }], { duration: 650, easing: 'cubic-bezier(.16, 1, .3, 1)' });
    }
  };
  return t;
});
tally();

/* Privacy statement inks in word by word */
const words = $('.words');
const inked = words.textContent.split(' ').map((w) => { const s = document.createElement('span'); s.textContent = w; return s; });
words.replaceChildren(...inked.flatMap((s) => [s, ' ']));

/* One loop drives everything tied to scrolling */
const years = $('.years'), steps = $('.install ol'), items = $$('.install li');
const nav = $('.nav');
let intro = still ? 0 : 1, shown = -1, k = 1, last = 0;
const progress = (el, from, to) => { const r = el.getBoundingClientRect(); return clamp((innerHeight * from - r.top) / (r.height + innerHeight * (from - to))); };
function onScroll() {
  nav.classList.toggle('top', scrollY < 40);
  if (Math.abs(scrollY - last) > 6) { nav.classList.toggle('away', scrollY > last && scrollY > 120); last = scrollY; }
  if (!still) {
    const film = story.getBoundingClientRect(), p = clamp(-film.top / (film.height - innerHeight)) * LENGTH;
    shown = shown < 0 ? p : mix(shown, p, .14);
    if (film.top < innerHeight && film.bottom > 0) drawStory(shown);
    const y = years.getBoundingClientRect();
    yearsPhotos.style.setProperty('--par', `${clamp((y.top + y.height / 2 - innerHeight / 2) / innerHeight, -1, 1) * -5}%`);
    const w = progress(words, .82, .42) * (inked.length + 5);
    inked.forEach((s, i) => s.style.setProperty('--o', mix(.13, 1, clamp((w - i) / 5))));
  }
  const s = still ? 1 : progress(steps, .62, .62);
  steps.style.setProperty('--p', s);
  const line = steps.getBoundingClientRect().top + s * steps.offsetHeight;
  items.forEach((li) => li.classList.toggle('done', still || li.getBoundingClientRect().top <= line - 1 || s >= .97));
}
new ResizeObserver(() => { layoutStory(); drawStory(still ? LENGTH : Math.max(0, shown)); }).observe(stage);

if (still) {
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
} else {
  const born = performance.now();
  plates.style.setProperty('--k', 1);
  requestAnimationFrame(function loop(ms) {
    pointer.sx = mix(pointer.sx, pointer.x, .06);
    pointer.sy = mix(pointer.sy, pointer.y, .06);
    if (scrollY < innerHeight * 1.2) {
      intro = (1 - clamp((ms - born - 250) / 2300)) ** 4;
      k = intro + clamp(scrollY / innerHeight - .08) * 1.5; // leaving the hero pulls the plates apart again
      plates.style.setProperty('--k', k);
      plates.style.setProperty('--px', pointer.sx);
      plates.style.setProperty('--py', pointer.sy);
    }
    drawings.forEach((d) => d(ms));
    onScroll();
    requestAnimationFrame(loop);
  });
}
