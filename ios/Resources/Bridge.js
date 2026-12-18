/* FNF ModBox iOS : imite l'objet window.Native d'Android.
   Les lectures sont synchrones (l'interface web en a besoin) : elles lisent un état
   que Swift pousse avec __nativeSet(). Les actions partent vers Swift par message. */
(function () {
  const S = window.__nativeState || {};
  const post = (cmd, args) => window.webkit.messageHandlers.native.postMessage(Object.assign({ cmd }, args || {}));
  let seq = Math.floor(Date.now() / 1000) % 100000 * 10;
  window.__nativeSet = (patch) => {
    Object.assign(S, patch);
    if (patch.jobs && window.pollJobs) { try { pollJobs(); } catch (e) {} }
    if (patch.installed && window.onModsChanged) { try { onModsChanged(patch.modsError); } catch (e) {} }
    if ('hasStorage' in patch && window.onNativeResume) { try { onNativeResume(); } catch (e) {} }
  };
  window.Native = {
    platform: () => 'ios',
    lang: () => S.lang || '',
    setTheme: (dark) => post('setTheme', { dark: !!dark }),
    appVersion: () => S.version || '',
    get: (url, id) => post('get', { url, id }),
    getRange: (fileId, range, id) => post('getRange', { fileId: String(fileId), range, id }),
    hasStorage: () => !!S.hasStorage,
    requestStorage: () => post('pickFolder'),
    canInstallApks: () => false,
    requestApkInstall: () => {},
    engines: () => JSON.stringify(S.engines || []),
    getPref: (k) => (S.prefs || {})[k] || '',
    setPref: (k, v) => { (S.prefs = S.prefs || {})[k] = String(v); post('setPref', { k, v: String(v) }); },
    installMod: (modId, fileId, fileName, title, image, engineId) => {
      const js = S.jobs || [];
      if (js.some(j => j.modId == modId && ['queued', 'download', 'extract'].includes(j.state))) return 0;
      const id = ++seq;
      S.jobs = [{ id, kind: 'mod', title, image, state: 'queued', message: '', total: 0, done: 0, modId }].concat(js);
      post('installMod', { id, modId: String(modId), fileId: String(fileId), fileName, title, image });
      return id;
    },
    jobs: () => JSON.stringify(S.jobs || []),
    cancel: (id) => post('cancel', { id }),
    clearFinished: () => {
      S.jobs = (S.jobs || []).filter(j => ['queued', 'download', 'extract'].includes(j.state));
      post('clearFinished');
    },
    openApk: () => {},
    keepScreenOn: (on) => { if (S.screenOn !== !!on) { S.screenOn = !!on; post('keepScreenOn', { on: !!on }); } },
    installed: () => JSON.stringify(S.installed || []),
    deleteMod: (engineId, folder) => {
      if (!folder || /[\/\\]/.test(folder) || folder.startsWith('.')) return false;
      S.installed = (S.installed || []).filter(m => m.folder !== folder);
      post('deleteMod', { folder });
      return true;
    },
    setModsEnabled: (json, on) => post('setModsEnabled', { folders: JSON.parse(json), on: !!on }),
    launchEngine: () => false,
    openUrl: (url) => { if (/^https:\/\//.test(url)) post('openUrl', { url }); },
    freeSpace: () => String(S.freeSpace || 0),
  };
})();
