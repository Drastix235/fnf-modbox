'use strict';
/* FNF ModBox — interface commune Android / iPhone. Le natif est exposé en window.Native
   (Java sur Android, pont Swift sur iPhone : voir ios/Bridge.js). */

const GB = 'https://gamebanana.com/apiv11/';
// Catégories GameBanana des mods pour le jeu officiel (« Base Game Mod Folders » et sa sous-catégorie « Ports »).
const CATS = { base: 29202, ports: 43775 };
const GAME = "Friday Night Funkin'";
const META = '_polymod_meta.json';
const STORE = { android: 'https://play.google.com/store/apps/details?id=me.funkin.fnf', ios: 'https://apps.apple.com/fr/app/friday-night-funkin-mobile/id6740428530' };
const PER_PAGE = 20;

/* ---------- pont natif (ou faux pont pour tester dans un navigateur PC) ---------- */
const N = window.Native || makeDevBridge();
/* Langue : français si le téléphone est en français, anglais sinon. L(français, anglais) choisit le texte. */
const EN = !/^fr/i.test((N.lang && N.lang()) || navigator.language || 'en');
const L = (fr, en) => EN ? en : fr;
const LOCALE = !EN ? 'fr-FR' : /^en/i.test(navigator.language) ? navigator.language : 'en-US';
const IOS = (N.platform ? N.platform() : 'android') === 'ios';
document.documentElement.classList.add(IOS ? 'ios' : 'android');
// Téléphone Android modeste : barres opaques au lieu du flou (le flou est l'effet le plus coûteux au défilement).
if (!IOS && ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4)) document.documentElement.classList.add('lite');
const pending = new Map();
let cbSeq = 1;
window.__cb = (id, ok, text) => {
  const p = pending.get(id);
  if (!p) return;
  pending.delete(id);
  ok ? p.resolve(text) : p.reject(new Error(text));
};
const cache = new Map();
function get(url) {
  if (cache.has(url)) return Promise.resolve(cache.get(url));
  return new Promise((resolve, reject) => {
    const id = cbSeq++;
    pending.set(id, { resolve, reject });
    N.get(url, id);
  }).then(t => {
    if (cache.size >= 60) cache.delete(cache.keys().next().value);
    cache.set(url, t);
    return t;
  });
}
const getJson = url => get(url).then(t => JSON.parse(t));

/** Octets d'un morceau de fichier GameBanana : { total, bytes }. */
function getRange(fileId, range) {
  return new Promise((resolve, reject) => {
    const id = cbSeq++;
    pending.set(id, { resolve, reject });
    N.getRange(String(fileId), range, id);
  }).then(t => {
    const i = t.indexOf('|');
    return { total: +t.slice(0, i), bytes: Uint8Array.from(atob(t.slice(i + 1)), c => c.charCodeAt(0)) };
  });
}

function makeDevBridge() {
  // Utilisé seulement hors Android (serveur de test local avec /proxy).
  const prefs = {}, demo = ['QT Rewired', 'Silly Billy V-Slice Port', 'Time Bar [V-Slice Mod]'].map((folder, i) => ({ folder, on: i !== 1, toggle: true, info: { modId: [566597, 609504, 517012][i], title: folder } }));
  return {
    get(url, id) {
      fetch('/proxy?url=' + encodeURIComponent(url)).then(r => r.ok ? r.text().then(t => __cb(id, true, t))
        : __cb(id, false, 'HTTP ' + r.status)).catch(e => __cb(id, false, String(e)));
    },
    getRange(fileId, range, id) {
      fetch('/range?id=' + fileId + '&r=' + range).then(r => r.text().then(t => __cb(id, r.ok, t))).catch(e => __cb(id, false, String(e)));
    },
    lang: () => (location.hash.includes('lang=en') ? 'en' : location.hash.includes('lang=fr') ? 'fr' : ''),
    platform: () => (location.hash.includes('ios') ? 'ios' : 'android'),
    hasStorage: () => !location.hash.includes('setup'), requestStorage() {}, canInstallApks: () => true, requestApkInstall() {},
    engines: () => JSON.stringify([{ id: 'funkin', label: GAME, version: location.hash.includes('setup') ? '' : '0.8.8', installed: !location.hash.includes('setup'), ready: true, mods: GAME + ' › mods' }]),
    getPref: k => prefs[k] || '', setPref(k, v) { prefs[k] = v; },
    installMod: () => 1,
    jobs: () => location.hash.includes('demo-jobs') ? JSON.stringify([
      { id: 3, kind: 'mod', title: 'VS Sonic.EXE V-Slice Port', image: '', state: 'download', message: 'Téléchargement depuis GameBanana', total: 692e6, done: 431e6 },
      { id: 2, kind: 'mod', title: 'QT: Rewired', image: '', state: 'done', message: 'Installé : QT Rewired. Ferme puis rouvre le jeu pour y jouer.', total: 1, done: 1 }]) : '[]', cancel() {}, clearFinished() {}, openApk() {},
    keepScreenOn() {}, deleteMod: () => true,
    installed: () => JSON.stringify(demo), setModsEnabled(f, on) { setTimeout(() => { for (const m of demo) if (JSON.parse(f).includes(m.folder)) m.on = on; onModsChanged(); }, 300); }, launchEngine: () => true,
    openUrl(u) { window.open(u); }, freeSpace: () => String(8e9),
  };
}

/* ---------- textes fixes de index.html (écrits en français) ---------- */
const STATIC_EN = {
  "Recherche": "Search results",
  "Partout sur GameBanana": "All of GameBanana",
  "Tous les mods": "All mods",
  "Gros mods (ports)": "Big mods (ports)",
  "Ports Android": "Android ports",
  "Populaires": "Popular",
  "Mieux notés": "Top rated",
  "Nouveautés": "New",
  "Mes mods": "My mods",
  "▶ Jouer": "▶ Play",
  "Téléchargements": "Downloads",
  "Effacer": "Clear",
  "Réglages": "Settings",
  "Apparence": "Appearance",
  "☀️ Clair": "☀️ Light",
  "🌙 Sombre": "🌙 Dark",
  "Le jeu": "The game",
  "Les mods se lancent dans le jeu officiel. Tu joues en appuyant directement sur les": "Mods run in the official game. You play by tapping the",
  "flèches": "arrows",
  "à l'écran : c'est son réglage de base, rien à configurer.": "on the screen: that's its default control scheme, nothing to set up.",
  "Autorisations": "Permissions",
  "Dossier du jeu": "Game folder",
  "Installer des applis": "Install apps",
  "Seulement pour les ports Android (.apk).": "Only for Android ports (.apk).",
  "À propos": "About",
  "Les mods viennent de": "Mods come from",
  "et appartiennent à leurs auteurs : l'appli les télécharge à la source, sans rien modifier. Pense à liker les mods qui te plaisent ! Friday Night Funkin' est un jeu de The Funkin' Crew ; FNF ModBox n'est pas une appli officielle.": "and belong to their authors: the app downloads them from the source without changing anything. Remember to like the mods you enjoy! Friday Night Funkin' is a game by The Funkin' Crew; FNF ModBox is not an official app.",
  "Catalogue": "Catalog",
  "Téléch.": "Downloads",
  "Rechercher un mod (Hex, Tricky, Sonic…)": "Search for a mod (Hex, Tricky, Sonic…)",
  "Fermer": "Close"
};
/** Traduit les textes et attributs d'une page écrite en français. */
function translateStatic(dict) {
  document.documentElement.lang = 'en';
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) {
    const en = dict[n.data.trim().replace(/\s+/g, ' ')];
    if (en) n.data = n.data.replace(/\S[\s\S]*\S|\S/, () => en);
  }
  for (const a of ['placeholder', 'title', 'aria-label']) document.querySelectorAll(`[${a}]`).forEach(e => { const en = dict[e.getAttribute(a)]; if (en) e.setAttribute(a, en); });
}
if (EN) translateStatic(STATIC_EN);

