'use strict';
/* FNF ModBox — interface commune Android / iPhone. Le natif est exposé en window.Native
   (Java sur Android, pont Swift sur iPhone : voir ios/Bridge.js). */

const GB = 'https://gamebanana.com/apiv11/';
const CAT_PSYCH = 28367;
const PER_PAGE = 20;

/* ---------- pont natif (ou faux pont pour tester dans un navigateur PC) ---------- */
const N = window.Native || makeDevBridge();
const IOS = (N.platform ? N.platform() : 'android') === 'ios';
document.documentElement.classList.add(IOS ? 'ios' : 'android');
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
  }).then(t => { cache.set(url, t); return t; });
}
const getJson = url => get(url).then(t => JSON.parse(t));

function makeDevBridge() {
  // Utilisé seulement hors Android (serveur de test local avec /proxy).
  const prefs = {};
  return {
    get(url, id) {
      fetch('/proxy?url=' + encodeURIComponent(url)).then(r => r.ok ? r.text().then(t => __cb(id, true, t))
        : __cb(id, false, 'HTTP ' + r.status)).catch(e => __cb(id, false, String(e)));
    },
    platform: () => (location.hash.includes('ios') ? 'ios' : 'android'),
    hasStorage: () => true, requestStorage() {}, canInstallApks: () => true, requestApkInstall() {},
    engines: () => JSON.stringify([
      { id: 'psych073', label: 'Psych Engine 0.7.3', note: 'Recommandé : la grande majorité des mods Psych de GameBanana sont faits pour la 0.7.x.', installed: true, mods: '/storage/emulated/0/.PsychMobile0.7.3/mods', ready: true },
      { id: 'psych104', label: 'Psych Engine 1.0.4', note: 'Version récente (bêta mobile).', installed: false, mods: '/storage/emulated/0/.PsychMobile1.0.4/mods', ready: false }]),
    getPref: k => prefs[k] || '', setPref(k, v) { prefs[k] = v; },
    installMod: () => 1, installEngine: () => 1,
    jobs: () => location.hash.includes('demo-jobs') ? JSON.stringify([
      { id: 3, kind: 'mod', title: 'Shucks V2 (Reconstruction)', image: 'https://images.gamebanana.com/img/ss/mods/220-90_6544f3de8f4d2.jpg', state: 'download', message: 'Téléchargement depuis GameBanana', total: 412e6, done: 268e6 },
      { id: 2, kind: 'mod', title: 'Snoopy Jank Build', image: '', state: 'done', message: 'Installé dans Psych Engine 0.7.3 : Snoopy mod', total: 1, done: 1 },
      { id: 1, kind: 'engine', title: 'Psych Engine 0.7.3 (Android)', image: '', state: 'done', message: 'Installé', total: 1, done: 1 }]) : '[]', cancel() {}, clearFinished() {}, openApk() {},
    keepScreenOn() {}, installed: () => '[]', deleteMod: () => true, launchEngine: () => true,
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
  tab: 'catalog', src: 'psych', sort: 'Generic_MostViewed', query: '',
  page: 0, loading: false, done: false, seen: new Set(),
  engine: N.getPref('engine') || 'psych073',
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

/* ---------- moteurs ---------- */
function engines() { try { return JSON.parse(N.engines()); } catch { return []; } }
function currentEngine() {
  const all = engines();
  return all.find(e => e.id === state.engine) || all[0];
}
function refreshInstalledIds() {
  state.installedIds = new Set();
  try {
    for (const m of JSON.parse(N.installed(state.engine))) if (m.info?.modId) state.installedIds.add(+m.info.modId);
  } catch {}
}

/* ---------- mise en route (en haut du catalogue) ---------- */
function renderSetup() {
  const e = currentEngine();
  const storage = N.hasStorage();
  const steps = IOS ? [
    { done: storage || N.getPref('iosEngine') === '1', t: 'Installer Psych Engine sur iPhone', s: "Le jeu dans lequel les mods se lancent (à installer avec SideStore, AltStore ou Sideloadly).", btn: 'Comment ?', act: openIosGuide },
    { done: storage || N.getPref('iosLaunched') === '1', t: 'Lancer Psych Engine une fois', s: 'Il crée son dossier « mods » au premier démarrage.', btn: "C'est fait", act: () => { N.setPref('iosLaunched', '1'); renderSetup(); } },
    { done: storage, t: 'Choisir le dossier des mods', s: 'Dans Fichiers : Sur mon iPhone › Psych Engine › mods.', btn: 'Choisir', act: () => N.requestStorage() },
  ] : [
    { done: e?.installed, t: 'Installer le moteur ' + (e?.label || ''), s: 'Le jeu dans lequel les mods se lancent.', btn: 'Installer', act: () => startEngineInstall(e.id) },
    { done: storage, t: "Autoriser l'accès aux fichiers", s: 'Pour ranger les mods au bon endroit.', btn: 'Autoriser', act: () => N.requestStorage() },
    { done: e?.installed && e?.ready && N.getPref('launched_' + e.id) === '1', t: 'Lancer le moteur une fois', s: 'Il prépare ses dossiers au premier démarrage.', btn: 'Lancer', act: () => { if (!launch(e.id)) toast("Installe d'abord le moteur"); } },
  ];
  const box = $('#setup');
  if (steps.every(s => s.done)) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="setup"><h3>Mise en route (une seule fois)</h3>${steps.map((s, i) => `
    <div class="step ${s.done ? 'done' : ''}"><span class="n">${s.done ? '✓' : i + 1}</span>
      <div class="grow"><b>${esc(s.t)}</b><small>${esc(s.s)}</small></div>
      ${s.done ? '' : `<button class="btn primary" data-step="${i}">${s.btn}</button>`}</div>`).join('')}</div>`;
  box.querySelectorAll('[data-step]').forEach(b => (b.onclick = steps[+b.dataset.step].act));
}

function startEngineInstall(id) {
  if (IOS) return openIosGuide();
  N.installEngine(id);
  toast('Téléchargement du moteur lancé (~400 Mo)');
  pollJobs();
  showTab('jobs');
}

/* ---------- catalogue ---------- */
function catalogUrl(page) {
  if (state.src === 'psych' || state.src === 'search') {
    const name = state.src === 'search' ? '&_aFilters%5BGeneric_Name%5D=' + encodeURIComponent('contains,' + state.query) : '';
    return `${GB}Mod/Index?_nPage=${page}&_nPerpage=${PER_PAGE}&_aFilters%5BGeneric_Category%5D=${CAT_PSYCH}${name}&_sSort=${state.sort}`;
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
  if (/android|mobile|\bapk\b/i.test(name)) return ['ok', 'Mobile'];
  if (state.src === 'psych' || state.src === 'search' || /psych/i.test(sub)) return ['ok', 'Psych'];
  if (/codename/i.test(sub)) return ['bad', 'Codename'];
  if (/executable/i.test(sub)) return ['bad', 'PC'];
  if (/base game/i.test(sub)) return ['warn', 'V-Slice'];
  if (/legacy/i.test(sub)) return ['warn', 'Ancien'];
  return ['warn', 'À vérifier'];
}

function resetCatalog() {
  state.page = 0; state.done = false; state.seen = new Set();
  $('#grid').innerHTML = '<div class="skel"></div>'.repeat(6);
  $('#more').textContent = '';
  $('#sorts').hidden = !(state.src === 'psych' || state.src === 'search');
  loadMore();
}

async function loadMore() {
  if (state.loading || state.done) return;
  state.loading = true;
  const page = state.page + 1;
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
    let recs = raw.filter(r => r._sModelName === 'Mod' && !state.seen.has(r._idRow));
    if (state.src === 'android') {
      recs = recs.filter(r => /android|mobile|apk/i.test(r._sName)).sort((a, b) => (b._nViewCount || 0) - (a._nViewCount || 0));
    }
    recs = recs.filter(r => !state.seen.has(r._idRow) && state.seen.add(r._idRow));
    state.page = page;
    if (page * PER_PAGE >= total || page >= 50) state.done = true;
    $('#grid').querySelectorAll('.skel').forEach(x => x.remove());
    $('#grid').insertAdjacentHTML('beforeend', recs.map((r, i) => cardHtml(r, Math.min(i, 10))).join(''));
    $('#more').textContent = state.done ? (state.seen.size ? 'Fin de la liste' : 'Aucun résultat') : '';
    // Peu de résultats après filtrage : on enchaîne la page suivante.
    if (!state.done && $('#more').getBoundingClientRect().top < innerHeight + 800) { state.loading = false; return loadMore(); }
  } catch (e) {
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
  if (!q) { sb.hidden = sa.hidden = true; document.querySelector('[data-src=psych]').click(); return; }
  state.query = q;
  sb.hidden = sa.hidden = false;
  sb.textContent = '« ' + q + ' » dans Psych';
  sb.click();
};

/* ---------- analyse de compatibilité d'un fichier ---------- */
const MARKERS = new Set(['data', 'songs', 'images', 'characters', 'weeks', 'stages', 'scripts', 'music', 'sounds',
  'shaders', 'videos', 'custom_events', 'custom_notetypes', 'fonts', 'portraits', 'dialogue']);

/** Même logique que ModInstaller.java, appliquée à la liste des fichiers de l'archive (sans la télécharger). */
function analyzeList(paths) {
  const kids = new Map(); // dossier -> Map(enfant -> estDossier)
  let hasExe = false, hasApk = false, hasDll = false;
  for (let p of paths) {
    p = p.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!p || p.startsWith('__MACOSX')) continue;
    const l = p.toLowerCase();
    if (l.endsWith('.exe')) hasExe = true;
    if (l.endsWith('.apk')) hasApk = true;
    if (l.endsWith('.dll')) hasDll = true;
    const seg = p.split('/').filter(Boolean);
    for (let i = 0; i < seg.length; i++) {
      const dir = seg.slice(0, i).join('/');
      if (!kids.has(dir)) kids.set(dir, new Map());
      const m = kids.get(dir);
      const isDir = i < seg.length - 1 || p.endsWith('/');
      if (!m.has(seg[i]) || isDir) m.set(seg[i], isDir);
    }
  }
  const score = dir => {
    let n = 0;
    for (const [k, isDir] of kids.get(dir) || []) {
      const l = k.toLowerCase();
      if (l === 'pack.json') n += 3;
      else if (isDir && (l === 'weeks' || l === 'songs')) n += 2;
      else if (isDir && MARKERS.has(l)) n++;
    }
    return n;
  };
  const roots = [];
  const walk = (dir, depth, ex, min) => {
    if (depth > 6) return;
    const under = ex && /(^|\/)assets(\/|$)/i.test(dir);
    if (!under && score(dir) >= min) { roots.push(dir); return; }
    for (const [k, isDir] of kids.get(dir) || []) if (isDir) walk(dir ? dir + '/' + k : k, depth + 1, ex, min);
  };
  walk('', 0, hasExe, 3);
  let small = false;
  if (!roots.length && !hasExe) { walk('', 0, false, 1); small = roots.length > 0; }
  return { roots, hasExe, hasApk, hasDll, small };
}

function verdict(file, list, cat) {
  const name = file._sFile.toLowerCase();
  const ext = name.split('.').pop();
  const catName = cat?._sName || '';
  if (IOS) {
    if (ext === 'apk') return { lvl: 'bad', label: '❌ Appli Android', how: "C'est un .apk : ça ne marche que sur Android.", score: 0 };
    if (ext === 'rar') return { lvl: 'bad', label: '❌ Archive RAR', how: "Les .rar ne sont pas encore gérés sur iPhone : cherche un autre fichier .zip du mod.", score: 0 };
    if (ext === '7z' && file._nFilesize > 150e6) return { lvl: 'bad', label: '❌ .7z trop gros', how: "Sur iPhone, les .7z de plus de 150 Mo ne peuvent pas être ouverts.", score: 0 };
  }
  if (ext === 'apk') return { lvl: 'ok', label: '✅ APK Android', how: "S'installe comme une appli normale.", score: 90 };
  if (ext === 'exe') return { lvl: 'bad', label: '❌ Jeu PC (.exe)', how: 'Ne marche pas sur téléphone.', score: 0 };
  if (!['zip', '7z', 'rar'].includes(ext)) return { lvl: 'bad', label: '❌ Format .' + ext, how: "L'appli ne sait pas ouvrir ce type de fichier.", score: 0 };
  if (list == null) return { lvl: 'warn', label: '⚠ Contenu inconnu', how: "GameBanana n'a pas encore analysé ce fichier.", score: 30 };
  const a = analyzeList(list);
  const rar = '';
  if (/codename/i.test(catName) && a.roots.length) return { lvl: 'bad', label: '❌ Mod Codename Engine', how: "Fait pour Codename Engine, qui n'a pas de version mobile.", score: 5 };
  if (a.roots.length && !a.small) {
    const extra = a.hasExe ? ' Le fichier contient aussi la version PC : seul le dossier du mod sera installé.' : '';
    const vs = /base game|v-slice/i.test(catName) ? ' Attention : catégorie FNF officiel (V-Slice), peut ne pas marcher dans Psych.' : '';
    return { lvl: vs ? 'warn' : 'ok', label: vs ? '⚠ Mod V-Slice' : '✅ Compatible mobile', how: `Sera installé dans le moteur (${a.roots.length > 1 ? a.roots.length + ' dossiers' : 'dossier « ' + (a.roots[0].split('/').pop() || 'mod') + ' »'}).${extra}${vs}${rar}`, score: vs ? 50 : 80 };
  }
  if (a.hasApk && IOS) return { lvl: 'bad', label: '❌ Port Android', how: "L'archive contient un .apk : réservé à Android.", score: 0 };
  if (a.hasApk) return { lvl: 'ok', label: '✅ Port Android (APK)', how: "L'archive contient un APK : il sera installé comme une appli." + rar, score: 85 };
  if (a.hasExe) return { lvl: 'bad', label: '❌ Jeu PC seulement', how: 'Cette archive est un jeu Windows complet (.exe), sans dossier de mod utilisable sur mobile.', score: 0 };
  if (a.small) return { lvl: 'warn', label: '⚠ Petit mod / skin', how: 'Pas un mod complet (skins, sons…). Devrait marcher dans Psych.' + rar, score: 40 };
  return { lvl: 'bad', label: '❌ Mod non reconnu', how: "Aucun dossier de mod Psych trouvé dans l'archive.", score: 1 };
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

function engineHint(text, name) {
  const t = (name + ' ' + text).toLowerCase();
  if (/psych(\s*engine)?\s*(v)?1\.0|psych 1\.\d/.test(t)) return { lvl: 'warn', msg: 'Ce mod semble fait pour Psych Engine 1.0 : choisis « Psych Engine 1.0.4 » dans Réglages s\'il ne marche pas.' };
  if (/psych(\s*engine)?\s*(v)?0\.6/.test(t)) return { lvl: 'warn', msg: 'Ce mod semble fait pour Psych 0.6 : il peut avoir quelques bugs dans la 0.7.3.' };
  return null;
}

function renderSheet(m) {
  const images = (m._aPreviewMedia?._aImages || []).map(i => i._sBaseUrl + '/' + (i._sFile530 || i._sFile));
  const text = htmlToText(m._sText || m._sDescription);
  const files = (m._aFiles || []).slice().sort((a, b) => b._tsDateAdded - a._tsDateAdded);
  const hint = engineHint(text, m._sName);
  const e = currentEngine();
  $('#sheetTitle').textContent = m._sName;
  $('#sheetBody').innerHTML = `
    ${images.length ? `<div class="gallery">${images.map(u => imgTag(u)).join('')}</div>` : ''}
    <div class="title">${esc(m._sName)}</div>
    <div class="by">par ${esc(m._aSubmitter?._sName || '?')} · ${esc(m._aCategory?._sName || '')}${m._sVersion ? ' · v' + esc(m._sVersion) : ''}</div>
    <div class="kpis"><div><b>${fmtNum(m._nLikeCount)}</b>likes</div><div><b>${fmtNum(m._nDownloadCount)}</b>téléchargements</div><div><b>${fmtDate(m._tsDateUpdated || m._tsDateAdded)}</b>mise à jour</div></div>
    ${m._bIsObsolete ? '<div class="note warn">L\'auteur a marqué ce mod comme obsolète.</div>' : ''}
    ${hint ? `<div class="note ${hint.lvl}">${esc(hint.msg)}</div>` : ''}
    ${e && !e.installed && !IOS ? `<div class="note warn">Le moteur ${esc(e.label)} n'est pas encore installé : fais la mise en route dans le catalogue.</div>` : ''}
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
    return { f, v: verdict(f, list, m._aCategory) };
  }));
  if (!sheetMod || sheetMod._idRow !== m._idRow) return;
  // Fichier recommandé : le plus compatible, puis le plus récent.
  const best = results.filter(r => r.v.score >= 40).sort((a, b) => b.v.score - a.v.score || b.f._tsDateAdded - a.f._tsDateAdded)[0];
  for (const { f, v } of results) {
    const el = $('#f' + f._idRow);
    if (!el) continue;
    const isBest = best && best.f === f;
    el.classList.toggle('best', isBest);
    el.querySelector('.v').innerHTML = `${isBest ? '<span class="badge star">★ Recommandé</span>' : ''}<span class="badge ${v.lvl}">${esc(v.label)}</span><small>${esc(v.how)}</small>`;
    const b = el.querySelector('button');
    b.disabled = v.lvl === 'bad';
    b.className = 'btn big ' + (isBest ? 'primary' : '');
    b.textContent = v.lvl === 'bad' ? 'Pas compatible' : (f._sFile.toLowerCase().endsWith('.apk') ? "Télécharger l'APK" : 'Installer');
  }
  if (!results.some(r => r.v.lvl !== 'bad') && results.length) {
    $('#files').insertAdjacentHTML('afterbegin', `<div class="note bad">Aucun fichier de ce mod ne marche sur ${IOS ? 'iPhone' : 'Android'}. Cherche une version « Psych Engine » du même mod.</div>`);
  }
}

