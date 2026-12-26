// swift-tools-version: 6.2
import PackageDescription

let package = Package(
    name: "OdoKit",
    platforms: [.iOS(.v18), .macOS(.v15)],
    products: [.library(name: "OdoKit", targets: ["OdoKit"])],
    targets: [
        .target(name: "OdoKit"),
        .testTarget(name: "OdoKitTests", dependencies: ["OdoKit"], resources: [.copy("Fixtures")]),
    ]
)
