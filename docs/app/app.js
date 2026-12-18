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
const IOS = (N.platform ? N.platform() : 'android') === 'ios';
const WEB = !!N.web; // version web pour iPad / iPhone (web/bridge.js)
const DEV = IOS && (/iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) ? 'iPad' : 'iPhone';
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
  if (b >= 1e9) return (b / 1e9).toFixed(2) + ' Go';
  if (b >= 1e6) return Math.round(b / 1e6) + ' Mo';
  return Math.max(1, Math.round(b / 1e3)) + ' Ko';
}
function fmtDate(ts) { return ts ? new Date(ts * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; }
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
  const steps = WEB ? [
    { done: navigator.standalone !== false, t: "Mettre l'appli sur l'écran d'accueil", s: "Dans Safari : bouton Partager, puis « Sur l'écran d'accueil ». Ouvre-la ensuite depuis son icône.", btn: 'Comment ?', act: () => toast("Partager (carré avec une flèche) › Sur l'écran d'accueil") },
    { done: N.getPref('storeOpened') === '1', t: 'Installer ' + GAME, s: "Le jeu officiel, gratuit sur l'App Store.", btn: 'App Store', act: openStore },
    { done: N.getPref('launched') === '1', t: 'Lancer le jeu une fois', s: 'Il crée son dossier « mods » au premier démarrage.', btn: "C'est fait", act: did },
  ] : IOS ? [
    { done: storage || N.getPref('storeOpened') === '1', t: 'Installer ' + GAME, s: "Le jeu officiel, gratuit sur l'App Store.", btn: 'App Store', act: openStore },
    { done: launched, t: 'Lancer le jeu une fois', s: 'Il crée son dossier « mods » au premier démarrage.', btn: "C'est fait", act: did },
    { done: storage, t: 'Choisir le dossier des mods', s: `Dans Fichiers : Sur mon ${DEV} › ${GAME} › mods.`, btn: 'Choisir', act: () => N.requestStorage() },
  ] : [
    { done: g.installed, t: 'Installer ' + GAME, s: 'Le jeu officiel, gratuit sur le Play Store.', btn: 'Play Store', act: openStore },
    { done: g.installed && launched, t: 'Lancer le jeu une fois', s: 'Il prépare ses dossiers au premier démarrage.', btn: 'Lancer', act: () => { if (!launch()) toast("Installe d'abord le jeu"); } },
    { done: storage, t: 'Connecter le dossier du jeu', s: 'Dans la fenêtre qui s\'ouvre, appuie sur « Utiliser ce dossier ».', btn: 'Connecter', act: connect },
  ];
  const box = $('#setup');
  if (steps.every(s => s.done)) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="setup"><h3>Mise en route (une seule fois)</h3>${steps.map((s, i) => `
    <div class="step ${s.done ? 'done' : ''}"><span class="n">${s.done ? '✓' : i + 1}</span>
      <div class="grow"><b>${esc(s.t)}</b><small>${esc(s.s)}</small></div>
      ${s.done ? '' : `<button class="btn primary" data-step="${i}">${s.btn}</button>`}</div>`).join('')}</div>`;
  box.querySelectorAll('[data-step]').forEach(b => (b.onclick = steps[+b.dataset.step].act));
}

function connect() {
  if (!IOS && !game().installed) { toast("Installe d'abord " + GAME + ' (Play Store)'); return; }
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
  if (CATS[state.src] || state.src === 'search' || /base/i.test(sub)) return ['ok', 'Jeu officiel'];
  if (/legacy/i.test(sub)) return ['warn', 'Ancien'];
  return ['warn', 'À vérifier'];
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
    $('#more').textContent = state.done ? (state.seen.size ? 'Fin de la liste' : 'Aucun résultat') : '';
    // Peu de résultats après filtrage : on enchaîne la page suivante.
    if (!state.done && $('#more').getBoundingClientRect().top < innerHeight + 800) { state.loading = false; return loadMore(); }
  } catch (e) {
    if (gen !== state.gen) return;
    $('#grid').querySelectorAll('.skel').forEach(x => x.remove());
    $('#more').innerHTML = `Impossible de charger le catalogue.<br><small>${esc(e.message)}</small><br><button class="btn" id="retry">Réessayer</button>`;
    $('#retry').onclick = () => { cache.clear(); state.loading = false; loadMore(); };
  }
  state.loading = false;
}

function cardHtml(r, i = 0) {
  const [lvl, lab] = quickCompat(r);
  const inst = state.installedIds.has(r._idRow) ? '<span class="inst">Installé</span>' : '';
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
  sb.textContent = '« ' + q + ' » pour le jeu officiel';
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
    if (ext === 'apk') return { lvl: 'bad', label: '❌ Appli Android', how: "C'est un .apk : ça ne marche que sur Android.", score: 0 };
    if (ext === 'rar') return { lvl: 'bad', label: '❌ Archive RAR', how: "Les .rar ne sont pas encore gérés sur iPhone : cherche un autre fichier .zip du mod.", score: 0 };
    if (WEB && ext === '7z') return { lvl: 'bad', label: '❌ Archive 7z', how: "La version web n'ouvre que les .zip : cherche un autre fichier du mod.", score: 0 };
    if (ext === '7z' && file._nFilesize > 150e6) return { lvl: 'bad', label: '❌ .7z trop gros', how: "Sur iPhone, les .7z de plus de 150 Mo ne peuvent pas être ouverts.", score: 0 };
  }
  if (ext === 'apk') return { lvl: 'ok', label: '✅ APK Android', how: "S'installe comme une appli normale, à part du jeu officiel.", score: 60 };
  if (ext === 'exe') return { lvl: 'bad', label: '❌ Jeu PC (.exe)', how: 'Ne marche pas sur téléphone.', score: 0 };
  if (!['zip', '7z', 'rar'].includes(ext)) return { lvl: 'bad', label: '❌ Format .' + ext, how: "L'appli ne sait pas ouvrir ce type de fichier.", score: 0 };
  if (list == null) return { lvl: 'warn', label: '⚠ Contenu inconnu', how: "GameBanana n'a pas encore analysé ce fichier.", score: 30 };
  const a = analyzeList(list);
  if (a.roots.length) {
    if (api && !versionOk(api)) return { lvl: IOS ? 'warn' : 'bad', label: `${IOS ? '⚠' : '❌'} Fait pour FNF ${api}`, how: `Le jeu mobile est en ${gameMinor()} : il refuserait ce mod.`, score: 10 };
    const t = name + ' ' + (file._sDescription || '').toLowerCase();
    // L'auteur précise parfois une version plus récente que celle écrite dans le mod (« only works on 0.9 »).
    const newer = (t.match(/\b0\.\d{1,2}\b/g) || []).find(v => v.split('.')[1] * 1 > gameMinor().split('.')[1] * 1 && /only|preview|seulement/.test(t));
    if (newer && gameMinor().startsWith('0.')) return { lvl: 'warn', label: `⚠ Prévu pour FNF ${newer}`, how: `D'après l'auteur, il faut la ${newer} ; le jeu mobile est en ${gameMinor()}.`, score: 35 };
    const mobile = /mobile|android|\bios\b|phone/.test(t) && !/no mobile|not mobile/.test(t), pc = /(^|[^a-z])(pc|desktop|windows)([^a-z]|$)/.test(t);
    const score = 80 + (mobile ? 15 : 0) - (pc && !mobile ? 15 : 0) - (a.hasExe ? 20 : 0);
    return { lvl: 'ok', label: mobile ? '✅ Version mobile' : '✅ Compatible', how: (api ? `Fait pour FNF ${api}.` : 'Mod du jeu officiel.') + (a.roots.length > 1 ? ` Contient ${a.roots.length} mods.` : '') + (pc && !mobile ? ' Version PC : peut être lourde pour un téléphone.' : a.hasExe ? ' Contient aussi le jeu PC : préfère un fichier plus léger.' : ''), score };
  }
  if (a.hasApk && IOS) return { lvl: 'bad', label: '❌ Port Android', how: "L'archive contient un .apk : réservé à Android.", score: 0 };
  if (a.hasApk) return { lvl: 'ok', label: '✅ Port Android (APK)', how: "L'archive contient un APK : il sera installé comme une appli.", score: 60 };
  if (a.hasExe) return { lvl: 'bad', label: '❌ Jeu PC seulement', how: 'Cette archive est un jeu Windows complet (.exe), sans dossier de mod utilisable sur mobile.', score: 0 };
  if (a.psych) return { lvl: 'bad', label: '❌ Mod Psych Engine', how: 'Fait pour Psych Engine, pas pour le jeu officiel.', score: 2 };
  return { lvl: 'bad', label: '❌ Pas un mod du jeu officiel', how: `Il manque la fiche du mod (${META}) dans l'archive.`, score: 1 };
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
  $('#sheetTitle').textContent = 'Chargement…';
  $('#sheetBody').innerHTML = '<div class="spinner"></div>';
  try { history.pushState({ sheet: id }, ''); } catch {}
  try {
    const m = await getJson(`${GB}Mod/${id}/ProfilePage`);
    sheetMod = m;
    renderSheet(m);
  } catch (e) {
    $('#sheetBody').innerHTML = `<div class="empty">Impossible d'ouvrir ce mod.<br><small>${esc(e.message)}</small></div>`;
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
    <div class="by">par ${esc(m._aSubmitter?._sName || '?')} · ${esc(m._aCategory?._sName || '')}${m._sVersion ? ' · v' + esc(m._sVersion) : ''}</div>
    <div class="kpis"><div><b>${fmtNum(m._nLikeCount)}</b>likes</div><div><b>${fmtNum(m._nDownloadCount)}</b>téléchargements</div><div><b>${fmtDate(m._tsDateUpdated || m._tsDateAdded)}</b>mise à jour</div></div>
    ${m._bIsObsolete ? '<div class="note warn">L\'auteur a marqué ce mod comme obsolète.</div>' : ''}
    ${!IOS && !g.installed ? `<div class="note warn">${GAME} n'est pas encore installé : fais la mise en route dans le catalogue.</div>` : ''}
    <h2>Fichiers</h2>
    <div id="files">${files.length ? files.map(fileHtml).join('') : '<div class="empty">Ce mod n\'a pas de fichier téléchargeable.</div>'}</div>
    ${text ? `<h2>Description</h2><div class="desc" id="desc">${esc(text)}</div><button class="linkbtn" id="descMore">Lire la suite</button>` : ''}
    <p class="hint">Tout le crédit revient aux auteurs du mod. <a href="${esc(m._sProfileUrl)}">Voir sur GameBanana</a></p>`;
  const dm = $('#descMore');
  if (dm) dm.onclick = () => { $('#desc').classList.toggle('open'); dm.textContent = $('#desc').classList.contains('open') ? 'Réduire' : 'Lire la suite'; };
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
    <small>${fmtSize(f._nFilesize)} · ${fmtDate(f._tsDateAdded)} · ${fmtNum(f._nDownloadCount)} téléchargements</small>
    <div class="v"><span class="badge wait">Analyse…</span></div>
    <button class="btn big" data-install="${f._idRow}" disabled>Installer</button></div>`;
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
    el.querySelector('.v').innerHTML = `${isBest ? '<span class="badge star">★ Recommandé</span>' : ''}<span class="badge ${v.lvl}">${esc(v.label)}</span><small>${esc(v.how)}</small>`;
    const b = el.querySelector('button');
    b.disabled = v.lvl === 'bad';
    b.className = 'btn big ' + (isBest ? 'primary' : '');
    b.textContent = v.lvl === 'bad' ? 'Pas compatible' : (f._sFile.toLowerCase().endsWith('.apk') ? "Télécharger l'APK" : 'Installer');
  }
  if (!results.some(r => r.v.lvl !== 'bad') && results.length) {
    $('#files').insertAdjacentHTML('afterbegin', `<div class="note bad">Aucun fichier de ce mod ne marche sur ${IOS ? DEV : 'Android'}. Cherche un « V-Slice Port » du même mod dans le catalogue.</div>`);
  }
}

