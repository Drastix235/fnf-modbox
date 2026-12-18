"""Test de la version web dans le vrai Safari d'un simulateur d'iPad (GitHub Actions, via safaridriver).
Télécharge un mod, vérifie le .zip préparé et dit si Safari accepte de le partager."""
import base64, json, subprocess, sys, time, urllib.request
MOD = 609504  # Silly Billy, 14 Mo
PORT = 4455

def wd(method, path, body=None, timeout=300):
    r = urllib.request.Request(f"http://127.0.0.1:{PORT}{path}", method=method, data=json.dumps(body).encode() if body is not None else None,
                               headers={"Content-Type": "application/json"})
    try:
        return json.load(urllib.request.urlopen(r, timeout=timeout))["value"]
    except urllib.error.HTTPError as e:
        raise SystemExit(f"WebDriver {path} : {e.read().decode()[:800]}")

drv = subprocess.Popen(["safaridriver", "-p", str(PORT)])
try:
    for _ in range(50):
        try: wd("GET", "/status"); break
        except OSError: time.sleep(0.2)
    s = wd("POST", "/session", {"capabilities": {"alwaysMatch": {"browserName": "safari", "platformName": "iOS", "safari:useSimulator": True, "safari:deviceType": "iPad"}}}, 600)
    print("Safari", s["capabilities"].get("browserVersion"), "iOS", s["capabilities"].get("safari:platformVersion"), s["capabilities"].get("safari:deviceName"))
    S = "/session/" + s["sessionId"]
    wd("POST", S + "/timeouts", {"script": 240000})
    def shot(name): open(name, "wb").write(base64.b64decode(wd("GET", S + "/screenshot")))
    wd("POST", S + "/url", {"url": "http://localhost:8791/app/"})
    time.sleep(8); shot("shots/web-1-catalogue.png")
    out = wd("POST", S + "/execute/async", {"args": [MOD], "script": """
      const [id, end] = arguments, t0 = performance.now(), until = async f => { for (let i = 0; i < 2000; i++) { if (f()) return; await new Promise(r => setTimeout(r, 100)); } throw new Error('trop long'); };
      (async () => {
        let partiel = 0; const real = window.fetch;
        window.fetch = (u, o) => real(u, o).then(r => { if (r.status === 206) partiel++; return r; });
        openMod(id);
        await until(() => document.querySelector('.file.best button:not([disabled])'));
        document.querySelector('.file.best button').click();
        await until(() => ['save', 'error'].includes(JSON.parse(Native.jobs())[0]?.state));
        const j = JSON.parse(Native.jobs())[0];
        let partage = navigator.canShare ? navigator.canShare({ files: [new File(['x'], 'x.zip', { type: 'application/zip' })] }) : 'absent', n = 0, meta = '';
        const real2 = navigator.canShare; let got; navigator.canShare = () => true; navigator.share = async d => { got = d.files; };
        Native.save(j.id); await new Promise(r => setTimeout(r, 500));
        if (got) { const b = new DataView(await got[0].arrayBuffer()); n = b.getUint16(b.byteLength - 12, true); meta = got[0].name; }
        end({ etat: j.state, message: j.message, appareil: DEV, disque: !!j.files?.length, morceaux: partiel, partage, fichiers: n, nom: meta, octets: got?.[0].size, secondes: (performance.now() - t0) / 1000 });
      })().catch(e => end({ etat: 'exception', message: String(e) }));"""})
    print("RESULTAT", json.dumps(out, ensure_ascii=False))
    wd("POST", S + "/execute/sync", {"script": "closeSheet(); showTab('jobs')", "args": []}); time.sleep(2); shot("shots/web-2-telechargement.png")
    wd("DELETE", S)
    sys.exit(0 if out["etat"] == "save" and out["fichiers"] == 72 and out["partage"] is True else 1)
finally:
    drv.terminate()