/* ---------- petits outils ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function fmtNum(n) {
  n = +n || 0;
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.0', '') + ' M';
  if (n >= 1e3) return (n / 1e3).toFixed(1).replace('.0', '') + ' k';
  return String(n);
}
function fmtSize(b) {
  b = +b || 0;
  if (b >= 1e9) return (b / 1e9).toFixed(2) + L(' Go', ' GB');
  if (b >= 1e6) return Math.round(b / 1e6) + L(' Mo', ' MB');
  return Math.max(1, Math.round(b / 1e3)) + L(' Ko', ' kB');
}
function fmtDate(ts) { return ts ? new Date(ts * 1000).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' }) : ''; }
let toastT;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.hidden = true), 3200);
}
function thumb(rec, size = 220) {
  const img = rec?._aPreviewMedia?._aImages?.[0];
  if (!img) return '';
  const f = img['_sFile' + size] || img._sFile530 || img._sFile;
  return img._sBaseUrl + '/' + f;
}
/** Image qui apparaît en fondu une fois chargée. */
const imgTag = (src, cls = '') => src ? `<img src="${esc(src)}" class="${cls}" loading="lazy" decoding="async" alt="" onload="this.classList.add('ld')" onerror="this.remove()">` : '';
const thumbBox = src => `<div class="thumb">${imgTag(src)}</div>`;

/** Texte brut à partir du HTML de description (jamais injecté tel quel). */
function htmlToText(html) {
  const d = new DOMParser().parseFromString(
    String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d)>/gi, '\n').replace(/<li>/gi, '• '), 'text/html');
  return (d.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
}

/* ---------- état ---------- */
const state = {
  tab: 'catalog', src: 'base', sort: 'Generic_MostViewed', query: '',
  page: 0, loading: false, done: false, seen: new Set(),
  installedIds: new Set(),
};

/* ---------- navigation ---------- */
function showTab(t) {
  state.tab = t;
  document.querySelectorAll('.tab').forEach(s => s.classList.toggle('active', s.id === 'tab-' + t));
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  $('#top').hidden = t !== 'catalog';
  moveNavPill();
  window.scrollTo(0, 0);
  if (t === 'installed') renderInstalled();
  if (t === 'jobs') renderJobs();
  if (t === 'settings') renderSettings();
  if (t === 'catalog') renderSetup();
}
document.querySelectorAll('#nav button').forEach(b => (b.onclick = () => { if (state.tab !== b.dataset.tab) showTab(b.dataset.tab); }));
/** Pastille qui glisse sous l'onglet actif. */
function moveNavPill() {
  const b = document.querySelector('#nav button.on'), pill = $('#navPill');
  if (!b) return;
  pill.style.width = b.offsetWidth + 'px';
  pill.style.transform = `translateX(${b.offsetLeft - 6}px)`;
}
addEventListener('resize', moveNavPill);
/* Bordure de l'en-tête et chargement de la suite : IntersectionObserver (rien ne tourne pendant le défilement). */
{
  const sentinel = document.createElement('div');
  sentinel.style.cssText = 'position:absolute;top:0;height:1px;width:1px';
  document.body.prepend(sentinel);
  new IntersectionObserver(([e]) => $('#top').classList.toggle('scrolled', !e.isIntersecting)).observe(sentinel);
}

/* ---------- thème (clair par défaut) ---------- */
const darkMq = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const t = N.getPref('theme') || 'light';
  const dark = t === 'dark' || (t === 'auto' && darkMq.matches);
  document.documentElement.classList.toggle('dark', dark);
  if (N.setTheme) N.setTheme(dark);
  document.querySelectorAll('#themeSeg button').forEach(b => b.classList.toggle('on', b.dataset.theme === t));
}
document.querySelectorAll('#themeSeg button').forEach(b => (b.onclick = () => { N.setPref('theme', b.dataset.theme); applyTheme(); }));
darkMq.addEventListener?.('change', applyTheme);
applyTheme();
window.onBack = () => {
  if (!$('#sheet').hidden) { closeSheet(); return true; }
  if (state.tab !== 'catalog') { showTab('catalog'); return true; }
  return false;
};
window.onNativeResume = () => {
  refreshInstalledIds();
  if (state.tab === 'settings') renderSettings();
  if (state.tab === 'catalog') renderSetup();
  if (state.tab === 'installed') renderInstalled();
};

/* ---------- jeu officiel ---------- */
function game() { try { return JSON.parse(N.engines())[0] || {}; } catch { return {}; } }
/** Version du jeu (« 0.8 »). Sur iPhone une appli ne peut pas la lire : on suppose la version mobile actuelle. */
function gameMinor() { return (/^(\d+\.\d+)/.exec(game().version || '') || [])[1] || '0.8'; }
function openStore() { N.setPref('storeOpened', '1'); N.openUrl(IOS ? STORE.ios : STORE.android); setTimeout(renderSetup, 800); }
function refreshInstalledIds() {
  state.installedIds = new Set();
  try {
    for (const m of JSON.parse(N.installed('funkin'))) if (m.info?.modId) state.installedIds.add(+m.info.modId);
  } catch {}
}

