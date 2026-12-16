package co.nativia.passerelle.ui.components.summary.variants

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import co.nativia.passerelle.ui.PasserelleTheme
import co.nativia.passerelle.ui.Space
import co.nativia.passerelle.ui.components.summary.models.PasSummaryValue
import co.nativia.passerelle.ui.components.summary.models.SummaryUiModel
import co.nativia.passerelle.ui.components.summary.primitives.ReceiptPrimitive
import co.nativia.passerelle.ui.components.summary.primitives.SummaryRowPrimitive
import co.nativia.passerelle.ui.tokens.PasSize

@Composable
internal fun SummaryReceipt(model: SummaryUiModel.Receipt, modifier: Modifier = Modifier) {
    val c = PasserelleTheme.colors
    val type = PasserelleTheme.type
    ReceiptPrimitive(line = c.line, thickness = PasSize.divider, gap = Space.s4, modifier = modifier) {
        for (row in model.rows) {
            SummaryRowPrimitive(
                label = row.label,
                value = row.value,
                labelStyle = type.caption.copy(color = c.textMuted),
                valueStyle = when (row.style) {
                    PasSummaryValue.Number -> type.mono.copy(color = c.text, fontSize = type.caption.fontSize)
                    PasSummaryValue.Strong -> type.caption.copy(color = c.text, fontWeight = FontWeight.SemiBold)
                },
                vertical = Space.s3,
            )
        }
    }
}
