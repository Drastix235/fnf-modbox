import UIKit
import WebKit
import UniformTypeIdentifiers

/// Affiche l'interface web commune (android/assets/web) et répond au pont window.Native (Resources/Bridge.js).
final class WebViewController: UIViewController, WKScriptMessageHandler, WKUIDelegate, WKNavigationDelegate, UIDocumentPickerDelegate {
    private var web: WKWebView!
    private let allowedHosts: Set<String> = ["gamebanana.com", "api.github.com"]

    private var dark = Theme.isDark
    override var preferredStatusBarStyle: UIStatusBarStyle { dark ? .lightContent : .darkContent }

    private func setTheme(_ d: Bool) {
        dark = d
        let bg = d ? Theme.darkBg : Theme.lightBg
        web.backgroundColor = bg
        web.scrollView.backgroundColor = bg
        view.window?.backgroundColor = bg
        setNeedsStatusBarAppearanceUpdate()
    }

    override func loadView() {
        let uc = WKUserContentController()
        uc.add(WeakHandler(self), name: "native")
        uc.addUserScript(WKUserScript(source: "window.__nativeState = \(Self.js(fullState()));",
                                      injectionTime: .atDocumentStart, forMainFrameOnly: true))
        if let u = Bundle.main.url(forResource: "Bridge", withExtension: "js"), let src = try? String(contentsOf: u) {
            uc.addUserScript(WKUserScript(source: src, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        let cfg = WKWebViewConfiguration()
        cfg.userContentController = uc
        cfg.allowsInlineMediaPlayback = true
        web = WKWebView(frame: .zero, configuration: cfg)
        web.isOpaque = false
        web.backgroundColor = Theme.background
        web.scrollView.backgroundColor = Theme.background
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsBackForwardNavigationGestures = false
        web.uiDelegate = self
        web.navigationDelegate = self
        if #available(iOS 16.4, *) { web.isInspectable = true }
        view = web
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        JobManager.shared.onChange = { [weak self] installedChanged in
            guard let self = self else { return }
            var patch: [String: Any] = ["jobs": JobManager.shared.json]
            if installedChanged { patch["installed"] = ModStore.shared.installed(); patch["freeSpace"] = ModStore.shared.freeSpace() }
            self.push(patch)
        }
        NotificationCenter.default.addObserver(self, selector: #selector(resume), name: UIApplication.willEnterForegroundNotification, object: nil)
        guard let dir = Bundle.main.url(forResource: "web", withExtension: nil) else { return }
        var page = dir.appendingPathComponent("index.html")
        if let h = Autotest.hash, let u = URL(string: "index.html#" + h, relativeTo: dir) { page = u }
        web.loadFileURL(page, allowingReadAccessTo: dir)
    }

    @objc private func resume() { push(fullState()) }

    // MARK: état poussé vers la page
    private func fullState() -> [String: Any] {
        let s = ModStore.shared
        let v = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? ""
        return ["version": v, "lang": isFrench ? "fr" : "en", "hasStorage": s.hasFolder, "engines": s.engines(), "prefs": s.prefs,
                "installed": s.installed(), "jobs": JobManager.shared.json, "freeSpace": s.freeSpace()]
    }

    private func push(_ patch: [String: Any]) {
        web?.evaluateJavaScript("window.__nativeSet && __nativeSet(\(Self.js(patch)))", completionHandler: nil)
    }

    static func js(_ value: Any) -> String {
        guard let d = try? JSONSerialization.data(withJSONObject: value, options: [.fragmentsAllowed]),
              let s = String(data: d, encoding: .utf8) else { return "null" }
        return s.replacingOccurrences(of: "\u{2028}", with: "\\u2028").replacingOccurrences(of: "\u{2029}", with: "\\u2029")
    }

    // MARK: messages de la page
    func userContentController(_ uc: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let b = message.body as? [String: Any], let cmd = b["cmd"] as? String else { return }
        let str = { (k: String) in (b[k] as? String) ?? "" }
        let int = { (k: String) in (b[k] as? NSNumber)?.intValue ?? 0 }
        switch cmd {
        case "get": httpGet(str("url"), cb: int("id"))
        case "getRange": getRange(str("fileId"), str("range"), cb: int("id"))
        case "pickFolder": pickFolder()
        case "setTheme": setTheme((b["dark"] as? Bool) ?? false)
        case "setPref": ModStore.shared.setPref(str("k"), str("v"))
        case "installMod":
            JobManager.shared.add(id: int("id"), modId: str("modId"), fileId: str("fileId"), fileName: str("fileName"),
                                  title: str("title"), image: str("image"))
        case "cancel": JobManager.shared.cancel(int("id"))
        case "clearFinished": JobManager.shared.clearFinished()
        case "keepScreenOn": UIApplication.shared.isIdleTimerDisabled = (b["on"] as? Bool) ?? false
        case "deleteMod":
            ModStore.shared.delete(folder: str("folder"))
            push(["installed": ModStore.shared.installed()])
        case "setModsEnabled":
            var patch: [String: Any] = [:]
            do { try ModStore.shared.setEnabled((b["folders"] as? [String]) ?? [], (b["on"] as? Bool) ?? true) }
            catch { patch["modsError"] = error.localizedDescription }
            patch["installed"] = ModStore.shared.installed()
            push(patch)
        case "openUrl":
            if let u = URL(string: str("url")), u.scheme == "https" { UIApplication.shared.open(u) }
        default: break
        }
    }

    /// Requêtes de la page (API GameBanana / GitHub) : seulement vers les sites autorisés.
    private func httpGet(_ s: String, cb: Int) {
        guard let url = URL(string: s), url.scheme == "https", let host = url.host, allowedHosts.contains(host) else {
            callback(cb, false, L("Adresse non autorisée", "Address not allowed")); return
        }
        var req = URLRequest(url: url, timeoutInterval: 30)
        req.setValue("FNF-ModBox iOS", forHTTPHeaderField: "User-Agent")
        URLSession.shared.dataTask(with: req) { [weak self] data, resp, err in
            let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
            let text = data.flatMap { String(data: $0, encoding: .utf8) } ?? ""
            DispatchQueue.main.async {
                if let e = err { self?.callback(cb, false, e.localizedDescription) }
                else if code != 200 { self?.callback(cb, false, "HTTP \(code)") }
                else { self?.callback(cb, true, text) }
            }
        }.resume()
    }

    /// Morceau d'un fichier GameBanana (« taille totale|base64 ») : sert à lire la fiche d'un mod dans son .zip.
    private func getRange(_ fileId: String, _ range: String, cb: Int) {
        guard let n = Int64(fileId), let url = URL(string: "https://gamebanana.com/dl/\(n)") else { callback(cb, false, L("Fichier invalide", "Invalid file")); return }
        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 30)
        req.setValue("FNF-ModBox iOS", forHTTPHeaderField: "User-Agent")
        req.setValue("bytes=" + range, forHTTPHeaderField: "Range")
        RangeLoader.load(req) { [weak self] total, data in
            if let d = data { self?.callback(cb, true, total + "|" + d.base64EncodedString()) }
            else { self?.callback(cb, false, L("Morceau indisponible", "Chunk unavailable")) }
        }
    }

    private func callback(_ id: Int, _ ok: Bool, _ text: String) {
        web.evaluateJavaScript("window.__cb(\(id), \(ok), \(Self.js(text)))", completionHandler: nil)
    }

    // MARK: choix du dossier mods
    private func pickFolder() {
        let p = UIDocumentPickerViewController(forOpeningContentTypes: [.folder])
        p.delegate = self
        p.allowsMultipleSelection = false
        present(p, animated: true)
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard let u = urls.first else { return }
        if ModStore.shared.setFolder(u) {
            toast(L("Dossier choisi : ", "Folder chosen: ") + ModStore.shared.displayPath)
        } else {
            toast(L("Impossible d'utiliser ce dossier", "Couldn't use this folder"))
        }
        push(fullState())
    }

    private func toast(_ msg: String) {
        web.evaluateJavaScript("window.toast && toast(\(Self.js(msg)))", completionHandler: nil)
    }

    // MARK: liens et boîtes de dialogue
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let u = action.request.url, u.scheme == "https", action.navigationType == .linkActivated || action.targetFrame == nil {
            UIApplication.shared.open(u)
            decisionHandler(.cancel); return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = action.request.url, u.scheme == "https" { UIApplication.shared.open(u) }
        return nil
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = UIAlertController(title: "FNF ModBox", message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(a, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: "FNF ModBox", message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Annuler", style: .cancel) { _ in completionHandler(false) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(a, animated: true)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }
}

/// Télécharge un morceau de fichier, et s'arrête tout de suite si le serveur veut envoyer le fichier entier.
private final class RangeLoader: NSObject, URLSessionDataDelegate {
    private var data = Data(), total = "0"
    private let done: (String, Data?) -> Void
    private init(_ d: @escaping (String, Data?) -> Void) { done = d }

    static func load(_ req: URLRequest, done: @escaping (String, Data?) -> Void) {
        let s = URLSession(configuration: .ephemeral, delegate: RangeLoader(done), delegateQueue: .main)
        s.dataTask(with: req).resume()
        s.finishTasksAndInvalidate()
    }
    /// La redirection vers le serveur de fichiers doit garder l'en-tête Range.
    func urlSession(_ s: URLSession, task: URLSessionTask, willPerformHTTPRedirection r: HTTPURLResponse,
                    newRequest: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        var n = newRequest
        n.setValue(task.originalRequest?.value(forHTTPHeaderField: "Range"), forHTTPHeaderField: "Range")
        completionHandler(n)
    }
    func urlSession(_ s: URLSession, dataTask: URLSessionDataTask, didReceive resp: URLResponse,
                    completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
        let h = resp as? HTTPURLResponse
        total = h?.value(forHTTPHeaderField: "Content-Range")?.components(separatedBy: "/").last ?? "0"
        completionHandler(h?.statusCode == 206 && resp.expectedContentLength < 4_194_304 ? .allow : .cancel)
    }
    func urlSession(_ s: URLSession, dataTask: URLSessionDataTask, didReceive d: Data) { data.append(d) }
    func urlSession(_ s: URLSession, task: URLSessionTask, didCompleteWithError e: Error?) { done(total, e == nil ? data : nil) }
}

/// Évite que la page garde le contrôleur en vie (cycle de références).
private final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ t: WKScriptMessageHandler) { target = t }
    func userContentController(_ uc: WKUserContentController, didReceive m: WKScriptMessage) {
        target?.userContentController(uc, didReceive: m)
    }
}
