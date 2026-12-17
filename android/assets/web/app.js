'use strict';
/* FNF ModBox — interface. Le natif (Java) est exposé en window.Native. */

const GB = 'https://gamebanana.com/apiv11/';
const CAT_PSYCH = 28367;
const PER_PAGE = 20;

/* ---------- pont natif (ou faux pont pour tester dans un navigateur PC) ---------- */
const N = window.Native || makeDevBridge();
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
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.hidden = true), 3200);
}
function thumb(rec, size = 220) {
  const img = rec?._aPreviewMedia?._aImages?.[0];
  if (!img) return '';
  const f = img['_sFile' + size] || img._sFile530 || img._sFile;
  return img._sBaseUrl + '/' + f;
}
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
  window.scrollTo(0, 0);
  if (t === 'installed') renderInstalled();
  if (t === 'jobs') renderJobs();
  if (t === 'settings') renderSettings();
  if (t === 'catalog') renderSetup();
}
document.querySelectorAll('#nav button').forEach(b => (b.onclick = () => showTab(b.dataset.tab)));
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
  const steps = [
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
  $('#grid').innerHTML = '';
  $('#more').textContent = '';
  $('#sorts').hidden = !(state.src === 'psych' || state.src === 'search');
  loadMore();
}

async function loadMore() {
  if (state.loading || state.done) return;
  state.loading = true;
  const page = state.page + 1;
  $('#more').innerHTML = '<div class="spinner"></div>';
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
    $('#grid').insertAdjacentHTML('beforeend', recs.map(cardHtml).join(''));
    $('#more').textContent = state.done ? (state.seen.size ? 'Fin de la liste' : 'Aucun résultat') : '';
    // Peu de résultats après filtrage : on enchaîne la page suivante.
    if (!state.done && document.body.scrollHeight < innerHeight * 1.6) { state.loading = false; return loadMore(); }
  } catch (e) {
    $('#more').innerHTML = `Impossible de charger le catalogue.<br><small>${esc(e.message)}</small><br><button class="btn" id="retry">Réessayer</button>`;
    $('#retry').onclick = () => { cache.clear(); state.loading = false; loadMore(); };
  }
  state.loading = false;
}

function cardHtml(r) {
  const [lvl, lab] = quickCompat(r);
  const inst = state.installedIds.has(r._idRow) ? '<span class="inst">Installé</span>' : '';
  const likes = r._nLikeCount ? `♥ ${fmtNum(r._nLikeCount)} · ` : '';
  return `<div class="card" data-id="${r._idRow}">
    <div class="img" style="background-image:url('${esc(thumb(r))}')"><span class="tag ${lvl}">${esc(lab)}</span>${inst}</div>
    <div class="meta"><div class="name">${esc(r._sName)}</div>
    <div class="stats">${likes}👁 ${fmtNum(r._nViewCount)}</div></div></div>`;
}

$('#grid').addEventListener('click', e => {
  const c = e.target.closest('.card');
  if (c) openMod(+c.dataset.id);
});
window.addEventListener('scroll', () => {
  if (state.tab === 'catalog' && $('#sheet').hidden && innerHeight + scrollY > document.body.scrollHeight - 600) loadMore();
}, { passive: true });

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
  if (ext === 'apk') return { lvl: 'ok', label: '✅ APK Android', how: "S'installe comme une appli normale.", score: 90 };
  if (ext === 'exe') return { lvl: 'bad', label: '❌ Jeu PC (.exe)', how: 'Ne marche pas sur téléphone.', score: 0 };
  if (!['zip', '7z', 'rar'].includes(ext)) return { lvl: 'bad', label: '❌ Format .' + ext, how: "L'appli ne sait pas ouvrir ce type de fichier.", score: 0 };
  if (list == null) return { lvl: 'warn', label: '⚠ Contenu inconnu', how: "GameBanana n'a pas encore analysé ce fichier.", score: 30 };
  const a = analyzeList(list);
  const rar = '';
  if (/codename/i.test(catName) && a.roots.length) return { lvl: 'bad', label: '❌ Mod Codename Engine', how: "Fait pour Codename Engine, qui n'a pas de version Android.", score: 5 };
  if (a.roots.length && !a.small) {
    const extra = a.hasExe ? ' Le fichier contient aussi la version PC : seul le dossier du mod sera installé.' : '';
    const vs = /base game|v-slice/i.test(catName) ? ' Attention : catégorie FNF officiel (V-Slice), peut ne pas marcher dans Psych.' : '';
    return { lvl: vs ? 'warn' : 'ok', label: vs ? '⚠ Mod V-Slice' : '✅ Compatible mobile', how: `Sera installé dans le moteur (${a.roots.length > 1 ? a.roots.length + ' dossiers' : 'dossier « ' + (a.roots[0].split('/').pop() || 'mod') + ' »'}).${extra}${vs}${rar}`, score: vs ? 50 : 80 };
  }
  if (a.hasApk) return { lvl: 'ok', label: '✅ Port Android (APK)', how: "L'archive contient un APK : il sera installé comme une appli." + rar, score: 85 };
  if (a.hasExe) return { lvl: 'bad', label: '❌ Jeu PC seulement', how: 'Cette archive est un jeu Windows complet (.exe), sans dossier de mod utilisable sur Android.', score: 0 };
  if (a.small) return { lvl: 'warn', label: '⚠ Petit mod / skin', how: 'Pas un mod complet (skins, sons…). Devrait marcher dans Psych.' + rar, score: 40 };
  return { lvl: 'bad', label: '❌ Mod non reconnu', how: "Aucun dossier de mod Psych trouvé dans l'archive.", score: 1 };
}

