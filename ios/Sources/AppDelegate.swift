import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        Autotest.prepare()
        let w = UIWindow(frame: UIScreen.main.bounds)
        w.backgroundColor = Theme.background
        w.rootViewController = WebViewController()
        w.makeKeyAndVisible()
        window = w
        Autotest.start()
        return true
    }
}

enum Theme {
    static let darkBg = UIColor(red: 7 / 255, green: 6 / 255, blue: 15 / 255, alpha: 1)
    static let lightBg = UIColor(red: 238 / 255, green: 240 / 255, blue: 247 / 255, alpha: 1)
    /// Thème clair par défaut ; « auto » suit le réglage de l'iPhone.
    static var isDark: Bool {
        switch ModStore.shared.prefs["theme"] ?? "light" {
        case "dark": return true
        case "auto": return UITraitCollection.current.userInterfaceStyle == .dark
        default: return false
        }
    }
    static var background: UIColor { isDark ? darkBg : lightBg }
}

struct ModError: LocalizedError {
    let message: String
    init(_ m: String) { message = m }
    var errorDescription: String? { message }
}
