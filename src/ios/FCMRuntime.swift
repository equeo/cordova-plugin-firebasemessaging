import Cordova
import FirebaseCore
import FirebaseMessaging
import UIKit
import UserNotifications

// Single process coordinator, independent of the lifetime of the Cordova plugin.
public final class FCMRuntime: NSObject, UNUserNotificationCenterDelegate, MessagingDelegate {
    public static let shared = FCMRuntime()
    let state = NotificationState()
    private(set) var setupError: String?
    private var started = false
    private weak var previousNotificationDelegate: UNUserNotificationCenterDelegate?
    private weak var previousMessagingDelegate: MessagingDelegate?
    private var connectedScene = false

    public func start() {
        dispatchPrecondition(condition: .onQueue(.main))
        guard !started else { return }
        started = true
        if Bundle.main.object(forInfoDictionaryKey: "FirebaseMessagingInstallationIdEnabled") as? Bool == true {
            setupError = "FirebaseMessagingInstallationIdEnabled must remain false for the legacy FCM token API and existing message.token backends."
            return
        }
        if Bundle.main.object(forInfoDictionaryKey: "FirebaseAppDelegateProxyEnabled") as? Bool == false {
            setupError = "FirebaseAppDelegateProxyEnabled must be enabled. Remove the legacy false setting and prepare again."
            return
        }
        if FirebaseApp.app() == nil {
            guard let path = Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist"),
                  let options = FirebaseOptions(contentsOfFile: path),
                  FirebaseConfiguration.valid(appID: options.googleAppID, senderID: options.gcmSenderID),
                  let apiKey = options.apiKey, !apiKey.isEmpty,
                  let projectID = options.projectID, !projectID.isEmpty else {
                setupError = "Missing or invalid GoogleService-Info.plist. Place Firebase's file at the Cordova project root and run cordova prepare ios."
                return
            }
            guard options.bundleID == Bundle.main.bundleIdentifier else {
                setupError = "GoogleService-Info.plist BUNDLE_ID does not match this application. Download the correct Firebase configuration."
                return
            }
            FirebaseApp.configure(options: options)
        }
        let messaging = Messaging.messaging()
        previousMessagingDelegate = messaging.delegate
        messaging.delegate = self
        let center = UNUserNotificationCenter.current()
        previousNotificationDelegate = center.delegate
        center.delegate = self
        UIApplication.shared.registerForRemoteNotifications()
        for topic in ["ios", "all"] {
            messaging.subscribe(toTopic: topic) { error in
                if let error { NSLog("FCM: automatic topic %@ failed: %@", topic, error.localizedDescription) }
            }
        }
    }

    // Called by the generated scene adapter, before Cordova creates the WebView.
    public func connect(_ options: UIScene.ConnectionOptions) {
        start()
        let first = !connectedScene
        connectedScene = true
        let response = options.notificationResponse
        let value = response.flatMap { $0.actionIdentifier == UNNotificationDefaultActionIdentifier && remote($0.notification) ? normalize($0.notification, tapped: true) : nil }
        if first { state.connect(initial: value) }
        if let response, value != nil { responseEvent(response) }
    }

    // Called only when iOS supplies the optional background application callback.
    public func backgroundReceipt(_ userInfo: [AnyHashable: Any], background: Bool) {
        start()
        if background { state.connect(initial: nil) } // background process launch is not a UI tap
        guard let payload = NotificationPayload.silent(userInfo) else { return }
        let identity = (userInfo["gcm.message_id"] as? String).map { "receive:\($0)" } ?? UUID().uuidString
        state.emit("notification", payload, interaction: identity)
    }

