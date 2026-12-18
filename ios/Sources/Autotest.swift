import Foundation

/// Test automatique utilisé par la CI dans le simulateur iOS :
///   --autotest <modId>:<fileId>   installe ce mod dans un dossier interne et écrit le résultat dans Documents/autotest.txt
///   --hash <x>                    ouvre la page avec #x (ex. tab=installed)
enum Autotest {
    static var mod: (String, String)?
    static var hash: String?

    static func prepare() {
        let a = ProcessInfo.processInfo.arguments
        if let i = a.firstIndex(of: "--hash"), i + 1 < a.count { hash = a[i + 1] }
        guard let i = a.firstIndex(of: "--autotest"), i + 1 < a.count else { return }
        let p = a[i + 1].split(separator: ":").map(String.init)
        guard p.count == 2 else { return }
        mod = (p[0], p[1])
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        let dir = docs.appendingPathComponent("test-jeu/mods", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        ModStore.shared.testDir = dir
        try? FileManager.default.removeItem(at: docs.appendingPathComponent("autotest.txt"))
    }

    /// Vérifie que décocher puis recocher un mod met sa fiche de côté puis la remet.
    static func toggles() -> Bool {
        let s = ModStore.shared
        let state = { s.installed().first?["on"] as? Bool }
        guard let f = s.installed().first?["folder"] as? String, state() == true else { return false }
        try? s.setEnabled([f], false)
        let off = state() == false && s.installed().first?["toggle"] as? Bool == true
        try? s.setEnabled([f], true)
        return off && state() == true
    }

    static func start() {
        guard let (modId, fileId) = mod else { return }
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        JobManager.shared.onFinish = { j in
            let txt = (j.state == "done" && toggles() ? "OK " : "ERR ") + j.message + (j.segmented ? " [4 morceaux à la fois]" : " [en une fois]")
            try? txt.write(to: docs.appendingPathComponent("autotest.txt"), atomically: true, encoding: .utf8)
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
            JobManager.shared.add(id: 1, modId: modId, fileId: fileId, fileName: "test.zip", title: "Autotest", image: "")
        }
    }
}
