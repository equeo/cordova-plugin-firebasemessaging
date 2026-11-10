import Foundation

// FirebaseCore raises an Objective-C exception for malformed app IDs. Validate
// the selected SDK's v1 configuration format before invoking configure(options:).
enum FirebaseConfiguration {
    static func valid(appID: String, senderID: String) -> Bool {
        appID.range(of: "^1:[0-9]+:ios:[0-9a-fA-F]+$", options: .regularExpression) != nil &&
            senderID.range(of: "^[0-9]+$", options: .regularExpression) != nil
    }
}
