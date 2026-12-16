package co.nativia.passerelle

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** The three layers of every component of the sheet, checked on the sources: Kotlin has no visibility for a folder. */
class LayersTest {
    private val root = File("src/main/kotlin/co/nativia/passerelle/ui/components")
    private val components = root.listFiles { f -> f.isDirectory }!!.sortedBy { it.name }
    private fun File.sources() = walk().filter { it.extension == "kt" }
    private fun File.imports() = readLines().filter { it.startsWith("import ") }.map { it.removePrefix("import ") }

    private fun assertNone(rule: String, offenders: List<String>) = assertEquals(rule, emptyList<String>(), offenders)

    @Test fun everyComponentHasItsLayers() {
        assertTrue("components in ${root.absolutePath}", components.size >= 10)
        for (c in components) {
            assertTrue("${c.name}: one entry", c.listFiles()!!.count { it.isFile && it.name.startsWith("Pas") } == 1)
            for (layer in listOf("models", "variants", "primitives")) assertTrue("${c.name}: $layer", File(c, layer).sources().any())
        }
    }

    @Test fun aComponentUsesAnotherThroughItsEntryAndModels() = assertNone(
        "imports of another component's variants or primitives",
        components.flatMap { c ->
            c.sources().flatMap { f -> f.imports().filter { Regex("""\.components\.(?!${c.name}\.)\w+\.(variants|primitives)\.""").containsMatchIn(it) }.map { "${f.name}: $it" } }
        },
    )

    @Test fun primitivesReadNoToken() = assertNone(
        "tokens, theme or raw colours in a primitive",
        components.flatMap { c ->
            File(c, "primitives").sources().filter { Regex("""PasserelleTheme|\b(Space|Shapes|Fonts|PasSize|PasDuration|PasAlpha|PasEasing|PasOperatorColors)\.|Color\(0x|\d\.dp\b""").containsMatchIn(it.readText()) }.map { it.name }
        },
    )

    @Test fun componentsKnowNoPayment() = assertNone(
        "domain types in the design system",
        components.flatMap { c ->
            c.sources().flatMap { f -> f.imports().filter { Regex("""^co\.nativia\.passerelle\.(?!R$)[A-Z]""").containsMatchIn(it) }.map { "${f.name}: $it" } }
        },
    )
}
