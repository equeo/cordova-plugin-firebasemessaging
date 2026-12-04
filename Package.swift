// swift-tools-version:6.2
import PackageDescription

let package = Package(
    name: "@equeo-legacy/cordova-plugin-firebasemessaging",
    platforms: [.iOS(.v15)],
    products: [.library(name: "@equeo-legacy/cordova-plugin-firebasemessaging", targets: ["EqueoFirebaseMessaging"])],
    dependencies: [
        // Cordova's installer replaces this dependency with the host Cordova package.
        .package(url: "https://github.com/apache/cordova-ios.git", branch: "master"),
        .package(url: "https://github.com/firebase/firebase-ios-sdk.git", exact: "13.1.1")
    ],
    targets: [
        .target(name: "EqueoFirebaseMessaging", dependencies: [
            .product(name: "Cordova", package: "cordova-ios"),
            .product(name: "FirebaseCore", package: "firebase-ios-sdk"),
            .product(name: "FirebaseMessaging", package: "firebase-ios-sdk")
        ], path: "src/ios"),
        .testTarget(name: "FCMStateTests", dependencies: ["EqueoFirebaseMessaging"], path: "tests/ios")
    ],
    swiftLanguageModes: [.v5]
)
