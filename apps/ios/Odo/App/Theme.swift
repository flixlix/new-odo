import CoreText
import SwiftUI
import UIKit

nonisolated extension Color {
    /// `#RRGGBB`, the way colours travel in the API and the design tokens.
    init(hex: String) {
        let value = UInt32(hex.trimmingCharacters(in: ["#"]), radix: 16) ?? 0
        self.init(
            .sRGB,
            red: Double(value >> 16 & 0xFF) / 255,
            green: Double(value >> 8 & 0xFF) / 255,
            blue: Double(value & 0xFF) / 255
        )
    }

    /// `#RRGGBB`, for the map.
    var css: String {
        let color = resolve(in: EnvironmentValues())
        let parts = [color.red, color.green, color.blue].map { Int((max(0, min(1, $0)) * 255).rounded()) }
        return "#" + parts.map { String(format: "%02X", $0) }.joined()
    }
}

/// Satoshi for everything. It comes from `pnpm ios:fonts`; without it the app looks right in San Francisco.
enum Typeface {
    private static var hasText = false

    static func register() {
        let fonts = ["otf", "ttf"].flatMap { type in
            Bundle.main.urls(forResourcesWithExtension: type, subdirectory: nil) ?? []
        }
        for font in fonts {
            CTFontManagerRegisterFontsForURL(font as CFURL, .process, nil)
        }
        hasText = UIFont(name: "Satoshi-Medium", size: 17) != nil
        styleBars()
    }

    /// Titles and segmented controls are drawn by UIKit, which does not know the font of the views around them.
    private static func styleBars() {
        let color = UIColor(Palette.text)
        if let title = UIFont(name: "Satoshi-Bold", size: 17), let large = UIFont(name: "Satoshi-Bold", size: 32) {
            UINavigationBar.appearance().titleTextAttributes = [.font: title, .foregroundColor: color]
            UINavigationBar.appearance().largeTitleTextAttributes = [.font: large, .foregroundColor: color]
        }
        if let segment = UIFont(name: "Satoshi-Medium", size: 14) {
            UISegmentedControl.appearance().setTitleTextAttributes([.font: segment], for: .normal)
        }
    }

    static func text(_ size: CGFloat, bold: Bool, style: Font.TextStyle) -> Font {
        hasText
            ? .custom(bold ? "Satoshi-Bold" : "Satoshi-Medium", size: size, relativeTo: style)
            : .system(size: size, weight: bold ? .bold : .medium)
    }
}

extension Font {
    static func odo(_ size: CGFloat, bold: Bool = false, style: TextStyle = .body) -> Font {
        Typeface.text(size, bold: bold, style: style)
    }

    /// Digits of one width, so that a changing number moves nothing.
    static func numbers(_ size: CGFloat, bold: Bool = false, style: TextStyle = .body) -> Font {
        Typeface.text(size, bold: bold, style: style).monospacedDigit()
    }
}

extension View {
    func floating() -> some View {
        // As one shape, or everything drawn inside would get a shadow of its own.
        compositingGroup().shadow(color: .black.opacity(0.14), radius: 12, y: 5)
    }

    /// Lets a page that scrolls below something else fade out at its edges instead of being cut.
    func fadingEdges(bottom: CGFloat = 0) -> some View {
        mask {
            VStack(spacing: 0) {
                LinearGradient(colors: [.clear, .black], startPoint: .top, endPoint: .bottom).frame(height: 12)
                Color.black
                LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .bottom).frame(height: bottom)
            }
            // At the top, the safe area ends below the title of the page, which is where the fade belongs.
            .ignoresSafeArea(edges: [.horizontal, .bottom])
        }
    }

    /// A group on a page. White on the canvas is enough to see where it ends.
    func card(radius: CGFloat = 24) -> some View {
        background {
            RoundedRectangle(cornerRadius: radius)
                .fill(Palette.surface)
                .shadow(color: .black.opacity(0.06), radius: 1.5, y: 1)
        }
    }

    /// The frame of something to type into.
    func field() -> some View {
        padding(.horizontal, 16)
            .frame(minHeight: 52)
            .background(Palette.surface, in: .rect(cornerRadius: 16))
            .overlay { RoundedRectangle(cornerRadius: 16).strokeBorder(Color(hex: "#CFD7D1")) }
    }
}
