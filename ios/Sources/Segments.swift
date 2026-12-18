import Foundation

/// Téléchargement d'un gros fichier en morceaux (4 à la fois), chaque morceau étant redemandé si le réseau coupe.
/// Même principe que Segments.java (Android).
enum Segments {
    static let size: Int64 = 4 << 20
    static let workers = 4

    /// Renvoie false si le serveur ne sait pas envoyer de morceaux ou si le fichier est petit.
    static func download(_ url: URL, to dest: URL, progress: @escaping (Int64, Int64) -> Void) async throws -> Bool {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.httpAdditionalHeaders = ["User-Agent": "FNF-ModBox iOS"]
        cfg.timeoutIntervalForRequest = 60
        cfg.httpMaximumConnectionsPerHost = workers
        cfg.urlCache = nil
        let session = URLSession(configuration: cfg)
        defer { session.invalidateAndCancel() }

        // Premier octet seulement : donne la taille et l'adresse finale. On s'arrête aux en-têtes.
        guard let (bytes, resp) = try? await session.bytes(for: request(url, 0, 0), delegate: KeepRange()) else { return false }
        bytes.task.cancel()
        guard let h = resp as? HTTPURLResponse, h.statusCode == 206, let real = h.url, real.scheme == "https",
              let total = Int64(h.value(forHTTPHeaderField: "Content-Range")?.components(separatedBy: "/").last ?? ""),
              total > size * 2 else { return false }

        let out = try Output(dest, total: total, progress: progress)
        do {
            try await withThrowingTaskGroup(of: Void.self) { group in
                for _ in 0..<workers {
                    group.addTask {
                        while let at = await out.take() {
                            let end = min(at + size, total) - 1
                            try await out.write(try await chunk(session, real, at, end), at: at)
                        }
                    }
                }
                try await group.waitForAll()
            }
            try await out.finish()
        } catch {
            await out.close()
            try? FileManager.default.removeItem(at: dest)
            throw error
        }
        return true
    }

    private static func request(_ url: URL, _ from: Int64, _ to: Int64) -> URLRequest {
        var r = URLRequest(url: url)
        r.setValue("bytes=\(from)-\(to)", forHTTPHeaderField: "Range")
        return r
    }

    private static func chunk(_ s: URLSession, _ url: URL, _ from: Int64, _ to: Int64) async throws -> Data {
        var tries = 0
        while true {
            do {
                let (d, resp) = try await s.data(for: request(url, from, to), delegate: KeepRange())
                guard (resp as? HTTPURLResponse)?.statusCode == 206, Int64(d.count) == to - from + 1 else { throw ModError(L("Morceau incomplet", "Incomplete chunk")) }
                return d
            } catch {
                try Task.checkCancellation()
                tries += 1
                if tries > 5 { throw error }
                try await Task.sleep(nanoseconds: UInt64(500_000_000) << UInt64(tries)) // 1, 2, 4, 8 puis 16 s
            }
        }
    }

    /// La redirection vers le serveur de fichiers doit garder l'en-tête Range.
    private final class KeepRange: NSObject, URLSessionTaskDelegate {
        func urlSession(_ s: URLSession, task: URLSessionTask, willPerformHTTPRedirection r: HTTPURLResponse,
                        newRequest: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
            var n = newRequest
            n.setValue(task.originalRequest?.value(forHTTPHeaderField: "Range"), forHTTPHeaderField: "Range")
            completionHandler(n)
        }
    }

    private actor Output {
        private let file: FileHandle, total: Int64, progress: (Int64, Int64) -> Void
        private var next: Int64 = 0, done: Int64 = 0

        init(_ url: URL, total: Int64, progress: @escaping (Int64, Int64) -> Void) throws {
            FileManager.default.createFile(atPath: url.path, contents: nil)
            file = try FileHandle(forWritingTo: url)
            try file.truncate(atOffset: UInt64(total))
            self.total = total
            self.progress = progress
        }
        /// Début du prochain morceau à prendre, ou nil s'il n'y en a plus.
        func take() -> Int64? {
            if next >= total { return nil }
            defer { next += Segments.size }
            return next
        }
        func write(_ d: Data, at: Int64) throws {
            try file.seek(toOffset: UInt64(at))
            try file.write(contentsOf: d)
            done += Int64(d.count)
            progress(done, total)
        }
        func finish() throws {
            try file.close()
            if done != total { throw ModError(L("Téléchargement incomplet, réessaie", "Incomplete download, try again")) }
        }
        func close() { try? file.close() }
    }
}
