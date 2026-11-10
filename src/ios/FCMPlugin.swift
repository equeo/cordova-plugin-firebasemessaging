import Cordova
import FirebaseMessaging
import UserNotifications
import UIKit

@objc(FCMPlugin)
public final class FCMPlugin: CDVPlugin {
    private var bridge: String?
    private let runtime = FCMRuntime.shared
    private var pending: [String: () -> Void] = [:]

    private func operation(_ command: CDVInvokedUrlCommand) -> (CDVPluginResult) -> Void {
        var finished = false
        var timer: DispatchWorkItem?
        let finish: (CDVPluginResult) -> Void = { [weak self] result in
            DispatchQueue.main.async {
                guard !finished else { return }
                finished = true
                timer?.cancel()
                timer = nil
                self?.pending.removeValue(forKey: command.callbackId)
                self?.send(command, result)
            }
        }
        let timeout = DispatchWorkItem {
            finish(CDVPluginResult(status: .error, messageAs:
                "FCM \(command.methodName ?? "operation") timed out after 60 seconds. Check network, APNs and Firebase configuration. The SDK operation may still complete."))
        }
        timer = timeout
        pending[command.callbackId] = {
            finish(CDVPluginResult(status: .error, messageAs: "FCM operation interrupted by WebView recreation; retry."))
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 60, execute: timeout)
        return finish
    }

    public override func pluginInitialize() {
        super.pluginInitialize()
        runtime.start()
    }
    private func send(_ command: CDVInvokedUrlCommand, _ result: CDVPluginResult) {
        commandDelegate.send(result, callbackId: command.callbackId)
    }
    private func success(_ command: CDVInvokedUrlCommand) {
        send(command, CDVPluginResult(status: .ok))
    }
    private func error(_ command: CDVInvokedUrlCommand, _ message: String) {
        send(command, CDVPluginResult(status: .error, messageAs: "FCM: \(message)"))
    }
    private func configured(_ command: CDVInvokedUrlCommand) -> Bool {
        if let failure = runtime.setupError { error(command, failure); return false }
        return true
    }
    @objc(ready:)
    func ready(_ command: CDVInvokedUrlCommand) {
        guard configured(command) else { return }
        success(command)
    }
    @objc(startJsEventBridge:)
    func startJsEventBridge(_ command: CDVInvokedUrlCommand) {
        guard configured(command) else { return }
        detach()
        bridge = command.callbackId
        let result = CDVPluginResult(status: .noResult)
        result.setKeepCallbackAs(true)
        send(command, result)
        runtime.state.attach(self) { [weak self] event in
            guard let self, let callback = self.bridge else { return }
            do {
                let data = try JSONSerialization.data(withJSONObject: [event.name, event.detail, event.id])
                let result = CDVPluginResult(status: .ok, messageAs: String(decoding: data, as: UTF8.self))
                result.setKeepCallbackAs(true)
                self.commandDelegate.send(result, callbackId: callback)
            } catch { NSLog("FCM: cannot serialize native event: %@", error.localizedDescription) }
        }
    }
    private func detach() {
        if let bridge {
            let result = CDVPluginResult(status: .noResult)
            result.setKeepCallbackAs(false)
            commandDelegate.send(result, callbackId: bridge)
            runtime.state.detach(self)
            self.bridge = nil
        }
    }
    public override func onReset() {
        detach()
        let commands = Array(pending.values)
        pending.removeAll()
        commands.forEach { $0() }
        super.onReset()
    }
    public override func dispose() { onReset(); super.dispose() }

    @objc(getToken:)
    func getToken(_ command: CDVInvokedUrlCommand) {
        guard configured(command) else { return }
        let finish = operation(command)
        Messaging.messaging().token { token, failure in
            if let failure { finish(CDVPluginResult(status: .error, messageAs: "FCM getToken: \(failure.localizedDescription)")) }
            else if let token, !token.isEmpty { finish(CDVPluginResult(status: .ok, messageAs: token)) }
            else { finish(CDVPluginResult(status: .error, messageAs: "FCM token unavailable; check APNs registration, network and Firebase setup.")) }
        }
    }
    @objc(getAPNSToken:)
    func getAPNSToken(_ command: CDVInvokedUrlCommand) {
        guard configured(command) else { return }
        guard let token = Messaging.messaging().apnsToken, !token.isEmpty else {
            error(command, "APNs token unavailable. Check Push Notifications entitlement, provisioning and device connectivity; retry after registration.")
            return
        }
        send(command, CDVPluginResult(status: .ok, messageAs: token.map { String(format: "%02x", $0) }.joined()))
    }
    @objc(getInitialPushPayload:)
    func getInitialPushPayload(_ command: CDVInvokedUrlCommand) {
        if let initial = runtime.state.initial {
            send(command, CDVPluginResult(status: .ok, messageAs: initial))
        } else { send(command, CDVPluginResult(status: .ok, messageAsMultipart: [NSNull()])) }
    }
    @objc(hasPermission:)
    func hasPermission(_ command: CDVInvokedUrlCommand) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            self.send(command, CDVPluginResult(status: .ok, messageAs: FCMRuntime.authorized(settings)))
        }
    }
    @objc(requestPushPermission:)
    func requestPushPermission(_ command: CDVInvokedUrlCommand) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { _, failure in
            if let failure { self.error(command, "requestPushPermission: \(failure.localizedDescription)"); return }
            DispatchQueue.main.async {
                UIApplication.shared.registerForRemoteNotifications()
                self.hasPermission(command)
            }
        }
    }
    @objc(deleteInstanceId:)
    func deleteInstanceId(_ command: CDVInvokedUrlCommand) {
        guard configured(command) else { return }
        let finish = operation(command)
        Messaging.messaging().deleteToken { failure in
            if let failure { finish(CDVPluginResult(status: .error, messageAs: "FCM deleteInstanceId: \(failure.localizedDescription)")) }
            else { finish(CDVPluginResult(status: .ok)) }
        }
    }
    private func topic(_ command: CDVInvokedUrlCommand, subscribe: Bool) {
        guard configured(command) else { return }
        guard let topic = command.argument(at: 0) as? String,
              topic.range(of: "^[a-zA-Z0-9-_.~%]{1,900}$", options: .regularExpression) != nil else {
            error(command, "Invalid topic. Use 1–900 characters: letters, digits, - _ . ~ % (without /topics/).")
            return
        }
        let finish = operation(command)
        let done: (Error?) -> Void = { failure in
            if let failure { finish(CDVPluginResult(status: .error, messageAs: "FCM topic \(topic): \(failure.localizedDescription)")) }
            else { finish(CDVPluginResult(status: .ok)) }
        }
        if subscribe { Messaging.messaging().subscribe(toTopic: topic, completion: done) }
        else { Messaging.messaging().unsubscribe(fromTopic: topic, completion: done) }
    }
    @objc(subscribeToTopic:)
    func subscribeToTopic(_ command: CDVInvokedUrlCommand) { topic(command, subscribe: true) }
    @objc(unsubscribeFromTopic:)
    func unsubscribeFromTopic(_ command: CDVInvokedUrlCommand) { topic(command, subscribe: false) }
    @objc(clearAllNotifications:)
    func clearAllNotifications(_ command: CDVInvokedUrlCommand) {
        UNUserNotificationCenter.current().removeAllDeliveredNotifications()
        success(command)
    }
    @objc(createNotificationChannel:)
    func createNotificationChannel(_ command: CDVInvokedUrlCommand) { success(command) }
}
