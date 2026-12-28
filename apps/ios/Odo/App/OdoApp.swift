import OdoKit
import SwiftUI

@main
struct OdoApp: App {
    @State private var odo = OdoModel()

    init() {
        Typeface.register()
        UIWindow.logTouches()
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(odo)
                .font(.odo(17))
                .foregroundStyle(Palette.text)
                .tint(Palette.primary)
                .preferredColorScheme(.light)
                .task { await odo.open() }
        }
    }
}

struct RootView: View {
    @Environment(OdoModel.self) private var odo

    var body: some View {
        ZStack {
            Palette.background.ignoresSafeArea()
            switch odo.phase {
            case .opening: ProgressView()
            case .unreachable(let message): Unreachable(message: message)
            case .signedOut: WelcomeView()
            case .new: OnboardingView()
            case .ready: HomeView()
            }
        }
        .animation(.smooth(duration: 0.25), value: odo.phase)
        .onChange(of: odo.phase) { tapLog.notice("phase \(String(describing: odo.phase), privacy: .public)") }
        .onReceive(NotificationCenter.default.publisher(for: UIWindow.didBecomeKeyNotification)) { _ in
            tapLog.notice("a window becomes key")
        }
        .onReceive(NotificationCenter.default.publisher(for: UIWindow.didResignKeyNotification)) { _ in
            tapLog.notice("a window resigns key")
        }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.willResignActiveNotification)) { _ in
            tapLog.notice("the app resigns active")
        }
    }
}

private struct Unreachable: View {
    @Environment(OdoModel.self) private var odo
    let message: String

    var body: some View {
        VStack(spacing: 16) {
            Text(message).multilineTextAlignment(.center)
            WideButton("Try again") { await odo.open() }
        }
        .padding(32)
    }
}
