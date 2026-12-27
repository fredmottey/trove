import Foundation

/// Finds the link to keep in whatever another app shares. The link is stored,
/// never opened. `cleanLink` in src/trove/imports.ts applies the same rules.
public enum LinkExtractor {
    private static let tracking: Set<String> = ["igsh", "igshid", "fbclid"]

    public static func firstLink(in text: String) -> String? {
        for word in text.split(whereSeparator: \.isWhitespace) {
            guard word.lowercased().hasPrefix("https://"),
                  var parts = URLComponents(string: String(word)),
                  parts.host?.isEmpty == false
            else { continue }
            let kept = parts.queryItems?.filter { item in
                let name = item.name.lowercased()
                return !tracking.contains(name) && !name.hasPrefix("utm_")
            }
            parts.queryItems = kept?.isEmpty == false ? kept : nil
            if let link = parts.string, link.count <= 2048 { return link }
        }
        return nil
    }
}