function installFile(fileId, btn) {
  const m = sheetMod;
  const f = (m._aFiles || []).find(x => x._idRow === fileId);
  if (!f) return;
  const apk = f._sFile.toLowerCase().endsWith('.apk');
  if (!apk && !N.hasStorage()) {
    toast(IOS ? "Choisis d'abord le dossier des mods de Psych Engine" : "Autorise d'abord l'accès aux fichiers");
    N.requestStorage();
    return;
  }
  const free = +N.freeSpace();
  if (free && free < f._nFilesize * 3) {
    if (!confirm(`Il reste ${fmtSize(free)} libres et ce mod pèse ${fmtSize(f._nFilesize)} compressé. Continuer quand même ?`)) return;
  }
  const id = N.installMod(m._idRow, f._idRow, f._sFile, m._sName, thumb(m, 220), state.engine);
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
  const badge = $('#jobBadge');
  badge.hidden = !active;
  badge.textContent = active;
  N.keepScreenOn(active > 0);
  if (state.tab === 'jobs') renderJobs(js);
  if (active < lastActive) { refreshInstalledIds(); if (state.tab === 'installed') renderInstalled(); renderSetup(); }
  lastActive = active;
  if (active) pollT = setTimeout(pollJobs, 700);
}

function renderJobs(js = jobs()) {
  const list = $('#jobList');
  if (!js.length) { list.innerHTML = '<div class="empty"><span class="big-ic">⬇️</span>Aucun téléchargement.<br>Choisis un mod dans le catalogue !</div>'; return; }
  list.innerHTML = js.map(j => {
    const pct = j.total > 0 ? Math.min(100, j.done * 100 / j.total) : 0;
    const running = ['download', 'extract'].includes(j.state);
    const sizeTxt = j.state === 'download' && j.total > 0 ? ` · ${fmtSize(j.done)} / ${fmtSize(j.total)}` : '';
    const label = { queued: 'En attente', download: 'Téléchargement', extract: 'Installation', done: 'Terminé ✓', apk: 'APK prêt', error: 'Erreur', cancelled: 'Annulé' }[j.state];
    return `<div class="row glass" style="flex-wrap:wrap;animation:none">
      ${thumbBox(j.image)}
      <div class="grow"><b>${esc(j.title)}</b><small class="state-${j.state}">${label}${sizeTxt}</small>
        ${j.message && j.state !== 'queued' ? `<small>${esc(j.message)}</small>` : ''}
        ${running || j.state === 'queued' ? `<div class="bar ${j.total > 0 ? '' : 'indet'}"><i style="width:${pct}%"></i></div>` : ''}</div>
      ${running || j.state === 'queued' ? `<button class="btn icon-btn" data-cancel="${j.id}" aria-label="Annuler"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>` : ''}
      ${j.state === 'apk' ? `<button class="btn ok" data-apk="${j.id}">Installer l'APK</button>` : ''}
      ${j.state === 'done' && j.kind === 'mod' ? `<button class="btn" data-play="1">▶ Jouer</button>` : ''}
    </div>`;
  }).join('');
  list.querySelectorAll('[data-cancel]').forEach(b => (b.onclick = () => { N.cancel(+b.dataset.cancel); pollJobs(); }));
  list.querySelectorAll('[data-apk]').forEach(b => (b.onclick = () => {
    if (!N.canInstallApks()) { toast("Autorise « Installer des applis » puis réessaie"); N.requestApkInstall(); return; }
    N.openApk(+b.dataset.apk);
  }));
  list.querySelectorAll('[data-play]').forEach(b => (b.onclick = play));
}
$('#clearJobs').onclick = () => { N.clearFinished(); renderJobs(); };

/* ---------- mes mods ---------- */
function launch(id) { const ok = N.launchEngine(id); if (ok) N.setPref('launched_' + id, '1'); return ok; }
function play() {
  if (IOS) { toast('Ouvre Psych Engine depuis ton écran d\'accueil : le mod est dans le menu Mods'); return; }
  if (!launch(state.engine)) toast("Le moteur n'est pas installé (voir Réglages)");
}
$('#play').onclick = play;

function renderInstalled() {
  const e = currentEngine();
  $('#installedWhere').innerHTML = e ? `Moteur : <b>${esc(e.label)}</b><br><code>${esc(e.mods || '')}</code>` : '';
  let mods = [];
  try { mods = JSON.parse(N.installed(state.engine)); } catch {}
  const list = $('#installedList');
  if (!N.hasStorage()) { list.innerHTML = `<div class="empty"><span class="big-ic">📁</span>${IOS ? 'Choisis le dossier des mods de Psych Engine' : "Autorise l'accès aux fichiers"} pour voir tes mods.<br><br><button class="btn primary" id="permNow">${IOS ? 'Choisir le dossier' : 'Autoriser'}</button></div>`; $('#permNow').onclick = () => N.requestStorage(); return; }
  if (!mods.length) { list.innerHTML = '<div class="empty"><span class="big-ic">🎵</span>Aucun mod installé pour l\'instant.</div>'; return; }
  list.innerHTML = mods.map((m, k) => {
    const i = m.info || {};
    return `<div class="row glass" style="--i:${k}">
      ${thumbBox(i.image)}
      <div class="grow"><b>${esc(i.title || m.folder)}</b><small>${esc(m.folder)}${i.installed ? ' · ' + new Date(i.installed).toLocaleDateString('fr-FR') : ' · ajouté à la main'}</small></div>
      ${i.modId ? `<button class="btn ghost" data-open="${i.modId}">Fiche</button>` : ''}
      <button class="btn icon-btn danger" data-del="${esc(m.folder)}" aria-label="Supprimer"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg></button></div>`;
  }).join('');
  list.querySelectorAll('[data-open]').forEach(b => (b.onclick = () => openMod(+b.dataset.open)));
  list.querySelectorAll('[data-del]').forEach(b => (b.onclick = () => {
    const f = b.dataset.del;
    if (!confirm(`Supprimer le mod « ${f} » de l'appareil ?\nTu pourras le réinstaller depuis le catalogue.`)) return;
    if (N.deleteMod(state.engine, f)) toast('Mod supprimé'); else toast('Suppression impossible');
    refreshInstalledIds();
    renderInstalled();
  }));
}

