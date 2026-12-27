import Foundation

public struct Capture: Codable, Equatable, Sendable {
    public let id: UUID
    public let sourceUrl: String
    public let sharedText: String
    public let capturedAt: Date

    public init(id: UUID = UUID(), sourceUrl: String, sharedText: String = "", capturedAt: Date = Date()) {
        self.id = id
        self.sourceUrl = sourceUrl
        self.sharedText = String(sharedText.prefix(5000))
        self.capturedAt = capturedAt
    }
}

/// The handoff between the share extension and the app: one file per capture in
/// a folder both can reach. Separate files mean two quick shares, or a share
/// while the app is reading, can never overwrite each other.
public struct CaptureStore: Sendable {
    public static let appGroup = "group.dev.fredmottey.trove"
    private let folder: URL

    public init(folder: URL) { self.folder = folder }

    /// Nil when the App Group is missing from the app's signing setup.
    public static func shared() -> CaptureStore? {
        FileManager.default
            .containerURL(forSecurityApplicationGroupIdentifier: appGroup)
            .map { CaptureStore(folder: $0.appending(path: "captures")) }
    }

    public func add(_ capture: Capture) throws {
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .millisecondsSince1970
        // Atomic: the app sees the whole file or no file.
        try encoder.encode(capture).write(to: file(capture.id), options: .atomic)
    }

    public func list() throws -> [Capture] {
        guard FileManager.default.fileExists(atPath: folder.path) else { return [] }
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .millisecondsSince1970
        return try FileManager.default
            .contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)
            .filter { $0.pathExtension == "json" }
            // Skip a damaged file instead of blocking every other capture.
            .compactMap { try? decoder.decode(Capture.self, from: Data(contentsOf: $0)) }
            .sorted { $0.capturedAt < $1.capturedAt }
    }

    /// Removing a capture that is already gone is fine: the app may retry.
    public func remove(_ id: UUID) throws {
        let url = file(id)
        if FileManager.default.fileExists(atPath: url.path) {
            try FileManager.default.removeItem(at: url)
        }
    }

    private func file(_ id: UUID) -> URL {
        folder.appending(path: "\(id.uuidString).json")
    }
}