/* ---------- mise en route (en haut du catalogue) ---------- */
function renderSetup() {
  const g = game(), storage = N.hasStorage(), launched = storage || N.getPref('launched') === '1';
  const did = () => { N.setPref('launched', '1'); renderSetup(); };
  const steps = IOS ? [
    { done: storage || N.getPref('storeOpened') === '1', t: L('Installer ', 'Install ') + GAME, s: L("Le jeu officiel, gratuit sur l'App Store.", "The official game, free on the App Store."), btn: 'App Store', act: openStore },
    { done: launched, t: L('Lancer le jeu une fois', "Launch the game once"), s: L('Il crée son dossier « mods » au premier démarrage.', "It creates its “mods” folder on first launch."), btn: L("C'est fait", "Done"), act: did },
    { done: storage, t: L('Choisir le dossier des mods', "Choose the mods folder"), s: L(`Dans Fichiers : Sur mon iPhone › ${GAME} › mods.`, `In Files: On My iPhone › ${GAME} › mods.`), btn: L('Choisir', "Choose"), act: () => N.requestStorage() },
  ] : [
    { done: g.installed, t: L('Installer ', 'Install ') + GAME, s: L('Le jeu officiel, gratuit sur le Play Store.', "The official game, free on the Play Store."), btn: 'Play Store', act: openStore },
    { done: g.installed && launched, t: L('Lancer le jeu une fois', "Launch the game once"), s: L('Il prépare ses dossiers au premier démarrage.', "It sets up its folders on first launch."), btn: L('Lancer', "Launch"), act: () => { if (!launch()) toast(L("Installe d'abord le jeu", "Install the game first")); } },
    { done: storage, t: L('Connecter le dossier du jeu', "Connect the game's folder"), s: L('Dans la fenêtre qui s\'ouvre, appuie sur « Utiliser ce dossier ».', "In the window that opens, tap “Use this folder”."), btn: L('Connecter', "Connect"), act: connect },
  ];
  const box = $('#setup');
  if (steps.every(s => s.done)) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="setup"><h3>${L("Mise en route (une seule fois)", "Setup (just once)")}</h3>${steps.map((s, i) => `
    <div class="step ${s.done ? 'done' : ''}"><span class="n">${s.done ? '✓' : i + 1}</span>
      <div class="grow"><b>${esc(s.t)}</b><small>${esc(s.s)}</small></div>
      ${s.done ? '' : `<button class="btn primary" data-step="${i}">${s.btn}</button>`}</div>`).join('')}</div>`;
  box.querySelectorAll('[data-step]').forEach(b => (b.onclick = steps[+b.dataset.step].act));
}

function connect() {
  if (!IOS && !game().installed) { toast(L("Installe d'abord ", 'First install ') + GAME + ' (Play Store)'); return; }
  N.requestStorage();
}

/* ---------- catalogue ---------- */
function catalogUrl(page) {
  if (CATS[state.src] || state.src === 'search') {
    const name = state.src === 'search' ? '&_aFilters%5BGeneric_Name%5D=' + encodeURIComponent('contains,' + state.query) : '';
    return `${GB}Mod/Index?_nPage=${page}&_nPerpage=${PER_PAGE}&_aFilters%5BGeneric_Category%5D=${CATS[state.src] || CATS.base}${name}&_sSort=${state.sort}`;
  }
  return searchUrl(state.query, page);
}
const ANDROID_QUERIES = ['android', 'mobile', 'apk'];
function searchUrl(q, page) {
  return `${GB}Util/Search/Results?_sModelName=Mod&_sOrder=best_match&_idGameRow=8694&_sSearchString=${encodeURIComponent(q)}&_nPage=${page}&_nPerpage=${PER_PAGE}`;
}

/** Badge rapide d'après la catégorie GameBanana (le détail précis vient de l'analyse des fichiers). */
function quickCompat(rec) {
  const sub = (rec._aSubCategory?._sName || '') + ' ' + (rec._aRootCategory?._sName || '');
  const name = rec._sName || '';
  if (/android|mobile|\bapk\b/i.test(name) && !/psych/i.test(sub)) return ['ok', 'Mobile'];
  if (/psych/i.test(sub)) return ['bad', 'Psych'];
  if (/codename/i.test(sub)) return ['bad', 'Codename'];
  if (/executable/i.test(sub)) return ['bad', 'PC'];
  if (CATS[state.src] || state.src === 'search' || /base/i.test(sub)) return ['ok', L('Jeu officiel', "Official game")];
  if (/legacy/i.test(sub)) return ['warn', L('Ancien', "Legacy")];
  return ['warn', L('À vérifier', "To check")];
}

function resetCatalog() {
  state.gen = (state.gen || 0) + 1; // les réponses encore en route pour l'ancienne liste seront ignorées
  state.loading = false;
  state.page = 0; state.done = false; state.seen = new Set();
  $('#grid').innerHTML = '<div class="skel"></div>'.repeat(6);
  $('#more').textContent = '';
  $('#sorts').hidden = !(CATS[state.src] || state.src === 'search');
  loadMore();
}

/** Première page gardée sur le téléphone : le catalogue s'affiche tout de suite, puis se met à jour. */
const savedKey = () => CATS[state.src] ? `p1:${state.src}:${state.sort}` : '';
function readSaved() { try { return JSON.parse(N.getPref(savedKey())) || null; } catch { return null; } }
function slim(r) {
  const i = r._aPreviewMedia?._aImages?.[0];
  return { _idRow: r._idRow, _sModelName: r._sModelName, _sName: r._sName, _nLikeCount: r._nLikeCount, _nViewCount: r._nViewCount,
    _aSubCategory: { _sName: r._aSubCategory?._sName }, _aRootCategory: { _sName: r._aRootCategory?._sName },
    _aPreviewMedia: i ? { _aImages: [{ _sBaseUrl: i._sBaseUrl, _sFile: i._sFile, _sFile220: i._sFile220, _sFile530: i._sFile530 }] } : null };
}
function drawCards(recs, replace) {
  const g = $('#grid'), html = recs.map((r, i) => cardHtml(r, Math.min(i, 10))).join('');
  if (replace) g.innerHTML = html; else { g.querySelectorAll('.skel').forEach(x => x.remove()); g.insertAdjacentHTML('beforeend', html); }
}

async function loadMore() {
  if (state.loading || state.done) return;
  state.loading = true;
  const page = state.page + 1, gen = state.gen;
  const saved = page === 1 && savedKey() ? readSaved() : null;
  if (saved) drawCards(saved, true);
  if (page > 1) $('#more').innerHTML = '<div class="spinner"></div>';
  try {
    let raw, total;
    if (state.src === 'android') {
      // Pas de catégorie « Android » sur GameBanana : on croise 3 recherches et on garde les titres explicites.
      const ds = await Promise.all(ANDROID_QUERIES.map(q => getJson(searchUrl(q, page)).catch(() => ({}))));
      raw = ds.flatMap(d => d._aRecords || []);
      total = Math.max(...ds.map(d => d._aMetadata?._nRecordCount || 0));
      if (ds.every(d => (d._aRecords || []).length < PER_PAGE)) state.done = true;
    } else {
      const d = await getJson(catalogUrl(page));
      raw = d._aRecords || [];
      total = d._aMetadata?._nRecordCount || 0;
      if (raw.length < PER_PAGE) state.done = true;
    }
    if (gen !== state.gen) return;
    let recs = raw.filter(r => r._sModelName === 'Mod' && !state.seen.has(r._idRow));
    if (state.src === 'android') {
      recs = recs.filter(r => /android|mobile|apk/i.test(r._sName)).sort((a, b) => (b._nViewCount || 0) - (a._nViewCount || 0));
    }
    recs = recs.filter(r => !state.seen.has(r._idRow) && state.seen.add(r._idRow));
    state.page = page;
    if (page * PER_PAGE >= total || page >= 50) state.done = true;
    if (page === 1 && savedKey()) { const t = JSON.stringify(recs.map(slim)); if (t !== N.getPref(savedKey())) N.setPref(savedKey(), t); }
    // Liste gardée encore à jour : on ne redessine rien.
    if (!saved || saved.map(r => r._idRow).join() !== recs.map(r => r._idRow).join()) drawCards(recs, !!saved);
    $('#more').textContent = state.done ? (state.seen.size ? L('Fin de la liste', "End of the list") : L('Aucun résultat', "No results")) : '';
    // Peu de résultats après filtrage : on enchaîne la page suivante.
    if (!state.done && $('#more').getBoundingClientRect().top < innerHeight + 800) { state.loading = false; return loadMore(); }
  } catch (e) {
    if (gen !== state.gen) return;
    $('#grid').querySelectorAll('.skel').forEach(x => x.remove());
    $('#more').innerHTML = `${L("Impossible de charger le catalogue.", "Couldn't load the catalog.")}<br><small>${esc(e.message)}</small><br><button class="btn" id="retry">${L("Réessayer", "Retry")}</button>`;
    $('#retry').onclick = () => { cache.clear(); state.loading = false; loadMore(); };
  }
  state.loading = false;
}

function cardHtml(r, i = 0) {
  const [lvl, lab] = quickCompat(r);
  const inst = state.installedIds.has(r._idRow) ? `<span class="inst">${L('Installé', 'Installed')}</span>` : '';
  const likes = r._nLikeCount ? `♥ ${fmtNum(r._nLikeCount)} · ` : '';
  return `<div class="card" data-id="${r._idRow}" style="--i:${i}">
    <div class="img">${imgTag(thumb(r, 530))}<span class="tag ${lvl}">${esc(lab)}</span>${inst}</div>
    <div class="meta"><div class="name">${esc(r._sName)}</div>
    <div class="stats">${likes}👁 ${fmtNum(r._nViewCount)}</div></div></div>`;
}

$('#grid').addEventListener('click', e => {
  const c = e.target.closest('.card');
  if (c) openMod(+c.dataset.id);
});
new IntersectionObserver(([e]) => {
  if (e.isIntersecting && state.tab === 'catalog') loadMore();
}, { rootMargin: '0px 0px 800px 0px' }).observe($('#more'));

document.querySelectorAll('#sources button').forEach(b => (b.onclick = () => {
  state.src = b.dataset.src;
  document.querySelectorAll('#sources button').forEach(x => x.classList.toggle('on', x === b));
  resetCatalog();
}));
document.querySelectorAll('#sorts button').forEach(b => (b.onclick = () => {
  state.sort = b.dataset.sort;
  document.querySelectorAll('#sorts button').forEach(x => x.classList.toggle('on', x === b));
  resetCatalog();
}));
$('#searchForm').onsubmit = e => {
  e.preventDefault();
  const q = $('#search').value.trim();
  $('#search').blur();
  const sb = $('#srcSearch'), sa = $('#srcSearchAll');
  if (!q) { sb.hidden = sa.hidden = true; document.querySelector('[data-src=base]').click(); return; }
  state.query = q;
  sb.hidden = sa.hidden = false;
  sb.textContent = L(`« ${q} » pour le jeu officiel`, `“${q}” for the official game`);
  sb.click();
};

/* ---------- analyse de compatibilité d'un fichier ---------- */
/** Dossiers de mod du jeu officiel dans l'archive (ceux qui contiennent _polymod_meta.json). Même logique que ModInstaller.java. */
function analyzeList(paths) {
  let hasExe = false, hasApk = false, psych = false;
  const roots = [];
  for (let p of paths) {
    p = p.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!p || /(^|\/)__MACOSX\//.test(p)) continue;
    const l = p.toLowerCase();
    if (l.endsWith('.exe')) hasExe = true;
    if (l.endsWith('.apk')) hasApk = true;
    if (/(^|\/)(pack\.json|weeks\/[^/]+\.json|custom_events\/.*)$/.test(l)) psych = true;
    if (p === META || p.endsWith('/' + META)) roots.push(p.slice(0, -META.length - 1));
  }
  // Un mod rangé dans un autre mod n'est pas un mod à part.
  const top = roots.filter(a => !roots.some(b => b !== a && (b === '' || a.startsWith(b + '/'))));
  return { roots: top, hasExe, hasApk, psych };
}

/** Lit « api_version » dans la fiche du mod, au milieu du .zip, sans télécharger le .zip entier. */
async function readApiVersion(fileId) {
  let { total, bytes: d } = await getRange(fileId, '-65536');
  let dv = new DataView(d.buffer), e = d.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) return null;
  const size = dv.getUint32(e + 12, true), off = dv.getUint32(e + 16, true);
  let p = off - (total - d.length);
  if (p < 0) {
    if (size > 3e6) return null;
    d = (await getRange(fileId, off + '-' + (off + size - 1))).bytes; dv = new DataView(d.buffer); p = 0;
  }
  const dec = new TextDecoder();
  while (p + 46 <= d.length && dv.getUint32(p, true) === 0x02014b50) {
    const method = dv.getUint16(p + 10, true), cs = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true),
      skip = dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
    const name = dec.decode(d.subarray(p + 46, p + 46 + nl));
    if (name.endsWith(META) && !name.startsWith('__MACOSX')) {
      const b = (await getRange(fileId, lo + '-' + (lo + 30 + nl + cs + 1024))).bytes, v = new DataView(b.buffer);
      const at = 30 + v.getUint16(26, true) + v.getUint16(28, true);
      let raw = b.subarray(at, at + cs);
      if (method === 8) raw = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      return (/"api_version"\s*:\s*"\s*v?(\d+\.\d+[^"]*)/.exec(dec.decode(raw)) || [])[1] || null;
    }
    p += 46 + nl + skip;
  }
  return null;
}
/** Même règle que le jeu : la 0.8 n'accepte que les mods 0.8, et aucun jeu n'accepte un mod plus récent que lui. */
function versionOk(api) {
  const num = v => { const [a, b] = v.split('.').map(Number); return a * 1000 + b; };
  const g = num(gameMinor()), m = num(api);
  return g === 8 ? m === 8 : m <= g;
}

function verdict(file, list, api) {
  const name = file._sFile.toLowerCase();
  const ext = name.split('.').pop();
  if (IOS) {
    if (ext === 'apk') return { lvl: 'bad', label: L('❌ Appli Android', "❌ Android app"), how: L("C'est un .apk : ça ne marche que sur Android.", "It's an .apk: it only works on Android."), score: 0 };
    if (ext === 'rar') return { lvl: 'bad', label: L('❌ Archive RAR', "❌ RAR archive"), how: L("Les .rar ne sont pas encore gérés sur iPhone : cherche un autre fichier .zip du mod.", ".rar files aren't supported on iPhone yet: look for a .zip file of the mod."), score: 0 };
    if (ext === '7z' && file._nFilesize > 150e6) return { lvl: 'bad', label: L('❌ .7z trop gros', "❌ .7z too big"), how: L("Sur iPhone, les .7z de plus de 150 Mo ne peuvent pas être ouverts.", "On iPhone, .7z files over 150 MB can't be opened."), score: 0 };
  }
  if (ext === 'apk') return { lvl: 'ok', label: L('✅ APK Android', "✅ Android APK"), how: L("S'installe comme une appli normale, à part du jeu officiel.", "Installs like a normal app, separate from the official game."), score: 60 };
  if (ext === 'exe') return { lvl: 'bad', label: L('❌ Jeu PC (.exe)', "❌ PC game (.exe)"), how: L('Ne marche pas sur téléphone.', "Doesn't work on phones."), score: 0 };
  if (!['zip', '7z', 'rar'].includes(ext)) return { lvl: 'bad', label: L('❌ Format .', '❌ Format: .') + ext, how: L("L'appli ne sait pas ouvrir ce type de fichier.", "The app can't open this type of file."), score: 0 };
  if (list == null) return { lvl: 'warn', label: L('⚠ Contenu inconnu', "⚠ Unknown contents"), how: L("GameBanana n'a pas encore analysé ce fichier.", "GameBanana hasn't analyzed this file yet."), score: 30 };
  const a = analyzeList(list);
  if (a.roots.length) {
    if (api && !versionOk(api)) return { lvl: IOS ? 'warn' : 'bad', label: `${IOS ? '⚠' : '❌'} ${L('Fait pour FNF', 'Made for FNF')} ${api}`, how: L(`Le jeu mobile est en ${gameMinor()} : il refuserait ce mod.`, `The mobile game is version ${gameMinor()}: it would reject this mod.`), score: 10 };
    const t = name + ' ' + (file._sDescription || '').toLowerCase();
    // L'auteur précise parfois une version plus récente que celle écrite dans le mod (« only works on 0.9 »).
    const newer = (t.match(/\b0\.\d{1,2}\b/g) || []).find(v => v.split('.')[1] * 1 > gameMinor().split('.')[1] * 1 && /only|preview|seulement/.test(t));
    if (newer && gameMinor().startsWith('0.')) return { lvl: 'warn', label: L(`⚠ Prévu pour FNF ${newer}`, `⚠ Meant for FNF ${newer}`), how: L(`D'après l'auteur, il faut la ${newer} ; le jeu mobile est en ${gameMinor()}.`, `The author says it needs ${newer}; the mobile game is ${gameMinor()}.`), score: 35 };
    const mobile = /mobile|android|\bios\b|phone/.test(t) && !/no mobile|not mobile/.test(t), pc = /(^|[^a-z])(pc|desktop|windows)([^a-z]|$)/.test(t);
    const score = 80 + (mobile ? 15 : 0) - (pc && !mobile ? 15 : 0) - (a.hasExe ? 20 : 0);
    return { lvl: 'ok', label: mobile ? L('✅ Version mobile', "✅ Mobile version") : '✅ Compatible', how: (api ? L(`Fait pour FNF ${api}.`, `Made for FNF ${api}.`) : L('Mod du jeu officiel.', "Mod for the official game.")) + (a.roots.length > 1 ? L(` Contient ${a.roots.length} mods.`, ` Contains ${a.roots.length} mods.`) : '') + (pc && !mobile ? L(' Version PC : peut être lourde pour un téléphone.', " PC version: may be heavy for a phone.") : a.hasExe ? L(' Contient aussi le jeu PC : préfère un fichier plus léger.', " Also contains the PC game: prefer a lighter file.") : ''), score };
  }
  if (a.hasApk && IOS) return { lvl: 'bad', label: L('❌ Port Android', "❌ Android port"), how: L("L'archive contient un .apk : réservé à Android.", "The archive contains an .apk: Android only."), score: 0 };
  if (a.hasApk) return { lvl: 'ok', label: L('✅ Port Android (APK)', "✅ Android port (APK)"), how: L("L'archive contient un APK : il sera installé comme une appli.", "The archive contains an APK: it will be installed as an app."), score: 60 };
  if (a.hasExe) return { lvl: 'bad', label: L('❌ Jeu PC seulement', "❌ PC game only"), how: L('Cette archive est un jeu Windows complet (.exe), sans dossier de mod utilisable sur mobile.', "This archive is a full Windows game (.exe), with no mod folder usable on mobile."), score: 0 };
  if (a.psych) return { lvl: 'bad', label: L('❌ Mod Psych Engine', "❌ Psych Engine mod"), how: L('Fait pour Psych Engine, pas pour le jeu officiel.', "Made for Psych Engine, not for the official game."), score: 2 };
  return { lvl: 'bad', label: L('❌ Pas un mod du jeu officiel', "❌ Not an official game mod"), how: L(`Il manque la fiche du mod (${META}) dans l'archive.`, `The mod's metadata file (${META}) is missing from the archive.`), score: 1 };
}

/* ---------- fiche d'un mod ---------- */
let sheetMod = null;
function showSheet() {
  const sh = $('#sheet'), sc = $('#scrim');
  clearTimeout(sheetT);
  sh.hidden = sc.hidden = false;
  sh.style.removeProperty('--dy');
  sh.scrollTop = 0;
  requestAnimationFrame(() => requestAnimationFrame(() => { sh.classList.add('open'); sc.classList.add('open'); }));
}
let sheetT;
async function openMod(id) {
  showSheet();
  $('#sheetTitle').textContent = L('Chargement…', "Loading…");
  $('#sheetBody').innerHTML = '<div class="spinner"></div>';
  try { history.pushState({ sheet: id }, ''); } catch {}
  try {
    const m = await getJson(`${GB}Mod/${id}/ProfilePage`);
    sheetMod = m;
    renderSheet(m);
  } catch (e) {
    $('#sheetBody').innerHTML = `<div class="empty">${L("Impossible d'ouvrir ce mod.", "Couldn't open this mod.")}<br><small>${esc(e.message)}</small></div>`;
  }
}
function closeSheet() {
  const sh = $('#sheet'), sc = $('#scrim');
  sh.classList.remove('open', 'drag'); sc.classList.remove('open');
  sh.style.removeProperty('--dy');
  sheetMod = null;
  clearTimeout(sheetT);
  sheetT = setTimeout(() => { sh.hidden = sc.hidden = true; }, 480);
}
$('#sheetBack').onclick = closeSheet;
$('#scrim').onclick = closeSheet;
/* Glisser la fiche vers le bas pour la fermer */
{
  let y0 = null, dy = 0;
  const top = $('#sheetTop'), sh = $('#sheet');
  top.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; dy = 0; sh.classList.add('drag'); }, { passive: true });
  top.addEventListener('touchmove', e => {
    if (y0 == null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    sh.style.setProperty('--dy', dy + 'px');
  }, { passive: true });
  top.addEventListener('touchend', () => {
    sh.classList.remove('drag');
    if (dy > 110) closeSheet(); else sh.style.removeProperty('--dy');
    y0 = null;
  });
}
window.addEventListener('popstate', () => { if (!$('#sheet').hidden) closeSheet(); });

function renderSheet(m) {
  const images = (m._aPreviewMedia?._aImages || []).map(i => i._sBaseUrl + '/' + (i._sFile530 || i._sFile));
  const text = htmlToText(m._sText || m._sDescription);
  const files = (m._aFiles || []).slice().sort((a, b) => b._tsDateAdded - a._tsDateAdded);
  const g = game();
  $('#sheetTitle').textContent = m._sName;
  $('#sheetBody').innerHTML = `
    ${images.length ? `<div class="gallery">${images.map(u => imgTag(u)).join('')}</div>` : ''}
    <div class="title">${esc(m._sName)}</div>
    <div class="by">${L('par', 'by')} ${esc(m._aSubmitter?._sName || '?')} · ${esc(m._aCategory?._sName || '')}${m._sVersion ? ' · v' + esc(m._sVersion) : ''}</div>
    <div class="kpis"><div><b>${fmtNum(m._nLikeCount)}</b>likes</div><div><b>${fmtNum(m._nDownloadCount)}</b>${L('téléchargements', 'downloads')}</div><div><b>${fmtDate(m._tsDateUpdated || m._tsDateAdded)}</b>${L('mise à jour', 'updated')}</div></div>
    ${m._bIsObsolete ? `<div class="note warn">${L("L'auteur a marqué ce mod comme obsolète.", "The author marked this mod as obsolete.")}</div>` : ''}
    ${!IOS && !g.installed ? `<div class="note warn">${GAME} ${L("n'est pas encore installé : fais la mise en route dans le catalogue.", 'is not installed yet: follow the setup steps in the catalog.')}</div>` : ''}
    <h2>${L("Fichiers", "Files")}</h2>
    <div id="files">${files.length ? files.map(fileHtml).join('') : `<div class="empty">${L("Ce mod n'a pas de fichier téléchargeable.", "This mod has no downloadable file.")}</div>`}</div>
    ${text ? `<h2>Description</h2><div class="desc" id="desc">${esc(text)}</div><button class="linkbtn" id="descMore">${L("Lire la suite", "Read more")}</button>` : ''}
    <p class="hint">${L("Tout le crédit revient aux auteurs du mod.", "All credit goes to the mod's authors.")} <a href="${esc(m._sProfileUrl)}">${L("Voir sur GameBanana", "View on GameBanana")}</a></p>`;
  const dm = $('#descMore');
  if (dm) dm.onclick = () => { $('#desc').classList.toggle('open'); dm.textContent = $('#desc').classList.contains('open') ? L('Réduire', "Show less") : L('Lire la suite', "Read more"); };
  $('#files').onclick = ev => {
    const b = ev.target.closest('[data-install]');
    if (b) installFile(+b.dataset.install, b);
  };
  analyzeFiles(m, files);
}

function fileHtml(f) {
  return `<div class="file" id="f${f._idRow}">
    <div class="fname">${esc(f._sFile)}</div>
    ${f._sDescription ? `<div class="fdesc">${esc(f._sDescription)}</div>` : ''}
    <small>${fmtSize(f._nFilesize)} · ${fmtDate(f._tsDateAdded)} · ${fmtNum(f._nDownloadCount)} ${L('téléchargements', 'downloads')}</small>
    <div class="v"><span class="badge wait">${L("Analyse…", "Checking…")}</span></div>
    <button class="btn big" data-install="${f._idRow}" disabled>${L("Installer", "Install")}</button></div>`;
}

async function analyzeFiles(m, files) {
  const results = await Promise.all(files.map(async f => {
    let list = null;
    const ext = f._sFile.split('.').pop().toLowerCase();
    if (['zip', '7z', 'rar'].includes(ext) && f._bHasContents !== false) {
      try { list = (await get(`${GB}File/${f._idRow}/RawFileList`)).split('\n').map(s => s.trim()).filter(Boolean); }
      catch { list = null; }
      if (list && !list.length) list = null;
    }
    let api = null;
    if (ext === 'zip' && list && analyzeList(list).roots.length) { try { api = await readApiVersion(f._idRow); } catch {} }
    return { f, v: verdict(f, list, api) };
  }));
  if (!sheetMod || sheetMod._idRow !== m._idRow) return;
  // Fichier recommandé : le plus compatible, puis le plus récent.
  const best = results.filter(r => r.v.score >= 40).sort((a, b) => b.v.score - a.v.score || b.f._tsDateAdded - a.f._tsDateAdded)[0];
  for (const { f, v } of results) {
    const el = $('#f' + f._idRow);
    if (!el) continue;
    const isBest = !!best && best.f === f;
    el.classList.toggle('best', isBest);
    el.querySelector('.v').innerHTML = `${isBest ? `<span class="badge star">${L('★ Recommandé', '★ Recommended')}</span>` : ''}<span class="badge ${v.lvl}">${esc(v.label)}</span><small>${esc(v.how)}</small>`;
    const b = el.querySelector('button');
    b.disabled = v.lvl === 'bad';
    b.className = 'btn big ' + (isBest ? 'primary' : '');
    b.textContent = v.lvl === 'bad' ? L('Pas compatible', "Not compatible") : (f._sFile.toLowerCase().endsWith('.apk') ? L("Télécharger l'APK", "Download the APK") : L('Installer', "Install"));
  }
  if (!results.some(r => r.v.lvl !== 'bad') && results.length) {
    $('#files').insertAdjacentHTML('afterbegin', `<div class="note bad">${L(`Aucun fichier de ce mod ne marche sur ${IOS ? 'iPhone' : 'Android'}. Cherche un « V-Slice Port » du même mod dans le catalogue.`, `None of this mod's files work on ${IOS ? 'iPhone' : 'Android'}. Look for a “V-Slice Port” of the same mod in the catalog.`)}</div>`);
  }
}

function installFile(fileId, btn) {
  const m = sheetMod;
  const f = (m._aFiles || []).find(x => x._idRow === fileId);
  if (!f) return;
  const apk = f._sFile.toLowerCase().endsWith('.apk');
  if (!apk && !N.hasStorage()) {
    toast(IOS ? L("Choisis d'abord le dossier des mods du jeu", "First choose the game's mods folder") : L("Connecte d'abord le dossier du jeu", "First connect the game's folder"));
    connect();
    return;
  }
  const free = +N.freeSpace();
  if (free && free < f._nFilesize * 3) {
    if (!confirm(L(`Il reste ${fmtSize(free)} libres et ce mod pèse ${fmtSize(f._nFilesize)} compressé. Continuer quand même ?`, `You have ${fmtSize(free)} free and this mod is ${fmtSize(f._nFilesize)} compressed. Continue anyway?`))) return;
  }
  const id = N.installMod(m._idRow, f._idRow, f._sFile, m._sName, thumb(m, 220), 'funkin');
  if (!id) { toast(L('Déjà en cours de téléchargement', "Already downloading")); return; }
  btn.disabled = true;
  btn.textContent = L('Ajouté aux téléchargements', "Added to downloads");
  toast(L('Téléchargement lancé : ', 'Download started: ') + m._sName);
  pollJobs();
}

/* ---------- téléchargements ---------- */
let pollT = null, lastActive = 0;
function jobs() { try { return JSON.parse(N.jobs()); } catch { return []; } }
function pollJobs() {
  clearTimeout(pollT);
  const js = jobs();
  const active = js.filter(j => ['queued', 'download', 'extract'].includes(j.state)).length;
  const badge = $('#jobBadge');
  badge.hidden = !active;
  badge.textContent = active;
  N.keepScreenOn(active > 0);
  if (state.tab === 'jobs') renderJobs(js);
  if (active < lastActive) { refreshInstalledIds(); if (state.tab === 'installed') renderInstalled(); renderSetup(); }
  lastActive = active;
  if (active) pollT = setTimeout(pollJobs, 700);
}

const pct = j => j.total > 0 ? Math.min(100, j.done * 100 / j.total) : 0;
const JOB_LABEL = { queued: L('En attente', "Waiting"), download: L('Téléchargement', "Downloading"), extract: L('Installation', "Installing"), done: L('Terminé ✓', "Done ✓"), apk: L('APK prêt', "APK ready"), error: L('Erreur', "Error"), cancelled: L('Annulé', "Cancelled") };
const jobLabel = j => JOB_LABEL[j.state] + (j.state === 'download' && j.total > 0 ? ` · ${fmtSize(j.done)} / ${fmtSize(j.total)}` : '');
let jobsKey = '';
function renderJobs(js = jobs()) {
  const list = $('#jobList');
  // Seule la progression a changé : on met à jour la barre et le texte, sans reconstruire la liste.
  const key = js.map(j => j.id + j.state + j.message + (j.total > 0)).join('|');
  if (js.length && key === jobsKey && list.children.length === js.length) {
    js.forEach((j, k) => {
      const bar = list.children[k].querySelector('.bar i');
      if (!bar) return;
      bar.style.transform = `scaleX(${pct(j) / 100})`;
      list.children[k].querySelector('.grow small').textContent = jobLabel(j);
    });
    return;
  }
  jobsKey = key;
  if (!js.length) { list.innerHTML = `<div class="empty"><span class="big-ic">⬇️</span>${L('Aucun téléchargement.<br>Choisis un mod dans le catalogue !', 'No downloads.<br>Pick a mod from the catalog!')}</div>`; return; }
  list.innerHTML = js.map(j => {
    const running = ['download', 'extract'].includes(j.state);
    return `<div class="row glass" style="flex-wrap:wrap;animation:none">
      ${thumbBox(j.image)}
      <div class="grow"><b>${esc(j.title)}</b><small class="state-${j.state}">${jobLabel(j)}</small>
        ${j.message && j.state !== 'queued' ? `<small>${esc(j.message)}</small>` : ''}
        ${running || j.state === 'queued' ? `<div class="bar ${j.total > 0 ? '' : 'indet'}"><i style="transform:scaleX(${pct(j) / 100})"></i></div>` : ''}</div>
      ${running || j.state === 'queued' ? `<button class="btn icon-btn" data-cancel="${j.id}" aria-label="${L("Annuler", "Cancel")}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>` : ''}
      ${j.state === 'apk' ? `<button class="btn ok" data-apk="${j.id}">${L("Installer l'APK", "Install the APK")}</button>` : ''}
      ${j.state === 'done' && j.kind === 'mod' ? `<button class="btn" data-play="1">${L("▶ Jouer", "▶ Play")}</button>` : ''}
    </div>`;
  }).join('');
  list.querySelectorAll('[data-cancel]').forEach(b => (b.onclick = () => { N.cancel(+b.dataset.cancel); pollJobs(); }));
  list.querySelectorAll('[data-apk]').forEach(b => (b.onclick = () => {
    if (!N.canInstallApks()) { toast(L("Autorise « Installer des applis » puis réessaie", "Allow “Install apps”, then try again")); N.requestApkInstall(); return; }
    N.openApk(+b.dataset.apk);
  }));
  list.querySelectorAll('[data-play]').forEach(b => (b.onclick = play));
}
$('#clearJobs').onclick = () => { N.clearFinished(); renderJobs(); };

/* ---------- mes mods ---------- */
function launch() { const ok = N.launchEngine('funkin'); if (ok) N.setPref('launched', '1'); return ok; }
function play() {
  if (IOS) { toast(L(`Ouvre ${GAME} depuis ton écran d'accueil (ferme-le d'abord s'il tournait déjà)`, `Open ${GAME} from your home screen (close it first if it was already running)`)); return; }
  if (!launch()) toast(L("Le jeu n'est pas installé : va sur le Play Store", "The game isn't installed: get it on the Play Store"));
}
$('#play').onclick = play;