function installFile(fileId, btn) {
  const m = sheetMod;
  const f = (m._aFiles || []).find(x => x._idRow === fileId);
  if (!f) return;
  const apk = f._sFile.toLowerCase().endsWith('.apk');
  if (!apk && !N.hasStorage()) {
    toast(IOS ? "Choisis d'abord le dossier des mods du jeu" : "Connecte d'abord le dossier du jeu");
    connect();
    return;
  }
  const free = +N.freeSpace();
  if (free && free < f._nFilesize * 3) {
    if (!confirm(`Il reste ${fmtSize(free)} libres et ce mod pèse ${fmtSize(f._nFilesize)} compressé. Continuer quand même ?`)) return;
  }
  const id = N.installMod(m._idRow, f._idRow, f._sFile, m._sName, thumb(m, 220), 'funkin');
  if (!id) { toast('Déjà en cours de téléchargement'); return; }
  btn.disabled = true;
  btn.textContent = 'Ajouté aux téléchargements';
  toast('Téléchargement lancé : ' + m._sName);
  pollJobs();
}

/* ---------- téléchargements ---------- */
let pollT = null, lastActive = 0;
function jobs() { try { return JSON.parse(N.jobs()); } catch { return []; } }
function pollJobs() {
  clearTimeout(pollT);
  const js = jobs();
  const active = js.filter(j => ['queued', 'download', 'extract'].includes(j.state)).length;
  const badge = $('#jobBadge'), toSave = js.filter(j => j.state === 'save').length;
  badge.hidden = !(active + toSave);
  badge.textContent = active + toSave;
  N.keepScreenOn(active > 0);
  if (state.tab === 'jobs') renderJobs(js);
  if (active < lastActive) { if (toSave && state.tab !== 'jobs') toast('Mod prêt : enregistre-le dans l\'onglet « Téléch. »'); refreshInstalledIds(); if (state.tab === 'installed') renderInstalled(); renderSetup(); }
  lastActive = active;
  if (active) pollT = setTimeout(pollJobs, 700);
}

