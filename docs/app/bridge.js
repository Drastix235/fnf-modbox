/* FNF ModBox version web (iPad / iPhone, sans installation d'IPA) : remplace l'objet window.Native.
   Une page web ne peut pas écrire dans le dossier d'un autre jeu. Elle télécharge donc le mod, refait un .zip rangé
   comme le jeu l'attend (il lit les .zip posés dans « mods »), et l'utilisateur l'enregistre avec la feuille de partage. */
(function () {
  const HOSTS = [36, 31, 20, 28, 38, 45, 52, 35, 37, 39, 40, 41, 42, 43, 44, 46, 47, 53, 54]; // filecacheN.gamebanana.com
  const CHUNK = 4 << 20, WORKERS = 4, RUN = ['queued', 'download', 'extract'];
  const names = new Map(); // fileId -> { name, size }
  const ls = {
    get(k) { try { return localStorage.getItem('mb:' + k) || ''; } catch { return ''; } },
    set(k, v) { try { localStorage.setItem('mb:' + k, v); } catch {} },
  };
  const read = (k, d) => { try { return JSON.parse(ls.get(k)) || d; } catch { return d; } };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let jobs = [], installed = read('installed', []), free = 0, seq = Date.now() % 1e9, busy = false, ranges = true, lock = null;
  const ready = new Map(); // job.id -> [File] prêts à partager

  /* ---------- stockage privé de la page (gros fichiers sur le disque, pas en mémoire) ---------- */
  const disk = (async () => {
    try {
      const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('mods', { create: true });
      const h = await d.getFileHandle('test', { create: true });
      const w = await h.createWritable(); await w.close(); await d.removeEntry('test');
      return d;
    } catch { return null; } // vieux Safari : on garde tout en mémoire
  })();
  const remove = async n => { try { await (await disk).removeEntry(n); } catch {} };
  const refreshFree = async () => { try { const e = await navigator.storage.estimate(); free = Math.max(0, e.quota - e.usage); } catch {} };

  function saveJobs() { ls.set('jobs', JSON.stringify(jobs.filter(j => j.state === 'save' && j.files))); }
  const tell = () => { try { pollJobs(); } catch {} };

  /* ---------- serveurs de fichiers ---------- */
  /** L'adresse /dl/ passe par une redirection que le navigateur refuse : on s'adresse directement à un serveur de fichiers. */
  const hostOf = new Map();
  async function fileUrl(fileId) {
    if (hostOf.has(fileId)) return hostOf.get(fileId);
    const f = names.get(String(fileId));
    if (!f) throw new Error('Fichier inconnu');
    const urls = HOSTS.map(n => `https://filecache${n}.gamebanana.com/mods/${encodeURIComponent(f.name)}`);
    const probe = async (u, range) => {
      const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
      try {
        const r = await fetch(u, { signal: c.signal, cache: 'no-store', headers: range ? { Range: 'bytes=0-0' } : {} });
        if (r.status !== (range ? 206 : 200)) throw new Error('HTTP ' + r.status);
        return u;
      } finally { clearTimeout(t); c.abort(); }
    };
    for (const range of ranges ? [true, false] : [false]) {
      for (let i = 0; i < urls.length; i += 5) {
        try {
          const u = await Promise.any(urls.slice(i, i + 5).map(u => probe(u, range)));
          ranges = range; hostOf.set(fileId, u);
          return u;
        } catch {}
      }
    }
    throw new Error('Serveur de GameBanana injoignable, réessaie');
  }
  async function bytes(url, from, to, signal) {
    const r = await fetch(url, { headers: { Range: `bytes=${from}-${to}` }, cache: 'no-store', signal });
    if (r.status !== 206) throw new Error('HTTP ' + r.status);
    const b = await r.arrayBuffer();
    if (b.byteLength !== to - from + 1) throw new Error('Morceau incomplet');
    return b;
  }

  /** Télécharge en morceaux (4 à la fois, chacun redemandé si le réseau coupe), ou en une fois si le navigateur refuse. */
  async function download(j, signal) {
    const url = await fileUrl(j.fileId), size = names.get(j.fileId).size, dir = await disk, tmp = `dl-${j.id}`;
    j.total = size; j.done = 0;
    const handle = dir && await dir.getFileHandle(tmp, { create: true });
    const out = handle && await handle.createWritable(), parts = [];
    try {
      if (ranges) {
        let next = 0;
        const stop = new AbortController(), off = () => stop.abort();
        signal.addEventListener('abort', off);
        const worker = async () => {
          while (next < size) {
            const at = next; next += CHUNK;
            for (let tries = 0; ; tries++) {
              if (stop.signal.aborted) throw new Error('Annulé');
              try {
                const b = await bytes(url, at, Math.min(at + CHUNK, size) - 1, stop.signal);
                if (out) await out.write({ type: 'write', position: at, data: b }); else parts[at / CHUNK] = new Blob([b]);
                j.done += b.byteLength;
                break;
              } catch (e) {
                if (stop.signal.aborted || tries >= 5) throw e;
                await sleep(1000 << tries);
              }
            }
          }
        };
        try { await Promise.all(Array.from({ length: WORKERS }, worker)); }
        catch (e) { stop.abort(); throw e; }
        finally { signal.removeEventListener('abort', off); }
      } else {
        const r = await fetch(url, { cache: 'no-store', signal });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const rd = r.body.getReader();
        for (let c; !(c = await rd.read()).done;) { if (out) await out.write(c.value); else parts.push(new Blob([c.value])); j.done += c.value.length; }
      }
      if (j.done !== size) throw new Error('Téléchargement incomplet, réessaie');
      if (out) await out.close();
    } catch (e) { if (out) { try { await out.abort(); } catch {} } throw e; }
    return handle ? handle.getFile() : new Blob(parts);
  }

  /* ---------- .zip ---------- */
  async function entries(zip) {
    const tail = new Uint8Array(await zip.slice(Math.max(0, zip.size - 65557)).arrayBuffer()), t = new DataView(tail.buffer);
    let e = tail.length - 22;
    while (e >= 0 && t.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error("Ce .zip est abîmé");
    const size = t.getUint32(e + 12, true), off = t.getUint32(e + 16, true);
    if (off === 0xffffffff || t.getUint16(e + 10, true) === 0xffff) throw new Error('Archive trop grosse (zip64)');
    const d = new Uint8Array(await zip.slice(off, off + size).arrayBuffer()), v = new DataView(d.buffer), list = [];
    const utf = new TextDecoder('utf-8', { fatal: true }), old = new TextDecoder('windows-1252');
    for (let p = 0; p + 46 <= d.length && v.getUint32(p, true) === 0x02014b50;) {
      const nl = v.getUint16(p + 28, true), raw = d.subarray(p + 46, p + 46 + nl);
      let name; try { name = utf.decode(raw); } catch { name = old.decode(raw); }
      list.push({ name: name.replace(/\\/g, '/').replace(/^\/+/, ''), flag: v.getUint16(p + 8, true), method: v.getUint16(p + 10, true), time: v.getUint32(p + 12, true),
        crc: v.getUint32(p + 16, true), cs: v.getUint32(p + 20, true), us: v.getUint32(p + 24, true), nl, at: v.getUint32(p + 42, true) });
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return list;
  }
  async function readEntry(zip, e) {
    const h = new DataView(await zip.slice(e.at, e.at + 30).arrayBuffer());
    if (h.getUint32(0, true) !== 0x04034b50) throw new Error('Ce .zip est abîmé');
    const s = e.at + 30 + h.getUint16(26, true) + h.getUint16(28, true);
    return zip.slice(s, s + e.cs);
  }
  /** Nouveau .zip dont la racine est le dossier du mod. Les données compressées sont reprises telles quelles. */
  async function repack(zip, list, root) {
    const enc = new TextEncoder(), parts = [], dir = [], prefix = root ? root + '/' : '';
    const keep = list.filter(e => e.name.startsWith(prefix) && !e.name.endsWith('/') && !/(^|\/)(__MACOSX\/|\.DS_Store$|\.\.?\/)/.test(e.name));
    let pos = 0, cd = 0;
    for (let i = 0; i < keep.length; i += 32) {
      const group = keep.slice(i, i + 32), datas = await Promise.all(group.map(e => readEntry(zip, e)));
      group.forEach((e, k) => {
        if (e.flag & 1) throw new Error('Archive protégée par mot de passe');
        if (e.method !== 0 && e.method !== 8) throw new Error('Compression non gérée dans ce .zip');
        const name = enc.encode(e.name.slice(prefix.length));
        // tailles écrites dans l'en-tête de chaque fichier : le lecteur de .zip du jeu en a besoin
        const l = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
        l.setUint32(0, 0x04034b50, true); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true);
        for (const [v, o] of [[l, 4], [c, 6]]) {
          v.setUint16(o, 20, true); v.setUint16(o + 2, 0x0800, true); v.setUint16(o + 4, e.method, true); v.setUint32(o + 6, e.time, true);
          v.setUint32(o + 10, e.crc, true); v.setUint32(o + 14, e.cs, true); v.setUint32(o + 18, e.us, true); v.setUint16(o + 22, name.length, true);
        }
        c.setUint32(42, pos, true);
        parts.push(l.buffer, name, datas[k]); dir.push(c.buffer, name);
        pos += 30 + name.length + e.cs; cd += 46 + name.length;
      });
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, keep.length, true); end.setUint16(10, keep.length, true);
    end.setUint32(12, cd, true); end.setUint32(16, pos, true);
    return new Blob([...parts, ...dir, end.buffer], { type: 'application/zip' });
  }
  /** Nom de fichier simple : le lecteur de .zip du jeu ne garde que les caractères ASCII. */
  const safe = s => s.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/[\/\\:*?"<>|]/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80);

  async function prepare(j, zip) {
    const list = await entries(zip), a = analyzeList(list.map(e => e.name));
    if (!a.roots.length) throw new Error("Ce fichier n'est pas un mod du jeu officiel");
    const dir = await disk, files = [], used = new Set();
    j.files = []; j.video = false;
    for (const root of a.roots) {
      const meta = list.find(e => e.name === (root ? root + '/' : '') + META);
      let data = await readEntry(zip, meta);
      if (meta.method === 8) data = await new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
      const api = (/"api_version"\s*:\s*"\s*v?(\d+\.\d+[^"]*)/.exec(await data.text()) || [])[1];
      if (api && !versionOk(api)) throw new Error(`Mod fait pour FNF ${api} : le jeu le refuserait`);
      if (list.some(e => e.name.startsWith(root ? root + '/' : '') && /\.(mp4|webm|mov|mkv)$/i.test(e.name))) j.video = true;
      const last = root.split('/').pop();
      let name = safe(!root || last.toLowerCase() === 'mods' ? j.title : last) || 'mod-' + j.modId;
      if (used.has(name.toLowerCase())) name += ' ' + (used.size + 1);
      used.add(name.toLowerCase());
      const blob = await repack(zip, list, root);
      let file = new File([blob], name + '.zip', { type: 'application/zip' });
      if (dir) {
        const key = `out-${j.id}-${files.length}`, h = await dir.getFileHandle(key, { create: true });
        await blob.stream().pipeTo(await h.createWritable());
        file = new File([await h.getFile()], name + '.zip', { type: 'application/zip' });
        j.files.push({ key, name: name + '.zip' });
      }
      files.push(file);
    }
    return files;
  }

  /* ---------- file d'attente ---------- */
  const aborts = new Map();
  async function awake(on) {
    try { if (on && !lock) lock = await navigator.wakeLock.request('screen'); else if (!on && lock) { await lock.release(); lock = null; } } catch { lock = null; }
  }
  async function next() {
    if (busy) return;
    const j = jobs.slice().reverse().find(x => x.state === 'queued');
    if (!j) return;
    busy = true;
    const c = new AbortController();
    aborts.set(j.id, c);
    try {
      j.state = 'download'; j.message = 'Téléchargement depuis GameBanana'; tell();
      const zip = await download(j, c.signal);
      if (c.signal.aborted) throw new Error('Annulé');
      j.state = 'extract'; j.message = 'Préparation pour le jeu…'; j.total = 0; tell();
      const files = await prepare(j, zip);
      if (c.signal.aborted) throw new Error('Annulé');
      ready.set(j.id, files);
      j.state = 'save'; j.message = HOWTO();
    } catch (e) {
      if (c.signal.aborted) { j.state = 'cancelled'; j.message = ''; }
      else { j.state = 'error'; j.message = e.name === 'QuotaExceededError' ? "Plus assez de place sur l'appareil" : e.message === 'Load failed' || e.message === 'Failed to fetch' ? 'Connexion coupée, réessaie' : e.message; }
      for (const f of j.files || []) await remove(f.key);
    }
    await remove('dl-' + j.id);
    aborts.delete(j.id); saveJobs(); refreshFree(); busy = false; tell();
    next();
  }
  const HOWTO = () => `Appuie sur « Enregistrer », puis « Enregistrer dans Fichiers » et choisis Sur mon ${DEV} › ${GAME} › mods.`;

  function done(j) {
    j.state = 'done';
    j.message = `Enregistré. Ferme puis rouvre le jeu pour y jouer.` + (j.video ? " Ce mod contient des vidéos : pour les voir, touche le .zip dans Fichiers (il se décompresse), puis supprime le .zip." : '');
    installed = installed.filter(m => m.info.modId !== j.modId);
    installed.unshift({ folder: 'web-' + j.modId, on: true, toggle: false, files: (ready.get(j.id) || []).map(f => f.name), info: { modId: j.modId, title: j.title, image: j.image } });
    ls.set('installed', JSON.stringify(installed)); saveJobs(); refreshInstalledIds(); tell();
  }

  window.Native = {
    web: true,
    platform: () => 'ios',
    setTheme(dark) { document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#07060f' : '#eef0f7'); },
    appVersion: () => '2.1 web',
    get(url, id) {
      fetch(url).then(async r => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const t = await r.text();
        if (/\/ProfilePage$/.test(url)) { try { for (const f of JSON.parse(t)._aFiles || []) names.set(String(f._idRow), { name: f._sFile, size: f._nFilesize }); } catch {} }
        __cb(id, true, t);
      }).catch(e => __cb(id, false, navigator.onLine === false ? 'Pas de connexion Internet' : e.message));
    },
    getRange(fileId, range, id) {
      (async () => {
        const url = await fileUrl(fileId), size = names.get(fileId).size;
        if (!ranges) throw new Error('Lecture partielle impossible');
        let [a, b] = range.split('-').map(Number);
        if (range[0] === '-') { a = Math.max(0, size - b); b = size - 1; }
        const d = new Uint8Array(await bytes(url, a, Math.min(b, size - 1)));
        let s = ''; for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode.apply(null, d.subarray(i, i + 8192));
        __cb(id, true, size + '|' + btoa(s));
      })().catch(e => __cb(id, false, e.message));
    },
    hasStorage: () => true, requestStorage() {}, canInstallApks: () => false, requestApkInstall() {},
    engines: () => JSON.stringify([{ id: 'funkin', label: "Friday Night Funkin'", version: '', installed: true, ready: true }]),
    getPref: k => ls.get('p:' + k), setPref: (k, v) => ls.set('p:' + k, String(v)),
    installMod(modId, fileId, fileName, title, image) {
      if (jobs.some(j => j.modId === modId && RUN.includes(j.state))) return 0;
      const id = ++seq;
      jobs.unshift({ id, kind: 'mod', modId, fileId: String(fileId), title, image, state: 'queued', message: '', total: 0, done: 0 });
      navigator.storage?.persist?.().catch(() => {});
      next();
      return id;
    },
    jobs: () => JSON.stringify(jobs),
    cancel(id) {
      const j = jobs.find(x => x.id === id);
      if (j?.state === 'queued') j.state = 'cancelled';
      aborts.get(id)?.abort();
    },
    clearFinished() {
      for (const j of jobs) if (!RUN.includes(j.state) && j.state !== 'save') { ready.delete(j.id); for (const f of j.files || []) remove(f.key); }
      jobs = jobs.filter(j => RUN.includes(j.state) || j.state === 'save'); saveJobs();
    },
    /** Ouvre la feuille de partage ; doit partir directement du toucher. */
    save(id) {
      const j = jobs.find(x => x.id === id), files = ready.get(id);
      if (!j || !files) { toast('Fichier perdu : relance le téléchargement'); return; }
      if (navigator.canShare?.({ files })) {
        navigator.share({ files }).then(() => done(j)).catch(e => { if (e.name !== 'AbortError') toast('Partage impossible : ' + e.message); });
        return;
      }
      files.forEach(f => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); });
      done(j);
    },
    openApk() {}, keepScreenOn: awake,
    installed: () => JSON.stringify(installed),
    deleteMod(_, folder) { installed = installed.filter(m => m.folder !== folder); ls.set('installed', JSON.stringify(installed)); return true; },
    setModsEnabled() {}, launchEngine: () => false,
    openUrl(u) { if (/^https:\/\//.test(u)) window.open(u, '_blank', 'noopener'); },
    freeSpace: () => String(free),
  };

  refreshFree();
  /* Reprend les mods prêts mais pas encore enregistrés, et efface les restes. */
  disk.then(async dir => {
    if (!dir) return;
    const keep = new Set();
    for (const j of read('jobs', [])) {
      try {
        const files = [];
        for (const f of j.files) files.push(new File([await (await dir.getFileHandle(f.key)).getFile()], f.name, { type: 'application/zip' }));
        j.files.forEach(f => keep.add(f.key)); ready.set(j.id, files); jobs.push(j);
      } catch {}
    }
    const old = [];
    for await (const k of dir.keys()) if (!keep.has(k) && !jobs.some(j => k === 'dl-' + j.id || k.startsWith(`out-${j.id}-`))) old.push(k);
    for (const k of old) await remove(k);
    if (document.readyState !== 'loading') tell();
  }).catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
