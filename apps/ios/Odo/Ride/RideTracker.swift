import AVFoundation
import CoreLocation
import Observation
import OdoKit

/// Follows the rider along the route, also with the screen locked, and says the turns out loud.
@Observable
final class RideTracker {
    enum Signal { case searching, found, denied }

    private(set) var route: Route
    private(set) var signal = Signal.searching
    private(set) var position: LatLon?
    /// Metres per second.
    private(set) var speed = 0.0
    private(set) var guidance: Guidance?
    /// Whether the rider has been on the route yet. Before that they cannot have left it.
    private(set) var joined = false
    var muted = false {
        didSet { if muted { voice.stopSpeaking(at: .immediate) } }
    }

    let started = Date.now
    @ObservationIgnored private var announcer = TurnAnnouncer()
    @ObservationIgnored private let voice = AVSpeechSynthesizer()

    init(route: Route) {
        self.route = route
    }

    /// Runs until the task it is called in ends.
    func follow() async {
        let permission = CLServiceSession(authorization: .whenInUse)
        let background = CLBackgroundActivitySession()
        // Lowers music for a turn instead of stopping it.
        try? AVAudioSession.sharedInstance().setCategory(
            .playback, mode: .voicePrompt, options: [.duckOthers, .interruptSpokenAudioAndMixWithOthers]
        )
        defer {
            permission.invalidate()
            background.invalidate()
        }
        do {
            for try await update in CLLocationUpdate.liveUpdates(.fitness) {
                if update.authorizationDenied || update.authorizationDeniedGlobally {
                    signal = .denied
                } else if let location = update.location, location.horizontalAccuracy < 100 {
                    move(to: location)
                }
            }
        } catch {
            signal = .searching
        }
    }

    /// Goes on along another route, from where the rider is now.
    func `switch`(to next: Route) {
        route = next
        announcer = TurnAnnouncer()
        guidance = position.map { Guidance(route: next, position: $0, previous: 0) }
        joined = guidance?.offRoute == false
    }

    private func move(to location: CLLocation) {
        let position = LatLon(location.coordinate)
        // Until the rider is on the route, the nearest point of a loop may as well be its end.
        let guidance = Guidance(route: route, position: position, previous: joined ? guidance?.at ?? 0 : 0)
        if guidance.arrived, self.guidance?.arrived != true { say("You made it.") }
        if guidance.offRoute, self.guidance?.offRoute == false { say("You left the route.") }
        self.position = position
        self.guidance = guidance
        if !guidance.offRoute { joined = true }
        speed = max(0, location.speed)
        signal = .found
        if let words = announcer.announcement(for: guidance, speed: speed) { say(words) }
    }

    private func say(_ words: String) {
        guard !muted else { return }
        let utterance = AVSpeechUtterance(string: words)
        utterance.voice = AVSpeechSynthesisVoice(language: "en-GB")
        voice.speak(utterance)
    }
}
