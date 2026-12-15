import SwiftUI

/// Primary: minor corner top leading. Secondary: its mirror, bottom trailing.
struct ButtonFilled: View {
    let label: String
    let enabled: Bool
    let primary: Bool
    let onTap: () -> Void
    @PasColors private var colors

    var body: some View {
        ButtonPrimitive(
            label: label,
            enabled: enabled,
            token: PasTypeTokens.button,
            content: primary ? colors.onPrimary : colors.onSecondary,
            background: primary ? colors.primary : colors.secondary,
            corners: primary ? PasShapes.button : PasShapes.buttonSecondary,
            minHeight: PasSize.control,
            padding: EdgeInsets(top: 0, leading: PasSpace.s6, bottom: 0, trailing: PasSpace.s6),
            disabledOpacity: PasAlpha.disabled,
            expand: true,
            onTap: onTap
        )
    }
}

struct ButtonQuiet: View {
    let label: String
    let enabled: Bool
    let onTap: () -> Void
    @PasColors private var colors

    var body: some View {
        ButtonPrimitive(
            label: label,
            enabled: enabled,
            token: PasTypeTokens.button,
            content: colors.textMuted,
            background: nil,
            corners: PasShapes.buttonSecondary,
            minHeight: 0,
            padding: EdgeInsets(top: PasSpace.s4, leading: PasSpace.s4, bottom: PasSpace.s4, trailing: PasSpace.s4),
            disabledOpacity: PasAlpha.disabled,
            expand: false,
            onTap: onTap
        )
    }
}
