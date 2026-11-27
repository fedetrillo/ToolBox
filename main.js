// Toolbox: a small floating bar with a button for every Add On installed in LUNA, from any
// maker. One click shows it (LUNA's own show_add_on, the same as its menu item). The settings
// choose which ones and in what order, the size, the names, and the Add Ons' own icons.

(() => {
  const $ = (id) => document.getElementById(id);
  const VERSION = '1.0.1';
  const MY_ID = 'com.fedetrillo.toolbox';
  const KEY = 'com.fedetrillo.toolbox.';
  const store = {
    get: (k) => { try { return JSON.parse(localStorage.getItem(KEY + k)); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch { /* not fatal */ } },
  };
  const I18N = window.TOOLBOX_I18N;
  let lang = store.get('lang') ?? (() => { for (const l of navigator.languages ?? [navigator.language]) { const c = String(l || '').slice(0, 2).toLowerCase(); if (I18N[c]) return c; } return 'en'; })();
  if (!I18N[lang]) lang = 'en';
  const t = (k, v = {}) => String(I18N[lang]?.[k] ?? I18N.en[k] ?? k).replace(/\{(\w+)\}/g, (m, x) => (x in v ? String(v[x]) : m));
  const COLORS = ['yellow', 'orange', 'red', 'green', 'blue', 'pink', 'purple'];
  const SIZES = { s: 30, m: 40, l: 52 };
  let theme = store.get('theme') === 'grey' ? 'grey' : 'dark';
  let color = COLORS.includes(store.get('color')) ? store.get('color') : 'blue';
  const prefs = { order: [], groups: null, hidden: [], size: 'm', names: true, orient: 'h', folded: false, ...(store.get('prefs') ?? {}) };
  const savePrefs = () => store.set('prefs', prefs);

  const log = [];
  const note = (what, extra = {}) => { log.push({ t: new Date().toISOString().slice(11, 23), what, ...extra }); if (log.length > 200) log.shift(); };
  const errText = (e) => String(e?.message || e);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  let statusTimer, barTimer;
  const say = (key, vars = {}, kind = '', ms = 0) => {
    clearTimeout(statusTimer);
    $('status').textContent = key ? t(key, vars) : ''; $('status').className = `status ${kind}`;
    if (ms) statusTimer = setTimeout(() => say(null), ms);
  };
  const barSay = (text, ms = 4000) => { clearTimeout(barTimer); $('barMsg').textContent = text; if (ms) barTimer = setTimeout(() => ($('barMsg').textContent = ''), ms); };

  let luna = null, tour = null;
  let addOns = [];               // installed Add Ons other than this one, in the user's order
  const watched = new WeakSet();
  const icons = new Map();       // icon path -> URL that loaded, or null when it did not

  // ---- Look --------------------------------------------------------------------------------
  const closeColors = () => { $('colorMenu').hidden = true; $('colorBtn').classList.remove('open'); };
  function paintStatic() {
    document.documentElement.lang = lang;
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.color = color;
    document.documentElement.style.setProperty('--t', `${SIZES[prefs.size] ?? 40}px`);
    document.documentElement.style.setProperty('--gap', `${Math.round((SIZES[prefs.size] ?? 40) / 5)}px`);
    document.body.classList.toggle('nonames', !prefs.names);
    $('ver').textContent = `v${VERSION}`;
    $('lang').replaceChildren(...Object.keys(I18N).map((c) => Object.assign(el('option', '', I18N[c]._name), { value: c })));
    $('lang').value = lang;
    for (const [id, name] of [['tDark', 'dark'], ['tGrey', 'grey']]) { $(id).classList.toggle('on', theme === name); $(id).title = t(name); }
    $('colorBtn').title = t('color');
    $('help').title = t('help'); $('help').replaceChildren(el('b', '', '?'), el('span', '', t('helpBtn')));
    $('colorMenu').replaceChildren(...COLORS.map((c) => {
      const b = el('button', c === color ? 'on' : '');
      b.innerHTML = `<i class="sw" data-color="${c}" data-theme="${theme}"></i><span></span><svg viewBox="0 0 12 12"><path d="M2.5 6.5L5 9L9.5 3.5"/></svg>`;
      b.querySelector('span').textContent = t(`c${c[0].toUpperCase()}${c.slice(1)}`);
      b.onclick = () => { color = c; store.set('color', c); closeColors(); paintStatic(); };
      return b;
    }));
    $('gear').title = t('settings'); $('gear').setAttribute('aria-label', t('settings'));
    $('yoursT').textContent = t('yours'); $('all').textContent = t('all'); $('none').textContent = t('none');
    $('dragHint').textContent = t('dragHint');
    $('newFolder').textContent = t('newFolder'); $('resetFolders').textContent = t('resetFolders');
    $('logoName').textContent = 'Toolbox';
    $('logo').title = t('toggleBar'); $('logo').setAttribute('aria-label', t('toggleBar'));
    $('orientL').textContent = t('orient');
    $('orient').replaceChildren(...[['h', 'horiz'], ['v', 'vertL']].map(([k, label]) => { const b = el('button', k === prefs.orient ? 'on' : '', t(label)); b.onclick = () => { prefs.orient = k; savePrefs(); paintStatic(); }; return b; }));
    $('sizeL').textContent = t('size'); $('namesL').textContent = t('names'); $('names').checked = prefs.names;
    $('size').replaceChildren(...['s', 'm', 'l'].map((k) => { const b = el('button', k === prefs.size ? 'on' : '', k.toUpperCase()); b.onclick = () => { prefs.size = k; savePrefs(); paintStatic(); }; return b; }));
    $('iconsT').textContent = t('icons'); $('iconsBtn').textContent = t('iconsBtn');
    $('done').textContent = t('done');
    paintIconsCard(); paintTiles(); paintList();
  }
  $('colorBtn').onclick = (e) => { e.stopPropagation(); const open = $('colorMenu').hidden; $('colorMenu').hidden = !open; $('colorBtn').classList.toggle('open', open); };
  document.addEventListener('click', (e) => { if (!e.target.closest?.('.colors')) closeColors(); });
  $('lang').onchange = () => { lang = $('lang').value; store.set('lang', lang); paintStatic(); };
  for (const b of [$('tDark'), $('tGrey')]) b.onclick = () => { theme = b.dataset.t; store.set('theme', theme); paintStatic(); };
  $('names').onchange = () => { prefs.names = $('names').checked; savePrefs(); paintStatic(); };

  // Row or column, as chosen; the settings always lay out as a page.
  const orient = () => {
    document.body.classList.toggle('vert', prefs.orient === 'v');
    document.body.classList.toggle('folded', !!prefs.folded && !document.body.classList.contains('setting'));
  };
  orient();

  // The window follows the bar: just long enough for its buttons (up to the screen), or the
  // icon alone when folded.
  let fitT = 0;
  function fitSoon() { clearTimeout(fitT); fitT = setTimeout(() => void fit(), 60); }
  async function fit() {
    if (document.body.classList.contains('setting')) return;
    const inst = await me();
    if (inst?.target?.value !== 'window') return;
    const bar = $('bar'), cs = getComputedStyle(bar);
    const pad = parseFloat(cs.paddingLeft) * 2, gap = parseFloat(cs.columnGap || cs.gap) || 8;
    const logo = $('logo').getBoundingClientRect();
    let w, h;
    if (prefs.folded) { w = Math.ceil(Math.max(logo.width, 56) + 14); h = Math.ceil(logo.height + 14); }
    else if (prefs.orient === 'v') {
      const tiles = $('tiles');
      w = Math.ceil(Math.max(logo.width, ...[...tiles.children].map((c) => c.getBoundingClientRect().width)) + pad + 4);
      h = Math.ceil(pad + logo.height + gap + tiles.scrollHeight + gap + 26 + 4);
      h = Math.min(h, (screen.availHeight || 900) - 80);
    } else {
      const tiles = $('tiles');
      w = Math.ceil(pad + logo.width + gap + tiles.scrollWidth + gap + 26 + 4);
      h = Math.ceil(Math.max(logo.height, ...[...tiles.children].map((c) => c.getBoundingClientRect().height)) + pad + 4);
      w = Math.min(w, (screen.availWidth || 1400) - 80);
    }
    w = Math.max(64, w); h = Math.max(64, h);
    // On Windows LUNA's window size includes the title bar and frame, so ask for that much more.
    if (/^Win/i.test(navigator.platform || '')) { w += 16; h += 39; }
    try { await inst.resize(w, h); note('fit', { w, h }); } catch (e) { note('fit failed', { e: errText(e) }); }
  }
  $('logo').onclick = () => { prefs.folded = !prefs.folded; savePrefs(); orient(); paintTiles(); fitSoon(); };

  // ---- The Add Ons -------------------------------------------------------------------------
  const idOf = (a) => String(a.addOnId?.value ?? a.id ?? '').toLowerCase();
  const nameOf = (a) => a.name?.value || idOf(a);
  // A closed window keeps its page running hidden (unless the Add On sets unload_on_close), so
  // LUNA's list of pages says "loaded", not "on screen". The dot is only shown where it is true.
  const isOpen = (a) => a.unloadOnClose?.value === true && (a.instances?.items?.length ?? 0) > 0;
  function initials(name) {
    const words = String(name).replace(/[^\p{L}\p{N}\s&+-]/gu, ' ').split(/[\s&+-]+/).filter(Boolean);
    if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
    const w = words[0] ?? '?';
    return w.length > 1 ? w[0].toUpperCase() + w[1].toLowerCase() : w.toUpperCase();
  }
  function hue(s) { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return Math.round(((h % 1000) / 1000) * 360 + (h % 7) * 137.5) % 360; }
  function face(a) {
    const f = el('div', 'face');
    const url = icons.get(a.icon?.value || '');
    if (url) { const img = el('img'); img.src = url; img.alt = ''; img.draggable = false; f.append(img); }
    else {
      const h = hue(idOf(a));
      f.style.background = `linear-gradient(135deg, hsl(${h} 62% 56%), hsl(${(h + 35) % 360} 64% 40%))`;
      f.textContent = initials(nameOf(a));
    }
    return f;
  }
  function tipOf(a) {
    const m = a.manufacturer?.value;
    return `${nameOf(a)}${m ? ` · ${t('by', { m })}` : ''}${isOpen(a) ? ` · ${t('openNow')}` : ''}`;
  }

  // ---- Folders ------------------------------------------------------------------------------
  // prefs.groups: [{ id, name, items: [addOnId…] }]; an Add On is in one folder or none. Those in
  // none keep their order in prefs.order and sit after the folders in the bar. The first time,
  // folders are proposed from each Add On's categories; the user renames, adds and moves.
  const GROUP_OF = [['MIDI', 'gMidi'], ['Recording', 'gRec'], ['Editing', 'gEdit'], ['Mixing & Mastering', 'gMix'], ['Import & Export', 'gExport'], ['Create', 'gCreate']];
  const groupKeyFor = (a) => { const cats = a.categories?.value ?? []; for (const [c, k] of GROUP_OF) if (cats.includes(c)) return k; return 'gTools'; };
  // A proposed folder follows the language until the user renames it.
  const gName = (g) => (g.key ? t(g.key) : g.name);
  const groupOf = (id) => prefs.groups?.find((g) => g.items.includes(id)) ?? null;
  const newGroupId = () => `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  function proposeGroups(list) {
    const order = [...GROUP_OF.map(([, k]) => k), 'gTools'];
    const by = new Map();
    for (const a of [...list].sort((x, y) => nameOf(x).localeCompare(nameOf(y)))) {
      const k = groupKeyFor(a);
      if (!by.has(k)) by.set(k, { id: newGroupId() + k, key: k, cat: k, name: t(k), items: [] });
      by.get(k).items.push(idOf(a));
    }
    return order.filter((k) => by.has(k)).map((k) => by.get(k));
  }
  // Keeps prefs in step with what is installed: new Add Ons go to the folder their category
  // proposes (when it exists) or join the loose ones; uninstalled ones leave.
  function normalize(list) {
    const ids = list.map(idOf);
    if (!Array.isArray(prefs.groups)) { prefs.groups = proposeGroups(list); prefs.order = []; }
    for (const g of prefs.groups) g.items = g.items.filter((id) => ids.includes(id));
    prefs.order = prefs.order.filter((id) => ids.includes(id) && !groupOf(id));
    for (const a of list) {
      const id = idOf(a);
      if (groupOf(id) || prefs.order.includes(id)) continue;
      const k = groupKeyFor(a);
      const g = prefs.groups.find((x) => x.cat === k);
      if (g) g.items.push(id); else prefs.order.push(id);
    }
    savePrefs();
  }
  const byId = (id) => addOns.find((a) => idOf(a) === id);
  const looseIds = () => prefs.order.filter((id) => byId(id));
  function refreshList() {
    addOns = (luna?.gui.addOns.items ?? []).filter((a) => idOf(a) && idOf(a) !== MY_ID);
    normalize(addOns);
    for (const a of addOns) if (!watched.has(a)) { watched.add(a); a.instances?.onChange?.(() => paintOpen()); }
    void loadIcons();
    paintTiles(); paintList(); fitSoon();
  }

  let openGroup = null;
  const shown = (id) => !prefs.hidden.includes(id) && byId(id);
  function tile(a) {
    const b = el('button', `tile${isOpen(a) ? ' open' : ''}`);
    b.dataset.id = idOf(a);
    b.title = tipOf(a); b.setAttribute('aria-label', tipOf(a));
    b.append(face(a), el('span', '', nameOf(a)), el('i'));
    b.onclick = () => void openAddOn(a, b);
    return b;
  }
  function folderFace(members) {
    const f = el('div', 'face folder');
    for (const a of members.slice(0, 4)) {
      const m = el('div', 'mf');
      const url = icons.get(a.icon?.value || '');
      if (url) { const img = el('img'); img.src = url; img.alt = ''; img.draggable = false; m.append(img); }
      else { const h = hue(idOf(a)); m.style.background = `linear-gradient(135deg, hsl(${h} 62% 56%), hsl(${(h + 35) % 360} 64% 40%))`; m.textContent = initials(nameOf(a))[0]; }
      f.append(m);
    }
    return f;
  }
  function paintTiles() {
    const box = $('tiles');
    if (!luna) { box.replaceChildren(el('div', 'empty', t('waiting'))); return; }
    const parts = [];
    for (const g of prefs.groups ?? []) {
      const members = g.items.filter(shown).map(byId);
      if (!members.length) continue;
      const open = openGroup === g.id;
      const wrap = el('div', `grp${open ? ' open' : ''}`);
      const fb = el('button', `tile fold${members.some(isOpen) ? ' open' : ''}`);
      fb.dataset.group = g.id;
      fb.title = `${gName(g)} · ${members.map(nameOf).join(', ')}`;
      fb.append(folderFace(members), el('span', '', `${gName(g)} ${open ? '▾' : '▸'}`), el('i'));
      fb.onclick = () => { openGroup = open ? null : g.id; paintTiles(); fitSoon(); };
      wrap.append(fb);
      if (open) wrap.append(...members.map(tile));
      parts.push(wrap);
    }
    parts.push(...looseIds().filter(shown).map(byId).map(tile));
    if (!parts.length) { box.replaceChildren(el('div', 'empty', addOns.length ? t('empty') : t('none2'))); return; }
    box.replaceChildren(...parts);
  }
  function paintOpen() {
    for (const b of document.querySelectorAll('.tile[data-id]')) {
      const a = byId(b.dataset.id);
      if (!a) continue;
      b.classList.toggle('open', isOpen(a));
      b.title = tipOf(a);
    }
    for (const b of document.querySelectorAll('.tile[data-group]')) {
      const g = prefs.groups.find((x) => x.id === b.dataset.group);
      b.classList.toggle('open', !!g?.items.some((id) => shown(id) && isOpen(byId(id))));
    }
  }
  // One click does what LUNA's Add Ons menu does: a window opens, or closes when it is showing;
  // a browser or editor panel comes up.
  async function openAddOn(a, b) {
    b.classList.add('busy');
    try { await a.show(); note('show', { id: idOf(a) }); }
    catch (e) { note('show failed', { id: idOf(a), e: errText(e) }); barSay(t('sOpenFail', { n: nameOf(a), e: errText(e) })); }
    setTimeout(() => b.classList.remove('busy'), 250);
    // An open folder closes once one of its Add Ons is opened.
    if (openGroup && groupOf(idOf(a))?.id === openGroup) { openGroup = null; setTimeout(() => { paintTiles(); fitSoon(); }, 200); }
    setTimeout(() => void a.instances?.reload?.().then(paintOpen).catch(() => undefined), 500);
  }
  // Windows opened or closed from LUNA's own menu: check every few seconds as well.
  setInterval(() => {
    if (!luna || document.hidden) return;
    for (const a of addOns) if (!prefs.hidden.includes(idOf(a))) void a.instances?.reload?.().then(paintOpen).catch(() => undefined);
  }, 3000);

  // ---- Icons -------------------------------------------------------------------------------
  // An Add On's page can only load its own files, so another Add On's icon is served by LUNA,
  // which does it for files in a folder the user allowed ("blessed"). Until then: initials.
  const loads = (url) => new Promise((res) => { const i = new Image(); i.onload = () => res(i.naturalWidth > 0); i.onerror = () => res(false); i.src = url; setTimeout(() => res(false), 3000); });
  async function loadIcons(force = false) {
    if (!luna) return;
    let changed = false;
    await Promise.all(addOns.map(async (a) => {
      const path = a.icon?.value;
      if (!path || (!force && icons.has(path))) return;
      let url = null;
      try { const u = await luna.gui.serveMediaFile(MY_ID, path); if (await loads(u)) url = u; } catch (e) { note('icon refused', { path, e: e?.code ?? errText(e) }); }
      if (icons.get(path) !== url) changed = true;
      icons.set(path, url);
    }));
    if (changed || force) { paintTiles(); paintList(); fitSoon(); }
    paintIconsCard();
  }
  const iconsShown = () => addOns.some((a) => icons.get(a.icon?.value || ''));
  // Add Ons whose icon LUNA does not serve yet (their folder is not allowed).
  const missingIcons = () => addOns.filter((a) => a.icon?.value && a.installedFrom?.value !== 'built_in' && !icons.get(a.icon.value));
  function paintIconsCard() {
    const on = iconsShown(), missing = missingIcons();
    $('iconsTxt').textContent = !on ? t('iconsOff') : missing.length ? `${t('iconsSome')} ${missing.map(nameOf).join(', ')}.` : t('iconsOn');
    $('iconsBtn').hidden = on && !missing.length;
  }
  const split = (p) => p.replace(/\\/g, '/').split('/').filter((x, i) => x || i === 0);
  const join = (parts, like) => parts.join(like.includes('\\') ? '\\' : '/');
  // The folders to ask for: the deepest one holding every missing icon, when that is not too
  // broad; otherwise each Add On's own folder (an Add On linked from elsewhere lives apart).
  function foldersToAsk() {
    const paths = (iconsShown() ? missingIcons() : addOns.filter((a) => a.installedFrom?.value !== 'built_in')).map((a) => a.icon?.value).filter(Boolean);
    if (!paths.length) return [];
    const dirs = paths.map((p) => split(p).slice(0, -1));
    let common = dirs[0];
    for (const d of dirs.slice(1)) { let i = 0; while (i < common.length && i < d.length && common[i] === d[i]) i++; common = common.slice(0, i); }
    if (paths.length === 1 && !iconsShown()) common = common.slice(0, -1);
    const home = /^\/(Users|home)\/[^/]+$|^[A-Za-z]:\/Users\/[^/]+$/i;
    const c = join(common, paths[0]);
    if (common.length > 3 && !home.test(c.replace(/\\/g, '/'))) return [c];
    return [...new Set(dirs.map((d) => join(d, paths[0])))];
  }
  $('iconsBtn').onclick = async () => {
    const folders = foldersToAsk();
    note('bless', { folders });
    if (!folders.length) { say('iconsNo', {}, 'bad', 8000); return; }
    try { await luna.gui.watchBlessedFolders?.(); } catch { /* not fatal */ }
    for (const folder of folders) {
      try {
        await luna.gui.addBlessedFolder(folder);
        // LUNA answers before the user does: wait for the folder to show up as allowed.
        for (let i = 0; i < 120; i++) {
          const list = luna.gui.blessedFolders?.value ?? [];
          if (list.some((f) => folder.startsWith(f))) break;
          await sleep(500);
        }
      } catch (e) { note('bless failed', { folder, e: e?.code ?? errText(e) }); }
    }
    await loadIcons(true);
    if (!iconsShown() || missingIcons().length) say('iconsNo', {}, 'bad', 8000);
  };

  // ---- Settings: folders, which ones, their order -----------------------------------------
  let drag = null;     // { kind: 'item' | 'group', id }
  function moveItem(id, toGroup, beforeId = null) {
    for (const g of prefs.groups) g.items = g.items.filter((x) => x !== id);
    prefs.order = prefs.order.filter((x) => x !== id);
    const list = toGroup ? prefs.groups.find((g) => g.id === toGroup)?.items : prefs.order;
    if (!list) return;
    const i = beforeId ? list.indexOf(beforeId) : -1;
    list.splice(i < 0 ? list.length : i, 0, id);
  }
  function itemRow(a, groupId) {
    const id = idOf(a), on = !prefs.hidden.includes(id);
    const r = el('div', `row${on ? '' : ' off'}`);
    r.draggable = true; r.dataset.id = id;
    const cb = el('input'); cb.type = 'checkbox'; cb.checked = on;
    cb.onchange = () => { prefs.hidden = cb.checked ? prefs.hidden.filter((x) => x !== id) : [...prefs.hidden, id]; savePrefs(); r.classList.toggle('off', !cb.checked); paintTiles(); };
    const txt = el('div'); const m = a.manufacturer?.value;
    txt.append(el('b', '', nameOf(a)), el('small', '', [m, ...(a.categories?.value ?? [])].filter(Boolean).join(' · ')));
    r.append(el('span', 'grip', '⋮⋮'), cb, face(a), txt);
    r.ondragstart = (e) => { drag = { kind: 'item', id }; r.classList.add('drag'); e.stopPropagation(); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', id); } catch { /* not fatal */ } };
    r.ondragend = endDrag;
    r.ondragover = (e) => {
      if (drag?.kind !== 'item' || drag.id === id) return;
      e.preventDefault(); e.stopPropagation();
      const below = e.offsetY > r.offsetHeight / 2;
      r.classList.toggle('over-bottom', below); r.classList.toggle('over-top', !below);
    };
    r.ondragleave = () => r.classList.remove('over-top', 'over-bottom');
    r.ondrop = (e) => {
      if (drag?.kind !== 'item' || drag.id === id) return;
      e.preventDefault(); e.stopPropagation();
      const list = groupId ? prefs.groups.find((g) => g.id === groupId).items : prefs.order;
      const below = r.classList.contains('over-bottom');
      const after = list[list.indexOf(id) + 1];
      moveItem(drag.id, groupId, below ? (after === drag.id ? list[list.indexOf(id) + 2] : after) ?? null : id);
      changed();
    };
    return r;
  }
  function endDrag() { drag = null; for (const x of document.querySelectorAll('.drag, .over-top, .over-bottom, .over-in')) x.classList.remove('drag', 'over-top', 'over-bottom', 'over-in'); }
  function changed() { savePrefs(); endDrag(); paintList(); paintTiles(); }
  function section(groupId, title, ids) {
    const sec = el('div', `gsec${groupId ? '' : ' loose'}`);
    const head = el('div', 'ghead');
    if (groupId) {
      const g = prefs.groups.find((x) => x.id === groupId);
      head.draggable = true;
      const name = el('input', 'gname'); name.value = gName(g); name.title = t('folderName'); name.setAttribute('aria-label', t('folderName'));
      name.onchange = () => { g.name = name.value.trim() || t('newFolderName'); delete g.key; savePrefs(); paintTiles(); fitSoon(); };
      name.onmousedown = (e) => e.stopPropagation();
      const del = el('button', 'mini', '✕'); del.title = t('delFolder');
      del.onclick = () => { prefs.order.push(...g.items); prefs.groups = prefs.groups.filter((x) => x !== g); changed(); };
      head.append(el('span', 'grip', '⋮⋮'), name, el('small', '', String(ids.length)), del);
      head.ondragstart = (e) => { if (e.target !== head) return; drag = { kind: 'group', id: groupId }; sec.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', groupId); } catch { /* not fatal */ } };
      head.ondragend = endDrag;
    } else head.append(el('b', '', title), el('small', '', String(ids.length)));
    head.ondragover = (e) => {
      if (!drag) return;
      if (drag.kind === 'group' && (!groupId || drag.id === groupId)) return;
      e.preventDefault();
      if (drag.kind === 'item') head.classList.add('over-in');
      else { const below = e.offsetY > head.offsetHeight / 2; head.classList.toggle('over-bottom', below); head.classList.toggle('over-top', !below); }
    };
    head.ondragleave = () => head.classList.remove('over-in', 'over-top', 'over-bottom');
    head.ondrop = (e) => {
      if (!drag) return;
      e.preventDefault();
      if (drag.kind === 'item') { moveItem(drag.id, groupId); changed(); return; }
      if (!groupId || drag.id === groupId) return;
      const moving = prefs.groups.find((g) => g.id === drag.id);
      const below = head.classList.contains('over-bottom');
      prefs.groups = prefs.groups.filter((g) => g !== moving);
      const at = prefs.groups.findIndex((g) => g.id === groupId) + (below ? 1 : 0);
      prefs.groups.splice(at, 0, moving);
      changed();
    };
    const body = el('div', 'gbody');
    body.append(...ids.map(byId).filter(Boolean).map((a) => itemRow(a, groupId)));
    if (!ids.length) body.append(el('div', 'gempty', t('dropHere')));
    body.ondragover = (e) => { if (drag?.kind === 'item' && !ids.length) { e.preventDefault(); body.classList.add('over-in'); } };
    body.ondragleave = () => body.classList.remove('over-in');
    body.ondrop = (e) => { if (drag?.kind !== 'item') return; e.preventDefault(); moveItem(drag.id, groupId); changed(); };
    sec.append(head, body);
    return sec;
  }
  function paintList() {
    const box = $('list');
    if (!addOns.length) { box.replaceChildren(el('p', '', t('none2'))); return; }
    box.replaceChildren(
      ...(prefs.groups ?? []).map((g) => section(g.id, gName(g), g.items.filter((id) => byId(id)))),
      section(null, t('noFolder'), looseIds()),
    );
  }
  $('all').onclick = () => { prefs.hidden = []; savePrefs(); paintList(); paintTiles(); };
  $('none').onclick = () => { prefs.hidden = addOns.map(idOf); savePrefs(); paintList(); paintTiles(); };
  $('newFolder').onclick = () => {
    prefs.groups.push({ id: newGroupId(), name: t('newFolderName'), items: [] });
    changed();
    const inputs = document.querySelectorAll('.gname'); const last = inputs[inputs.length - 1];
    last?.focus(); last?.select();
  };
  let resetArmed = 0;
  $('resetFolders').onclick = () => {
    if (Date.now() - resetArmed > 3000) { resetArmed = Date.now(); $('resetFolders').textContent = t('resetSure'); setTimeout(() => ($('resetFolders').textContent = t('resetFolders')), 3000); return; }
    resetArmed = 0; prefs.groups = proposeGroups(addOns); prefs.order = []; openGroup = null;
    $('resetFolders').textContent = t('resetFolders');
    changed(); fitSoon();
  };

  // The settings need room: the window grows while they are open and goes back afterwards.
  let barSize = null;
  async function me() { try { return await luna?.gui.thisInstance?.(); } catch { return null; } }
  async function openSettings() {
    if (document.body.classList.contains('setting')) return;
    document.body.classList.add('setting');
    orient();
    const inst = await me();
    if (inst?.target?.value === 'window') {
      barSize = [inst.width.value, inst.height.value];
      try { await inst.resize(Math.max(barSize[0] || 0, 460), Math.max(barSize[1] || 0, 580)); } catch (e) { note('resize failed', { e: errText(e) }); }
    }
    orient();
    attachTour();
  }
  async function closeSettings() {
    if (tour?.active) window.AddOnTour?.stop();
    document.body.classList.remove('setting');
    say(null);
    const inst = await me();
    if (inst && barSize?.[0] && barSize?.[1]) { try { await inst.resize(barSize[0], barSize[1]); } catch { /* not fatal */ } }
    barSize = null;
    orient(); paintTiles(); fitSoon();
  }
  $('gear').onclick = () => void openSettings();
  $('done').onclick = () => void closeSettings();

  function attachTour() {
    tour ??= window.AddOnTour?.attach({
      button: $('help'), key: `${KEY}tourSeen`,
      labels: () => ({ next: t('tNext'), back: t('tBack'), skip: t('tSkip'), done: t('tDone') }),
      language: {
        sel: '#lang',
        list: () => Object.keys(I18N).map((c) => [c, I18N[c]._name]),
        current: () => lang,
        set: (c) => { lang = c; store.set('lang', c); paintStatic(); },
        title: () => t('langT'), text: () => t('langX'),
      },
      steps: () => [
        { sel: '#yours', title: () => t('q1t'), text: () => t('q1') },
        { sel: '#look', title: () => t('q2t'), text: () => t('q2') },
        { sel: '#iconsCard', title: () => t('q3t'), text: () => t('q3') },
        { sel: '#done', title: () => t('q4t'), text: () => t('q4') },
        { sel: '#help', title: () => t('zt'), text: () => t('z') },
      ],
    });
  }

  // Alt-click the version: a short report for support.
  $('ver').onclick = async (ev) => {
    if (!ev.altKey) return;
    const text = JSON.stringify({ version: VERSION, prefs, blessed: luna?.gui.blessedFolders?.value ?? null, ask: foldersToAsk(),
      addOns: addOns.map((a) => ({ id: idOf(a), name: nameOf(a), from: a.installedFrom?.value, targets: a.targets?.value, open: isOpen(a), pages: a.instances?.items?.length ?? 0, unload: a.unloadOnClose?.value, icon: a.icon?.value || '', iconOk: !!icons.get(a.icon?.value || '') })),
      log: log.slice(-40) }, null, 2);
    try { if (await AddOnCopy(text)) say('report', {}, 'ok', 5000); } catch { console.log(text); }
  };

  paintStatic();
  // First time: open the settings, where the guide starts with the language.
  let seen = false;
  try { seen = localStorage.getItem(`${KEY}tourSeen`) === '1'; } catch { /* not fatal */ }
  (async () => {
    for (;;) {
      try { luna = await Luna.connect(); break; }
      catch { await sleep(1500); }
    }
    try { Luna.bindShortcuts(luna, { onError: () => undefined }); } catch { /* not fatal */ }
    try {
      await luna.gui.addOns.load();
      const w = luna.gui.addOns.watch?.({ recursive: true });
      await w?.ready?.catch(() => undefined);
      await Promise.all(luna.gui.addOns.items.map((a) => a.instances?.load?.().catch(() => undefined)));
    } catch (e) { note('add ons failed', { e: errText(e) }); }
    luna.gui.addOns.onChange?.(() => refreshList());
    refreshList();
    note('ready', { count: addOns.length });
    if (!seen) await openSettings();
  })();
})();
