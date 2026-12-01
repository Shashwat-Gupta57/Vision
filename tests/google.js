// A fake Google Photos: three accounts, the requests Vision sends, and the extension APIs it uses.
/* global window, sessionStorage, Response, URL */
const DAY = 864e5;
const now = new Date();
const daysAgo = (n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n, 12).getTime();
const picture = (color, w = 900, h = 900) => `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="9999" height="9999" fill="${color}"/></svg>#`;
const SHAPES = [[4000, 3000], [3000, 4000], [1920, 1080], [1080, 1920], [9000, 2000], [0, 0]];

function makeLibrary(n, newest, oldest) {
  const items = [];
  for (let ago = newest, i = 0; ago <= oldest; ago += 1 / 3, i++) {
    const [w, h] = SHAPES[(i * 7) % 6];
    const taken = daysAgo(0) - Math.round(ago * DAY) - (i % 5) * 60000 - n * 7000; // no two accounts share a moment by chance
    items.push([`k${n}_${i}`, [picture(`hsl(${(i * 47) % 360} 40% 45%)`, w || 900, h || 900), w, h], taken, `dedup${n}_${i}`, -new Date(taken).getTimezoneOffset() * 60000, 0, i % 4 ? {} : { 76647426: [(i % 90) * 1000] }]);
  }
  return items;
}

// Account 0 is the newest; 1 and 2 continue; account 2 also overlaps account 1 by 30 days.
const library = [makeLibrary(0, 5, 60), makeLibrary(1, 70, 300), makeLibrary(2, 270, 1200)];
const twin = library[0].find((i) => i[1][1] && !i[6][76647426]);
library[2][4] = ['copy', twin[1], library[2][4][2], twin[3], twin[4], 0, {}]; // an exact copy, with its own date
const copy = library[1][7];
library[2].push(['moment', [copy[1][0], copy[1][1], copy[1][2]], copy[2], 'other', copy[4], 0, copy[6]]); // same moment and size
library[2].sort((a, b) => b[2] - a[2]);

const email = (n) => `user${n}@example.com`;
const person = (id, name) => [[id], ['', 0, 0, 0, 0, name]];
const people = [
  [person('F0self1234567890123', 'Asha Rao'), person('F0mum', 'Mum'), person('F0u', null)],
  [person('F1self', 'asha  rao'), ...Array.from({ length: 70 }, (_, i) => person(`F1u${i}`, null))],
  [person('F2self', 'Asha Rao'), person('F2dad', 'Dad')],
];
const album = (id, title, count) => [id, [picture('peru')], 1, { 72930366: [1, title, [], count, false] }];
const albums = [[album('a0', 'Dam', 3), album('a1', 'Goa', 2)], [album('b0', 'goa', 4), album('b1', 'School', 9)], [album('a1', 'Goa', 2), album('c1', '', 1)]];
const GB = 1024 ** 3;

const fake = window.fake = { calls: [], sent: [], refuse: false, weird: false, store: JSON.parse(sessionStorage.store ?? 'null') ?? { accounts: [0, 1, 2].map((n) => ({ email: email(n), n })) } };
const listeners = [];
window.chrome = {
  runtime: { getManifest: () => ({ version: 'test' }), sendMessage: async (m) => { fake.sent.push(m); return { started: m.urls.length }; } },
  storage: {
    onChanged: { addListener: (f) => listeners.push(f) },
    local: {
      get: async (keys) => structuredClone(Object.fromEntries([].concat(keys).filter((k) => k in fake.store).map((k) => [k, fake.store[k]]))),
      set: async (values) => { Object.assign(fake.store, structuredClone(values)); sessionStorage.store = JSON.stringify(fake.store); },
      remove: async (keys) => { for (const k of [].concat(keys)) delete fake.store[k]; },
    },
  },
};
fake.change = (changes) => listeners.forEach((f) => f(changes));

function answer(n, id, args) {
  if (fake.weird) return [[[1, 2]]];
  if (id === 'EzwWhf') return [0, 0, 0, 0, 0, 0, [String([7.7, 14, 12][n] * GB), String(15 * GB)]];
  if (id === 'yQelMe') return [null, [[1, people[n]]]];
  if (id === 'Z5xsfc') return [albums[n], ''];
  if (id === 'snAcKc') return [null, library[n].slice(0, 4).map((i) => [`al${i[0]}`, ...i.slice(1)]), ''];
  if (id === 'EzkLib' && args[7]) return [library[n].slice(0, args[7][1][0][0][0][0][1].startsWith(`F${n}`) ? 4 + n : 0), ''];
  if (id === 'EzkLib' && args[0] === 'Favorites') return args[2] ? [library[n].slice(3, 5), null] : [library[n].slice(0, 3), 'more'];
  if (id === 'EzkLib') return [{ beach: library[n].slice(0, n * 10), videos: library[n].filter((i) => i[6][76647426]).slice(0, 5) }[args[0]] ?? [], null];
  const items = library[n].filter((i) => i[2] <= (args[1] ?? Infinity)).slice(0, 500);
  return [items, items.length === 500 ? 'p' : null, items.length ? String(items.at(-1)[2]) : null];
}

window.fetch = async (url, options) => {
  const n = Number(new URL(url).pathname.match(/u\/(\d+)/)[1]);
  await new Promise((r) => setTimeout(r, 5));
  if (!options?.body) {
    return new Response(JSON.stringify({ oPEP7c: email(n), FdrFJe: '1', cfb2h: 'b', eptZe: `/u/${n}/_/PhotosUi/`, SNlM0e: fake.refuse ? 'fresh' : 'token' }));
  }
  const [id, json] = JSON.parse(options.body.get('f.req'))[0][0];
  fake.calls.push([n, id]);
  if (fake.refuse && options.body.get('at') !== 'fresh') return new Response('', { status: 400 });
  return new Response(JSON.stringify([['wrb.fr', id, JSON.stringify(answer(n, id, JSON.parse(json)))]]));
};
