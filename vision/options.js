(async () => {
  const { scanAccounts, accountRows } = globalThis.PM;
  const $ = (selector) => document.querySelector(selector);
  const list = $('#accounts');
  const COLORS = ['#c2452a', '#8a5a00', '#4d7a2a', '#1d6fa5', '#40396e'];

  let { accounts: saved = [], cache } = await chrome.storage.local.get(['accounts', 'cache']);
  let rows = [];
  const picked = new Set(saved.map((a) => a.email));

  const count = () => { $('#count').textContent = `${picked.size} selected`; };

  function row(account, i) {
    const li = document.createElement('li');
    const label = document.createElement('label');
    const avatar = Object.assign(document.createElement('span'), { className: 'avatar', textContent: account.email[0], ariaHidden: 'true' });
    avatar.style.background = COLORS[i % COLORS.length];
    const name = Object.assign(document.createElement('span'), { className: 'name', textContent: account.email });
    if (account.missing) name.append(Object.assign(document.createElement('small'), { textContent: 'Not found in the last check. Is it signed in?' }));
    const input = Object.assign(document.createElement('input'), { type: 'checkbox', checked: picked.has(account.email) });
    input.onchange = () => {
      if (input.checked) picked.add(account.email); else picked.delete(account.email);
      $('#status').textContent = '';
      count();
    };
    label.append(avatar, name, input);
    li.append(label);
    return li;
  }

  function show() {
    rows = accountRows(cache?.accounts ?? [], saved);
    list.replaceChildren(...rows.map(row));
    $('#checked').textContent = cache ? `Last checked ${new Date(cache.at).toLocaleString()}` : '';
    $('#save').disabled = !rows.length;
    count();
  }

  const empty = (text) => list.replaceChildren(Object.assign(document.createElement('li'), { className: 'empty', textContent: text }));

  async function refresh() {
    $('#refresh').disabled = true;
    $('#status').textContent = '';
    $('#checked').textContent = 'Checking… keep this open.';
    if (!rows.length) empty('Looking for accounts…');
    const found = await scanAccounts();
    if (found.length) { // a failed scan keeps the previous list
      cache = { accounts: found, at: Date.now() };
      await chrome.storage.local.set({ cache });
    }
    show();
    if (!found.length) {
      $('#status').textContent = 'No accounts found. Sign in at photos.google.com, then press Refresh list.';
      if (!rows.length) empty('No accounts yet.');
    }
    $('#refresh').disabled = false;
  }

  $('#refresh').onclick = refresh;
  $('form').onsubmit = async (event) => {
    event.preventDefault();
    if (picked.size === 1) { $('#status').textContent = 'Tick at least 2 accounts. Nothing saved.'; return; }
    saved = rows.filter((a) => picked.has(a.email)).map(({ email, n }) => ({ email, n }));
    await chrome.storage.local.set({ accounts: saved });
    // forget what was cached about accounts that are no longer merged
    const dropped = rows.filter((a) => !picked.has(a.email));
    await chrome.storage.local.remove(dropped.flatMap((a) => ['days2', 'shapes', 'people', 'albums'].map((kind) => `${kind}:${a.email}`)));
    $('#status').textContent = saved.length ? 'Saved. Reload your Google Photos tab.' : 'Saved. Merging is off.';
  };

  const { sameTab = false } = await chrome.storage.local.get('sameTab');
  $('#sameTab').checked = sameTab;
  $('#sameTab').onchange = (event) => chrome.storage.local.set({ sameTab: event.target.checked });

  if (cache) show(); else await refresh();
})();