/* ---------- fiche d'un mod ---------- */
let sheetMod = null;
async function openMod(id) {
  $('#sheet').hidden = false;
  $('#sheet').scrollTop = 0;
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
function closeSheet() { $('#sheet').hidden = true; sheetMod = null; }
$('#sheetBack').onclick = closeSheet;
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
    ${images.length ? `<div class="gallery">${images.map(u => `<img src="${esc(u)}" loading="lazy" alt="">`).join('')}</div>` : ''}
    <div class="title">${esc(m._sName)}</div>
    <div class="by">par ${esc(m._aSubmitter?._sName || '?')} · ${esc(m._aCategory?._sName || '')}${m._sVersion ? ' · v' + esc(m._sVersion) : ''}</div>
    <div class="kpis"><div><b>${fmtNum(m._nLikeCount)}</b>likes</div><div><b>${fmtNum(m._nDownloadCount)}</b>téléchargements</div><div><b>${fmtDate(m._tsDateUpdated || m._tsDateAdded)}</b>mise à jour</div></div>
    ${m._bIsObsolete ? '<div class="note warn">L\'auteur a marqué ce mod comme obsolète.</div>' : ''}
    ${hint ? `<div class="note ${hint.lvl}">${esc(hint.msg)}</div>` : ''}
    ${e && !e.installed ? `<div class="note warn">Le moteur ${esc(e.label)} n'est pas encore installé : fais la mise en route dans le catalogue.</div>` : ''}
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
    $('#files').insertAdjacentHTML('afterbegin', '<div class="note bad">Aucun fichier de ce mod ne marche sur Android. Cherche un « port Android » ou une version « Psych Engine » du même mod.</div>');
  }
}

