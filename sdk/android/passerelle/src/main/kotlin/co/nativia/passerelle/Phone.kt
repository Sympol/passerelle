package co.nativia.passerelle

import androidx.compose.runtime.Immutable

/** A country the sheet offers, with its calling code and the operators that work there. */
@Immutable
public data class Country(
    /** ISO 3166-1 alpha-2, e.g. "CM". */
    val code: String,
    val callingCode: String,
    /** Digits of a national number, without the calling code. */
    val nationalLength: Int,
    val operators: List<Operator>,
    /** Spaces to show while typing, e.g. [1, 2, 2, 2, 2] for "6 70 00 00 00". */
    val groups: List<Int>,
) {
    public companion object {
        public val Cameroon: Country = Country("CM", "237", 9, listOf(Operator.MtnMomo, Operator.OrangeMoney), listOf(1, 2, 2, 2, 2))
        public val IvoryCoast: Country =
            Country("CI", "225", 10, listOf(Operator.OrangeMoney, Operator.MtnMomo, Operator.Wave, Operator.MoovMoney), listOf(2, 2, 2, 2, 2))
        public val Senegal: Country = Country("SN", "221", 9, listOf(Operator.OrangeMoney, Operator.Wave), listOf(2, 3, 2, 2))
        public val Kenya: Country = Country("KE", "254", 9, listOf(Operator.Mpesa, Operator.AirtelMoney), listOf(3, 3, 3))

        public val All: List<Country> = listOf(Cameroon, IvoryCoast, Senegal, Kenya)
    }
}

/** Puts a space between groups: "670" in [1, 2, 2] is "6 70". Digits past the last group stay together. */
internal fun groupDigits(digits: String, groups: List<Int>): String {
    val out = StringBuilder()
    var i = 0
    for (g in groups) {
        if (i >= digits.length) break
        if (out.isNotEmpty()) out.append(' ')
        out.append(digits, i, minOf(i + g, digits.length))
        i += g
    }
    if (i < digits.length) out.append(digits, i, digits.length)
    return out.toString()
}

public object Phone {
    /** Keeps the digits a customer typed, dropping a leading 0 trunk prefix the operator does not want. */
    public fun digits(input: String, country: Country): String {
        var d = input.filter { it.isDigit() }
        if (d.startsWith(country.callingCode) && d.length > country.nationalLength) d = d.removePrefix(country.callingCode)
        if (country.code == "KE" && d.length == 10 && d.startsWith("0")) d = d.drop(1)
        return d.take(country.nationalLength)
    }

    public fun isComplete(digits: String, country: Country): Boolean = digits.length == country.nationalLength

    /** "+237670000000". */
    public fun e164(digits: String, country: Country): String = "+${country.callingCode}$digits"

    /** "6 70 00 00 00": the national number grouped the way people read it aloud. */
    public fun format(digits: String, country: Country): String = groupDigits(digits, country.groups)

    /** Guesses the operator where prefixes are fixed (Cameroon, Côte d'Ivoire), as the server does. */
    public fun detectOperator(digits: String, country: Country): Operator? {
        if (country.code == "CM" && digits.length >= 3) {
            val p2 = digits.take(2).toInt()
            val p3 = digits.take(3).toInt()
            if (p2 == 67 || p3 in 650..654 || p3 in 680..684) return Operator.MtnMomo
            if (p2 == 69 || p3 in 655..659 || p3 in 685..689) return Operator.OrangeMoney
        }
        if (country.code == "CI" && digits.length >= 2) {
            return when (digits.take(2)) {
                "01" -> Operator.MoovMoney
                "05" -> Operator.MtnMomo
                "07" -> Operator.OrangeMoney
                else -> null
            }
        }
        return null
    }
}
