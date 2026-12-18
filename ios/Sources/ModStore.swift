import Foundation

/// Dossier « mods » du jeu officiel (Friday Night Funkin') choisi par l'utilisateur (signet de sécurité), réglages, mods installés.
final class ModStore {
    static let shared = ModStore()
    private let defaults = UserDefaults.standard
    /// Utilisé seulement par le test automatique (dossier interne à l'appli).
    var testDir: URL?

    // MARK: réglages
    var prefs: [String: String] {
        get { defaults.dictionary(forKey: "prefs") as? [String: String] ?? [:] }
        set { defaults.set(newValue, forKey: "prefs") }
    }
    func setPref(_ k: String, _ v: String) { var p = prefs; p[k] = v; prefs = p }

    // MARK: dossier des mods
    private func bookmarkURL() -> URL? {
        if let t = testDir { return t }
        guard let data = defaults.data(forKey: "gameBookmark") else { return nil }
        var stale = false
        guard let url = try? URL(resolvingBookmarkData: data, options: [], relativeTo: nil, bookmarkDataIsStale: &stale) else { return nil }
        if stale {
            let ok = url.startAccessingSecurityScopedResource()
            if let fresh = try? url.bookmarkData(options: [], includingResourceValuesForKeys: nil, relativeTo: nil) {
                defaults.set(fresh, forKey: "gameBookmark")
            }
            if ok { url.stopAccessingSecurityScopedResource() }
        }
        return url
    }

    var hasFolder: Bool { bookmarkURL() != nil }

    @discardableResult
    func setFolder(_ url: URL) -> Bool {
        let ok = url.startAccessingSecurityScopedResource()
        defer { if ok { url.stopAccessingSecurityScopedResource() } }
        guard let data = try? url.bookmarkData(options: [], includingResourceValuesForKeys: nil, relativeTo: nil) else { return false }
        defaults.set(data, forKey: "gameBookmark")
        return true
    }

    /// Donne accès au dossier mods le temps de `body`. Si l'utilisateur a choisi le dossier
    /// du jeu au lieu de « mods », on descend dans « mods » (créé au besoin).
    func withMods<T>(_ body: (URL) throws -> T) throws -> T {
        guard let root = bookmarkURL() else { throw ModError(L("Choisis d'abord le dossier des mods du jeu (Réglages).", "First choose the game's mods folder (Settings).")) }
        let ok = root.startAccessingSecurityScopedResource()
        defer { if ok { root.stopAccessingSecurityScopedResource() } }
        var mods = root
        if root.lastPathComponent.lowercased() != "mods" {
            mods = root.appendingPathComponent("mods", isDirectory: true)
            try? FileManager.default.createDirectory(at: mods, withIntermediateDirectories: true)
        }
        return try body(mods)
    }

    var displayPath: String {
        guard let u = bookmarkURL() else { return "" }
        let parts = u.pathComponents.suffix(2)
        return parts.joined(separator: " › ")
    }

    func installed() -> [[String: Any]] {
        (try? withMods { dir -> [[String: Any]] in
            let fm = FileManager.default
            let kids = (try? fm.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.isDirectoryKey])) ?? []
            return kids.filter { !$0.lastPathComponent.hasPrefix(".") && Files.isDir($0) }
                .sorted { $0.lastPathComponent.lowercased() < $1.lastPathComponent.lowercased() }
                .map { k -> [String: Any] in
                    let on = fm.fileExists(atPath: k.appendingPathComponent(Installer.meta).path)
                    let off = fm.fileExists(atPath: k.appendingPathComponent(Self.metaOff).path)
                    var o: [String: Any] = ["folder": k.lastPathComponent, "on": on, "toggle": on || off]
                    if let d = try? Data(contentsOf: k.appendingPathComponent(".modbox.json")),
                       let info = try? JSONSerialization.jsonObject(with: d) { o["info"] = info }
                    return o
                }
        }) ?? []
    }

    func delete(folder: String) {
        guard !folder.isEmpty, !folder.contains("/"), !folder.hasPrefix(".") else { return }
        _ = try? withMods { dir in try FileManager.default.removeItem(at: dir.appendingPathComponent(folder, isDirectory: true)) }
    }

    /// Le jeu ignore tout dossier sans _polymod_meta.json : désactiver un mod, c'est renommer cette fiche.
    static let metaOff = Installer.meta + ".off"
    func setEnabled(_ folders: [String], _ on: Bool) throws {
        try withMods { dir in
            let fm = FileManager.default
            for f in folders where !f.isEmpty && !f.contains("/") && !f.hasPrefix(".") {
                let mod = dir.appendingPathComponent(f, isDirectory: true)
                let from = mod.appendingPathComponent(on ? Self.metaOff : Installer.meta)
                let to = mod.appendingPathComponent(on ? Installer.meta : Self.metaOff)
                guard fm.fileExists(atPath: from.path) else { continue } // déjà dans le bon état
                try? fm.removeItem(at: to)
                try fm.moveItem(at: from, to: to)
            }
        }
    }

    func engines() -> [[String: Any]] {
        let ok = hasFolder
        return [[
            "id": "funkin", "label": "Friday Night Funkin'", "version": "",
            "installed": ok, "ready": ok, "mods": displayPath,
        ]]
    }

    func freeSpace() -> Int64 {
        let v = try? URL(fileURLWithPath: NSHomeDirectory()).resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey])
        return v?.volumeAvailableCapacityForImportantUsage ?? 0
    }
}

enum Files {
    static func isDir(_ u: URL) -> Bool {
        var d: ObjCBool = false
        return FileManager.default.fileExists(atPath: u.path, isDirectory: &d) && d.boolValue
    }
    static func safeName(_ s: String) -> String {
        var n = s.components(separatedBy: CharacterSet(charactersIn: "\\/:*?\"<>|").union(.controlCharacters)).joined()
            .trimmingCharacters(in: .whitespaces)
        while n.hasPrefix(".") { n.removeFirst() }
        if n.count > 80 { n = String(n.prefix(80)).trimmingCharacters(in: .whitespaces) }
        return n
    }
}
