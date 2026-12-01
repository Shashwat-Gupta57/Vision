import assert from 'node:assert/strict';
import './lib.js';

const { readTokens, readData, toPage, toPeople, listPeople, mergePeople, readSizes, quotaMeaning, gb, scanAccounts, olderThan, accountRows, walk, ZONE, dayOf, withRecovery, explain, replaceFrom, refreshPlan, onThisDay, monthStart, groupDays, byMonth, justify, searchText } = globalThis.PM;

const html = String.raw`window.WIZ_global_data = {"oPEP7c":"a@example.com","FdrFJe":"-123","cfb2h":"build_1","eptZe":"\/u\/1\/_\/PhotosUi\/","SNlM0e":"tok=:1"};`;
assert.deepEqual(readTokens(html), { email: 'a@example.com', sid: '-123', bl: 'build_1', path: '/u/1/_/PhotosUi/', at: 'tok=:1' });
assert.throws(() => readTokens('<html></html>'), /signed out/);
assert.throws(() => readTokens(html.replace('cfb2h', 'moved')), /tokens not found: bl/);

const wrap = (payload) => `)]}'\n\n123\n${JSON.stringify([['wrb.fr', 'lcxiM', payload]])}\n`;
const page = (body) => toPage(readData(body));
const IST = 5.5 * 36e5;
const item = ['KEY', ['https://thumb', 10, 20], 1700000000000, 'dedup', IST];
assert.deepEqual(page(wrap(JSON.stringify([[item], 'NEXT', '42']))), { items: [{ key: 'KEY', thumb: 'https://thumb', taken: 1700000000000, offset: IST, day: new Date(2023, 10, 15).getTime(), ratio: 0.5, pixels: '10x20', dedup: 'dedup', video: 0 }], next: 'NEXT', last: 42 });
assert.deepEqual(page(wrap(JSON.stringify([null, null]))), { items: [], next: null, last: null });
assert.throws(() => page(wrap(null)), /rejected/);
assert.throws(() => page('nothing'), /no wrb\.fr/);

// 8 accounts, one broken slot, then out-of-range slots repeating account 0.
const found = await scanAccounts(async (n) => {
  if (n === 3) throw new Error('broken');
  return { email: `u${n < 9 ? n : 0}` };
});
assert.deepEqual(found.map((a) => a.n), [0, 1, 2, 4, 5, 6, 7, 8]);

assert.deepEqual(olderThan(30, [{ newest: 10 }, { newest: 40 }, { newest: 20 }]), [{ newest: 20 }, { newest: 10 }]);
assert.deepEqual(accountRows([{ email: 'a', n: 0 }], [{ email: 'a', n: 0 }, { email: 'b', n: 1 }]), [{ email: 'a', n: 0 }, { email: 'b', n: 1, missing: true }]);

const at = (y, m, d) => new Date(y, m, d).getTime();
const pages = [
  { items: [{ key: 'a', taken: at(2025, 2, 5), day: at(2025, 2, 5), ratio: 1 }, { key: 'b', taken: at(2025, 2, 1), day: at(2025, 2, 1), ratio: 2 }], next: 'p2', last: at(2025, 2, 1) },
  { items: [], next: 'p3', last: at(2025, 1, 20) }, // an empty page in the middle must not stop the walk
  { items: [{ key: 'b', taken: at(2025, 2, 1) }, { key: 'c', taken: at(2025, 0, 9), day: at(2025, 0, 9), ratio: 1 }], next: null, last: at(2025, 0, 9) },
];
let calls = [];
const list = async (_, pageId, from) => { calls.push([pageId, from]); return pages[calls.length - 1]; };
const days = new Map();
await walk({}, {}, (items) => groupDays(days, items), list);
assert.deepEqual([...days], [[at(2025, 2, 5), [1]], [at(2025, 2, 1), [2]], [at(2025, 0, 9), [1]]]);
assert.deepEqual([...byMonth(days)].map(([m, d]) => [m, [...d.keys()]]), [[at(2025, 2, 1), [at(2025, 2, 5), at(2025, 2, 1)]], [at(2025, 0, 1), [at(2025, 0, 9)]]]);