/* ---------- réglages ---------- */
function renderSettings() {
  const list = $('#engineList');
  list.innerHTML = engines().map((e, k) => `
    <div class="row glass" style="flex-wrap:wrap;--i:${k}">
      ${IOS ? '' : `<input type="radio" name="engine" value="${e.id}" ${e.id === state.engine ? 'checked' : ''}>`}
      <div class="grow"><b>${esc(e.label)}</b><small>${esc(e.note)}</small>
        ${IOS ? '' : `<small>${e.installed ? '✓ Installé' : 'Pas installé'}</small>`}</div>
      ${IOS ? `<button class="btn primary" data-guide="1">Guide</button>` : e.id !== 'custom' ? (e.installed ? `<button class="btn" data-launch="${e.id}">Lancer</button>` : `<button class="btn primary" data-eng="${e.id}">Installer</button>`) : ''}
    </div>`).join('');
  list.querySelectorAll('input[name=engine]').forEach(r => (r.onchange = () => {
    state.engine = r.value;
    N.setPref('engine', r.value);
    refreshInstalledIds();
    toast('Les mods iront dans ' + currentEngine().label);
  }));
  list.querySelectorAll('[data-eng]').forEach(b => (b.onclick = () => startEngineInstall(b.dataset.eng)));
  list.querySelectorAll('[data-launch]').forEach(b => (b.onclick = () => launch(b.dataset.launch)));
  list.querySelectorAll('[data-guide]').forEach(b => (b.onclick = openIosGuide));
  $('#rowApk').hidden = $('#customSection').hidden = IOS;
  if (IOS) {
    const e = currentEngine();
    $('#permStorageTitle').textContent = 'Dossier des mods';
    $('#permStorageText').textContent = N.hasStorage() ? (e?.mods || 'Dossier choisi') : 'Sur mon iPhone › Psych Engine › mods';
  }
  const s = N.hasStorage(), a = N.canInstallApks();
  $('#permStorage').textContent = IOS ? (s ? 'Changer' : 'Choisir') : (s ? '✓ OK' : 'Autoriser');
  $('#permStorage').className = 'btn ' + (s ? '' : 'primary');
  $('#permStorage').onclick = () => N.requestStorage();
  $('#permApk').textContent = a ? '✓ OK' : 'Autoriser';
  $('#permApk').className = 'btn ' + (a ? '' : 'primary');
  $('#permApk').onclick = () => N.requestApkInstall();
  $('#customDir').value = N.getPref('customDir');
  $('#appVersion').textContent = 'FNF ModBox ' + (N.appVersion ? N.appVersion() : '') + (IOS ? ' · iPhone' : ' · Android');
}

