// Adds the other accounts to Google Photos: timeline, date slider, search, faces, albums, storage
// and the Vision window.
// It only reads; editing happens in Google's own page for the account that owns the photo.
const pmNode = (tag, props = {}) => Object.assign(document.createElement(tag), props);

// Shown once per page when Google's answer makes no sense, instead of failing silently.
function pmNotify() {
  if (document.querySelector('#pm-notice')) return;
  const notice = pmNode('div', { id: 'pm-notice', role: 'alert' });
  const text = pmNode('p', { textContent: `Vision ${chrome.runtime.getManifest().version} couldn't understand Google's answer. Reload the page. If it keeps happening, Google may have changed its site.` });
  const link = pmNode('a', { href: 'https://github.com/Shashwat-Gupta57/Vision/issues', target: '_blank', rel: 'noreferrer', textContent: 'Report it' });
  const close = pmNode('button', { type: 'button', textContent: 'Dismiss', onclick: () => { notice.hidden = true; } });
  notice.append(text, link, close);
  document.body.append(notice);
}

function pmWhy(error) {
  const { text, changed } = globalThis.PM.explain(error);
  if (changed) { console.error('[Vision]', error); pmNotify(); }
  return text;
}

(async () => {
  const { ORIGIN, getTokens, listPage, searchPage, favouritesPage, mergeMonths, findCopies, rowStyle, personPage, listPeople, nameKey, mergePeople, mergeAlbums, albumPage, listAlbums, getQuota, readSizes, quotaMeaning, gb, walk, ZONE, replaceFrom, refreshPlan, onThisDay, monthStart, groupDays, byMonth, justify, searchText, scanAccounts, olderThan } = globalThis.PM;
  const { accounts = [], sameTab: savedSameTab = false } = await chrome.storage.local.get(['accounts', 'sameTab']);
  let sameTab = savedSameTab;
  chrome.storage.onChanged.addListener((changes) => { if (changes.sameTab) sameTab = changes.sameTab.newValue; });
  if (accounts.length < 2) return; // not configured: do nothing

  const here = Number(location.pathname.match(/^\/u\/(\d+)/)?.[1] ?? 0);
  const current = await getTokens(here);
  if (!accounts.some((a) => a.email === current.email)) return;

  const el = pmNode;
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
  pill.onclick = () => [results, faces, albums].find((part) => !part.hidden)?.scrollIntoView({ behavior: 'smooth' });

  const problems = [];
  let mine; // the current account, once read
  let older = []; // accounts that continue below it
  let begin;
  let failBegin;
  const begun = new Promise((resolve, reject) => { begin = resolve; failBegin = reject; }); // mine and connected are set
  begun.catch(() => {});
  const say = (text) => { status.textContent = [text, ...problems].filter(Boolean).join(' · '); };
  const dayLabel = (ms) => new Date(ms).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const label = (ms) => new Date(ms).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });

  const shortName = (email) => email.replace(/@gmail\.com$/, '');
  const opened = new WeakMap(); // photo link -> what the viewer needs
  const photoUrl = ({ account, item }) => `${ORIGIN}/u/${account.n}/${item.path ?? `photo/${encodeURIComponent(item.key)}`}`;

  function tile(account, item, block) {
    const link = el('a', { href: photoUrl({ account, item }), target: '_blank', rel: 'noreferrer' });
    opened.set(link, { account, item, block, link });
    link.title = shortName(account.email);
    link.dataset.pm = `${account.email}|${item.key}`;
    const check = el('span', { className: 'pm-check', tabIndex: 0, role: 'checkbox', ariaLabel: 'Select', textContent: '✓' });
    const pick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggle(link.dataset.pm, { account, item });
    };
    check.addEventListener('click', pick);
    check.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') pick(e); });
    link.addEventListener('click', (e) => {
      if (selected.size && !e.ctrlKey && !e.metaKey && !e.shiftKey) { pick(e); return; }
      if (!sameTab || e.ctrlKey || e.metaKey || e.shiftKey) return; // normal link: new tab
      e.preventDefault();
      view(opened.get(link));
    });
    link.append(el('img', {
      loading: 'lazy',
      alt: `${item.video ? 'Video' : 'Photo'} from ${account.email}, ${new Date(item.day).toLocaleDateString()}`,
      src: `${item.thumb}=w${Math.ceil(item.ratio * 400)}-h400-k-no?authuser=${account.n}`,
    }));
    if (item.video) {
      const seconds = Math.round(item.video / 1000);
      const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
      link.append(el('span', { className: 'pm-time', textContent: item.video > 1 ? `${time} ▶` : '▶' }));
    }
    link.append(check);
    mark(link);
    return link;
  }

  // ---- Selecting and downloading. Nothing here changes the library. ----
  const selected = new Map(); // "email|photo key" -> { account, item }
  const picker = shield(el('div', { id: 'pm-picker', hidden: true, role: 'toolbar', ariaLabel: 'Selected photos' }));
  const pickCount = el('span', { role: 'status' });
  const pickSave = el('button', { type: 'button', textContent: 'Download' });
  const pickClear = el('button', { type: 'button', textContent: 'Clear' });
  picker.append(pickCount, pickSave, pickClear);

  function mark(link) {
    const on = selected.has(link.dataset.pm);
    link.classList.toggle('pm-selected', on);
    const check = link.querySelector('.pm-check');
    if (check) check.ariaChecked = String(on);
  }
  function drawPicker(text) {
    picker.hidden = !selected.size && !text;
    pickCount.textContent = text ?? `${selected.size} selected`;
    pickSave.hidden = pickClear.hidden = !selected.size;
    const host = hub.open ? hub : document.body; // a window on top hides everything outside it
    if (picker.parentElement !== host) host.append(picker);
  }
  function toggle(key, photo) {
    if (!selected.delete(key)) selected.set(key, photo);
    document.querySelectorAll(`a[data-pm="${CSS.escape(key)}"]`).forEach(mark);
    drawPicker();
  }
  pickClear.onclick = () => {
    selected.clear();
    document.querySelectorAll('a.pm-selected').forEach(mark);
    drawPicker();
  };

  async function download(photos) {
    const urls = photos.map(({ account, item }) => `${item.thumb}=${item.video ? 'dv' : 'd'}?authuser=${account.n}`);
    const { started = 0, error = '' } = await chrome.runtime.sendMessage({ type: 'download', urls }).catch((e) => ({ error: pmWhy(e) })) ?? {};
    return started === urls.length ? `Started ${started} download${started === 1 ? '' : 's'}` : `Started ${started} of ${urls.length} downloads${error ? ` (${error})` : ''}`;
  }
  let pickTimer;
  pickSave.onclick = async () => {
    if (selected.size > 50 && !confirm(`Download ${selected.size} files?`)) return;
    pickSave.disabled = true;
    const text = await download([...selected.values()]);
    pickSave.disabled = false;
    pickClear.onclick();
    drawPicker(text);
    clearTimeout(pickTimer);
    pickTimer = setTimeout(drawPicker, 5000);
  };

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
    const onAlbums = /^(\/u\/\d+)?\/albums\/?$/.test(location.pathname);
    const section = onTimeline ? timeline : onFaces ? faces : onAlbums ? albums : query !== null ? results : null;
    timeline.hidden = section !== timeline;
    results.hidden = section !== results;
    faces.hidden = section !== faces;
    albums.hidden = section !== albums;
    if (query !== null) search(query);
    if (onFaces && !facesOpen) showFaces();
    facesOpen = onFaces;
    if (onAlbums && !albumsOpen) showAlbums();
    albumsOpen = onAlbums;
    if (onFaces && faces.count) pill.textContent = `${faces.count} people from all accounts ↓`;
    if (onAlbums && albums.count) pill.textContent = `${albums.count} albums from other accounts ↓`;
    const below = (part) => !part.hidden && part.count && part.getBoundingClientRect().top > innerHeight;
    pill.hidden = !(results.hidden ? below(faces) || below(albums) : results.matches);
    placeStorage();
    if (!pill.isConnected) document.body.append(pill, scrub, info, today, openHub, hub, viewer);
    openHub.hidden = location.pathname.includes('/photo/');
    if (section && !hub.open && !viewer.open) scroller = findScroller(); // our own windows are not Google's scroll area
    if (section && scroller) {
      if (getComputedStyle(scroller).position === 'static') scroller.style.position = 'relative';
      if (section.parentElement !== scroller) scroller.append(section);
      const bottom = Math.max(0, ...[...scroller.children].filter((c) => !c.classList.contains('pm-section'))
        .map((c) => c.offsetTop + Math.max(c.offsetHeight, c.scrollHeight)));
      section.style.top = `${bottom}px`;
    }
    drawScrub(onTimeline);
    drawToday(onTimeline);
  }

  // ---- Timeline: one block per month, sized from its photo shapes, filled only while near the screen. ----
  const blocks = new Map(); // element -> block

  function layDays(grid, days, width) {
    const { height, heads, boxes } = justify(days, width, rowStyle(width));
    grid.style.height = `${height}px`;
    if (grid.children.length !== heads.length + boxes.length) return; // not filled
    [...heads, ...boxes].forEach(({ x, y, w, h }, i) => {
      Object.assign(grid.children[i].style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: h ? `${h}px` : '' });
    });
  }

  // Puts day headings and photos into a grid, newest day first, and returns the days for layDays.
  function fillDays(grid, items, makeTile) {
    const found = new Map();
    groupDays(found, items);
    const days = new Map([...found].sort(([a], [b]) => b - a));
    grid.replaceChildren(
      ...[...days.keys()].map((day) => el('h4', { textContent: dayLabel(day) })),
      ...[...days.keys()].flatMap((day) => items.filter((i) => i.day === day)).map(makeTile),
    );
    return days;
  }

  // Grids outside the timeline (search, people, albums, memories) lay themselves out when their width changes.
  const loose = new WeakMap(); // grid -> { days, width }
  const widths = new ResizeObserver((entries) => {
    for (const { target, contentRect } of entries) {
      const state = loose.get(target);
      if (!contentRect.width || state.width === contentRect.width) continue;
      state.width = contentRect.width;
      layDays(target, state.days, state.width);
    }
  });
  function looseGrid() {
    const grid = el('div', { className: 'pm-days' });
    const links = new Map(); // photo key -> link, kept when more photos load
    const items = [];
    loose.set(grid, { days: new Map(), width: 0 });
    widths.observe(grid);
    const add = (account, more) => {
      items.push(...more.filter((i) => !links.has(i.key) && links.set(i.key, tile(account, i))));
      items.sort((a, b) => b.taken - a.taken);
      const state = loose.get(grid);
      state.days = fillDays(grid, items, (i) => links.get(i.key));
      state.width = grid.clientWidth;
      layDays(grid, state.days, state.width || 1000);
    };
    return { grid, add };
  }

  const size = (block) => layDays(block.grid, block.days, block.el.clientWidth || 1000);
  // One month of one or more accounts, filled while it is near the screen.
  function addBlock(parent, accountsIn, start, days, before = null) {
    const block = { accounts: accountsIn, start, days, el: el('div', { className: 'pm-month' }), grid: el('div', { className: 'pm-days' }) };
    block.el.pmBlock = block;
    block.el.append(el('h3', { textContent: label(start) }), block.grid);
    parent.insertBefore(block.el, before);
    size(block);
    observer.observe(block.el);
    return block;
  }
  new ResizeObserver(() => blocks.forEach(size)).observe(list);

  // complete: account.days is final, so months that vanished go and loaded months that differ are read again.
  function showMonths(account, complete) {
    if (!account.el) return; // the current account: Google draws it
    account.blocks ??= new Map();
    const months = byMonth(account.days);
    for (const [start, days] of months) {
      let block = account.blocks.get(start);
      if (!block) {
        block = addBlock(account.el, [account], start, days, [...account.el.children].find((e) => e.pmBlock?.start < start));
        account.blocks.set(start, block);
        blocks.set(block.el, block);
      }
      const differs = JSON.stringify([...block.days ?? []]) !== JSON.stringify([...days]);
      if (block.items && !(complete && differs)) continue;
      const reload = block.items && block.near;
      block.items = null;
      block.days = days;
      size(block);
      if (reload) fill(block);
    }
    if (!complete) return;
    for (const [start, block] of account.blocks) {
      if (months.has(start)) continue;
      observer.unobserve(block.el);
      block.el.remove();
      blocks.delete(block.el);
      account.blocks.delete(start);
    }
  }

  async function fetchMonth({ accounts: from, start }) {
    const items = [];
    await Promise.all(from.map((account) => walk(account.tokens, { from: monthStart(start, 1) - 1 + ZONE, until: start - ZONE }, (batch) => {
      items.push(...batch.filter((i) => monthStart(i.day) === start).map((i) => ({ ...i, account })));
    })));
    if (!items.length) throw new Error('no photos returned');
    return from.length > 1 ? items.sort((a, b) => b.taken - a.taken) : items;
  }

  async function fill(block) {
    try {
      block.items ??= fetchMonth(block);
      const items = await block.items;
      if (!block.near) return;
      block.days = fillDays(block.grid, items, (item) => tile(item.account, item, block));
      size(block);
    } catch (error) {
      block.items = null; // scrolling back retries
      block.grid.textContent = `Could not load ${label(block.start)} (${pmWhy(error)}). Scroll away and back to retry.`;
    }
  }

  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      const block = target.pmBlock;
      block.near = isIntersecting;
      clearTimeout(block.timer);
      if (isIntersecting) block.timer = setTimeout(fill, 150, block); // skips months flown past while dragging
      else block.grid.replaceChildren();
    }
  }, { rootMargin: '800px', scrollMargin: '800px' });

  // A full or failed cache must never stop the page from working.
  const save = (values) => chrome.storage.local.set(values).catch((error) => console.warn('[Vision] cache not saved', error));

  // Photo shapes per day for a whole account. The cache shows at once; only recent months are read again,
  // and the whole account once a week to catch old photos added or deleted.
  async function index(account) {
    const key = `days2:${account.email}`;
    const cached = (await chrome.storage.local.get(key))[key];
    const plan = refreshPlan(cached, account.newest, Date.now());
    if (cached) {
      account.days = new Map(cached.days);
      showMonths(account, plan.read === 'none');
      if (plan.read === 'none') return;
    }
    const fresh = new Map();
    await walk(account.tokens, plan.read === 'recent' ? { until: plan.start - ZONE } : {}, (items) => {
      groupDays(fresh, plan.read === 'recent' ? items.filter((i) => i.day >= plan.start) : items);
      if (cached) return;
      account.days = fresh;
      showMonths(account);
    });
    account.days = plan.read === 'recent' ? replaceFrom(account.days, plan.start, fresh) : fresh;
    showMonths(account, true);
    const now = Date.now();
    await chrome.storage.local.remove(['days', 'months', 'shapes'].map((old) => `${old}:${account.email}`)); // caches of older versions
    await save({ [key]: { at: now, fullAt: plan.read === 'recent' ? cached.fullAt : now, newest: account.newest, days: [...account.days] } });
  }

  const indexOnce = (account) => (account.indexing ??= index(account).catch((error) => { account.indexing = null; throw error; }));

  // People or albums of an account: shown from cache at once and checked again in the background.
  async function cachedList(kind, account, read, onChange) {
    const key = `${kind}:${account.email}`;
    const cached = (await chrome.storage.local.get(key))[key];
    const age = Date.now() - (cached?.at ?? 0);
    const refresh = async () => {
      const list = await read();
      await save({ [key]: { at: Date.now(), list } });
      return list;
    };
    if (age > 7 * 864e5) return refresh();
    if (age > 6e5) {
      refresh().then((list) => { if (JSON.stringify(list) !== JSON.stringify(cached.list)) onChange(); })
        .catch((error) => console.warn('[Vision]', kind, account.email, pmWhy(error)));
    }
    return cached.list;
  }

  // ---- On this day: photos from today's date in earlier years, from every account. ----
  const today = shield(el('div', { id: 'pm-today', hidden: true }));
  const todayOpen = el('button', { type: 'button' });
  const todayHide = el('button', { type: 'button', textContent: '✕', ariaLabel: 'Hide for today' });
  today.append(todayOpen, todayHide);
  const dateKey = () => new Date().toDateString();
  let hiddenOn = (await chrome.storage.local.get('todayHidden')).todayHidden;
  todayHide.onclick = () => { hiddenOn = dateKey(); today.hidden = true; save({ todayHidden: hiddenOn }); };

  const memoryDays = () => [mine, ...connected?.ready ?? []].filter((a) => a?.days).flatMap((account) => onThisDay(account.days, Date.now()).map((day) => ({ account, day })));

  function drawToday(onTimeline) {
    const found = onTimeline && hiddenOn !== dateKey() ? memoryDays() : [];
    const count = found.reduce((sum, { account, day }) => sum + account.days.get(day).length, 0);
    today.hidden = !count;
    if (count) todayOpen.textContent = `On this day · ${count} photo${count === 1 ? '' : 's'}`;
  }

  todayOpen.onclick = () => showHub('today');

  // ---- The Vision window: every account together, mixed by date. ----
  const hub = shield(el('dialog', { id: 'pm-hub', ariaLabel: 'Vision' }));
  const openHub = shield(el('button', { id: 'pm-open', type: 'button', textContent: 'Vision', title: 'All accounts together' }));
  const hubTabs = el('nav');
  const hubTools = el('div', { className: 'pm-tools' });
  const hubBody = el('div', { className: 'pm-section' });
  const hubHead = el('header');
  const hubClose = el('button', { type: 'button', textContent: '✕', ariaLabel: 'Close' });
  hubHead.append(hubTabs, hubTools, hubClose);
  hub.append(hubHead, hubBody);
  let hubRun = 0;
  let hubBlocks = [];
  new ResizeObserver(() => hubBlocks.forEach(size)).observe(hubBody);

  const everyAccount = async () => {
    await begun;
    return [mine, ...connected.ready];
  };

  // Every account's photos as one timeline, whichever account is open and however their dates overlap.
  async function showAll(alive) {
    const state = el('p', { role: 'status', textContent: 'Reading dates from all accounts…' });
    hubBody.append(state);
    const all = (await everyAccount()).filter((a) => a.newest !== undefined);
    const done = await Promise.allSettled(all.map(indexOnce));
    if (!alive()) return;
    const good = all.filter((_, i) => done[i].status === 'fulfilled');
    const missed = done.flatMap((r, i) => (r.reason ? [`${all[i].email}: dates not read (${pmWhy(r.reason)})`] : []));
    state.textContent = [...connected.failed, ...missed].join(' · ');
    const months = mergeMonths(good.map((a) => a.days));
    hubBlocks = [...months].map(([start, { days, sources }]) => addBlock(hubBody, sources.map((s) => good[s]), start, days));
    const jump = el('select', { ariaLabel: 'Jump to month' });
    jump.append(...hubBlocks.map((block) => el('option', { textContent: label(block.start) })));
    jump.onchange = () => hubBlocks[jump.selectedIndex].el.scrollIntoView();
    hubTools.replaceChildren(jump);
    if (!hubBlocks.length) state.textContent = [state.textContent, 'No photos found.'].filter(Boolean).join(' · ');
  }

  // A list that every account can return page by page, shown together by date.
  async function showCollection(alive, load, none) {
    const state = el('p', { role: 'status', textContent: 'Reading from all accounts…' });
    const more = el('button', { type: 'button', textContent: 'Show more', hidden: true });
    const { grid, add } = looseGrid();
    hubBody.append(state, grid, more);
    const sources = (await everyAccount()).map((account) => ({ account, next: null, done: false }));
    const step = async () => {
      more.disabled = true;
      const errors = [];
      await Promise.all(sources.filter((s) => !s.done).map(async (source) => {
        try {
          const page = await load(source.account, source.next);
          if (!alive()) return;
          source.next = page.next;
          source.done = !page.next;
          add(source.account, page.items);
        } catch (error) {
          errors.push(`${source.account.email}: could not load (${pmWhy(error)})`);
        }
      }));
      if (!alive()) return;
      more.disabled = false;
      more.hidden = sources.every((s) => s.done);
      state.textContent = [...connected.failed, ...errors].join(' · ') || (grid.childElementCount ? '' : none);
    };
    more.onclick = step;
    await step();
  }

  async function showToday(alive) {
    const all = (await everyAccount()).filter((a) => a.newest !== undefined);
    await Promise.allSettled(all.map(indexOnce));
    if (!alive()) return;
    const found = memoryDays().sort((a, b) => b.day - a.day);
    hubBody.append(el('p', { role: 'status', textContent: found.length ? '' : 'No photos from today’s date in earlier years.' }));
    const years = new Map(); // day -> { grid, add }
    for (const { day } of found) {
      if (years.has(day)) continue;
      const ago = new Date().getFullYear() - new Date(day).getFullYear();
      years.set(day, looseGrid());
      hubBody.append(el('h3', { textContent: `${ago} year${ago === 1 ? '' : 's'} ago` }), years.get(day).grid);
    }
    await Promise.all(found.map(async ({ account, day }) => {
      try {
        const items = [];
        await walk(account.tokens, { from: day + 864e5 + ZONE, until: day - ZONE }, (batch) => items.push(...batch.filter((i) => i.day === day)));
        if (alive()) years.get(day).add(account, items);
      } catch (error) {
        hubBody.append(el('p', { textContent: `${account.email}: could not load (${pmWhy(error)})` }));
      }
    }));
  }

  async function showCopies(alive) {
    const state = el('p', { role: 'status', textContent: 'Looks through every photo in all accounts for copies. It only shows them: open one to delete it in its own account.' });
    const start = el('button', { type: 'button', textContent: 'Look for duplicates' });
    hubBody.append(state, start);
    start.onclick = async () => {
      start.remove();
      const entries = [];
      const all = await everyAccount();
      const done = await Promise.allSettled(all.map((account) => walk(account.tokens, {}, (items) => {
        entries.push(...items.map((item) => ({ account, item })));
        if (alive()) state.textContent = `Looking… ${entries.length} photos read`;
      })));
      if (!alive()) return;
      const missed = done.flatMap((r, i) => (r.reason ? [`${all[i].email}: not fully read (${pmWhy(r.reason)})`] : []));
      const { exact, possible } = findCopies(entries);
      state.textContent = [`${entries.length} photos read`, `${exact.length} set${exact.length === 1 ? '' : 's'} of copies`, `${possible.length} possible`, ...connected.failed, ...missed].join(' · ');
      for (const [title, groups] of [['Copies', exact], ['Possible copies: same moment and size, check before deleting', possible]]) {
        if (!groups.length) continue;
        const box = el('div');
        const more = el('button', { type: 'button', textContent: 'Show more' });
        const left = [...groups];
        more.onclick = () => {
          box.append(...left.splice(0, 40).map((group) => {
            const row = el('div', { className: 'pm-copies' });
            row.append(...group.map(({ account, item }) => {
              const one = el('figure');
              const link = tile(account, item);
              link.style.width = `${item.ratio * 140}px`;
              one.append(link, el('figcaption', { textContent: `${shortName(account.email)} · ${dayLabel(item.day)}` }));
              return one;
            }));
            return row;
          }));
          more.hidden = !left.length;
        };
        hubBody.append(el('h3', { textContent: title }), box, more);
        more.onclick();
      }
    };
  }

  // Videos and Screenshots use Google's own search words.
  const tabs = {
    all: ['All photos', showAll],
    favourites: ['Favourites', (alive) => showCollection(alive, (a, next) => favouritesPage(a.tokens, next), 'No favourites found.')],
    videos: ['Videos', (alive) => showCollection(alive, (a, next) => searchPage(a.tokens, 'videos', next), 'No videos found.')],
    screenshots: ['Screenshots', (alive) => showCollection(alive, (a, next) => searchPage(a.tokens, 'screenshots', next), 'No screenshots found.')],
    today: ['On this day', showToday],
    copies: ['Duplicates', showCopies],
  };
  for (const [name, [title]] of Object.entries(tabs)) hubTabs.append(el('button', { type: 'button', name, textContent: title, onclick: () => showHub(name) }));

  function clearHub() {
    hubRun++;
    for (const block of hubBlocks) observer.unobserve(block.el);
    hubBlocks = [];
    hubBody.replaceChildren();
    hubTools.replaceChildren();
    hub.scrollTop = 0;
  }
  async function showHub(name) {
    clearHub();
    const run = hubRun;
    for (const button of hubTabs.children) button.ariaCurrent = String(button.name === name);
    if (!hub.open) hub.showModal();
    drawPicker();
    try {
      await tabs[name][1](() => run === hubRun);
    } catch (error) {
      if (run === hubRun) hubBody.append(el('p', { textContent: `Could not load (${pmWhy(error)}). Reload the page to retry.` }));
    }
  }
  openHub.onclick = () => showHub('all');
  hubClose.onclick = () => hub.close();
  hub.addEventListener('close', () => { clearHub(); drawPicker(); });

  // ---- Slider across all accounts. Replaces Google's, which only knows the current one. ----
  const scrub = shield(el('div', { id: 'pm-scrub', role: 'slider', tabIndex: 0, ariaLabel: 'Timeline date', ariaOrientation: 'vertical', hidden: true }));
  const marks = el('div');
  const bubble = el('output');
  scrub.append(marks, bubble);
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
    const sum = (days) => [...days].reduce((a, shapes) => a + shapes.length, 0);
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

  // ---- Viewer: steps through photos across months and accounts; Edit opens Google's own page for the owner. ----
  const viewer = shield(el('dialog', { id: 'pm-viewer', ariaLabel: 'Photo viewer' }));
  const bar = el('header');
  const caption = el('span');
  const edit = el('button', { type: 'button', textContent: 'Edit, share or delete' });
  const keep = el('button', { type: 'button', textContent: 'Download' });
  const newTab = el('a', { textContent: 'Open in new tab', target: '_blank', rel: 'noreferrer' });
  const close = el('button', { type: 'button', textContent: '✕', ariaLabel: 'Close' });
  const stage = el('div', { className: 'pm-stage' });
  const before = el('button', { type: 'button', className: 'pm-step', textContent: '‹', ariaLabel: 'Newer photo' });
  const after = el('button', { type: 'button', className: 'pm-step', textContent: '›', ariaLabel: 'Older photo' });
  bar.append(caption, keep, edit, newTab, close);
  keep.onclick = async () => { caption.textContent = await download([showing]); };
  viewer.append(bar, before, stage, after);
  let showing;
  let stepping = false;
  let frameTimer;

  const fullSize = ({ account, item }) => {
    const scale = devicePixelRatio || 1;
    return `${item.thumb}=w${Math.round(innerWidth * scale)}-h${Math.round(innerHeight * scale)}-no?authuser=${account.n}`;
  };

  function view(photo) {
    showing = photo;
    const { account, item } = photo;
    const url = (suffix) => `${item.thumb}=${suffix}?authuser=${account.n}`;
    let media;
    if (item.video) {
      media = el('video', { controls: true, autoplay: true });
      media.append(...['m37', 'm22', 'm18', 'dv'].map((size) => el('source', { src: url(size) })));
      media.lastChild.onerror = () => { stage.textContent = 'This video could not be played here. Use “Open in new tab”.'; };
    } else {
      media = el('img', { alt: `Photo from ${account.email}`, src: fullSize(photo), title: 'Click to zoom' });
      media.onclick = () => {
        stage.classList.toggle('pm-zoom');
        if (stage.classList.contains('pm-zoom')) media.src = url('w4096-h4096-no');
      };
      media.onerror = () => { stage.textContent = 'This photo could not be loaded here. Use “Open in new tab”.'; };
    }
    stage.classList.remove('pm-zoom');
    stage.replaceChildren(media);
    for (const dir of [1, -1]) neighbour(photo, dir).then((p) => { if (p && !p.item.video) new Image().src = fullSize(p); }).catch(() => {}); // ready for the next step
    caption.textContent = `${new Date(item.taken + item.offset).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })} · ${account.email.replace(/@gmail\.com$/, '')}`;
    newTab.href = photoUrl(photo);
    if (!viewer.open) viewer.showModal();
  }

  const blockOrder = (block) => [...block.el.closest('.pm-section')?.querySelectorAll('.pm-month') ?? []].map((e) => e.pmBlock);
  const monthItems = (block) => (block.items ??= fetchMonth(block)).catch((error) => { block.items = null; throw error; });

  async function neighbour({ item, block, link }, dir) {
    if (!block) {
      const links = [...(link.closest('.pm-section')?.querySelectorAll('a') ?? [])].filter((a) => opened.has(a));
      return opened.get(links[links.indexOf(link) + dir]);
    }
    const items = await monthItems(block);
    const next = items[items.findIndex((i) => i.key === item.key) + dir];
    if (next) return { account: next.account, item: next, block };
    const order = blockOrder(block);
    const other = order[order.indexOf(block) + dir];
    if (!other) return undefined;
    const first = (await monthItems(other)).at(dir > 0 ? 0 : -1);
    return { account: first.account, item: first, block: other };
  }

  async function step(dir) {
    if (stepping || viewer.classList.contains('pm-editing')) return;
    stepping = true;
    try {
      const photo = await neighbour(showing, dir);
      if (photo && viewer.open) view(photo);
    } catch (error) {
      caption.textContent = `Could not load the next photo (${pmWhy(error)})`;
    }
    stepping = false;
  }

  function startEdit() {
    const frame = el('iframe', { src: photoUrl(showing), title: `Google Photos, ${showing.account.email}` });
    let sawPhoto = false;
    frame.onload = () => {
      if (!frame.contentDocument) { // blocked, or redirected to sign-in
        stage.textContent = 'Google did not allow this account to open here. Use “Open in new tab”.';
      }
    };
    // Leaving the photo inside Google's page (its own back arrow) returns to Vision.
    frameTimer = setInterval(() => {
      let path = '';
      try { path = frame.contentWindow.location.pathname; } catch { return; }
      if (path.includes('/photo/')) sawPhoto = true;
      else if (sawPhoto) endEdit();
    }, 400);
    viewer.classList.add('pm-editing');
    edit.textContent = '← Back';
    stage.replaceChildren(frame);
  }

  // Re-reads the month, since the photo may have been edited or deleted.
  async function endEdit() {
    clearInterval(frameTimer);
    viewer.classList.remove('pm-editing');
    edit.textContent = 'Edit, share or delete';
    stage.replaceChildren();
    const { block, item, account } = showing;
    if (!block) { if (viewer.open) view(showing); return; }
    block.items = null;
    fill(block);
    const fresh = (await monthItems(block).catch(() => [])).find((i) => i.key === item.key);
    if (!viewer.open) return;
    if (fresh) view({ account, item: fresh, block }); else viewer.close();
  }

  edit.onclick = () => (viewer.classList.contains('pm-editing') ? endEdit() : startEdit());
  before.onclick = () => step(-1);
  after.onclick = () => step(1);
  close.onclick = () => viewer.close();
  viewer.addEventListener('keydown', (e) => {
    if (e.target.closest('video')) return;
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  });
  let touchX = null;
  stage.addEventListener('touchstart', (e) => { touchX = e.touches.length === 1 && !stage.classList.contains('pm-zoom') ? e.touches[0].clientX : null; }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    const moved = touchX === null ? 0 : e.changedTouches[0].clientX - touchX;
    touchX = null;
    if (Math.abs(moved) > 60) step(moved < 0 ? 1 : -1);
  });
  viewer.addEventListener('close', () => {
    if (viewer.classList.contains('pm-editing')) endEdit();
    stage.replaceChildren(); // stops video
  });

  // ---- Albums ----
  const albums = shield(el('section', { className: 'pm-section', hidden: true }));
  let albumsOpen = false;
  let albumLists;

  let albumsTimer;
  const albumsChanged = () => {
    clearTimeout(albumsTimer);
    albumsTimer = setTimeout(() => { albumLists = null; if (albums.listing) showAlbums(); }, 500);
  };

  async function loadAlbums() {
    connected = await peers;
    const all = everyone();
    const settled = await Promise.allSettled(all.map((account) => cachedList('albums', account, () => listAlbums(account.tokens), albumsChanged)));
    const missed = settled.flatMap((r, i) => (r.reason ? [`${all[i].email}: albums not read (${pmWhy(r.reason)})`] : []));
    if (missed.length) albumLists = null; // retried next time
    return {
      lists: settled.flatMap((r, i) => (r.value ? [{ account: all[i], albums: r.value }] : [])),
      missed: [...connected.failed, ...missed],
    };
  }

  let albumsRun = 0;
  async function showAlbums() {
    const run = ++albumsRun;
    const state = el('p', { role: 'status', textContent: 'Reading albums from your other accounts…' });
    if (!albums.listing) albums.replaceChildren(state);
    albums.listing = true;
    const { lists, missed } = await (albumLists ??= loadAlbums());
    if (run !== albumsRun || !albums.listing) return;
    albums.replaceChildren(state);
    // Google already shows albums that exist only in this account.
    const merged = mergeAlbums(lists).filter((a) => a.parts.some((p) => p.account !== self));
    state.textContent = [merged.length ? '' : 'No albums in your other accounts', ...missed].filter(Boolean).join(' · ');
    const grid = el('div', { className: 'pm-faces pm-albums' });
    grid.append(...merged.map((entry) => {
      const { album, account } = entry.parts.find((p) => p.album.thumb) ?? entry.parts[0];
      const names = [...new Set(entry.parts.map((p) => p.account.email.replace(/@gmail\.com$/, '')))];
      const unique = uniqueParts(entry);
      const total = unique.every((p) => p.album.count !== null) ? unique.reduce((sum, p) => sum + p.album.count, 0) : null;
      const item = faceTile(album.thumb && `${album.thumb}=w400-h400-k-no?authuser=${account.n}`, account, entry.title || 'Untitled', null, () => showAlbum(entry));
      item.firstChild.append(el('small', { textContent: [total !== null && `${total} item${total === 1 ? '' : 's'}`, names.join(', ')].filter(Boolean).join(' · ') }));
      return item;
    }));
    albums.append(el('h2', { textContent: 'From your other accounts' }), grid);
    albums.count = merged.length;
  }

  // A shared album can appear in several accounts under the same ID: show it once.
  const uniqueParts = ({ parts }) => parts.filter((p, i) => parts.findIndex((q) => q.album.id === p.album.id) === i);

  function showAlbum(entry) {
    const back = el('button', { type: 'button', textContent: '← All albums', onclick: showAlbums });
    albums.listing = false;
    const state = el('p', { role: 'status' });
    albums.replaceChildren(back, el('h2', { textContent: entry.title || 'Untitled' }), state);
    const jobs = uniqueParts(entry).map(({ account, album }) => ({ account, load: (next) => albumPage(account.tokens, album, next) }));
    showGroups(albums, jobs, () => back.isConnected, ({ errors }) => { state.textContent = errors.join(' · '); });
    albums.scrollIntoView();
  }

  // ---- Faces ----
  const everyone = () => accounts.flatMap(({ email }) => {
    const peer = connected?.ready.find((a) => a.email === email);
    return email === current.email ? [self] : peer ? [peer] : [];
  });
  const self = { email: current.email, n: here, tokens: current };
  let connected;

  let facesTimer;
  const facesChanged = () => {
    clearTimeout(facesTimer);
    facesTimer = setTimeout(() => { faceLists.clear(); if (faces.listing) showFaces(); }, 500);
  };
  // Searching only needs names, so without a cache it skips the long list of unnamed faces.
  async function readPeople(account, namedOnly) {
    const key = `people:${account.email}`;
    if (namedOnly && !(await chrome.storage.local.get(key))[key]) return listPeople(account.tokens, true);
    return cachedList('people', account, () => listPeople(account.tokens), facesChanged);
  }

  const faceLists = new Map(); // namedOnly -> promise
  // { lists: [{ account, people }], missed: [text] } for every account that could be read.
  function loadPeople(namedOnly) {
    if (!faceLists.has(namedOnly)) {
      const loading = (async () => {
        connected = await peers;
        const all = everyone();
        const settled = await Promise.allSettled(all.map((account) => readPeople(account, namedOnly)));
        const missed = settled.flatMap((r, i) => (r.reason ? [`${all[i].email}: faces not read (${pmWhy(r.reason)})`] : []));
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

  function anchorInfo(anchor) {
    const box = anchor.getBoundingClientRect();
    const above = box.bottom > innerHeight * 0.65;
    info.style.left = `${Math.max(8, Math.min(innerWidth - WIDTH - 8, box.left + box.width / 2 - WIDTH / 2))}px`;
    info.style.top = above ? 'auto' : `${box.bottom + 8}px`;
    info.style.bottom = above ? `${innerHeight - box.top + 8}px` : 'auto';
    info.style.transformOrigin = above ? 'bottom' : 'top';
  }

  function infoBadge(name, rows) {
    const badge = el('button', { type: 'button', className: 'pm-badge', textContent: 'i', ariaLabel: `${name} is not in every account` });
    badge.popoverTargetElement = info;
    badge.addEventListener('click', () => {
      anchorInfo(badge);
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
    faces.listing = false;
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
    if (!faces.listing) faces.replaceChildren(state);
    faces.listing = true;
    const { lists, missed } = await loadPeople(false);
    if (run !== facesRun || !faces.listing) return;
    faces.replaceChildren(state);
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
    // Google's bar is the thin, wide element just above the text. Its container clips, so ours can't go beside it:
    // we redraw this account's bar ourselves and hide Google's.
    const { top } = text.getBoundingClientRect();
    let root = text;
    while (root.parentElement && root.parentElement.textContent.length < 120) root = root.parentElement;
    const thin = [...root.querySelectorAll('*')].find((e) => {
      const r = e.getBoundingClientRect();
      return r.width >= 100 && r.height >= 1 && r.height <= 12 && r.bottom <= top + 2 && top - r.bottom <= 32;
    });
    text.before(storage);
    showStorage(readSizes(text.textContent), thin);
  }

  async function showStorage(shown, googleBar) {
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
    const total = el('button', { type: 'button', textContent: `${gb(used)} of ${gb(limit)} used ›`, ariaLabel: `${gb(used)} of ${gb(limit)} used, show each account` });
    total.onclick = (event) => {
      event.preventDefault(); // the sidebar item around it may be a link
      event.stopPropagation();
      info.replaceChildren(el('strong', { textContent: 'Storage by account' }), el('p', { textContent: `${gb(used)} of ${gb(limit)}` }), ...accounts.map(({ email }) => {
        const part = good.find((r) => r.account.email === email);
        const row = el('div');
        row.append(
          el('span', { textContent: email.replace(/@gmail\.com$/, ''), title: email }),
          el('b', { textContent: part ? `${gb(part.quota[0])} / ${gb(limitOf(...part.quota))}` : 'not read' }),
        );
        return row;
      }));
      anchorInfo(total);
      info.showPopover();
    };
    storage.replaceChildren(
      el('progress', { max: limit, value: used, ariaLabel: 'Combined storage used' }),
      total,
      el('small', { textContent: count }),
      el('small', { textContent: 'This account' }),
      el('progress', { max: shown.limit, value: shown.used, ariaLabel: 'Storage used by this account' }),
    );
    if (googleBar) googleBar.style.display = 'none';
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
      const { grid, add } = looseGrid();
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
          group.hidden = false; // so the grid has a width
          add(account, page.items);
          matches += page.items.length;
        } catch (error) {
          errors.set(job, `${account.email}: could not load (${pmWhy(error)})`);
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
    failed: all.flatMap((r, i) => (r.reason ? [`${others[i].email} skipped: ${pmWhy(r.reason)}`] : [])),
  }));
  setInterval(place, 500);
  place();

  const firstPage = await listPage(current).catch((error) => {
    say(`Could not read this account (${pmWhy(error)}). Reload the page to retry.`);
    failBegin(error);
    throw error;
  });
  connected = await peers;
  const { ready, failed } = connected;
  problems.push(...failed);
  mine = { ...self, newest: firstPage.items[0]?.taken };
  older = olderThan(mine.newest ?? Infinity, ready.filter((a) => a.newest !== undefined));
  begin();
  for (const account of older) {
    account.el = el('div');
    account.el.append(el('h2', { textContent: `From ${account.email}` }));
    list.append(account.el);
  }
  say(older.length ? 'Reading dates from your accounts…' : 'No selected account has older photos than this one.');
  await Promise.all([mine, ...older].map((account) => indexOnce(account).catch((error) => {
    problems.push(`${account.email}: dates incomplete (${pmWhy(error)}), reload to retry`);
  })));
  say(older.length ? 'End of all selected accounts.' : 'No selected account has older photos than this one.');
})().catch((error) => console.error('[Vision]', pmWhy(error)));