function renderInstalled() {
  $('#installedWhere').textContent = L(`Coche les mods que tu veux dans le jeu. Après un changement, ferme puis rouvre ${GAME}.`, `Turn on the mods you want in the game. After a change, close and reopen ${GAME}.`);
  const mods = installedMods();
  const list = $('#installedList');
  $('#modsBar').hidden = true;
  if (!N.hasStorage()) { list.innerHTML = `<div class="empty"><span class="big-ic">📁</span>${IOS ? L('Choisis le dossier des mods du jeu', "Choose the game's mods folder") : L('Connecte le dossier du jeu', "Connect the game's folder")} ${L('pour voir tes mods.', 'to see your mods.')}<br><br><button class="btn primary" id="permNow">${IOS ? L('Choisir le dossier', "Choose the folder") : L('Connecter', "Connect")}</button></div>`; $('#permNow').onclick = connect; return; }
  if (!mods.length) { list.innerHTML = `<div class="empty"><span class="big-ic">🎵</span>${L("Aucun mod installé pour l'instant.", 'No mods installed yet.')}</div>`; return; }
  list.innerHTML = mods.map((m, k) => {
    const i = m.info || {};
    return `<div class="row glass mod" data-folder="${esc(m.folder)}" style="--i:${k}">
      <div class="open" ${i.modId ? `data-open="${i.modId}"` : ''}>${thumbBox(i.image)}
        <div class="grow"><b>${esc(i.title || m.folder)}</b><small></small></div></div>
      <button class="btn icon-btn danger" data-del="${esc(m.folder)}" aria-label="${L("Supprimer", "Delete")}"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg></button>
      <input type="checkbox" class="switch" aria-label="${L('Activer', 'Turn on')} ${esc(i.title || m.folder)}"></div>`;
  }).join('');
  list.querySelectorAll('[data-open]').forEach(b => (b.onclick = () => openMod(+b.dataset.open)));
  list.querySelectorAll('.switch').forEach(c => (c.onchange = () => setEnabled([c.closest('.mod').dataset.folder], c.checked)));
  list.querySelectorAll('[data-del]').forEach(b => (b.onclick = () => {
    const f = b.dataset.del;
    if (!confirm(L(`Supprimer le mod « ${f} » de l'appareil ?\nPour le garder sans l'utiliser, décoche-le plutôt.`, `Delete the mod “${f}” from the device?\nTo keep it without using it, turn it off instead.`))) return;
    if (!N.deleteMod('funkin', f)) { toast(L('Suppression impossible', "Couldn't delete")); return; }
    b.closest('.row').style.opacity = .4;
    toast(L('Suppression…', "Deleting…"));
    if (IOS) onModsChanged();
  }));
  syncSwitches(mods);
}