// Justified layout: small days share a line, full rows span the width, nothing overlaps or overflows.
const small = justify([['d1', [1]], ['d2', [1.5]], ['d3', [2.5]]], 800);
assert.equal(small.heads[0].y, small.heads[1].y);
assert.ok(small.heads[2].y > 0 && small.boxes[0].h > 200 && small.boxes[0].h <= 280);
const fill = justify([['d1', [1.5]], ['d2', [1.5]], ['d3', [2.5]]], 700);
assert.ok(Math.abs(fill.boxes[1].x + fill.boxes[1].w - 700) < 0.01); // a shared line stretches to the full width
const full = justify([['d1', [1, 2, 1.5, 1]], ['d2', [1]]], 800);
assert.ok(Math.abs(full.boxes[2].x + full.boxes[2].w - 800) < 0.01); // first row fills the width
assert.ok(full.heads[1].y >= full.boxes[3].y + full.boxes[3].h); // the next day starts below
for (const width of [320, 801, 1500]) {
  const many = new Map(Array.from({ length: 30 }, (_, d) => [d, Array.from({ length: (d * 7) % 12 + 1 }, (_, i) => [0.5, 0.75, 1, 1.33, 1.78, 2.5][(d + i) % 6])]));
  const { boxes, heads, height } = justify(many, width);
  assert.equal(boxes.length, [...many.values()].flat().length);
  for (const [i, a] of boxes.entries()) {
    assert.ok(a.x + a.w <= Math.max(width, 500) + 0.01 && a.y + a.h <= height);
    for (const b of boxes.slice(i + 1)) assert.ok(a.x + a.w <= b.x + 0.01 || b.x + b.w <= a.x + 0.01 || a.y + a.h <= b.y + 0.01 || b.y + b.h <= a.y + 0.01);
    for (const h of heads) assert.ok(a.x + a.w <= h.x + 0.01 || h.x + h.w <= a.x + 0.01 || a.y + a.h <= h.y + 0.01 || h.y + 36 <= a.y + 0.01);
  }
}
assert.deepEqual(calls, [[null, null], ['p2', at(2025, 2, 1) - 1], ['p3', at(2025, 1, 20) - 1]]);
calls = [];
await walk({}, { from: 1, until: at(2025, 2, 1) }, () => {}, list);
assert.equal(calls.length, 2); // stops once past `until`
let stuck = 0;
await walk({}, {}, () => {}, async () => { stuck++; return { items: [{ key: 'x', taken: 5 }], next: 'same', last: 5 }; });
assert.equal(stuck, 2); // a cursor that never advances can't loop forever
assert.equal(monthStart(at(2025, 11, 31), 1), at(2026, 0, 1));

assert.equal(searchText('/u/4/search/beach%20day'), 'beach day');
assert.equal(searchText('/search/New+Delhi/'), 'New Delhi');
assert.equal(searchText('/search/CgRCZW4iBhIEGgJ8ABC/Mum'), 'Mum');
assert.equal(searchText('/search/_cABC123', ' Mum '), 'Mum');
assert.equal(searchText('/search/CgRCZW4iBhIEGgJ8ABC'), '');
assert.equal(searchText('/search/congratulations'), 'congratulations');
assert.equal(searchText('/search/beach/photo/KEY'), null);
assert.equal(searchText('/u/1/'), null);

// Faces: string and nested covers, unnamed groups, other sections ignored.
const row = (id, name, cover = 'https://c/' + id) => [[id], [cover, null, null, null, null, name]];
assert.deepEqual(toPeople(['n', [[2, [row('x', 'Dog')]], [1, [row('a', ' Asha '), row('b', null, ['https://c/b'])]]]]), {
  people: [{ id: 'a', thumb: 'https://c/a', name: 'Asha' }, { id: 'b', thumb: 'https://c/b', name: '' }], next: 'n',
});
assert.deepEqual(toPeople([null, null]), { people: [], next: null });
const facePages = { null: { people: [{ id: 'a', name: 'A' }], next: 'p2' }, p2: { people: [], next: 'p3' }, p3: { people: [{ id: 'b', name: '' }], next: 'p4' }, p4: { people: [{ id: 'b', name: '' }, { id: 'c', name: '' }], next: 'p4' } };
const facePage = async (_, next) => facePages[next];
assert.deepEqual((await listPeople({}, false, facePage)).map((p) => p.id), ['a', 'b', 'c']); // repeated token stops
assert.deepEqual((await listPeople({}, true, facePage)).map((p) => p.id), ['a', 'b']);
const one = { email: 'one' }, two = { email: 'two' };
const merged = mergePeople([{ account: one, people: [{ id: '1', name: 'Shashwat Gupta' }, { id: '2', name: '' }] }, { account: two, people: [{ id: '3', name: 'shashwat  gupta ' }, { id: '4', name: 'Mum' }] }]);
assert.deepEqual([...merged.values()].map((p) => [p.name, p.faces.map((f) => f.id)]), [['Shashwat Gupta', ['1', '3']], ['Mum', ['4']]]);

