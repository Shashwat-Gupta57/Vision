// Shared by the settings popup and the photos.google.com script.
// Google's web format is undocumented; field positions come from xob0t/Google-Photos-Toolkit.
(() => {
  const ORIGIN = 'https://photos.google.com';
  const KEYS = { email: 'oPEP7c', sid: 'FdrFJe', bl: 'cfb2h', path: 'eptZe', at: 'SNlM0e' };

  function readTokens(html) {
    const tokens = {};
    for (const [name, key] of Object.entries(KEYS)) {
      const match = html.match(new RegExp(`"${key}":("(?:\\\\.|[^"\\\\])*")`));
      if (!match) throw new Error(`token ${key} not found (signed out, or page format changed)`);
      tokens[name] = JSON.parse(match[1]);
    }
    return tokens;
  }

  function readData(body) {
    const line = body.split('\n').find((l) => l.includes('wrb.fr'));
    if (!line) throw new Error('no wrb.fr line in response');
    const payload = JSON.parse(line)[0]?.[2];
    if (!payload) throw new Error('empty payload (request rejected)');
    return JSON.parse(payload);
  }

  const toPage = (data) => ({
    items: (data[0] ?? []).map((i) => ({ key: i[0], thumb: i[1]?.[0], taken: i[2], video: Boolean(Object(i.at(-1))[76647426]) })),
    next: data[1] || null,
    last: Number(data[2]) || null,
  });

  // Albums keep their details in a trailing { 72930366: [kind, title, dates, count, shared, authKey] }.
  function toAlbums(data) {
    const albums = (data[0] ?? []).map((row) => {
      const meta = row.findLast((v) => v && typeof v === 'object' && !Array.isArray(v))?.[72930366] ?? [];
      return { id: row[0], thumb: row[1]?.[0] ?? '', title: (meta[1] ?? '').trim(), count: meta[3] ?? null, authKey: meta[5] ?? null };
    });
    return { albums, next: data[1] || null };
  }

  // Album photos open under their album: their IDs differ from the library's.
  const albumPath = (album, key) => (album.authKey
    ? `share/${encodeURIComponent(album.id)}/photo/${encodeURIComponent(key)}?key=${encodeURIComponent(album.authKey)}`
    : `album/${encodeURIComponent(album.id)}/photo/${encodeURIComponent(key)}`);

  // Same-titled albums become one; untitled ones stay separate. lists: [{ account, albums }].
  function mergeAlbums(lists) {
    const merged = new Map();
    for (const { account, albums } of lists) {
      for (const album of albums) {
        const key = album.title ? `t:${nameKey(album.title)}` : `i:${album.id}`;
        if (!merged.has(key)) merged.set(key, { title: album.title, parts: [] });
        merged.get(key).parts.push({ account, album });
      }
    }
    return [...merged.values()];
  }

  // Face groups; row layout from andrewfurman/google-photos-web-cli. Unnamed groups have name ''.
  function toPeople(data) {
    const rows = data[1]?.find((s) => s?.[0] === 1)?.[1] ?? [];
    const people = rows.filter((r) => r?.[0]?.[0]).map((r) => {
      const cover = [r[1]?.[0]].flat(2)[0];
      const name = typeof r[1]?.[5] === 'string' ? r[1][5].trim() : '';
      return { id: r[0][0], thumb: typeof cover === 'string' && cover.startsWith('https://') ? cover : '', name };
    });
    return { people, next: data[0] || null };
  }

  async function request(url, options) {
    const res = await fetch(url, { credentials: 'include', ...options });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
  }

  const getTokens = async (n) => readTokens(await request(`${ORIGIN}/u/${n}/`));

  async function rpc(tokens, id, args) {
    const query = new URLSearchParams({ rpcids: id, 'source-path': '/', 'f.sid': tokens.sid, bl: tokens.bl, pageId: 'none', rt: 'c' });
    const body = new URLSearchParams({ 'f.req': JSON.stringify([[[id, JSON.stringify(args), null, 'generic']]]), at: tokens.at });
    return readData(await request(`${ORIGIN}${tokens.path}data/batchexecute?${query}`, { method: 'POST', body }));
  }

  // Every request here is read-only. The first lists by date taken, newest first, starting at `from`.
  const listPage = async (tokens, pageId = null, from = null) => toPage(await rpc(tokens, 'lcxiM', [pageId, from, 500, null, 1, 1]));
  const searchPage = async (tokens, text, pageId = null) => toPage(await rpc(tokens, 'EzkLib', [text, null, pageId]));
  const personPage = async (tokens, id, pageId = null) => toPage(await rpc(tokens, 'EzkLib', [null, null, pageId, null, 50, null, 1, [null, [[[[[null, id]]]]]]]));
  async function albumPage(tokens, album, pageId = null) {
    const data = await rpc(tokens, 'snAcKc', [album.id, pageId, null, album.authKey]);
    const page = toPage([data[1], data[2]]);
    for (const item of page.items) item.path = albumPath(album, item.key);
    return page;
  }

  async function listAlbums(tokens, page = async (next) => toAlbums(await rpc(tokens, 'Z5xsfc', [next, null, null, null, 1, null, 3, 50, [2], 5]))) {
    const all = new Map();
    const tried = new Set();
    for (let next = null; ;) {
      const result = await page(next);
      for (const a of result.albums) all.set(a.id, a);
      next = result.next;
      if (!next || tried.has(next)) return [...all.values()];
      tried.add(next);
    }
  }

  const peoplePage = async (tokens, pageId = null) => toPeople(await rpc(tokens, 'yQelMe', [pageId, null, null, [[1, null, 1]]]));

  // All face groups of an account. Google lists named ones first, so namedOnly can stop early.
  async function listPeople(tokens, namedOnly = false, page = peoplePage) {
    const all = new Map();
    const tried = new Set();
    for (let next = null; ;) {
      const result = await page(tokens, next);
      for (const p of result.people) if (!all.has(p.id)) all.set(p.id, p);
      next = result.next;
      if (!next || tried.has(next) || (namedOnly && result.people.length && result.people.every((p) => !p.name))) break;
      tried.add(next);
    }
    return [...all.values()];
  }

  const nameKey = (name) => name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();

  // Merges named faces across accounts. lists: [{ account, people }] -> Map of name key -> { name, faces: [{ account, id, thumb }] }.
  function mergePeople(lists) {
    const merged = new Map();
    for (const { account, people } of lists) {
      for (const { id, name, thumb } of people) {
        if (!name) continue;
        const key = nameKey(name);
        if (!merged.has(key)) merged.set(key, { name, faces: [] });
        merged.get(key).faces.push({ account, id, thumb });
      }
    }
    return merged;
  }

  // Raw storage numbers in bytes: used, and a second figure that is either the limit or the space left.
  const getQuota = async (tokens) => (await rpc(tokens, 'EzwWhf', []))[6]?.slice(0, 2).map(Number) ?? [];

  // Reads "7.7 GB of 15 GB" as bytes, in any language that uses KB/MB/GB/TB. Null if the text is something else.
  function readSizes(text) {
    const sizes = [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*([KMGT])B/g)]
      .map(([, n, unit]) => Number(n.replace(',', '.')) * 1024 ** ('KMGT'.indexOf(unit) + 1));
    return sizes.length === 2 ? { used: Math.min(...sizes), limit: Math.max(...sizes) } : null;
  }

  // Works out from Google's own displayed figure whether getQuota's second number is the limit or the space left.
  function quotaMeaning([used, other], shown) {
    const close = (a, b) => Math.abs(a - b) <= b * 0.02;
    if (Math.abs(used - shown.used) > shown.limit * 0.02) return null;
    if (close(other, shown.limit)) return (u, o) => o;
    if (close(used + other, shown.limit)) return (u, o) => u + o;
    return null;
  }

  const gb = (bytes) => `${(bytes / 1024 ** 3).toFixed(1).replace(/\.0$/, '')} GB`;

  // Pages through the library from `from` (ms) back to `until`, passing each batch of new items to onItems.
  async function walk(tokens, { from = null, until = -Infinity }, onItems, list = listPage) {
    const seen = new Set();
    for (let pageId = null, last = Infinity; ;) {
      const page = await list(tokens, pageId, from);
      onItems(page.items.filter((i) => i.taken >= until && !seen.has(i.key) && seen.add(i.key)));
      const end = page.last ?? page.items.at(-1)?.taken;
      if (!page.next || end === undefined || end >= last || end < until) return;
      [pageId, last, from] = [page.next, end, end - 1];
    }
  }

  const monthStart = (ms, offset = 0) => {
    const d = new Date(ms);
    return new Date(d.getFullYear(), d.getMonth() + offset, 1).getTime();
  };

  const dayStart = (ms) => new Date(ms).setHours(0, 0, 0, 0);

  // Adds items to a Map of day start -> photo count.
  function countDays(days, items) {
    for (const { taken } of items) {
      const day = dayStart(taken);
      days.set(day, (days.get(day) ?? 0) + 1);
    }
  }

  // Map of day start -> count, grouped into a Map of month start -> Map of its days, newest first.
  function byMonth(days) {
    const months = new Map();
    for (const [day, count] of [...days].sort(([a], [b]) => b - a)) {
      const start = monthStart(day);
      if (!months.has(start)) months.set(start, new Map());
      months.get(start).set(day, count);
    }
    return months;
  }

  // Height of one month's days packed left to right, as CSS flex-wrap lays them out.
  function packedHeight(counts, columns, side, gap, heading) {
    let height = 0;
    let used = Infinity;
    let line = 0;
    for (const count of counts) {
      const width = Math.min(count, columns);
      const rows = Math.ceil(count / columns);
      if (used + width > columns) { height += line; used = 0; line = 0; }
      used += width;
      line = Math.max(line, heading + rows * (side + gap));
    }
    return height + line;
  }

  // Text of a Google Photos search or person URL: null if not a search page, '' if it can't be turned into words.
  function searchText(path, typed = '') {
    const match = path.match(/^(?:\/u\/\d+)?\/(?:search|person)\/([^/]+)(?:\/([^/]*))?\/?$/);
    if (!match) return null;
    const decode = (part) => { try { return decodeURIComponent(part.replace(/\+/g, ' ')).trim(); } catch { return ''; } };
    if (match[2]) return decode(match[2]);
    const text = decode(match[1]);
    const internalId = text.startsWith('_') || (/^[\w-]{16,}=*$/.test(text) && /[A-Z0-9]/.test(text.slice(1)));
    return internalId ? typed.trim() : text;
  }

  // Out-of-range /u/N fails or repeats an earlier account, so stop after 3 misses in a row.
  async function scanAccounts(read = getTokens) {
    const found = [];
    for (let start = 0, misses = 0; start < 50; start += 10) {
      const batch = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => read(start + i)));
      for (const [i, { value }] of batch.entries()) {
        if (!value || found.some((a) => a.email === value.email)) misses++;
        else { found.push({ email: value.email, n: start + i }); misses = 0; }
        if (misses === 3) return found;
      }
    }
    return found;
  }

  // Accounts that continue below the current one: newest photo is older, newest first.
  const olderThan = (newest, others) => others.filter((a) => a.newest < newest).sort((a, b) => b.newest - a.newest);

  // Scanned accounts, plus saved ones the scan missed, so saving never silently drops them.
  const accountRows = (found, saved) => [
    ...found,
    ...saved.filter((s) => !found.some((f) => f.email === s.email)).map((s) => ({ ...s, missing: found.length > 0 })),
  ];

  globalThis.PM = { ORIGIN, readTokens, readData, toPage, toPeople, toAlbums, albumPath, mergeAlbums, albumPage, listAlbums, getTokens, listPage, searchPage, personPage, listPeople, nameKey, mergePeople, getQuota, readSizes, quotaMeaning, gb, walk, monthStart, dayStart, countDays, byMonth, packedHeight, searchText, scanAccounts, olderThan, accountRows };
})();
