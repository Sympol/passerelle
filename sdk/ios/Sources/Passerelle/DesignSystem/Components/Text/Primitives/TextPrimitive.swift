import SwiftUI

struct TextPrimitive: View {
    /// iOS moves a word down rather than leave one alone on the last line, and SwiftUI has no
    /// switch for it. These zero-width spaces turn that off, so a title breaks where Flutter and
    /// Android break it. They take no room and are not read aloud.
    static let plainWrapping = String(repeating: "\u{200B}", count: 8)

    let text: String
    let token: PasTypeToken
    let color: Color
    let center: Bool
    let heading: Bool
    let announce: Bool

    var body: some View {
        Text(text + Self.plainWrapping)
            .pasType(token)
            .foregroundStyle(color)
            .multilineTextAlignment(center ? .center : .leading)
            .frame(maxWidth: center ? .infinity : nil, alignment: center ? .center : .leading)
            .fixedSize(horizontal: false, vertical: true)
            .accessibilityLabel(text)
            .accessibilityAddTraits(heading ? .isHeader : [])
            .modifier(Announce(enabled: announce, text: text))
    }
}

/// Reads the text aloud when it changes.
private struct Announce: ViewModifier {
    let enabled: Bool
    let text: String

    func body(content: Content) -> some View {
        if enabled {
            content.onChange(of: text) { value in
                #if canImport(UIKit)
                UIAccessibility.post(notification: .announcement, argument: value)
                #endif
            }
        } else {
            content
        }
    }
}