// Storage: the second number may be the limit or the space left; anything else is refused.
const G = 1024 ** 3;
const shown = readSizes('7.7 GB of 15 GB used');
assert.deepEqual(shown, { used: 7.7 * G, limit: 15 * G });
assert.deepEqual(readSizes('15 GB में से 7,7 GB'), shown);
assert.equal(readSizes('Storage'), null);
assert.equal(quotaMeaning([7.72 * G, 15 * G], shown)(1, 9), 9);
assert.equal(quotaMeaning([7.72 * G, 7.28 * G], shown)(1, 9), 10);
assert.equal(quotaMeaning([7.72 * G, 99 * G], shown), null);
assert.equal(quotaMeaning([2 * G, 15 * G], shown), null);
assert.equal(gb(45 * G), '45 GB');
assert.equal(searchText('/u/2/person/AF1QipXXXXXXXXXXXXXXXXXX'), '');

// Albums and videos.
const { toAlbums, albumPath, mergeAlbums, listAlbums } = globalThis.PM;
assert.equal(toPage([[['v', ['t'], 1, 0, 0, { 76647426: [9000] }]]]).items[0].video, 9000);
assert.deepEqual(toAlbums([[['A1', ['https://c'], 5, { 72930366: [1, ' Goa ', [], 55, true, 'KEY'] }], ['A2', null]], '']), {
  albums: [{ id: 'A1', thumb: 'https://c', title: 'Goa', count: 55, authKey: 'KEY' }, { id: 'A2', thumb: '', title: '', count: null, authKey: null }], next: null,
});
assert.equal(albumPath({ id: 'A', authKey: null }, 'k'), 'album/A/photo/k');
assert.equal(albumPath({ id: 'A', authKey: 'x/y' }, 'k'), 'share/A/photo/k?key=x%2Fy');
assert.deepEqual(mergeAlbums([
  { account: one, albums: [{ id: '1', title: 'Goa' }, { id: '2', title: '' }] },
  { account: two, albums: [{ id: '3', title: 'goa' }, { id: '4', title: '' }] },
]).map((a) => a.parts.map((p) => p.album.id)), [['1', '3'], ['2'], ['4']]);
assert.equal((await listAlbums({}, async () => ({ albums: [{ id: 'x' }], next: 'same' }))).length, 1);

// Days follow the camera's time zone, and a missing or absurd offset falls back to this computer's.
const utc = Date.UTC(2025, 5, 1, 20);
assert.equal(dayOf(utc, IST), at(2025, 5, 2));
assert.equal(dayOf(utc, -7 * 36e5), at(2025, 5, 1));
assert.equal(toPage([[['k', ['t'], utc, 'd', 999 * 36e5]]]).items[0].day, new Date(utc).setHours(0, 0, 0, 0));
assert.equal(toPage([[['k', ['t'], utc]]]).items[0].day, new Date(utc).setHours(0, 0, 0, 0));

// A moved format is reported, not shown as an empty library.
assert.throws(() => toPage([[[1, 2, 3]]]), /unexpected photo format/);
assert.throws(() => toAlbums([[[7]]]), /unexpected album format/);
assert.throws(() => toPeople([null, [[1, [[null]]]]]), /unexpected face format/);
for (const [message, changed] of [['unexpected photo format', true], ['empty payload (request rejected)', true], ['HTTP 429', false], ['HTTP 403', false], ['HTTP 503', false], ['Failed to fetch', false], ['signed out', false], ['Extension context invalidated.', false], ["Cannot read properties of undefined", true]]) {
  assert.equal(explain(new Error(message)).changed, changed, message);
}

// Recovery: one renewal shared by parallel requests, only for refusals, never into another account.
let renewals = 0;
const tokens = { n: 2, email: 'me', at: 'old' };
const renew = async (n) => { renewals++; return { n, email: 'me', at: 'new' }; };
const sendOnce = async () => { if (tokens.at === 'old') throw new Error('HTTP 400'); return tokens.at; };
assert.deepEqual(await Promise.all([withRecovery(tokens, sendOnce, renew), withRecovery(tokens, sendOnce, renew)]), ['new', 'new']);
assert.equal(renewals, 1);
await assert.rejects(withRecovery(tokens, async () => { throw new Error('HTTP 400'); }, renew), /HTTP 400/); // just renewed: no loop
assert.equal(renewals, 1);
await assert.rejects(withRecovery({ n: 0, email: 'me' }, async () => { throw new Error('HTTP 429'); }, renew), /429/);
await assert.rejects(withRecovery({ n: 0, email: 'me' }, async () => { throw new Error('HTTP 403'); }, async () => ({ email: 'someone else' })), /order of accounts/);
assert.equal(renewals, 1);

