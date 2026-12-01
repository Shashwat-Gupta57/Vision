// Shared by the settings popup and the photos.google.com script.
// Google's web format is undocumented; field positions come from xob0t/Google-Photos-Toolkit.
(() => {
  const ORIGIN = 'https://photos.google.com';
  const ZONE = 15 * 36e5; // no UTC offset is larger than this
  const KEYS = { email: 'oPEP7c', sid: 'FdrFJe', bl: 'cfb2h', path: 'eptZe', at: 'SNlM0e' };

  function readTokens(html) {
    const tokens = {};
    for (const [name, key] of Object.entries(KEYS)) {
      const match = html.match(new RegExp(`"${key}":("(?:\\\\.|[^"\\\\])*")`));
      if (match) tokens[name] = JSON.parse(match[1]);
    }
    if (!tokens.email && !tokens.at) throw new Error('signed out');
    const missing = Object.keys(KEYS).filter((name) => tokens[name] === undefined);
    if (missing.length) throw new Error(`page tokens not found: ${missing.join(', ')}`);
    return tokens;
  }

  function readData(body) {
    const line = body.split('\n').find((l) => l.includes('wrb.fr'));
    if (!line) throw new Error('no wrb.fr line in response');
    const payload = JSON.parse(line)[0]?.[2];
    if (!payload) throw new Error('empty payload (request rejected)');
    return JSON.parse(payload);
  }

  // Width / height, limited so panoramas and tall screenshots stay usable in a row.
  const shape = (w, h) => Math.round(Math.min(2.5, Math.max(0.5, w / h || 1)) * 100) / 100;

  // The camera's UTC offset in ms, or this computer's if Google gives none.
  const offsetOf = (taken, offset) => (Number.isFinite(offset) && Math.abs(offset) <= ZONE ? offset : -new Date(taken).getTimezoneOffset() * 60000);

  // Midnight, as this computer stores it, of the calendar day the photo was taken where it was taken.
  const dayOf = (taken, offset) => {
    const wall = new Date(taken + offset);
    return new Date(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate()).getTime();
  };

  // video: length in ms, or 0 for a photo.
  const toItem = (i) => {
    const video = Object(i.at(-1))[76647426];
    const offset = offsetOf(i[2], i[4]);
    return { key: i[0], thumb: i[1]?.[0], taken: i[2], offset, day: dayOf(i[2], offset), ratio: shape(i[1]?.[1], i[1]?.[2]), pixels: `${i[1]?.[1]}x${i[1]?.[2]}`, dedup: typeof i[3] === 'string' ? i[3] : '', video: video ? Number(video[0]) || 1 : 0 };
  };

  // Rows that all miss what we need mean the format moved: say so instead of showing nothing.
  function expect(rows, ok, what) {
    if (!Array.isArray(rows) || (rows.length && !rows.some(ok))) throw new Error(`unexpected ${what} format`);
    return rows;
  }

  const toPage = (data) => ({
    items: expect(data[0] ?? [], (i) => typeof i?.[0] === 'string' && typeof i[1]?.[0] === 'string' && Number.isFinite(i[2]), 'photo').map(toItem),
    next: data[1] || null,
    last: Number(data[2]) || null,
  });

  // Albums keep their details in a trailing { 72930366: [kind, title, dates, count, shared, authKey] }.
  function toAlbums(data) {
    const albums = expect(data[0] ?? [], (row) => typeof row?.[0] === 'string', 'album').map((row) => {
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
    const rows = expect(data[1]?.find((s) => s?.[0] === 1)?.[1] ?? [], (r) => typeof r?.[0]?.[0] === 'string', 'face');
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

  const getTokens = async (n) => ({ ...readTokens(await request(`${ORIGIN}/u/${n}/`)), n });

  // Page tokens expire in tabs left open for long: on a refusal, fetch new ones once and try again.
  async function withRecovery(tokens, send, renew = getTokens) {
    try {
      return await send();
    } catch (error) {
      if (!/HTTP 40[013]|no wrb\.fr|empty payload/.test(error.message) || Date.now() - (tokens.renewedAt ?? 0) < 30000) throw error;
      tokens.renewing ??= (async () => {
        const fresh = await renew(tokens.n);
        if (fresh.email !== tokens.email) throw new Error('signed out, or the order of accounts changed: reload the page');
        Object.assign(tokens, fresh, { renewedAt: Date.now() });
      })().finally(() => { tokens.renewing = null; });
      await tokens.renewing;
      return send();
    }
  }

  const rpc = (tokens, id, args) => withRecovery(tokens, () => send(tokens, id, args));

  async function send(tokens, id, args) {
    const query = new URLSearchParams({ rpcids: id, 'source-path': '/', 'f.sid': tokens.sid, bl: tokens.bl, pageId: 'none', rt: 'c' });
    const body = new URLSearchParams({ 'f.req': JSON.stringify([[[id, JSON.stringify(args), null, 'generic']]]), at: tokens.at });
    return readData(await request(`${ORIGIN}${tokens.path}data/batchexecute?${query}`, { method: 'POST', body }));
  }

  // Every request here is read-only. The first lists by date taken, newest first, starting at `from`.
  const listPage = async (tokens, pageId = null, from = null) => toPage(await rpc(tokens, 'lcxiM', [pageId, from, 500, null, 1, 1]));
  const searchPage = async (tokens, text, pageId = null) => toPage(await rpc(tokens, 'EzkLib', [text, null, pageId]));
  const favouritesPage = async (tokens, pageId = null) => toPage(await rpc(tokens, 'EzkLib', ['Favorites', [[5, '8', 0, 9]], pageId]));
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

  // What went wrong, in plain words. changed: Google's answer made no sense, so its site may have changed.
  function explain(error) {
    const message = String(error?.message ?? error);
    const known = [
      [/context invalidated/i, 'Vision was updated, reload this page'],
      [/failed to fetch|networkerror/i, 'no connection, or signed out'],
      [/HTTP 429/, 'Google is limiting requests, try again in a few minutes'],
      [/HTTP 40[013]/, 'Google refused the request, try signing in again'],
      [/HTTP 5\d\d/, 'Google had a problem, try again later'],
      [/signed out|not signed in|no photos returned/, message],
    ].find(([pattern]) => pattern.test(message));
    return known ? { text: known[1], changed: false } : { text: `unexpected answer from Google: ${message}`, changed: true };
  }

  const monthStart = (ms, offset = 0) => {
    const d = new Date(ms);
    return new Date(d.getFullYear(), d.getMonth() + offset, 1).getTime();
  };

  // Adds items to a Map of day start -> photo shapes (width / height), in order.
  function groupDays(days, items) {
    for (const { day, ratio } of items) {
      if (!days.has(day)) days.set(day, []);
      days.get(day).push(ratio);
    }
  }

  // The cached days with everything from `start` onwards replaced by freshly read days.
  const replaceFrom = (days, start, fresh) => new Map([...fresh, ...[...days].filter(([day]) => day < start)]);

  // How much of a cached account to read again: 'none', 'recent' (from `start`) or 'all'.
  function refreshPlan(cached, newest, now) {
    if (!cached || newest === undefined || now - cached.fullAt > 7 * 864e5) return { read: 'all' };
    if (cached.newest === newest && now - cached.at < 864e5) return { read: 'none' };
    return { read: 'recent', start: monthStart(Math.min(cached.newest, newest), -1) };
  }

  // Days matching today's date in earlier years, newest first.
  const onThisDay = (days, now) => [...days.keys()].filter((day) => {
    const [a, b] = [new Date(day), new Date(now)];
    return a.getMonth() === b.getMonth() && a.getDate() === b.getDate() && a.getFullYear() < b.getFullYear();
  }).sort((a, b) => b - a);

  // Map of day start -> shapes, grouped into a Map of month start -> Map of its days, newest first.
  function byMonth(days) {
    const months = new Map();
    for (const [day, shapes] of [...days].sort(([a], [b]) => b - a)) {
      const start = monthStart(day);
      if (!months.has(start)) months.set(start, new Map());
      months.get(start).set(day, shapes);
    }
    return months;
  }

  // Several accounts' days as one timeline: Map of month start -> { days, sources (positions in the list) }, newest first.
  function mergeMonths(list) {
    const months = new Map();
    for (const [source, days] of list.entries()) {
      for (const [start, part] of byMonth(days)) {
        if (!months.has(start)) months.set(start, { days: new Map(), sources: [] });
        const month = months.get(start);
        month.sources.push(source);
        for (const [day, shapes] of part) month.days.set(day, [...month.days.get(day) ?? [], ...shapes]);
      }
    }
    for (const month of months.values()) month.days = new Map([...month.days].sort(([a], [b]) => b - a));
    return new Map([...months].sort(([a], [b]) => b - a));
  }

  // Sets of copies among [{ account, item }]. exact: Google's key for the file and the size match. possible: same moment, size
  // and length in different accounts; moments with several photos in one account (bursts) are left out.
  function findCopies(entries) {
    const groupBy = (list, key) => {
      const groups = new Map();
      for (const entry of list) {
        const k = key(entry.item);
        if (k) groups.set(k, [...groups.get(k) ?? [], entry]);
      }
      return [...groups.values()].filter((g) => g.length > 1);
    };
    const exact = groupBy(entries, (i) => i.dedup && `${i.dedup}|${i.pixels}|${i.video}`);
    const taken = new Set(exact.flat());
    const possible = groupBy(entries.filter((e) => !taken.has(e)), (i) => (/^\d+x\d+$/.test(i.pixels) ? `${i.taken}|${i.pixels}|${i.video}` : ''))
      .filter((g) => new Set(g.map((e) => e.account)).size === g.length);
    return { exact, possible };
  }

  // Row height for the space available: phones get smaller rows.
  const rowStyle = (width) => (width < 500 ? { row: 110, gap: 2, minDay: 120, dayGap: 8 } : width < 900 ? { row: 150 } : {});

  // Justified layout of one month, like Google's grid: rows span the width with real photo shapes, and days too
  // small for a full row share a line. Returns the total height and the position of every heading and photo.
  function justify(days, width, { row = 200, gap = 4, heading = 36, dayGap = 16, minDay = 140, stretch = 1.4 } = {}) {
    const heads = [];
    const boxes = [];
    let y = 0;
    const sum = (shapes) => shapes.reduce((a, b) => a + b, 0);
    const span = (shapes, height) => sum(shapes) * height + gap * (shapes.length - 1);
    const dayWidth = (shapes, height) => Math.max(minDay, span(shapes, height));
    const place = (shapes, height, left, top) => {
      for (const ratio of shapes) {
        boxes.push({ x: left, y: top, w: ratio * height, h: height });
        left += ratio * height + gap;
      }
    };

    let line = []; // small days waiting to share a line
    const lineWidth = (list, height) => list.reduce((a, [, shapes]) => a + dayWidth(shapes, height), dayGap * (list.length - 1));
    const flush = () => {
      if (!line.length) return;
      const free = width - lineWidth(line, row);
      const height = Math.min(row * stretch, row + Math.max(0, free) / sum(line.flatMap(([, shapes]) => shapes)));
      let x = 0;
      for (const [day, shapes] of line) {
        const w = dayWidth(shapes, height);
        heads.push({ day, x, y, w });
        place(shapes, height, x, y + heading);
        x += w + dayGap;
      }
      y += heading + height + gap;
      line = [];
    };

    for (const [day, shapes] of days) {
      const rows = [];
      let current = [];
      for (const ratio of shapes) {
        current.push(ratio);
        if (span(current, row) < width) continue;
        rows.push([current, (width - gap * (current.length - 1)) / sum(current)]);
        current = [];
      }
      if (!rows.length) {
        if (line.length && lineWidth([...line, [day, current]], row) > width) flush();
        line.push([day, current]);
        continue;
      }
      flush();
      if (current.length) rows.push([current, Math.min(row * stretch, (width - gap * (current.length - 1)) / sum(current))]);
      heads.push({ day, x: 0, y, w: width });
      y += heading;
      for (const [part, height] of rows) {
        place(part, height, 0, y);
        y += height + gap;
      }
    }
    flush();
    return { height: Math.ceil(y), heads, boxes };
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

  globalThis.PM = { ORIGIN, readTokens, readData, toPage, toPeople, toAlbums, albumPath, mergeAlbums, albumPage, listAlbums, getTokens, listPage, searchPage, favouritesPage, mergeMonths, findCopies, rowStyle, personPage, listPeople, nameKey, mergePeople, getQuota, readSizes, quotaMeaning, gb, walk, ZONE, dayOf, withRecovery, explain, replaceFrom, refreshPlan, onThisDay, monthStart, groupDays, byMonth, justify, searchText, scanAccounts, olderThan, accountRows };
})();
