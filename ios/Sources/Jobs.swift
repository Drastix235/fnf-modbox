import UIKit

final class Job {
    let id: Int, modId: String, fileId: String, fileName: String, title: String, image: String
    var state = "queued", message = ""
    var total: Int64 = 0, done: Int64 = 0
    var cancelled = false
    var task: URLSessionDownloadTask?
    var transfer: Task<Void, Never>?
    var segmented = false
    var progress: Progress?

    init(id: Int, modId: String, fileId: String, fileName: String, title: String, image: String) {
        self.id = id; self.modId = modId; self.fileId = fileId; self.fileName = fileName; self.title = title; self.image = image
    }

    var json: [String: Any] {
        ["id": id, "kind": "mod", "title": title, "image": image, "state": state, "message": message,
         "total": total, "done": done, "modId": Int64(modId) ?? 0]
    }
    var active: Bool { ["queued", "download", "extract"].contains(state) }
}

/// File de téléchargements : un mod à la fois, téléchargé depuis GameBanana puis installé.
final class JobManager: NSObject, URLSessionDownloadDelegate {
    static let shared = JobManager()
    private(set) var jobs: [Job] = []          // fil principal uniquement
    var onChange: ((_ installedChanged: Bool) -> Void)?
    var onFinish: ((Job) -> Void)?
    private var running: Job?
    private var lastPush = Date.distantPast
    private var bg: UIBackgroundTaskIdentifier = .invalid
    private let work = DispatchQueue(label: "modbox.install", qos: .userInitiated)
    private lazy var session: URLSession = {
        let c = URLSessionConfiguration.default
        c.httpAdditionalHeaders = ["User-Agent": "FNF-ModBox iOS"]
        c.timeoutIntervalForRequest = 60
        return URLSession(configuration: c, delegate: self, delegateQueue: .main)
    }()

    var json: [[String: Any]] { jobs.map { $0.json } }

    func add(id: Int, modId: String, fileId: String, fileName: String, title: String, image: String) {
        if jobs.contains(where: { $0.modId == modId && $0.active }) { changed(); return }
        jobs.insert(Job(id: id, modId: modId, fileId: fileId, fileName: fileName, title: title, image: image), at: 0)
        changed()
        next()
    }

    func cancel(_ id: Int) {
        guard let j = jobs.first(where: { $0.id == id }), j.active else { return }
        j.cancelled = true
        j.state = "cancelled"; j.message = L("Annulé", "Cancelled")
        j.task?.cancel()
        j.transfer?.cancel()
        j.progress?.cancel()
        changed()
    }

    func clearFinished() { jobs.removeAll { !$0.active }; changed() }

    private func changed(force: Bool = true, installed: Bool = false) {
        if !force && Date().timeIntervalSince(lastPush) < 0.4 { return }
        lastPush = Date()
        onChange?(installed)
    }

    private func next() {
        guard running == nil else { return }
        guard let j = jobs.last(where: { $0.state == "queued" }) else {
            if bg != .invalid { UIApplication.shared.endBackgroundTask(bg); bg = .invalid }
            return
        }
        if bg == .invalid { bg = UIApplication.shared.beginBackgroundTask(withName: "mods") { [weak self] in
            if let s = self, s.bg != .invalid { UIApplication.shared.endBackgroundTask(s.bg); s.bg = .invalid }
        } }
        running = j
        let ext = (j.fileName as NSString).pathExtension.lowercased()
        if ext == "rar" { fail(j, L("Les archives .rar ne sont pas encore gérées sur iPhone : choisis un fichier .zip.", ".rar archives aren't supported on iPhone yet: choose a .zip file.")); return }
        if ext == "apk" || ext == "exe" { fail(j, L("Ce fichier ne marche pas sur iPhone.", "This file doesn't work on iPhone.")); return }
        guard let url = URL(string: "https://gamebanana.com/dl/\(j.fileId)") else { fail(j, L("Lien invalide", "Invalid link")); return }
        j.state = "download"; j.message = L("Téléchargement depuis GameBanana", "Downloading from GameBanana")
        changed()
        let dest = archiveURL(j)
        try? FileManager.default.removeItem(at: dest)
        j.transfer = Task { @MainActor [weak self] in
            guard let self = self else { return }
            do {
                let ok = try await Segments.download(url, to: dest) { done, total in
                    DispatchQueue.main.async {
                        guard j.state == "download" else { return }
                        j.done = done; j.total = total; self.changed(force: false)
                    }
                }
                if j.cancelled { try? FileManager.default.removeItem(at: dest); self.fail(j, L("Annulé", "Cancelled")); return }
                j.segmented = ok
                if ok { self.unpack(j, dest) } else { self.simpleDownload(j, url) }
            } catch {
                self.fail(j, L("Téléchargement interrompu : \(error.localizedDescription)", "Download interrupted: \(error.localizedDescription)"))
            }
        }
    }