const pct = j => j.total > 0 ? Math.min(100, j.done * 100 / j.total) : 0;
const JOB_LABEL = { save: 'Prêt à enregistrer', queued: 'En attente', download: 'Téléchargement', extract: 'Installation', done: 'Terminé ✓', apk: 'APK prêt', error: 'Erreur', cancelled: 'Annulé' };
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
  if (!js.length) { list.innerHTML = '<div class="empty"><span class="big-ic">⬇️</span>Aucun téléchargement.<br>Choisis un mod dans le catalogue !</div>'; return; }
  list.innerHTML = js.map(j => {
    const running = ['download', 'extract'].includes(j.state);
    return `<div class="row glass" style="flex-wrap:wrap;animation:none">
      ${thumbBox(j.image)}
      <div class="grow"><b>${esc(j.title)}</b><small class="state-${j.state}">${jobLabel(j)}</small>
        ${j.message && j.state !== 'queued' ? `<small>${esc(j.message)}</small>` : ''}
        ${running || j.state === 'queued' ? `<div class="bar ${j.total > 0 ? '' : 'indet'}"><i style="transform:scaleX(${pct(j) / 100})"></i></div>` : ''}</div>
      ${running || j.state === 'queued' ? `<button class="btn icon-btn" data-cancel="${j.id}" aria-label="Annuler"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>` : ''}
      ${j.state === 'save' ? `<button class="btn primary big" data-save="${j.id}">Enregistrer</button>` : ''}
      ${j.state === 'apk' ? `<button class="btn ok" data-apk="${j.id}">Installer l'APK</button>` : ''}
      ${j.state === 'done' && j.kind === 'mod' ? `<button class="btn" data-play="1">▶ Jouer</button>` : ''}
    </div>`;
  }).join('');
  list.querySelectorAll('[data-cancel]').forEach(b => (b.onclick = () => { N.cancel(+b.dataset.cancel); pollJobs(); }));
  list.querySelectorAll('[data-save]').forEach(b => (b.onclick = () => N.save(+b.dataset.save)));
  list.querySelectorAll('[data-apk]').forEach(b => (b.onclick = () => {
    if (!N.canInstallApks()) { toast("Autorise « Installer des applis » puis réessaie"); N.requestApkInstall(); return; }
    N.openApk(+b.dataset.apk);
  }));
  list.querySelectorAll('[data-play]').forEach(b => (b.onclick = play));
}
$('#clearJobs').onclick = () => { N.clearFinished(); renderJobs(); };

/* ---------- mes mods ---------- */
function launch() { const ok = N.launchEngine('funkin'); if (ok) N.setPref('launched', '1'); return ok; }
function play() {
  if (IOS) { toast(`Ouvre ${GAME} depuis ton écran d'accueil (ferme-le d'abord s'il tournait déjà)`); return; }
  if (!launch()) toast("Le jeu n'est pas installé : va sur le Play Store");
}
$('#play').onclick = play;

function renderInstalled() {
  $('#installedWhere').textContent = `Coche les mods que tu veux dans le jeu. Après un changement, ferme puis rouvre ${GAME}.`;
  const mods = installedMods();
  if (WEB) $('#installedWhere').textContent = `Les mods que tu as enregistrés depuis cette appli. Pour en retirer un du jeu, supprime son fichier dans Fichiers › Sur mon ${DEV} › ${GAME} › mods.`;
  const list = $('#installedList');
  $('#modsBar').hidden = true;
  if (!N.hasStorage()) { list.innerHTML = `<div class="empty"><span class="big-ic">📁</span>${IOS ? 'Choisis le dossier des mods du jeu' : 'Connecte le dossier du jeu'} pour voir tes mods.<br><br><button class="btn primary" id="permNow">${IOS ? 'Choisir le dossier' : 'Connecter'}</button></div>`; $('#permNow').onclick = connect; return; }
  if (!mods.length) { list.innerHTML = '<div class="empty"><span class="big-ic">🎵</span>Aucun mod installé pour l\'instant.</div>'; return; }
  list.innerHTML = mods.map((m, k) => {
    const i = m.info || {};
    return `<div class="row glass mod" data-folder="${esc(m.folder)}" style="--i:${k}">
      <div class="open" ${i.modId ? `data-open="${i.modId}"` : ''}>${thumbBox(i.image)}
        <div class="grow"><b>${esc(i.title || m.folder)}</b><small>${WEB ? esc((m.files || []).join(', ')) : ''}</small></div></div>
      <button class="btn icon-btn danger" data-del="${esc(m.folder)}" aria-label="Supprimer"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg></button>
      ${WEB ? '' : `<input type="checkbox" class="switch" aria-label="Activer ${esc(i.title || m.folder)}">`}</div>`;
  }).join('');
  list.querySelectorAll('[data-open]').forEach(b => (b.onclick = () => openMod(+b.dataset.open)));
  list.querySelectorAll('.switch').forEach(c => (c.onchange = () => setEnabled([c.closest('.mod').dataset.folder], c.checked)));
  list.querySelectorAll('[data-del]').forEach(b => (b.onclick = () => {
    const f = b.dataset.del;
    if (WEB) { N.deleteMod('funkin', f); refreshInstalledIds(); renderInstalled(); toast('Retiré de cette liste (pense à supprimer le fichier)'); return; }
    if (!confirm(`Supprimer le mod « ${f} » de l'appareil ?\nPour le garder sans l'utiliser, décoche-le plutôt.`)) return;
    if (!N.deleteMod('funkin', f)) { toast('Suppression impossible'); return; }
    b.closest('.row').style.opacity = .4;
    toast('Suppression…');
    if (IOS) onModsChanged();
  }));
  if (!WEB) syncSwitches(mods);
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
    row.querySelector('small').textContent = !m.toggle ? 'Pas un mod du jeu officiel' : on ? 'Activé' : 'Désactivé';
  }
  const n = usable.filter(isOn).length, all = $('#toggleAll');
  $('#modsBar').hidden = !usable.length;
  $('#modsCount').textContent = `${n} activé${n > 1 ? 's' : ''} sur ${usable.length}`;
  all.textContent = n ? 'Tout décocher' : 'Tout cocher';
  all.onclick = () => { const f = usable.filter(m => isOn(m) === !!n).map(m => m.folder); setEnabled(f, !n); };
}
function setEnabled(folders, on) {
  if (!folders.length) return;
  folders.forEach(f => wanted.set(f, on));
  N.setModsEnabled(JSON.stringify(folders), on);
  syncSwitches(installedMods());
  if (!N.getPref('restartHint')) { N.setPref('restartHint', '1'); toast('Ferme puis rouvre le jeu pour appliquer'); }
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
  $('#engineList').innerHTML = `<div class="row glass"><div class="grow"><b>${GAME}</b><small>${IOS ? "Jeu officiel (App Store)" : g.installed ? '✓ Installé · version ' + esc(g.version) : 'Pas installé'}</small></div>
    <button class="btn ${g.installed || IOS ? '' : 'primary'}" id="gameBtn">${IOS ? 'App Store' : g.installed ? 'Lancer' : 'Play Store'}</button></div>`;
  $('#gameBtn').onclick = () => { if (IOS || !g.installed) openStore(); else launch(); };
  $('#rowApk').hidden = IOS;
  if (WEB) $('#permStorageTitle').closest('.list').hidden = $('#permStorageTitle').closest('.list').previousElementSibling.hidden = true;
  $('#permStorageText').textContent = N.hasStorage() ? (g.mods || 'Dossier choisi') : IOS ? `Sur mon ${DEV} › ${GAME} › mods` : 'Pour déposer les mods directement dans le jeu.';
  const s = N.hasStorage(), a = N.canInstallApks();
  $('#permStorage').textContent = IOS ? (s ? 'Changer' : 'Choisir') : (s ? '✓ OK' : 'Connecter');
  $('#permStorage').className = 'btn ' + (s ? '' : 'primary');
  $('#permStorage').onclick = connect;
  $('#permApk').textContent = a ? '✓ OK' : 'Autoriser';
  $('#permApk').className = 'btn ' + (a ? '' : 'primary');
  $('#permApk').onclick = () => N.requestApkInstall();
  $('#appVersion').textContent = 'FNF ModBox ' + (N.appVersion ? N.appVersion() : '') + (IOS ? ' · ' + DEV : ' · Android');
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
