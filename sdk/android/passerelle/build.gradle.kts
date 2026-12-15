plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.roborazzi)
    alias(libs.plugins.maven.publish)
}

android {
    namespace = "co.nativia.passerelle"
    compileSdk = 37
    compileSdkMinor = 2

    defaultConfig {
        // Compose itself needs Android 7.0 (API 24) since 2025.
        minSdk = 24
        consumerProguardFiles("consumer-rules.pro")
    }

    buildFeatures { compose = true }

    // Operator logos are trademarks, kept apart from the Apache-licensed resources.
    // See brand/NOTICE.md.
    sourceSets["main"].res.directories.add("src/brand/res")

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    testOptions {
        unitTests {
            isIncludeAndroidResources = true
            all { it.systemProperty("robolectric.pixelCopyRenderMode", "hardware") }
        }
    }
}

kotlin {
    explicitApi()
}

dependencies {
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.foundation)
    implementation(libs.compose.ui)
    implementation(libs.compose.ui.tooling.preview)
    implementation(libs.coroutines.android)
    debugImplementation(libs.compose.ui.tooling)

    testImplementation(libs.junit)
    // Real org.json for plain JVM tests (android.jar only ships stubs).
    testImplementation(libs.org.json)
    testImplementation(libs.coroutines.test)
    testImplementation(libs.robolectric)
    testImplementation(platform(libs.compose.bom))
    testImplementation(libs.compose.ui.test.junit4)
    testImplementation(libs.roborazzi)
    testImplementation(libs.roborazzi.compose)
    testImplementation(libs.roborazzi.junit)
    testImplementation(libs.androidx.test.ext.junit)
    debugImplementation(libs.compose.ui.test.manifest)
}

roborazzi {
    outputDir.set(layout.projectDirectory.dir("screenshots"))
}

mavenPublishing {
    publishToMavenCentral(automaticRelease = true)
    // Signing needs the key from the release workflow; local builds publish unsigned to mavenLocal.
    if (providers.gradleProperty("signingInMemoryKey").isPresent) signAllPublications()
    coordinates(artifactId = "passerelle-android")
    pom {
        name.set("Passerelle for Android")
        description.set("Kotlin SDK and Jetpack Compose payment sheet for mobile money (MTN MoMo, Orange Money, Wave, M-Pesa) through a Passerelle server.")
        inceptionYear.set("2026")
        url.set("https://github.com/nativia-co/passerelle")
        licenses {
            license {
                name.set("Apache-2.0")
                url.set("https://www.apache.org/licenses/LICENSE-2.0.txt")
                comments.set("Operator logos under src/brand are trademarks of their owners, see brand/NOTICE.md.")
            }
        }
        developers {
            developer {
                id.set("nativia")
                name.set("Nativia")
                url.set("https://nativia.co")
            }
        }
        scm {
            url.set("https://github.com/nativia-co/passerelle")
            connection.set("scm:git:https://github.com/nativia-co/passerelle.git")
            developerConnection.set("scm:git:ssh://git@github.com/nativia-co/passerelle.git")
        }
    }
}