/* Cases à cocher : le jeu ne charge que les mods cochés. */
const wanted = new Map(); // dossier -> état demandé, en attendant que le téléphone l'ait appliqué
const isOn = m => wanted.has(m.folder) ? wanted.get(m.folder) : !!m.on;
function installedMods() { try { return JSON.parse(N.installed('funkin')); } catch { return []; } }
function syncSwitches(mods) {
  const usable = mods.filter(m => m.toggle);
  for (const m of mods) {
    const row = [...document.querySelectorAll('#installedList .mod')].find(r => r.dataset.folder === m.folder);
    if (!row) continue;
    const on = isOn(m), c = row.querySelector('.switch');
    c.checked = on; c.disabled = !m.toggle;
    row.classList.toggle('off', !on);
    row.querySelector('small').textContent = !m.toggle ? L('Pas un mod du jeu officiel', "Not an official game mod") : on ? L('Activé', "On") : L('Désactivé', "Off");
  }
  const n = usable.filter(isOn).length, all = $('#toggleAll');
  $('#modsBar').hidden = !usable.length;
  $('#modsCount').textContent = L(`${n} activé${n > 1 ? 's' : ''} sur ${usable.length}`, `${n} of ${usable.length} on`);
  all.textContent = n ? L('Tout décocher', "Turn all off") : L('Tout cocher', "Turn all on");
  all.onclick = () => { const f = usable.filter(m => isOn(m) === !!n).map(m => m.folder); setEnabled(f, !n); };
}
function setEnabled(folders, on) {
  if (!folders.length) return;
  folders.forEach(f => wanted.set(f, on));
  N.setModsEnabled(JSON.stringify(folders), on);
  syncSwitches(installedMods());
  if (!N.getPref('restartHint')) { N.setPref('restartHint', '1'); toast(L('Ferme puis rouvre le jeu pour appliquer', "Close and reopen the game to apply")); }
}

