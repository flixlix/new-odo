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

/// Satoshi for words and Fira Code for numbers. Both come from `pnpm ios:fonts`;
/// without them the app looks right in San Francisco.
enum Typeface {
    private static var hasText = false
    private static var hasNumbers = false

    static func register() {
        let fonts = ["otf", "ttf"].flatMap { type in
            Bundle.main.urls(forResourcesWithExtension: type, subdirectory: nil) ?? []
        }
        for font in fonts {
            CTFontManagerRegisterFontsForURL(font as CFURL, .process, nil)
        }
        hasText = UIFont(name: "Satoshi-Medium", size: 17) != nil
        hasNumbers = UIFont(name: "FiraCode-Regular", size: 17) != nil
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

    static func numbers(_ size: CGFloat, style: Font.TextStyle) -> Font {
        hasNumbers
            ? .custom("FiraCode-Regular", size: size, relativeTo: style)
            : .system(size: size, design: .monospaced)
    }
}

extension Font {
    static func odo(_ size: CGFloat, bold: Bool = false, style: TextStyle = .body) -> Font {
        Typeface.text(size, bold: bold, style: style)
    }

    static func numbers(_ size: CGFloat, style: TextStyle = .body) -> Font {
        Typeface.numbers(size, style: style)
    }
}

extension View {
    func floating() -> some View {
        // As one shape, or everything drawn inside would get a shadow of its own.
        compositingGroup().shadow(color: .black.opacity(0.14), radius: 12, y: 5)
    }

    /// White, rounded and outlined, like the cards in the design.
    func card(radius: CGFloat = 24) -> some View {
        background(Palette.surface, in: .rect(cornerRadius: radius))
            .overlay { RoundedRectangle(cornerRadius: radius).strokeBorder(Palette.line) }
    }
}
