package co.nativia.passerelle.ui.components.phonefield.primitives

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.OffsetMapping
import androidx.compose.ui.text.input.TransformedText
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.Dp
import co.nativia.passerelle.groupDigits

@Composable
internal fun PhoneFieldPrimitive(
    label: @Composable () -> Unit,
    prefix: String,
    value: String,
    note: String?,
    contentDescription: String,
    error: String?,
    textStyle: TextStyle,
    prefixStyle: TextStyle,
    prefixColor: Color,
    noteStyle: TextStyle,
    cursor: Color,
    well: WellAppearance,
    minHeight: Dp,
    inset: Dp,
    gap: Dp,
    groups: List<Int>,
    interaction: MutableInteractionSource,
    onValueChange: (String) -> Unit,
    onDone: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(modifier) {
        label()
        BasicTextField(
            value = value,
            onValueChange = onValueChange,
            singleLine = true,
            textStyle = textStyle,
            cursorBrush = SolidColor(cursor),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone, imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { onDone() }),
            visualTransformation = GroupedDigits(groups),
            interactionSource = interaction,
            modifier = Modifier
                .fillMaxWidth()
                .semantics {
                    this.contentDescription = contentDescription
                    if (error != null) error(error)
                },
            decorationBox = { inner ->
                Row(
                    Modifier.fillMaxWidth().heightIn(min = minHeight).wellPrimitive(well).padding(horizontal = inset),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    val color by animateColorAsState(prefixColor, tween(well.duration, easing = well.easing), label = "prefix")
                    BasicText(prefix, style = prefixStyle.copy(color = color))
                    Spacer(Modifier.width(gap))
                    Box(Modifier.weight(1f)) { inner() }
                }
            },
        )
        if (note != null) BasicText(note, Modifier.padding(top = gap), noteStyle)
    }
}

/** Shows the digits in groups while the value stays bare digits. */
private class GroupedDigits(private val groups: List<Int>) : VisualTransformation {
    override fun filter(text: AnnotatedString): TransformedText {
        val raw = text.text
        val formatted = groupDigits(raw, groups)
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
