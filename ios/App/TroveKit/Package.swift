// swift-tools-version: 6.0
import PackageDescription

// Everything native that does not need Capacitor lives here, so it can be
// tested from the command line with `npm run test:swift`, without a simulator.
let package = Package(
    name: "TroveKit",
    platforms: [.iOS("18.0"), .macOS("15.0")],
    products: [.library(name: "TroveKit", targets: ["TroveKit"])],
    targets: [
        .target(name: "TroveKit"),
        .testTarget(name: "TroveKitTests", dependencies: ["TroveKit"]),
    ]
)
