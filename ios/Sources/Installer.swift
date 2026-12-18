import Foundation
import ZIPFoundation
import SWCompression

/// Décompresse l'archive d'un mod, trouve le ou les dossiers de mod dedans (ceux qui ont _polymod_meta.json) et les copie
/// dans le dossier mods du jeu officiel. Même logique que ModInstaller.java (Android).
enum Installer {
    static let meta = "_polymod_meta.json"
    static let max7z: Int64 = 150_000_000

    static func install(_ job: Job, archive: URL) throws -> String {
        let fm = FileManager.default
        let tmp = fm.temporaryDirectory.appendingPathComponent("x-\(job.id)", isDirectory: true)
        try? fm.removeItem(at: tmp)
        try fm.createDirectory(at: tmp, withIntermediateDirectories: true)
        defer { try? fm.removeItem(at: tmp) }

        try extract(archive, to: tmp, job: job)
        if job.cancelled { throw ModError(L("Annulé", "Cancelled")) }

        var roots: [String] = []
        findRoots(tmp, rel: "", depth: 0, out: &roots)
        if roots.isEmpty {
            if find(tmp, ext: "apk") { throw ModError(L("C'est un port Android (.apk) : il ne marche pas sur iPhone.", "This is an Android port (.apk): it doesn't work on iPhone.")) }
            if find(tmp, ext: "exe") { throw ModError(L("Ce fichier est un jeu PC (.exe), pas un dossier de mod.", "This file is a PC game (.exe), not a mod folder.")) }
            throw ModError(L("Ce mod n'est pas fait pour le jeu officiel (pas de \(meta)).", "This mod isn't made for the official game (no \(meta))."))
        }

        return try ModStore.shared.withMods { mods -> String in
            var names: [String] = []
            for rel in roots {
                let src = rel.isEmpty ? tmp : tmp.appendingPathComponent(rel, isDirectory: true)
                let last = (rel as NSString).lastPathComponent
                var name = rel.isEmpty || last.lowercased() == "mods" ? Files.safeName(job.title) : last
                if name.isEmpty || name.hasPrefix(".") { name = "mod-\(job.modId)" }
                let target = mods.appendingPathComponent(name, isDirectory: true)
                try? fm.removeItem(at: target) // mise à jour : on remplace l'ancienne version
                try fm.moveItem(at: src, to: target) // déplacer au lieu de copier : immédiat et sans place en plus
                let info: [String: Any] = ["modId": Int64(job.modId) ?? 0, "fileId": Int64(job.fileId) ?? 0, "title": job.title,
                                           "image": job.image, "installed": Int64(Date().timeIntervalSince1970 * 1000)]
                if let d = try? JSONSerialization.data(withJSONObject: info) {
                    try? d.write(to: target.appendingPathComponent(".modbox.json"))
                }
                names.append(name)
            }
            return names.joined(separator: ", ")
        }
    }

    // MARK: extraction
    static func extract(_ archive: URL, to dir: URL, job: Job) throws {
        let h = try FileHandle(forReadingFrom: archive)
        let magic = h.readData(ofLength: 6)
        try? h.close()
        let b = [UInt8](magic)
        if b.count >= 4 && b[0] == 0x50 && b[1] == 0x4B {
            let p = Progress()
            job.progress = p
            let obs = p.observe(\.fractionCompleted) { pr, _ in JobManager.shared.extractProgress(job, pr.fractionCompleted) }
            defer { obs.invalidate() }
            try FileManager.default.unzipItem(at: archive, to: dir, skipCRC32: false, progress: p)
        } else if b.count >= 6 && b[0] == 0x37 && b[1] == 0x7A && b[2] == 0xBC && b[3] == 0xAF {
            let size = (try? archive.resourceValues(forKeys: [.fileSizeKey]))?.fileSize ?? 0
            if Int64(size) > max7z { throw ModError(L("Archive .7z trop grosse pour l'iPhone : choisis un autre fichier du mod.", ".7z archive too big for iPhone: choose another file of the mod.")) }
            let data = try Data(contentsOf: archive, options: .alwaysMapped)
            let entries = try SevenZipContainer.open(container: data)
            for (i, e) in entries.enumerated() {
                if job.cancelled { throw ModError(L("Annulé", "Cancelled")) }
                guard let out = safeTarget(dir, e.info.name) else { continue }
                if e.info.type == .directory {
                    try FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
                } else if e.info.type == .regular {
                    try FileManager.default.createDirectory(at: out.deletingLastPathComponent(), withIntermediateDirectories: true)
                    try (e.data ?? Data()).write(to: out)
                }
                JobManager.shared.extractProgress(job, Double(i + 1) / Double(max(1, entries.count)))
            }
        } else if b.count >= 4 && b[0] == 0x52 && b[1] == 0x61 && b[2] == 0x72 && b[3] == 0x21 {
            throw ModError(L("Les archives .rar ne sont pas encore gérées sur iPhone : choisis un fichier .zip.", ".rar archives aren't supported on iPhone yet: choose a .zip file."))
        } else {
            throw ModError(L("Format de fichier inconnu (ce n'est pas un .zip).", "Unknown file format (not a .zip)."))
        }
    }

    /// Refuse les chemins qui sortent du dossier (« ../ »).
    static func safeTarget(_ dir: URL, _ name: String) -> URL? {
        let parts = name.replacingOccurrences(of: "\\", with: "/").split(separator: "/").map(String.init)
            .filter { !$0.isEmpty && $0 != "." }
        if parts.isEmpty || parts.contains("..") { return nil }
        return parts.reduce(dir) { $0.appendingPathComponent($1) }
    }

    // MARK: détection du dossier du mod
    static func children(_ dir: URL) -> [(name: String, isDir: Bool)] {
        let kids = (try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.isDirectoryKey])) ?? []
        return kids.map { ($0.lastPathComponent, Files.isDir($0)) }.sorted { $0.name < $1.name }
    }

    static func findRoots(_ top: URL, rel: String, depth: Int, out: inout [String]) {
        if depth > 6 || (rel as NSString).lastPathComponent == "__MACOSX" { return }
        let dir = rel.isEmpty ? top : top.appendingPathComponent(rel, isDirectory: true)
        let kids = children(dir)
        if kids.contains(where: { $0.name == meta && !$0.isDir }) { out.append(rel); return }
        for (k, isDir) in kids where isDir {
            findRoots(top, rel: rel.isEmpty ? k : rel + "/" + k, depth: depth + 1, out: &out)
        }
    }

    static func find(_ dir: URL, ext: String) -> Bool {
        guard let en = FileManager.default.enumerator(at: dir, includingPropertiesForKeys: nil) else { return false }
        for case let u as URL in en {
            if en.level > 8 { en.skipDescendants(); continue }
            if u.pathExtension.lowercased() == ext { return true }
        }
        return false
    }
}
