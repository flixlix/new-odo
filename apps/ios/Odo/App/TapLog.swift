import OSLog
import SwiftUI

/// Temporary: finds out where a tap gets lost. Goes before the merge.
let tapLog = Logger(subsystem: "bike.odo.app", category: "taps")

extension UIWindow {
    static func logTouches() {
        guard
            let original = class_getInstanceMethod(UIWindow.self, #selector(UIWindow.sendEvent(_:))),
            let logged = class_getInstanceMethod(UIWindow.self, #selector(UIWindow.logAndSendEvent(_:)))
        else { return }
        method_exchangeImplementations(original, logged)
    }

    @objc func logAndSendEvent(_ event: UIEvent) {
        for touch in event.allTouches ?? [] {
            let place = touch.location(in: nil)
            tapLog.notice("touch phase \(touch.phase.rawValue, privacy: .public) at \(Int(place.x), privacy: .public),\(Int(place.y), privacy: .public)")
        }
        logAndSendEvent(event)
    }
}