/* ---------- iPhone : guide d'installation de Psych Engine ---------- */
async function openIosGuide() {
  showSheet();
  $('#sheetTitle').textContent = 'Psych Engine sur iPhone';
  let ipa = 'https://github.com/FunkinPortingMobile/Psych-Engine-0.7.3-Mobile/releases/latest';
  $('#sheetBody').innerHTML = `<div class="guide">
    <div class="title">Installer Psych Engine sur iPhone</div>
    <p class="hint">Apple n'autorise pas ce jeu sur l'App Store : il s'installe comme FNF ModBox, avec un outil de « sideload ».</p>
    <ol>
      <li>Installe <a href="https://sidestore.io">SideStore</a> ou <a href="https://altstore.io">AltStore</a> sur ton iPhone (ou <a href="https://sideloadly.io">Sideloadly</a> sur ton PC).</li>
      <li>Télécharge le fichier <b>.ipa</b> de Psych Engine 0.7.3 : <a id="ipaLink" href="${ipa}">page de téléchargement</a>.</li>
      <li>Ouvre-le avec SideStore / AltStore (ou glisse-le dans Sideloadly) pour l'installer.</li>
      <li>Lance Psych Engine une fois, puis reviens ici.</li>
      <li>Appuie sur <b>Choisir le dossier</b> et va dans : <b>Sur mon iPhone › FNF': Psych Engine 0.7.3 › mods</b>.</li>
    </ol>
    <button class="btn big primary" id="gDone">C'est installé</button>
    <button class="btn big" id="gPick" style="margin-top:10px">Choisir le dossier des mods</button>
  </div>`;
  $('#gDone').onclick = () => { N.setPref('iosEngine', '1'); closeSheet(); renderSetup(); };
  $('#gPick').onclick = () => { N.setPref('iosEngine', '1'); closeSheet(); N.requestStorage(); };
  try {
    const rel = await getJson('https://api.github.com/repos/FunkinPortingMobile/Psych-Engine-0.7.3-Mobile/releases/latest');
    const a = (rel.assets || []).find(x => x.name.toLowerCase().endsWith('.ipa'));
    const l = $('#ipaLink');
    if (a && l) { l.href = a.browser_download_url; l.textContent = a.name + ' (' + fmtSize(a.size) + ')'; }
  } catch {}
}
$('#saveCustom').onclick = () => {
  const v = $('#customDir').value.trim();
  N.setPref('customDir', v);
  toast(v ? 'Dossier perso enregistré : choisis-le dans la liste' : 'Dossier perso retiré');
  renderSettings();
};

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
