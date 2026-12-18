import Foundation

/// Textes : français si l'iPhone est en français, anglais sinon (même règle que app.js).
let isFrench = (Locale.preferredLanguages.first ?? "en").hasPrefix("fr")
func L(_ fr: String, _ en: String) -> String { isFrench ? fr : en }
