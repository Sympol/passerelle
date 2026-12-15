import SwiftUI

struct AmountPrimitive: View {
    /// Martian Mono has no narrow no-break space: the gap between digit groups ("15 000") is
    /// laid out here, 0.3 em as on Flutter and Android, instead of a fallback font's glyph.
    static let groupGapEm: CGFloat = 0.3

    let figures: String
    let unit: String
    let label: String
    let figuresToken: PasTypeToken
    let unitToken: PasTypeToken
    let figuresColor: Color
    let unitColor: Color
    let gap: CGFloat
    let unitLift: CGFloat

    var body: some View {
        HStack(alignment: .bottom, spacing: gap) {
            HStack(spacing: figuresToken.size * Self.groupGapEm) {
                ForEach(Array(figures.split(separator: "\u{202F}").enumerated()), id: \.offset) { _, group in
                    Text(String(group)).pasType(figuresToken).foregroundStyle(figuresColor)
                }
            }
            Text(unit).pasType(unitToken).foregroundStyle(unitColor).padding(.bottom, unitLift)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
    }
}
