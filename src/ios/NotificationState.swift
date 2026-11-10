import Foundation

// Accessed only on the main queue. Process state survives plugin/WebView recreation.
final class NotificationState {
    struct Event {
        let name: String
        let detail: Any
        let id: String
    }
    private(set) var initial: [String: Any]?
    private(set) var connected = false
    private var queue: [Event] = []
    private var seen: [String] = []
    var sink: ((Event) -> Void)? {
        didSet { drain() }
    }
    private weak var owner: AnyObject?
    func attach(_ owner: AnyObject, sink: @escaping (Event) -> Void) {
        self.owner = owner
        self.sink = sink
    }
    func detach(_ owner: AnyObject) {
        guard self.owner === owner else { return }
        self.sink = nil
        self.owner = nil
    }
    let capacity: Int
    init(capacity: Int = 64) { self.capacity = capacity }

    func connect(initial payload: [String: Any]?) {
        guard !connected else { return }
        connected = true
        initial = payload
    }

    func emit(_ name: String, _ detail: Any, interaction: String = UUID().uuidString) {
        guard !seen.contains(interaction) else { return }
        seen.append(interaction)
        if seen.count > 128 { seen.removeFirst() }
        let event = Event(name: name, detail: detail, id: interaction)
        if let sink { sink(event) } else {
            if queue.count == capacity { queue.removeFirst() }
            queue.append(event)
        }
    }
    private func drain() {
        guard let sink else { return }
        let pending = queue
        queue.removeAll()
        for event in pending { sink(event) }
    }
}

enum NotificationPayload {
    static func silent(_ userInfo: [AnyHashable: Any]) -> [String: Any]? {
        guard let aps = userInfo["aps"] as? [String: Any],
              (aps["content-available"] as? NSNumber)?.boolValue == true,
              aps["alert"] == nil else { return nil }
        var result: [String: Any] = [:]
        for (key, value) in userInfo { if let key = key as? String { result[key] = value } }
        result["wasTapped"] = false
        return result
    }

    static func normalize(_ userInfo: [AnyHashable: Any], title: String,
                          subtitle: String, body: String, badge: NSNumber?, tapped: Bool) -> [String: Any] {
        var result: [String: Any] = [:]
        for (key, value) in userInfo { if let key = key as? String { result[key] = value } }
        if result["title"] == nil { result["title"] = title }
        if result["subtitle"] == nil { result["subtitle"] = subtitle }
        if result["body"] == nil { result["body"] = body }
        if result["badge"] == nil, let badge { result["badge"] = badge }
        result["wasTapped"] = tapped
        return result
    }
}
