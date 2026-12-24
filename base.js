/* Shared by the home page and the docs: headings, buttons and background paths */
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
