import XCTest
#if canImport(FCMStateCore)
@testable import FCMStateCore
#else
@testable import EqueoFirebaseMessaging
#endif

final class NotificationStateTests: XCTestCase {
    func testBoundedBufferOrderingAndSingleDrain() {
        let state = NotificationState(capacity: 2)
        for index in 0..<3 { state.emit("notification", index, interaction: "\(index)") }
        var values: [Int] = []
        state.sink = { values.append($0.detail as! Int) }
        XCTAssertEqual(values, [1, 2])
        state.sink = nil
        state.sink = { values.append($0.detail as! Int) }
        XCTAssertEqual(values, [1, 2])
        state.emit("notification", 3, interaction: "3")
        XCTAssertEqual(values, [1, 2, 3])
    }
    func testIdentityDedupDoesNotSuppressSeparateInteractions() {
        let state = NotificationState()
        var values: [String] = []
        state.sink = { values.append($0.id) }
        state.emit("notification", ["id": "same"], interaction: "receive")
        state.emit("notification", ["id": "same"], interaction: "receive")
        state.emit("notification", ["id": "same"], interaction: "tap")
        state.emit("notification", ["id": "same"], interaction: "tap-again")
        XCTAssertEqual(values, ["receive", "tap", "tap-again"])
    }
    func testInitialIsNonConsumingAndLaunchSpecific() {
        let cold = NotificationState()
        cold.connect(initial: ["id": "cold", "wasTapped": true])
        cold.emit("notification", ["id": "foreground"], interaction: "foreground")
        cold.connect(initial: ["id": "warm"])
        for _ in 0..<3 { XCTAssertEqual(cold.initial?["id"] as? String, "cold") }
        let normal = NotificationState()
        normal.connect(initial: nil)
        normal.emit("notification", ["id": "warm-tap"], interaction: "warm")
        normal.connect(initial: ["id": "warm"])
        XCTAssertNil(normal.initial)
        XCTAssertNil(NotificationState().initial)
    }
    func testNativeNormalizationMatchesLegacyFixtures() throws {
        let path = ProcessInfo.processInfo.environment["FCM_FIXTURES"] ?? "tests/fixtures/payloads.json"
        let data = try Data(contentsOf: URL(fileURLWithPath: path))
        let fixtures = try JSONSerialization.jsonObject(with: data) as! [[String: Any]]
        for fixture in fixtures where fixture["platform"] as? String == "ios" {
            let result = fixture["silent"] as? Bool == true ? NotificationPayload.silent(fixture["data"] as! [String: Any])! : NotificationPayload.normalize(fixture["data"] as! [String: Any],
                title: fixture["title"] as? String ?? "", subtitle: "", body: fixture["body"] as? String ?? "",
                badge: nil, tapped: fixture["tapped"] as! Bool)
            XCTAssertEqual(result as NSDictionary, fixture["expected"] as! NSDictionary, fixture["name"] as! String)
        }
    }
}

extension NotificationStateTests {
    func testOldPluginDetachCannotDisconnectNewBridge() {
        let state = NotificationState()
        let old = NSObject()
        let new = NSObject()
        state.attach(old) { _ in XCTFail("Old bridge received event") }
        var received = 0
        state.attach(new) { _ in received += 1 }
        state.detach(old)
        state.emit("notification", "new", interaction: "n")
        XCTAssertEqual(received, 1)
        state.detach(new)
        state.emit("notification", "buffered", interaction: "b")
        state.attach(old) { _ in received += 1 }
        XCTAssertEqual(received, 2)
    }
}

extension NotificationStateTests {
    func testInvalidConfigurationCannotReachFirebaseCoreException() {
        XCTAssertTrue(FirebaseConfiguration.valid(appID: "1:123456:ios:abc123def4567890", senderID: "123456"))
        for id in ["", "bogus", "1:123:android:abc", "1:123:ios:!", "1:not-a-number:ios:abc"] {
            XCTAssertFalse(FirebaseConfiguration.valid(appID: id, senderID: "123456"))
        }
        XCTAssertFalse(FirebaseConfiguration.valid(appID: "1:123:ios:abc", senderID: "invalid"))
    }
}

extension NotificationStateTests {
    func testSilentPathDoesNotDuplicateVisibleNotificationCallbacks() {
        XCTAssertNil(NotificationPayload.silent(["aps": ["alert": "Visible", "content-available": 1]]))
        XCTAssertNil(NotificationPayload.silent(["aps": ["alert": "Visible"]]))
        XCTAssertNil(NotificationPayload.silent(["custom": "not an APNs silent notification"]))
        let payload = NotificationPayload.silent(["aps": ["content-available": 1], "wasTapped": "true", "custom": "007"])
        XCTAssertEqual(payload?["wasTapped"] as? Bool, false)
        XCTAssertEqual(payload?["custom"] as? String, "007")
    }
}