/** Appelé par Android quand la liste des mods a été relue. */
window.onModsChanged = err => {
  refreshInstalledIds();
  const mods = installedMods();
  if (err) { wanted.clear(); toast(err); }
  for (const m of mods) if (wanted.get(m.folder) === !!m.on) wanted.delete(m.folder);
  if (state.tab !== 'installed') return;
  // Même liste : on met à jour les cases sans redessiner.
  const shown = [...document.querySelectorAll('#installedList .mod')].map(r => r.dataset.folder).join('/');
  if (mods.length && shown === mods.map(m => m.folder).join('/')) syncSwitches(mods); else renderInstalled();
};

/* ---------- réglages ---------- */
function renderSettings() {
  const g = game();
  $('#engineList').innerHTML = `<div class="row glass"><div class="grow"><b>${GAME}</b><small>${IOS ? L("Jeu officiel (App Store)", "Official game (App Store)") : g.installed ? L('✓ Installé · version ', '✓ Installed · version ') + esc(g.version) : L('Pas installé', "Not installed")}</small></div>
    <button class="btn ${g.installed || IOS ? '' : 'primary'}" id="gameBtn">${IOS ? 'App Store' : g.installed ? L('Lancer', "Launch") : 'Play Store'}</button></div>`;
  $('#gameBtn').onclick = () => { if (IOS || !g.installed) openStore(); else launch(); };
  $('#rowApk').hidden = IOS;
  $('#permStorageText').textContent = N.hasStorage() ? (g.mods || L('Dossier choisi', "Folder chosen")) : IOS ? L(`Sur mon iPhone › ${GAME} › mods`, `On My iPhone › ${GAME} › mods`) : L('Pour déposer les mods directement dans le jeu.', "To put mods directly into the game.");
  const s = N.hasStorage(), a = N.canInstallApks();
  $('#permStorage').textContent = IOS ? (s ? L('Changer', "Change") : L('Choisir', "Choose")) : (s ? '✓ OK' : L('Connecter', "Connect"));
  $('#permStorage').className = 'btn ' + (s ? '' : 'primary');
  $('#permStorage').onclick = connect;
  $('#permApk').textContent = a ? '✓ OK' : L('Autoriser', "Allow");
  $('#permApk').className = 'btn ' + (a ? '' : 'primary');
  $('#permApk').onclick = () => N.requestApkInstall();
  $('#appVersion').textContent = 'FNF ModBox ' + (N.appVersion ? N.appVersion() : '') + (IOS ? ' · iPhone' : ' · Android');
}

/* ---------- démarrage ---------- */
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="https://"]');
  if (a) { e.preventDefault(); N.openUrl(a.href); }
});
if (IOS) $('#srcAndroid').hidden = true;
refreshInstalledIds();
renderSetup();
resetCatalog();
pollJobs();
requestAnimationFrame(moveNavPill);
// Liens directs (servent aussi aux captures d'écran) : #mod=123, #tab=jobs
{
  const m = location.hash.match(/mod=(\d+)/), t = location.hash.match(/tab=(\w+)/);
  if (t) showTab(t[1]);
  if (m) openMod(+m[1]);
}
