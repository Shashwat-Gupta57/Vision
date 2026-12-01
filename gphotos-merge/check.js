import assert from 'node:assert/strict';
import './lib.js';

const { readTokens, readData, toPage, toPeople, listPeople, mergePeople, readSizes, quotaMeaning, gb, scanAccounts, olderThan, accountRows, walk, monthStart, countDays, byMonth, packedHeight, searchText } = globalThis.PM;

const html = String.raw`window.WIZ_global_data = {"oPEP7c":"a@example.com","FdrFJe":"-123","cfb2h":"build_1","eptZe":"\/u\/1\/_\/PhotosUi\/","SNlM0e":"tok=:1"};`;
assert.deepEqual(readTokens(html), { email: 'a@example.com', sid: '-123', bl: 'build_1', path: '/u/1/_/PhotosUi/', at: 'tok=:1' });
assert.throws(() => readTokens('<html>signed out</html>'), /not found/);

const wrap = (payload) => `)]}'\n\n123\n${JSON.stringify([['wrb.fr', 'lcxiM', payload]])}\n`;
const page = (body) => toPage(readData(body));
const item = ['KEY', ['https://thumb', 10, 20], 1700000000000];
assert.deepEqual(page(wrap(JSON.stringify([[item], 'NEXT', '42']))), { items: [{ key: 'KEY', thumb: 'https://thumb', taken: 1700000000000, video: false }], next: 'NEXT', last: 42 });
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
  { items: [{ key: 'a', taken: at(2025, 2, 5) }, { key: 'b', taken: at(2025, 2, 1) }], next: 'p2', last: at(2025, 2, 1) },
  { items: [], next: 'p3', last: at(2025, 1, 20) }, // an empty page in the middle must not stop the walk
  { items: [{ key: 'b', taken: at(2025, 2, 1) }, { key: 'c', taken: at(2025, 0, 9) }], next: null, last: at(2025, 0, 9) },
];
let calls = [];
const list = async (_, pageId, from) => { calls.push([pageId, from]); return pages[calls.length - 1]; };
const days = new Map();
await walk({}, {}, (items) => countDays(days, items), list);
assert.deepEqual([...days], [[at(2025, 2, 5), 1], [at(2025, 2, 1), 1], [at(2025, 0, 9), 1]]);
assert.deepEqual([...byMonth(days)].map(([m, d]) => [m, [...d.keys()]]), [[at(2025, 2, 1), [at(2025, 2, 5), at(2025, 2, 1)]], [at(2025, 0, 1), [at(2025, 0, 9)]]]);
// 4 columns: days of 2+2 share a line, 3 starts a new one, 5 needs its own two rows.
assert.equal(packedHeight([2, 2, 3, 5], 4, 100, 4, 36), 140 + 140 + 244);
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
assert.equal(toPage([[['v', ['t'], 1, { 76647426: [9000] }]]]).items[0].video, true);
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

console.log('all checks passed');