function installFile(fileId, btn) {
  const m = sheetMod;
  const f = (m._aFiles || []).find(x => x._idRow === fileId);
  if (!f) return;
  const apk = f._sFile.toLowerCase().endsWith('.apk');
  if (!apk && !N.hasStorage()) {
    toast("Autorise d'abord l'accès aux fichiers");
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
  if (!js.length) { list.innerHTML = '<div class="empty">Aucun téléchargement.<br>Choisis un mod dans le catalogue !</div>'; return; }
  list.innerHTML = js.map(j => {
    const pct = j.total > 0 ? Math.min(100, j.done * 100 / j.total) : 0;
    const running = ['download', 'extract'].includes(j.state);
    const sizeTxt = j.state === 'download' && j.total > 0 ? ` · ${fmtSize(j.done)} / ${fmtSize(j.total)}` : '';
    const label = { queued: 'En attente', download: 'Téléchargement', extract: 'Installation', done: 'Terminé ✓', apk: 'APK prêt', error: 'Erreur', cancelled: 'Annulé' }[j.state];
    return `<div class="row" style="flex-wrap:wrap">
      <div class="thumb" style="background-image:url('${esc(j.image)}')"></div>
      <div class="grow"><b>${esc(j.title)}</b><small class="state-${j.state}">${label}${sizeTxt}</small>
        ${j.message && j.state !== 'queued' ? `<small>${esc(j.message)}</small>` : ''}
        ${running || j.state === 'queued' ? `<div class="bar ${j.total > 0 ? '' : 'indet'}"><i style="width:${pct}%"></i></div>` : ''}</div>
      ${running || j.state === 'queued' ? `<button class="btn ghost" data-cancel="${j.id}">✕</button>` : ''}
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
function play() { if (!launch(state.engine)) toast("Le moteur n'est pas installé (voir Réglages)"); }
$('#play').onclick = play;

function renderInstalled() {
  const e = currentEngine();
  $('#installedWhere').innerHTML = e ? `Moteur : <b>${esc(e.label)}</b><br><code>${esc(e.mods)}</code>` : '';
  let mods = [];
  try { mods = JSON.parse(N.installed(state.engine)); } catch {}
  const list = $('#installedList');
  if (!N.hasStorage()) { list.innerHTML = '<div class="empty">Autorise l\'accès aux fichiers pour voir tes mods.<br><br><button class="btn primary" id="permNow">Autoriser</button></div>'; $('#permNow').onclick = () => N.requestStorage(); return; }
  if (!mods.length) { list.innerHTML = '<div class="empty">Aucun mod installé pour l\'instant.</div>'; return; }
  list.innerHTML = mods.map(m => {
    const i = m.info || {};
    return `<div class="row">
      <div class="thumb" style="background-image:url('${esc(i.image || '')}')"></div>
      <div class="grow"><b>${esc(i.title || m.folder)}</b><small>${esc(m.folder)}${i.installed ? ' · ' + new Date(i.installed).toLocaleDateString('fr-FR') : ' · ajouté à la main'}</small></div>
      ${i.modId ? `<button class="btn ghost" data-open="${i.modId}">Fiche</button>` : ''}
      <button class="btn danger" data-del="${esc(m.folder)}">🗑</button></div>`;
  }).join('');
  list.querySelectorAll('[data-open]').forEach(b => (b.onclick = () => openMod(+b.dataset.open)));
  list.querySelectorAll('[data-del]').forEach(b => (b.onclick = () => {
    const f = b.dataset.del;
    if (!confirm(`Supprimer le mod « ${f} » du téléphone ?\nTu pourras le réinstaller depuis le catalogue.`)) return;
    if (N.deleteMod(state.engine, f)) toast('Mod supprimé'); else toast('Suppression impossible');
    refreshInstalledIds();
    renderInstalled();
  }));
}

/* ---------- réglages ---------- */
function renderSettings() {
  const list = $('#engineList');
  list.innerHTML = engines().map(e => `
    <div class="row" style="flex-wrap:wrap">
      <input type="radio" name="engine" value="${e.id}" ${e.id === state.engine ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--accent)">
      <div class="grow"><b>${esc(e.label)}</b><small>${esc(e.note)}</small>
        <small>${e.installed ? '✓ Installé' : 'Pas installé'}</small></div>
      ${e.id !== 'custom' ? (e.installed ? `<button class="btn" data-launch="${e.id}">Lancer</button>` : `<button class="btn primary" data-eng="${e.id}">Installer</button>`) : ''}
    </div>`).join('');
  list.querySelectorAll('input[name=engine]').forEach(r => (r.onchange = () => {
    state.engine = r.value;
    N.setPref('engine', r.value);
    refreshInstalledIds();
    toast('Les mods iront dans ' + currentEngine().label);
  }));
  list.querySelectorAll('[data-eng]').forEach(b => (b.onclick = () => startEngineInstall(b.dataset.eng)));
  list.querySelectorAll('[data-launch]').forEach(b => (b.onclick = () => launch(b.dataset.launch)));
  const s = N.hasStorage(), a = N.canInstallApks();
  $('#permStorage').textContent = s ? '✓ OK' : 'Autoriser';
  $('#permStorage').className = 'btn ' + (s ? '' : 'primary');
  $('#permStorage').onclick = () => N.requestStorage();
  $('#permApk').textContent = a ? '✓ OK' : 'Autoriser';
  $('#permApk').className = 'btn ' + (a ? '' : 'primary');
  $('#permApk').onclick = () => N.requestApkInstall();
  $('#customDir').value = N.getPref('customDir');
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
refreshInstalledIds();
renderSetup();
resetCatalog();
pollJobs();
// Liens directs (servent aussi aux captures d'écran) : #mod=123, #tab=jobs
{
  const m = location.hash.match(/mod=(\d+)/), t = location.hash.match(/tab=(\w+)/);
  if (t) showTab(t[1]);
  if (m) openMod(+m[1]);
}
