package co.nativia.passerelle.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import co.nativia.passerelle.R
import co.nativia.passerelle.ui.tokens.PasAlpha

/** Colours of the Passerelle design system (packages/tokens). One colour, one meaning. */
@Immutable
public data class PasserelleColors(
    val bg: Color,
    val surface: Color,
    val text: Color,
    val textMuted: Color,
    val line: Color,
    val lineStrong: Color,
    val primary: Color,
    val onPrimary: Color,
    val secondary: Color,
    val onSecondary: Color,
    val focus: Color,
    val focusHalo: Color,
    val success: Color,
    val successSurface: Color,
    val pending: Color,
    val pendingSurface: Color,
    val danger: Color,
    val dangerSurface: Color,
    val scrim: Color,
) {
    /** The field well: a tint of the text colour, so it reads on any surface. */
    val well: Color get() = text.copy(alpha = PasAlpha.well)

    public companion object {
        public val Light: PasserelleColors = PasserelleColors(
            bg = Color(0xFFF8FAFC), surface = Color(0xFFFFFFFF), text = Color(0xFF14181D), textMuted = Color(0xFF4E5867),
            line = Color(0xFFE9EDF2), lineStrong = Color(0xFFD7DDE5), primary = Color(0xFF1D4EF5), onPrimary = Color(0xFFFFFFFF),
            secondary = Color(0xFFEEF2F6), onSecondary = Color(0xFF14181D), focus = Color(0xFF1D4EF5), focusHalo = Color(0xFFE3EAFF),
            success = Color(0xFF0D5E39), successSurface = Color(0xFFE3F3EA), pending = Color(0xFF2F3947), pendingSurface = Color(0xFFE8ECF2),
            danger = Color(0xFF921D14), dangerSurface = Color(0xFFFDECEA), scrim = Color(0x5C14181D),
        )
        public val Dark: PasserelleColors = PasserelleColors(
            bg = Color(0xFF0B0E11), surface = Color(0xFF14181D), text = Color(0xFFF8FAFC), textMuted = Color(0xFFB3BCC8),
            line = Color(0xFF252B33), lineStrong = Color(0xFF39414D), primary = Color(0xFF8FA9FF), onPrimary = Color(0xFF0B0E11),
            secondary = Color(0xFF252B33), onSecondary = Color(0xFFF8FAFC), focus = Color(0xFF8FA9FF), focusHalo = Color(0xFF0C1D55),
            success = Color(0xFF7CCBA2), successSurface = Color(0xFF0A2A1B), pending = Color(0xFFA9B5C6), pendingSurface = Color(0xFF161C25),
            danger = Color(0xFFF4A097), dangerSurface = Color(0xFF3A0E0A), scrim = Color(0x80000000),
        )
    }
}

/** Fibonacci spacing: 5, 8, 13, 21, 34, 55, 89. */
public object Space {
    public val s3: Dp = 5.dp
    public val s4: Dp = 8.dp
    public val s5: Dp = 13.dp
    public val s6: Dp = 21.dp
    public val s7: Dp = 34.dp
    public val s8: Dp = 55.dp
    public val s9: Dp = 89.dp
}

/**
 * Les deux rives: three major corners and one minor corner, in a ratio close to phi squared.
 * Never four equal corners. Buttons mirror each other: the primary has its minor corner top left.
 */
public object Shapes {
    public val input: RoundedCornerShape = RoundedCornerShape(topStart = 13.dp, topEnd = 13.dp, bottomEnd = 13.dp, bottomStart = 5.dp)
    public val badge: RoundedCornerShape = RoundedCornerShape(topStart = 13.dp, topEnd = 13.dp, bottomEnd = 13.dp, bottomStart = 3.dp)
    public val button: RoundedCornerShape = RoundedCornerShape(topStart = 8.dp, topEnd = 21.dp, bottomEnd = 21.dp, bottomStart = 21.dp)
    public val buttonSecondary: RoundedCornerShape = RoundedCornerShape(topStart = 21.dp, topEnd = 21.dp, bottomEnd = 8.dp, bottomStart = 21.dp)
    public val card: RoundedCornerShape = RoundedCornerShape(topStart = 21.dp, topEnd = 21.dp, bottomEnd = 21.dp, bottomStart = 8.dp)
    /** A bottom sheet: the top corners only, the minor one on the left. */
    public val sheet: RoundedCornerShape = RoundedCornerShape(topStart = 13.dp, topEnd = 34.dp)
}

/** Lexend sets every word; Martian Mono sets amounts, numbers and references. Both SIL OFL. */
public object Fonts {
    public val sans: FontFamily = FontFamily(
        Font(R.font.pas_lexend_regular, FontWeight.Normal),
        Font(R.font.pas_lexend_medium, FontWeight.Medium),
        Font(R.font.pas_lexend_semibold, FontWeight.SemiBold),
        Font(R.font.pas_lexend_bold, FontWeight.Bold),
    )
    public val mono: FontFamily = FontFamily(
        Font(R.font.pas_martian_mono_regular, FontWeight.Normal),
        Font(R.font.pas_martian_mono_medium, FontWeight.Medium),
    )
}

/** The type scale: sqrt(phi) steps from 15sp. */
@Immutable
public data class PasserelleType(
    val caption: TextStyle = TextStyle(fontFamily = Fonts.sans, fontSize = 12.sp, lineHeight = 18.sp),
    val label: TextStyle = TextStyle(fontFamily = Fonts.sans, fontSize = 12.sp, lineHeight = 16.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.01.em),
    val body: TextStyle = TextStyle(fontFamily = Fonts.sans, fontSize = 15.sp, lineHeight = 22.sp),
    val field: TextStyle = TextStyle(fontFamily = Fonts.sans, fontSize = 16.sp, lineHeight = 20.sp, fontWeight = FontWeight.Medium),
    val lead: TextStyle = TextStyle(fontFamily = Fonts.sans, fontSize = 19.sp, lineHeight = 26.sp),
    val title: TextStyle = TextStyle(fontFamily = Fonts.sans, fontSize = 24.sp, lineHeight = 29.sp, fontWeight = FontWeight.SemiBold, letterSpacing = (-0.02).em),
    val button: TextStyle = TextStyle(fontFamily = Fonts.sans, fontSize = 16.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold),
    val amount: TextStyle = TextStyle(fontFamily = Fonts.mono, fontSize = 39.sp, lineHeight = 44.sp, fontWeight = FontWeight.Medium, letterSpacing = (-0.03).em),
    val mono: TextStyle = TextStyle(fontFamily = Fonts.mono, fontSize = 13.sp, lineHeight = 18.sp),
)

internal val LocalColors = staticCompositionLocalOf { PasserelleColors.Light }
internal val LocalType = staticCompositionLocalOf { PasserelleType() }

public object PasserelleTheme {
    public val colors: PasserelleColors @Composable get() = LocalColors.current
    public val type: PasserelleType @Composable get() = LocalType.current
}

/** Wrap the sheet in your own colours if you need to; it follows the system theme by default. */
@Composable
public fun PasserelleTheme(
    colors: PasserelleColors = if (isSystemInDarkTheme()) PasserelleColors.Dark else PasserelleColors.Light,
    type: PasserelleType = PasserelleType(),
    content: @Composable () -> Unit,
) {
    CompositionLocalProvider(LocalColors provides colors, LocalType provides type, content = content)
}
