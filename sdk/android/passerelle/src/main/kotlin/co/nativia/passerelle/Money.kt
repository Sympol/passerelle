package co.nativia.passerelle

/** Minor units per currency (ISO 4217), for the currencies mobile money uses. Others: 2. */
private val MINOR_UNITS = mapOf(
    "XAF" to 0, "XOF" to 0, "UGX" to 0, "RWF" to 0, "GNF" to 0, "BIF" to 0, "KMF" to 0, "DJF" to 0,
    "KES" to 2, "TZS" to 2, "GHS" to 2, "NGN" to 2, "ZMW" to 2, "CDF" to 2, "MWK" to 2, "ETB" to 2,
    "MZN" to 2, "EGP" to 2, "MAD" to 2, "USD" to 2, "EUR" to 2,
)

/** Currencies whose customers say "FCFA" rather than the ISO code. */
private val FCFA = setOf("XAF", "XOF")

public object Money {
    public fun minorUnits(currency: String): Int = MINOR_UNITS[currency.uppercase()] ?: 2

    /** The symbol a customer expects: FCFA for XAF and XOF, the ISO code otherwise. */
    public fun currencyLabel(currency: String): String =
        if (currency.uppercase() in FCFA) "FCFA" else currency.uppercase()

    /**
     * "15 000" for 15000 XAF, "1 500,00" for 150000 KES in French, "1,500.00" in English.
     * Groups use a narrow no-break space in French so the amount never wraps.
     */
    public fun formatAmount(amount: Long, currency: String, french: Boolean): String {
        val units = minorUnits(currency)
        val negative = amount < 0
        val abs = if (negative) -amount else amount
        var divisor = 1L
        repeat(units) { divisor *= 10 }
        val whole = abs / divisor
        val fraction = abs % divisor
        val group = if (french) ' ' else ','
        val decimal = if (french) ',' else '.'
        val grouped = whole.toString().reversed().chunked(3).joinToString(group.toString()).reversed()
        val sign = if (negative) "-" else ""
        return if (units == 0) "$sign$grouped" else "$sign$grouped$decimal${fraction.toString().padStart(units, '0')}"
    }
}
