package co.nativia.passerelle.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.OffsetMapping
import androidx.compose.ui.text.input.TransformedText
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import co.nativia.passerelle.Country
import co.nativia.passerelle.Money
import co.nativia.passerelle.Operator
import co.nativia.passerelle.Phone

@Composable
internal fun Text(text: String, style: TextStyle, color: Color = PasserelleTheme.colors.text, modifier: Modifier = Modifier, align: TextAlign? = null) {
    BasicText(text, modifier, style.copy(color = color, textAlign = align ?: style.textAlign))
}

private const val GROUP_GAP_EM = 0.3f

/** "15 000 FCFA": the figures in Martian Mono, the unit smaller and muted. */
@Composable
internal fun AmountText(amount: Long, currency: String, french: Boolean, modifier: Modifier = Modifier, style: TextStyle = PasserelleTheme.type.amount) {
    val c = PasserelleTheme.colors
    val figures = Money.formatAmount(amount, currency, french)
    val unit = Money.currencyLabel(currency)
    Row(modifier.semantics(mergeDescendants = true) { contentDescription = "$figures $unit" }, verticalAlignment = Alignment.Bottom) {
        // Martian Mono has no narrow no-break space: the gap between digit groups is laid out
        // here, the same 0.3 em as on Flutter and iOS, instead of a fallback font's glyph.
        figures.split('\u202F').forEachIndexed { i, group ->
            if (i > 0) Spacer(Modifier.width(with(LocalDensity.current) { (style.fontSize * GROUP_GAP_EM).toDp() }))
            Text(group, style)
        }
        Spacer(Modifier.width(Space.s4))
        Text(unit, PasserelleTheme.type.lead.copy(fontWeight = FontWeight.Medium), c.textMuted, Modifier.padding(bottom = 4.dp))
    }
}

/** Primary: minor corner top left. Secondary: its mirror, bottom right. */
@Composable
internal fun PasButton(
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    primary: Boolean = true,
    enabled: Boolean = true,
) {
    val c = PasserelleTheme.colors
    val shape = if (primary) Shapes.button else Shapes.buttonSecondary
    val bg = if (primary) c.primary else c.secondary
    val fg = if (primary) c.onPrimary else c.onSecondary
    Box(
        modifier
            .heightIn(min = Space.s8)
            .clip(shape)
            .background(bg)
            .alpha(if (enabled) 1f else 0.45f)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .padding(horizontal = Space.s6),
        contentAlignment = Alignment.Center,
    ) {
        Text(label, PasserelleTheme.type.button, fg, align = TextAlign.Center)
    }
}

/**
 * A soft well with the minor corner bottom left. On focus it turns to the surface colour and a
 * 2dp cobalt ring grows in; on error the ring is red and the field nudges once, 3dp, in 377ms.
 * Compose follows the system animation scale, so "remove animations" stills all of it.
 */
@Composable
private fun Modifier.well(focused: Boolean, error: Boolean): Modifier {
    val c = PasserelleTheme.colors
    val spec = tween<Color>(130, easing = EaseOut)
    val bg by animateColorAsState(if (error) c.dangerSurface else if (focused) c.surface else c.well, spec, label = "bg")
    val ring by animateColorAsState(if (error) c.danger else if (focused) c.focus else c.focus.copy(alpha = 0f), spec, label = "ring")
    val width by animateDpAsState(if (error) 1.5.dp else if (focused) 2.dp else 0.dp, tween(130, easing = EaseOut), label = "width")
    val nudge = remember { Animatable(0f) }
    LaunchedEffect(error) {
        if (error) {
            for (x in listOf(-3f, 3f, -1f, 0f)) nudge.animateTo(x, tween(94, easing = EaseOut))
        }
    }
    return this
        .graphicsLayer { translationX = nudge.value * density }
        .clip(Shapes.input)
        .background(bg)
        .border(width, ring, Shapes.input)
}

private val EaseOut = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)

@Composable
internal fun FieldLabel(text: String, focused: Boolean = false, error: Boolean = false) {
    val c = PasserelleTheme.colors
    val color by animateColorAsState(if (error) c.danger else if (focused) c.focus else c.text, tween(130, easing = EaseOut), label = "label")
    Text(text, PasserelleTheme.type.label, color, Modifier.padding(bottom = Space.s4))
}

/**
 * The phone number field: the calling code sits inside the well, on the same 21dp inset as the
 * value, and the digits are grouped the way people read them ("6 70 00 00 00").
 */
