package co.nativia.passerelle.ui.components.summary.primitives

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.Dp

/** Content between two hairlines. */
@Composable
internal fun ReceiptPrimitive(line: Color, thickness: Dp, gap: Dp, modifier: Modifier = Modifier, rows: @Composable () -> Unit) {
    Column(modifier) {
        Box(Modifier.fillMaxWidth().height(thickness).background(line))
        Spacer(Modifier.height(gap))
        rows()
        Spacer(Modifier.height(gap))
        Box(Modifier.fillMaxWidth().height(thickness).background(line))
    }
}

@Composable
internal fun SummaryRowPrimitive(label: String, value: String, labelStyle: TextStyle, valueStyle: TextStyle, vertical: Dp, modifier: Modifier = Modifier) {
    Row(modifier.fillMaxWidth().padding(vertical = vertical), horizontalArrangement = Arrangement.SpaceBetween) {
        BasicText(label, style = labelStyle)
        BasicText(value, style = valueStyle)
    }
}