// Refresh plan: nothing, only recent months, or everything.
const now = at(2025, 5, 20);
const cache = { at: now - 1000, fullAt: now - 1000, newest: at(2025, 5, 10) };
assert.deepEqual(refreshPlan(undefined, 5, now), { read: 'all' });
assert.deepEqual(refreshPlan(cache, cache.newest, now), { read: 'none' });
assert.deepEqual(refreshPlan(cache, at(2025, 5, 19), now), { read: 'recent', start: at(2025, 4, 1) });
assert.deepEqual(refreshPlan(cache, at(2025, 3, 3), now), { read: 'recent', start: at(2025, 2, 1) }); // newest photos were deleted
assert.deepEqual(refreshPlan({ ...cache, at: now - 2 * 864e5 }, cache.newest, now).read, 'recent');
assert.deepEqual(refreshPlan({ ...cache, fullAt: now - 8 * 864e5 }, cache.newest, now), { read: 'all' });
assert.deepEqual([...replaceFrom(new Map([[30, [1]], [20, [2]], [10, [3]]]), 20, new Map([[40, [9]], [20, [8]]]))], [[40, [9]], [20, [8]], [10, [3]]]);
assert.deepEqual(onThisDay(new Map([[at(2025, 5, 20), []], [at(2023, 5, 20), []], [at(2024, 5, 20), []], [at(2024, 5, 21), []]]), now), [at(2024, 5, 20), at(2023, 5, 20)]);
assert.ok(ZONE >= 14 * 36e5);

// Mixed dates, copies and downloads.
const { mergeMonths, findCopies, rowStyle } = globalThis.PM;
const mixed = mergeMonths([new Map([[at(2025, 5, 2), [1]], [at(2024, 0, 1), [2]]]), new Map([[at(2025, 5, 9), [3]], [at(2025, 5, 2), [4]]])]);
assert.deepEqual([...mixed].map(([m, { days, sources }]) => [m, sources, [...days]]), [
  [at(2025, 5, 1), [0, 1], [[at(2025, 5, 9), [3]], [at(2025, 5, 2), [1, 4]]]],
  [at(2024, 0, 1), [0], [[at(2024, 0, 1), [2]]]],
]);
const photo = (account, key, dedup, taken, pixels = '10x10') => ({ account, item: { key, dedup, taken, pixels, video: 0 } });
const copies = findCopies([
  photo(one, 'a', 'same', 1), photo(two, 'b', 'same', 2), // copies by Google's key
  photo(one, 'j', 'key', 3), photo(two, 'k', 'key', 4, '20x20'), // same key, other size: not a copy
  photo(one, 'c', 'x', 5), photo(two, 'd', 'y', 5), // same moment and size
  photo(one, 'e', 'p', 7), photo(one, 'f', 'q', 7), photo(two, 'g', 'r', 7), // a burst: left out
  photo(one, 'h', '', 9, 'undefinedxundefined'), photo(two, 'i', '', 9, 'undefinedxundefined'), // unknown size: left out
]);
assert.deepEqual(copies.exact.map((g) => g.map((e) => e.item.key)), [['a', 'b']]);
assert.deepEqual(copies.possible.map((g) => g.map((e) => e.item.key)), [['c', 'd']]);
assert.ok(rowStyle(360).row < rowStyle(800).row && !rowStyle(1200).row);

const asked = [];
let listener;
globalThis.chrome = { runtime: { id: 'me', onMessage: { addListener: (f) => { listener = f; } } }, downloads: { download: async ({ url }) => { asked.push(url); } } };
await import('./background.js');
const ok = 'https://photos.fife.usercontent.google.com/pw/x=d?authuser=1';
const reply = await new Promise((resolve) => assert.equal(listener({ type: 'download', urls: [ok, 'https://evil.com/x', 'http://lh3.googleusercontent.com/x', 'https://googleusercontent.com.evil.com/x', 'nonsense'] }, { id: 'me' }, resolve), true));
assert.deepEqual(asked, [ok]);
assert.deepEqual(reply, { started: 1, error: 'not a Google photo address' });
assert.equal(listener({ type: 'download', urls: [ok] }, { id: 'other' }, () => {}), false);

console.log('all checks passed');