    private func remote(_ notification: UNNotification) -> Bool {
        notification.request.trigger is UNPushNotificationTrigger
    }
    private func normalize(_ notification: UNNotification, tapped: Bool) -> [String: Any] {
        let content = notification.request.content
        return NotificationPayload.normalize(content.userInfo, title: content.title,
            subtitle: content.subtitle, body: content.body, badge: content.badge, tapped: tapped)
    }
    private func responseEvent(_ response: UNNotificationResponse) {
        guard response.actionIdentifier == UNNotificationDefaultActionIdentifier,
              remote(response.notification) else { return }
        // Same request's presentation and tap are different interactions. Repeated delegate
        // processing of the same response has an identical key (no payload hashing).
        let notification = response.notification
        let key = "tap:\(notification.request.identifier):\(notification.date.timeIntervalSince1970):\(response.actionIdentifier)"
        state.emit("notification", normalize(notification, tapped: true), interaction: key)
    }
    public func userNotificationCenter(_ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        DispatchQueue.main.async {
            if self.remote(notification) {
                let identity = (notification.request.content.userInfo["gcm.message_id"] as? String).map { "receive:\($0)" }
                    ?? "receive:\(notification.request.identifier):\(notification.date.timeIntervalSince1970)"
                self.state.emit("notification", self.normalize(notification, tapped: false), interaction: identity)
                // Coexisting delegate still receives the callback, but cannot cause an FCM banner.
                self.previousNotificationDelegate?.userNotificationCenter?(center, willPresent: notification, withCompletionHandler: { _ in })
                completionHandler([])
            } else if let delegate = self.previousNotificationDelegate,
                      delegate.responds(to: #selector(UNUserNotificationCenterDelegate.userNotificationCenter(_:willPresent:withCompletionHandler:))) {
                delegate.userNotificationCenter?(center, willPresent: notification, withCompletionHandler: completionHandler)
            } else { completionHandler([]) }
        }
    }
    public func userNotificationCenter(_ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse, withCompletionHandler completionHandler: @escaping () -> Void) {
        DispatchQueue.main.async {
            self.responseEvent(response)
            if let delegate = self.previousNotificationDelegate,
               delegate.responds(to: #selector(UNUserNotificationCenterDelegate.userNotificationCenter(_:didReceive:withCompletionHandler:))) {
                delegate.userNotificationCenter?(center, didReceive: response, withCompletionHandler: completionHandler)
            } else { completionHandler() }
        }
    }
    public func userNotificationCenter(_ center: UNUserNotificationCenter, openSettingsFor notification: UNNotification?) {
        previousNotificationDelegate?.userNotificationCenter?(center, openSettingsFor: notification)
    }
    public func messaging(_ messaging: Messaging, didReceiveRegistrationToken fcmToken: String?) {
        DispatchQueue.main.async {
            if let token = fcmToken, !token.isEmpty { self.state.emit("tokenRefresh", token) }
            self.previousMessagingDelegate?.messaging?(messaging, didReceiveRegistrationToken: fcmToken)
        }
    }
    static func authorized(_ settings: UNNotificationSettings) -> Bool {
        switch settings.authorizationStatus {
        case .authorized, .provisional, .ephemeral: return true
        default: return false
        }
    }
}

// SceneDelegate in the host derives from this class. Custom overrides must call super.
@objc(FCMSceneDelegate)
open class FCMSceneDelegate: CDVSceneDelegate {
    open override func scene(_ scene: UIScene, willConnectTo session: UISceneSession,
                             options connectionOptions: UIScene.ConnectionOptions) {
        FCMRuntime.shared.connect(connectionOptions)
        super.scene(scene, willConnectTo: session, options: connectionOptions)
    }
}

// Cordova 8 exposes CDVAppDelegate as its application lifecycle extension point.
// The base class has no remote-fetch implementation. A host override must forward
// here explicitly; we do not replace host implementations or swizzle selectors.
extension CDVAppDelegate {
    @objc(application:didReceiveRemoteNotification:fetchCompletionHandler:)
    public func fcm_receiveRemoteNotification(_ application: UIApplication,
        userInfo: [AnyHashable: Any], completion: @escaping (UIBackgroundFetchResult) -> Void) {
        DispatchQueue.main.async {
            FCMRuntime.shared.backgroundReceipt(userInfo, background: application.applicationState == .background)
            completion(.noData)
        }
    }
}
