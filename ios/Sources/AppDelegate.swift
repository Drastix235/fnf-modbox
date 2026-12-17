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
    static let background = UIColor(red: 12 / 255, green: 6 / 255, blue: 32 / 255, alpha: 1)
}

struct ModError: LocalizedError {
    let message: String
    init(_ m: String) { message = m }
    var errorDescription: String? { message }
}