@Composable
internal fun PhoneField(
    label: String,
    country: Country,
    digits: String,
    onChange: (String) -> Unit,
    onDone: () -> Unit,
    hint: String?,
    error: String?,
    modifier: Modifier = Modifier,
) {
    val c = PasserelleTheme.colors
    val interaction = remember { MutableInteractionSource() }
    val focused by interaction.collectIsFocusedAsState()
    Column(modifier) {
        FieldLabel(label, focused, error != null)
        BasicTextField(
            value = digits,
            onValueChange = onChange,
            singleLine = true,
            textStyle = PasserelleTheme.type.field.copy(color = c.text),
            cursorBrush = SolidColor(c.focus),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone, imeAction = ImeAction.Done),
            keyboardActions = androidx.compose.foundation.text.KeyboardActions(onDone = { onDone() }),
            visualTransformation = GroupedPhone(country),
            interactionSource = interaction,
            modifier = Modifier
                .fillMaxWidth()
                .semantics {
                    contentDescription = "$label, +${country.callingCode}"
                    if (error != null) error(error)
                },
            decorationBox = { inner ->
                Row(
                    Modifier.fillMaxWidth().heightIn(min = Space.s8).well(focused, error != null).padding(horizontal = Space.s6),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    val prefix by animateColorAsState(if (focused || digits.isNotEmpty()) c.text else c.textMuted, tween(130, easing = EaseOut), label = "prefix")
                    Text("+${country.callingCode}", PasserelleTheme.type.field, prefix)
                    Spacer(Modifier.width(Space.s4))
                    Box(Modifier.weight(1f)) { inner() }
                }
            },
        )
        val note = error ?: hint
        if (note != null) {
            Text(note, PasserelleTheme.type.caption.copy(fontWeight = if (error != null) FontWeight.Medium else FontWeight.Normal), if (error != null) c.danger else c.textMuted, Modifier.padding(top = Space.s4))
        }
    }
}

private class GroupedPhone(private val country: Country) : VisualTransformation {
    override fun filter(text: AnnotatedString): TransformedText {
        val raw = text.text
        val formatted = Phone.format(raw, country)
        // Map each digit to its position once the spaces are in.
        val toFormatted = IntArray(raw.length + 1)
        var j = 0
        for (i in raw.indices) {
            while (j < formatted.length && formatted[j] == ' ') j++
            toFormatted[i] = j
            j++
        }
        toFormatted[raw.length] = formatted.length
        val mapping = object : OffsetMapping {
            override fun originalToTransformed(offset: Int) = toFormatted[offset.coerceIn(0, raw.length)]
            override fun transformedToOriginal(offset: Int) = formatted.take(offset.coerceIn(0, formatted.length)).count { it != ' ' }
        }
        return TransformedText(AnnotatedString(formatted), mapping)
    }
}

/** The operators, two per row: the symbol in the operator's colour, the name, a cobalt ring once chosen. */
@Composable
internal fun OperatorChoice(operators: List<Operator>, selected: Operator?, onSelect: (Operator) -> Unit, modifier: Modifier = Modifier) {
    val c = PasserelleTheme.colors
    Column(modifier, verticalArrangement = Arrangement.spacedBy(Space.s4)) {
        for (row in operators.chunked(2)) {
            Row(horizontalArrangement = Arrangement.spacedBy(Space.s4)) {
                for (op in row) {
                    val on = op == selected
                    Row(
                        Modifier
                            .weight(1f)
                            .heightIn(min = Space.s8)
                            .clip(Shapes.input)
                            .background(if (on) c.surface else c.well)
                            .then(if (on) Modifier.border(2.dp, c.focus, Shapes.input) else Modifier)
                            .selectable(on, role = Role.RadioButton, onClick = { onSelect(op) })
                            .padding(horizontal = Space.s5),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        val logo = LocalOperatorLogo.current
                        if (logo != null) {
                            logo(op, 34.dp)
                        } else {
                            Box(Modifier.size(34.dp).clip(Shapes.badge).background(if (on) c.well else c.surface)) {
                                NeutralOperatorMark(op, 34.dp)
                            }
                        }
                        Spacer(Modifier.width(Space.s4))
                        Text(op.displayName, PasserelleTheme.type.field.copy(fontWeight = if (on) FontWeight.SemiBold else FontWeight.Medium))
                    }
                }
                if (row.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
}

/** A line of the summary: muted label left, value right, numbers in mono. */
@Composable
internal fun SummaryRow(label: String, value: String, mono: Boolean = false) {
    val c = PasserelleTheme.colors
    Row(Modifier.fillMaxWidth().padding(vertical = Space.s3), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, PasserelleTheme.type.caption, c.textMuted)
        Text(value, if (mono) PasserelleTheme.type.mono.copy(fontSize = PasserelleTheme.type.caption.fontSize) else PasserelleTheme.type.caption.copy(fontWeight = FontWeight.SemiBold))
    }
}
