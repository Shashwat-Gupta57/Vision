// Adds the other accounts to Google Photos: timeline, date slider, search, faces and storage. View only.
(async () => {
  const { ORIGIN, getTokens, listPage, searchPage, personPage, listPeople, nameKey, mergePeople, getQuota, readSizes, quotaMeaning, gb, walk, monthStart, dayStart, countDays, byMonth, packedHeight, searchText, scanAccounts, olderThan } = globalThis.PM;
  const { accounts = [] } = await chrome.storage.local.get('accounts');
  if (accounts.length < 2) return; // not configured: do nothing

  const here = Number(location.pathname.match(/^\/u\/(\d+)/)?.[1] ?? 0);
  const current = await getTokens(here);
  if (!accounts.some((a) => a.email === current.email)) return;

  const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
  // Keep Google's own click and keyboard handlers away from our elements.
  const shield = (node) => {
    for (const type of ['click', 'mousedown', 'pointerdown', 'keydown']) node.addEventListener(type, (e) => e.stopPropagation());
    return node;
  };

  const timeline = shield(el('section', { className: 'pm-section', hidden: true }));
  const status = el('p', { textContent: 'Loading older accounts…', role: 'status' });
  const list = el('div');
  timeline.append(list, status);

  const results = shield(el('section', { className: 'pm-section', hidden: true }));
  const pill = shield(el('button', { id: 'pm-pill', type: 'button', hidden: true }));
  pill.onclick = () => (results.hidden ? faces : results).scrollIntoView({ behavior: 'smooth' });

  const problems = [];
  const say = (text) => { status.textContent = [text, ...problems].filter(Boolean).join(' · '); };
  const GAP = 4;
  const DAY_HEADING = 36; // matches h4 height in content.css
  const dayLabel = (ms) => new Date(ms).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const label = (ms) => new Date(ms).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });

  function tile(account, item) {
    const link = el('a', { href: `${ORIGIN}/u/${account.n}/photo/${encodeURIComponent(item.key)}`, target: '_blank', rel: 'noreferrer' });
    link.append(el('img', {
      loading: 'lazy',
      alt: `Photo from ${account.email}, ${new Date(item.taken).toLocaleDateString()}`,
      src: `${item.thumb}=w400-h400-k-no?authuser=${account.n}`,
    }));
    return link;
  }

  // ---- Where things go. Google Photos is a single-page app, so this is re-checked on a timer. ----
  let scroller;
  const scrolls = (e) => /auto|scroll/.test(getComputedStyle(e).overflowY);
  const area = (e) => e.clientWidth * e.clientHeight;
  const overflows = (e) => e.scrollHeight > e.clientHeight + 50;

  function findScroller() {
    const centre = [];
    for (let e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); e; e = e.parentElement) {
      if (area(e) > innerWidth * innerHeight / 2 && scrolls(e)) centre.push(e);
    }
    const byArea = (a, b) => area(b) - area(a);
    const onTop = centre.filter(overflows).sort(byArea)[0] ?? centre[0];
    if (onTop) return onTop;
    if (scroller?.isConnected && scroller.checkVisibility({ checkVisibilityCSS: true })) return scroller;
    return [...document.querySelectorAll('div, c-wiz, main')]
      .filter((e) => !e.closest('.pm-section') && e.clientHeight && overflows(e) && scrolls(e)).sort(byArea)[0];
  }

  function place() {
    const onTimeline = /^(\/u\/\d+)?\/?$/.test(location.pathname);
    const typed = document.querySelector('[role="search"] input, input[role="combobox"], form input[type="text"]')?.value;
    const query = searchText(location.pathname, typed);
    const onFaces = /^(\/u\/\d+)?\/people\/?$/.test(location.pathname);
    const section = onTimeline ? timeline : onFaces ? faces : query !== null ? results : null;
    timeline.hidden = section !== timeline;
    results.hidden = section !== results;
    faces.hidden = section !== faces;
    if (query !== null) search(query);
    if (onFaces && !facesOpen) showFaces();
    facesOpen = onFaces;
    if (onFaces && faces.count) pill.textContent = `${faces.count} people from all accounts ↓`;
    pill.hidden = !(results.hidden ? onFaces && faces.count && faces.getBoundingClientRect().top > innerHeight : results.matches);
    placeStorage();
    if (!pill.isConnected) document.body.append(pill, scrub, info);
    if (section) scroller = findScroller();
    if (section && scroller) {
      if (getComputedStyle(scroller).position === 'static') scroller.style.position = 'relative';
      if (section.parentElement !== scroller) scroller.append(section);
      const bottom = Math.max(0, ...[...scroller.children].filter((c) => !c.classList.contains('pm-section'))
        .map((c) => c.offsetTop + Math.max(c.offsetHeight, c.scrollHeight)));
      section.style.top = `${bottom}px`;
    }
    drawScrub(onTimeline);
  }

  // ---- Timeline: one block per month, sized from its photo counts per day, filled only while near the screen. ----
  const blocks = new Map(); // element -> block

  function tiles() {
    const width = list.clientWidth;
    const columns = Math.max(1, Math.floor((width + GAP) / (180 + GAP)));
    return { columns, side: Math.max(0, Math.floor((width - GAP * (columns - 1)) / columns)) };
  }

  function size(block) {
    const { columns, side } = tiles();
    list.style.setProperty('--pm-side', `${side}px`);
    block.grid.style.height = `${packedHeight(block.days.values(), columns, side, GAP, DAY_HEADING)}px`;
    for (const day of block.grid.children) {
      const across = Math.min(day.lastChild.childElementCount, columns);
      day.style.width = `${across * (side + GAP) - GAP}px`;
    }
  }
  new ResizeObserver(() => blocks.forEach(size)).observe(list);

  function showMonths(account) {
    if (!account.el) return; // the current account: Google draws it
    account.blocks ??= new Map();
    for (const [start, days] of byMonth(account.days)) {
      let block = account.blocks.get(start);
      if (!block) {
        block = { account, start, el: el('div'), grid: el('div', { className: 'pm-days' }) };
        block.el.append(el('h3', { textContent: label(start) }), block.grid);
        account.blocks.set(start, block);
        blocks.set(block.el, block);
        account.el.append(block.el);
        observer.observe(block.el);
      }
      if (!block.items) { block.days = days; size(block); }
    }
  }

  async function fetchMonth({ account, start }) {
    const items = [];
    await walk(account.tokens, { from: monthStart(start, 1) - 1, until: start }, (batch) => {
      items.push(...batch.filter((i) => monthStart(i.taken) === start));
    });
    if (!items.length) throw new Error('no photos returned');
    return items;
  }

  async function fill(block) {
    try {
      block.items ??= fetchMonth(block);
      const items = await block.items;
      if (!block.near) return;
      block.days = new Map();
      countDays(block.days, items);
      block.days = byMonth(block.days).get(block.start);
      block.grid.replaceChildren(...[...block.days.keys()].map((day) => {
        const group = el('div');
        const photos = el('div', { className: 'pm-photos' });
        photos.append(...items.filter((i) => dayStart(i.taken) === day).map((item) => tile(block.account, item)));
        group.append(el('h4', { textContent: dayLabel(day) }), photos);
        return group;
      }));
      size(block);
    } catch (error) {
      block.items = null; // scrolling back retries
      block.grid.textContent = `Could not load ${label(block.start)} (${error.message}). Scroll away and back to retry.`;
    }
  }

  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      const block = blocks.get(target);
      block.near = isIntersecting;
      clearTimeout(block.timer);
      if (isIntersecting) block.timer = setTimeout(fill, 150, block); // skips months flown past while dragging
      else block.grid.replaceChildren();
    }
  }, { rootMargin: '800px', scrollMargin: '800px' });

  // Photo counts per day for a whole account, cached for a day or until its newest photo changes.
  async function index(account) {
    const key = `days:${account.email}`;
    const cached = (await chrome.storage.local.get(key))[key];
    if (cached?.newest === account.newest && Date.now() - cached.at < 864e5) {
      account.days = new Map(cached.days);
      showMonths(account);
      return;
    }
    account.days = new Map();
    await walk(account.tokens, {}, (items) => {
      countDays(account.days, items);
      showMonths(account);
    });
    await chrome.storage.local.set({ [key]: { at: Date.now(), newest: account.newest, days: [...account.days] } });
  }

  // ---- Slider across all accounts. Replaces Google's, which only knows the current one. ----
  const scrub = shield(el('div', { id: 'pm-scrub', role: 'slider', tabIndex: 0, ariaLabel: 'Timeline date', ariaOrientation: 'vertical', hidden: true }));
  const marks = el('div');
  const bubble = el('output');
  scrub.append(marks, bubble);
  let mine;
  let stops = [];
  let hover = null;
  let google;

  // Google's slider has no stable name: look for a tall, narrow element at the right edge, outside the photo grid.
  function hideGoogleScrub(hide) {
    if (hide && !google?.isConnected) {
      google = null;
      const box = scroller.getBoundingClientRect();
      const fits = (e) => {
        const r = e.getBoundingClientRect();
        return r.width <= 200 && r.height >= box.height * 0.6 && r.right >= box.right - 60
          && !e.contains(scroller) && !e.closest('.pm-section, #pm-scrub') && !e.querySelector('a[href*="/photo/"]');
      };
      for (const inset of [8, 20, 32, 44]) {
        let found = document.elementsFromPoint(box.right - inset, box.top + box.height / 2).find(fits);
        if (!found) continue;
        while (found.parentElement && fits(found.parentElement)) found = found.parentElement;
        google = found;
        break;
      }
    }
    google?.classList.toggle('pm-google-scrub', hide);
  }

  const maxScroll = () => Math.max(1, scroller.scrollHeight - scroller.clientHeight);
  const stopAt = (top) => stops.findLast((s) => s.top <= top + 1) ?? stops[0];

  function drawScrub(onTimeline) {
    const show = Boolean(onTimeline && scroller && mine?.days?.size && blocks.size);
    scrub.hidden = !show;
    hideGoogleScrub(show);
    if (!show) return;

    const box = scroller.getBoundingClientRect();
    Object.assign(scrub.style, { left: `${box.left + scroller.clientWidth - 48}px`, top: `${box.top + 24}px`, height: `${box.height - 48}px` });

    // shortcut: positions inside Google's own grid are estimated from photo counts; read its real layout if that proves too rough.
    const gridHeight = timeline.offsetTop;
    const sum = (counts) => [...counts].reduce((a, b) => a + b, 0);
    const total = sum(mine.days.values());
    let before = 0;
    stops = [...byMonth(mine.days)].map(([start, days]) => {
      const stop = { start, top: gridHeight * before / total };
      before += sum(days.values());
      return stop;
    });
    for (const block of blocks.values()) stops.push({ start: block.start, top: gridHeight + block.el.offsetTop });
    stops.sort((a, b) => a.top - b.top);

    const height = scrub.clientHeight;
    const placed = stops.map(({ start, top }) => ({ y: Math.min(1, top / maxScroll()) * height, year: new Date(start).getFullYear() }));
    const years = [];
    for (const p of placed) {
      const last = years.at(-1);
      if (!last || (p.year !== last.year && p.y - last.y >= 22)) years.push(p);
    }
    let lastDot = -Infinity;
    const dots = placed.filter(({ y }) => {
      if (y - lastDot < 8 || years.some((p) => Math.abs(p.y - y) < 14)) return false;
      lastDot = y;
      return true;
    });
    const mark = (tag, { y, year }) => {
      const node = el(tag, { textContent: tag === 'b' ? year : '' });
      node.style.top = `${y}px`;
      return node;
    };
    marks.replaceChildren(...years.map((p) => mark('b', p)), ...dots.map((p) => mark('i', p)));
    drawBubble();
  }

  function drawBubble() {
    if (scrub.hidden || !stops.length) return;
    const ratio = hover ?? Math.min(1, scroller.scrollTop / maxScroll());
    bubble.textContent = label(stopAt(ratio * maxScroll()).start);
    bubble.style.top = `${ratio * scrub.clientHeight}px`;
    scrub.ariaValueMin = '0';
    scrub.ariaValueMax = '100';
    scrub.ariaValueNow = String(Math.round(ratio * 100));
    scrub.ariaValueText = bubble.textContent;
  }

  document.addEventListener('scroll', () => { drawBubble(); if (info.matches(':popover-open')) info.hidePopover(); }, { capture: true, passive: true });
  const point = (e) => {
    const box = scrub.getBoundingClientRect();
    hover = Math.min(1, Math.max(0, (e.clientY - box.top) / box.height));
    if (e.buttons & 1) scroller.scrollTop = hover * maxScroll();
    drawBubble();
  };
  scrub.addEventListener('pointerdown', (e) => { scrub.setPointerCapture(e.pointerId); point(e); });
  scrub.addEventListener('pointermove', point);
  scrub.addEventListener('pointerleave', () => { hover = null; drawBubble(); });
  scrub.addEventListener('wheel', (e) => { hover = null; scroller.scrollTop += e.deltaY; }, { passive: true });
  scrub.addEventListener('keydown', (e) => {
    const top = scroller.scrollTop;
    const target = e.key === 'ArrowDown' ? stops.find((s) => s.top > top + 1)
      : e.key === 'ArrowUp' ? stops.findLast((s) => s.top < top - 1) : null;
    if (!target) return;
    e.preventDefault();
    scroller.scrollTop = target.top;
  });

  // ---- Faces ----
  const everyone = () => accounts.flatMap(({ email }) => {
    const peer = connected?.ready.find((a) => a.email === email);
    return email === current.email ? [self] : peer ? [peer] : [];
  });
  const self = { email: current.email, n: here, tokens: current };
  let connected;

  const faceLists = new Map(); // namedOnly -> promise
  // { lists: [{ account, people }], missed: [text] } for every account that could be read.
  function loadPeople(namedOnly) {
    if (!faceLists.has(namedOnly)) {
      const loading = (async () => {
        connected = await peers;
        const all = everyone();
        const settled = await Promise.allSettled(all.map((account) => listPeople(account.tokens, namedOnly)));
        const missed = settled.flatMap((r, i) => (r.reason ? [`${all[i].email}: faces not read (${r.reason.message})`] : []));
        if (missed.length) faceLists.delete(namedOnly); // retried next time
        return {
          lists: settled.flatMap((r, i) => (r.value ? [{ account: all[i], people: r.value }] : [])),
          missed: [...connected.failed, ...missed],
        };
      })();
      faceLists.set(namedOnly, loading);
    }
    return faceLists.get(namedOnly);
  }

  // Which accounts have this person and which don't; null when every account that was read has them.
  function presence(person, lists) {
    const rows = lists.map(({ account }) => ({ email: account.email, has: person.faces.some((f) => f.account === account) }));
    return rows.every((r) => r.has) ? null : rows;
  }

  // One shared popover, filled by whichever badge opens it. Clicking elsewhere or Escape closes it.
  const info = shield(el('div', { id: 'pm-info', popover: 'auto' }));
  const WIDTH = 230; // matches #pm-info in content.css

  function infoBadge(name, rows) {
    const badge = el('button', { type: 'button', className: 'pm-badge', textContent: 'i', ariaLabel: `${name} is not in every account` });
    badge.popoverTargetElement = info;
    badge.addEventListener('click', () => {
      const missing = rows.filter((r) => !r.has).length;
      info.replaceChildren(
        el('strong', { textContent: name }),
        el('p', { textContent: `No face with this name in ${missing} account${missing > 1 ? 's' : ''}` }),
        ...rows.map(({ email, has }) => {
          const row = el('div', { className: has ? 'pm-has' : 'pm-lacks' });
          row.append(el('span', { textContent: email.replace(/@gmail\.com$/, ''), title: email }), el('b', { textContent: has ? '✓' : '✕', ariaLabel: has ? 'present' : 'missing', role: 'img' }));
          return row;
        }),
      );
      const box = badge.getBoundingClientRect();
      const above = box.bottom > innerHeight * 0.65;
      info.style.left = `${Math.max(8, Math.min(innerWidth - WIDTH - 8, box.left + box.width / 2 - WIDTH / 2))}px`;
      info.style.top = above ? 'auto' : `${box.bottom + 8}px`;
      info.style.bottom = above ? `${innerHeight - box.top + 8}px` : 'auto';
      info.style.transformOrigin = above ? 'bottom' : 'top';
    });
    return badge;
  }

  const faces = shield(el('section', { className: 'pm-section', hidden: true }));
  let facesOpen = false;

  function faceTile(thumb, account, name, rows, onclick) {
    const button = el('button', { type: 'button', className: 'pm-face', onclick });
    const src = !thumb ? '' : /=[^/]*$/.test(thumb) ? thumb : `${thumb}=w256-h256-k-no?authuser=${account.n}`;
    button.append(el('img', { loading: 'lazy', alt: name ? '' : `Unnamed face in ${account.email}`, src }));
    if (name) button.append(el('span', { textContent: name }));
    const wrap = el('div', { className: 'pm-tile' });
    wrap.append(button);
    if (rows) wrap.append(infoBadge(name, rows));
    return wrap;
  }

  // Photos of one person (or one unnamed face) from each account that has them.
  function showPerson(person, rows, note = '') {
    const back = el('button', { type: 'button', textContent: '← All faces', onclick: showFaces });
    const state = el('p', { role: 'status', textContent: note });
    const title = el('h2', { textContent: person.name || 'Unnamed face' });
    if (rows) title.append(infoBadge(person.name, rows));
    faces.replaceChildren(back, title, state);
    const jobs = person.faces.map(({ account, id }) => ({ account, load: (next) => personPage(account.tokens, id, next) }));
    showGroups(faces, jobs, () => back.isConnected, ({ errors }) => { state.textContent = [note, ...errors].filter(Boolean).join(' · '); });
    faces.scrollIntoView();
  }

  let facesRun = 0;
  async function showFaces() {
    const run = ++facesRun;
    const state = el('p', { role: 'status', textContent: 'Reading faces from all accounts…' });
    faces.replaceChildren(state);
    const { lists, missed } = await loadPeople(false);
    if (run !== facesRun) return;
    const merged = [...mergePeople(lists).values()].sort((a, b) => a.name.localeCompare(b.name));
    state.textContent = missed.join(' · ');
    const named = el('div', { className: 'pm-faces' });
    named.append(...merged.map((person) => {
      const { thumb, account } = person.faces.find((f) => f.thumb) ?? person.faces[0];
      const rows = presence(person, lists);
      return faceTile(thumb, account, person.name, rows, () => showPerson(person, rows));
    }));
    faces.append(el('h2', { textContent: `All accounts (${merged.length} named)` }), named);

    for (const { account, people } of lists) {
      if (account === self) continue; // Google already shows this account's unnamed faces above
      const unnamed = people.filter((p) => !p.name);
      if (!unnamed.length) continue;
      const grid = el('div', { className: 'pm-faces' });
      const more = el('button', { type: 'button', textContent: 'Show more' });
      const add = () => {
        grid.append(...unnamed.splice(0, 60).map((p) => faceTile(p.thumb, account, '', null,
          () => showPerson({ name: '', faces: [{ account, id: p.id }] }, null, `From ${account.email}`))));
        more.hidden = !unnamed.length;
      };
      more.onclick = add;
      faces.append(el('h2', { textContent: `Unnamed, from ${account.email} (${unnamed.length})` }), grid, more);
      add();
    }
    faces.count = merged.length;
  }

  // Google's own face pages use internal IDs in the address: match them to one of this account's named faces.
  async function personFor(query) {
    const { lists, missed } = await loadPeople(true);
    const merged = mergePeople(lists);
    let person = merged.get(nameKey(query));
    if (!person) {
      const parts = location.pathname.split('/').flatMap((part) => {
        try { return [part, atob(part.replace(/-/g, '+').replace(/_/g, '/'))]; } catch { return [part]; }
      });
      const mineHere = lists.find((l) => l.account === self)?.people ?? [];
      const face = mineHere.find((p) => p.name && parts.some((part) => part.includes(p.id)));
      if (face) person = merged.get(nameKey(face.name));
    }
    return { person, lists, missed };
  }

  // ---- Storage ----
  const storage = el('div', { id: 'pm-storage' });
  let quotas;
  let ticks = 0;

  function placeStorage() {
    if (storage.isConnected || ticks++ % 4) return;
    const text = [...document.querySelectorAll('div, span, a')].findLast((e) => e.textContent.length < 60
      && readSizes(e.textContent) && e.checkVisibility() && !e.closest('.pm-section, #pm-storage'));
    if (!text) return;
    const bar = text.previousElementSibling;
    text.parentElement.insertBefore(storage, bar && bar.offsetHeight <= 16 ? bar : text);
    showStorage(readSizes(text.textContent));
  }

  async function showStorage(shown) {
    quotas ??= (async () => {
      connected = await peers;
      return Promise.allSettled(everyone().map(async (account) => ({ account, quota: await getQuota(account.tokens) })));
    })();
    const read = (await quotas).flatMap((r) => (r.value ? [r.value] : []));
    const own = read.find((r) => r.account === self);
    const limitOf = own && quotaMeaning(own.quota, shown);
    const good = limitOf ? read.filter((r) => r.quota.length === 2 && r.quota.every(Number.isFinite)) : [];
    if (!good.length) {
      storage.textContent = 'Vision: could not read combined storage';
      quotas = null;
      return;
    }
    const used = good.reduce((sum, r) => sum + r.quota[0], 0);
    const limit = good.reduce((sum, r) => sum + limitOf(...r.quota), 0);
    const count = good.length === accounts.length ? `all ${accounts.length} accounts` : `only ${good.length} of ${accounts.length} accounts could be read`;
    storage.replaceChildren(
      el('progress', { max: limit, value: used, ariaLabel: 'Combined storage used' }),
      el('div', { textContent: `${gb(used)} of ${gb(limit)} used` }),
      el('small', { textContent: count }),
      el('small', { textContent: 'This account:' }),
    );
  }

  // ---- Search ----
  let lastQuery;
  let lastPath;

  // One group of photos per job ({ account, load(next) -> page }), each with its own "Show more".
  async function showGroups(host, jobs, alive, report) {
    const errors = new Map();
    let matches = 0;
    const tell = () => { if (alive()) report({ matches, errors: [...errors.values()] }); };
    await Promise.all(jobs.map(async (job) => {
      const { account, load } = job;
      const group = el('div', { hidden: true });
      const grid = el('div', { className: 'pm-grid' });
      const more = el('button', { type: 'button', textContent: 'Show more' });
      group.append(el('h2', { textContent: `From ${account.email}` }), grid, more);
      host.append(group);
      let next = null;
      const step = async () => {
        more.disabled = true;
        errors.delete(job);
        try {
          const page = await load(next);
          if (!alive()) return;
          next = page.next;
          grid.append(...page.items.map((item) => tile(account, item)));
          matches += page.items.length;
        } catch (error) {
          errors.set(job, `${account.email}: could not load (${error.message})`);
        }
        group.hidden = !grid.childElementCount && !next;
        more.hidden = !next;
        more.disabled = false;
        tell();
      };
      more.onclick = step;
      await step();
    }));
    tell();
  }

  async function search(query) {
    if (query === lastQuery && location.pathname === lastPath) return;
    lastQuery = query;
    lastPath = location.pathname;
    const path = lastPath;
    const alive = () => path === lastPath && query === lastQuery;
    results.matches = 0;
    const note = el('p', { role: 'status', textContent: 'Searching your other accounts…' });
    results.replaceChildren(note);

    const { person, lists, missed } = await personFor(query);
    if (!alive()) return;
    if (!person && !query) {
      note.textContent = 'This search has no words or known name to look up in your other accounts. Try typing it instead.';
      return;
    }
    const readable = new Set(lists.map((l) => l.account));
    const jobs = connected.ready.flatMap((account) => {
      if (!person || (!readable.has(account) && query)) return [{ account, load: (next) => searchPage(account.tokens, query, next) }];
      return person.faces.filter((f) => f.account === account).map(({ id }) => ({ account, load: (next) => personPage(account.tokens, id, next) }));
    });
    const title = person?.name ?? query;
    const rows = person && presence(person, lists);
    const report = ({ matches, errors }) => {
      results.matches = matches;
      const summary = matches ? `“${title}” in your other accounts` : `No matches for “${title}” in your other accounts`;
      note.textContent = [summary, ...missed, ...errors].join(' · ');
      if (rows) note.append(infoBadge(title, rows));
      const more = results.querySelector('button:not([hidden])');
      pill.textContent = `${matches}${more ? '+' : ''} matches in other accounts ↓`;
    };
    await showGroups(results, jobs, alive, report);
  }

  // ---- Start ----
  // One shared rescan, written back so the next page load and the settings start from fresh positions.
  let scan;
  const rescan = () => scan ??= scanAccounts().then(async (found) => {
    if (found.length) {
      await chrome.storage.local.set({
        cache: { accounts: found, at: Date.now() },
        accounts: accounts.map((a) => found.find((f) => f.email === a.email) ?? a),
      });
    }
    return found;
  });

  async function connect(saved) {
    let n = saved.n;
    let tokens = await getTokens(n).catch(() => null);
    if (tokens?.email !== saved.email) { // sign-in order changed since setup
      n = (await rescan()).find((a) => a.email === saved.email)?.n;
      if (n === undefined) throw new Error('not signed in');
      tokens = await getTokens(n);
    }
    return { email: saved.email, n, tokens, newest: (await listPage(tokens)).items[0]?.taken };
  }

  const others = accounts.filter((a) => a.email !== current.email);
  const peers = Promise.allSettled(others.map(connect)).then((all) => ({
    ready: all.filter((r) => r.value).map((r) => r.value),
    failed: all.flatMap((r, i) => (r.reason ? [`${others[i].email} skipped: ${r.reason.message}`] : [])),
  }));
  setInterval(place, 500);
  place();

  const firstPage = await listPage(current).catch((error) => {
    say(`Could not read this account (${error.message}). Reload the page to retry.`);
    throw error;
  });
  const { ready, failed } = await peers;
  problems.push(...failed);
  mine = { ...self, newest: firstPage.items[0]?.taken };
  const older = olderThan(mine.newest ?? Infinity, ready.filter((a) => a.newest !== undefined));
  for (const account of older) {
    account.el = el('div');
    account.el.append(el('h2', { textContent: `From ${account.email}` }));
    list.append(account.el);
  }
  say(older.length ? 'Reading dates from your accounts…' : 'No selected account has older photos than this one.');
  await Promise.all([mine, ...older].map((account) => index(account).catch((error) => {
    problems.push(`${account.email}: dates incomplete (${error.message}), reload to retry`);
  })));
  say(older.length ? 'End of all selected accounts.' : 'No selected account has older photos than this one.');
})().catch((error) => console.error('[Vision]', error));