    private func archiveURL(_ j: Job) -> URL { FileManager.default.temporaryDirectory.appendingPathComponent("dl-\(j.id).bin") }

    /// Petit fichier, ou serveur qui n'accepte pas les morceaux : téléchargement en une fois.
    private func simpleDownload(_ j: Job, _ url: URL) {
        let t = session.downloadTask(with: url)
        j.task = t
        t.resume()
    }

    private func finish(_ j: Job) {
        j.task = nil; j.progress = nil; j.transfer = nil
        if running === j { running = nil }
        changed(installed: j.state == "done")
        onFinish?(j)
        next()
    }

    private func fail(_ j: Job, _ msg: String) {
        if !j.cancelled { j.state = "error"; j.message = msg }
        finish(j)
    }

    // MARK: URLSessionDownloadDelegate
    func urlSession(_ s: URLSession, downloadTask: URLSessionDownloadTask, didWriteData _: Int64,
                    totalBytesWritten: Int64, totalBytesExpectedToWrite: Int64) {
        guard let j = running, j.task === downloadTask else { return }
        j.done = totalBytesWritten
        j.total = max(0, totalBytesExpectedToWrite)
        changed(force: false)
    }

    func urlSession(_ s: URLSession, downloadTask: URLSessionDownloadTask, didFinishDownloadingTo location: URL) {
        guard let j = running, j.task === downloadTask else { return }
        let code = (downloadTask.response as? HTTPURLResponse)?.statusCode ?? 0
        if code != 200 { fail(j, L("GameBanana a répondu \(code)", "GameBanana answered \(code)")); return }
        let dest = archiveURL(j)
        try? FileManager.default.removeItem(at: dest)
        do { try FileManager.default.moveItem(at: location, to: dest) } catch { fail(j, L("Fichier introuvable après téléchargement", "File not found after download")); return }
        j.task = nil
        unpack(j, dest)
    }

    private func unpack(_ j: Job, _ dest: URL) {
        j.state = "extract"; j.message = L("Installation…", "Installing…"); j.total = 100; j.done = 0
        changed()
        work.async {
            var err: String?, summary = ""
            do { summary = try Installer.install(j, archive: dest) } catch { err = error.localizedDescription }
            try? FileManager.default.removeItem(at: dest)
            DispatchQueue.main.async {
                if let e = err { self.fail(j, j.cancelled ? L("Annulé", "Cancelled") : e); return }
                j.state = "done"; j.message = L("Installé : \(summary). Ferme puis rouvre le jeu pour y jouer.", "Installed: \(summary). Close and reopen the game to play it."); j.done = 100
                self.finish(j)
            }
        }
    }

    func urlSession(_ s: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        guard let e = error, let j = running, j.task === task else { return }
        fail(j, j.cancelled ? L("Annulé", "Cancelled") : L("Téléchargement interrompu : \(e.localizedDescription)", "Download interrupted: \(e.localizedDescription)"))
    }

    /// Progression de l'extraction (appelée depuis la file d'installation).
    func extractProgress(_ j: Job, _ fraction: Double) {
        DispatchQueue.main.async {
            j.done = Int64(fraction * 100)
            self.changed(force: false)
        }
    }
}
