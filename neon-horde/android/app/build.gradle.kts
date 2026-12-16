import com.android.build.api.variant.ApplicationVariant
import java.util.Properties
import javax.inject.Inject

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
}

// ---------------------------------------------------------------------------
// Release signing: read android/keystore.properties ONLY if it exists.
// (storeFile is relative to the android/ folder.) Never hard-code secrets.
// ---------------------------------------------------------------------------
val keystorePropsFile: File = rootProject.file("keystore.properties")
val keystoreProps = Properties().apply {
    if (keystorePropsFile.exists()) keystorePropsFile.inputStream().use { load(it) }
}
val hasReleaseKeystore = keystorePropsFile.exists() &&
    listOf("storeFile", "storePassword", "keyAlias", "keyPassword").all { !keystoreProps.getProperty(it).isNullOrBlank() } &&
    rootProject.file(keystoreProps.getProperty("storeFile")).exists()
if (!hasReleaseKeystore) {
    logger.warn("WARNING: android/keystore.properties (or its storeFile) not found -> release build will be UNSIGNED.")
}

// ===========================================================================
// ADMOB IDS — THE ONE AND ONLY PLACE.
// These are Google's official public TEST ids (safe for development).
// Before publishing, replace all three with your real AdMob ids:
//   ADMOB_APP_ID          -> AdMob app id (ca-app-pub-XXXX~YYYY), injected into the manifest
//   ADMOB_REWARDED_ID     -> rewarded ad unit id (ca-app-pub-XXXX/ZZZZ)
//   ADMOB_INTERSTITIAL_ID -> interstitial ad unit id (ca-app-pub-XXXX/ZZZZ)
// ===========================================================================
val admobAppId = "ca-app-pub-3940256099942544~3347511713"
val admobRewardedId = "ca-app-pub-3940256099942544/5224354917"
val admobInterstitialId = "ca-app-pub-3940256099942544/1033173712"

android {
    namespace = "com.pixelneon.neonhorde"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.pixelneon.neonhorde"
        minSdk = 24
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"

        manifestPlaceholders["admobAppId"] = admobAppId
        buildConfigField("String", "ADMOB_REWARDED_ID", "\"$admobRewardedId\"")
        buildConfigField("String", "ADMOB_INTERSTITIAL_ID", "\"$admobInterstitialId\"")
        // Google Play Billing one-time product id
        buildConfigField("String", "IAP_REMOVE_ADS", "\"remove_ads\"")
    }

    signingConfigs {
        if (hasReleaseKeystore) {
            create("release") {
                storeFile = rootProject.file(keystoreProps.getProperty("storeFile"))
                storePassword = keystoreProps.getProperty("storePassword")
                keyAlias = keystoreProps.getProperty("keyAlias")
                keyPassword = keystoreProps.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (hasReleaseKeystore) signingConfig = signingConfigs.getByName("release")
        }
        debug {
            isMinifyEnabled = false
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    androidResources {
        // Default aapt pattern drops "_*" directories and dot-files; keep everything
        // from web/ except VCS/OS junk so no game module is silently lost.
        ignoreAssetsPattern = "!.svn:!.git:!.gitkeep:!.DS_Store:!*.scc:!CVS:!thumbs.db:!picasa.ini:!*~"
        // Text assets compress well; keep default (compressed) for game files.
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
    }
}

// ---------------------------------------------------------------------------
// Game files: neon-horde/web is the single source of truth. It is copied at
// build time into build/generated/webAssets/<variant>/game/ and registered as
// a generated assets dir -> packaged as assets/game/index.html.
// Do NOT copy web files into src/main/assets by hand.
// ---------------------------------------------------------------------------
abstract class CopyWebAssetsTask : DefaultTask() {
    @get:InputDirectory
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val webDir: DirectoryProperty

    @get:OutputDirectory
    abstract val outputDir: DirectoryProperty

    @get:Inject
    abstract val fs: FileSystemOperations

    @TaskAction
    fun copy() {
        fs.sync {
            from(webDir) {
                into("game")
                exclude("**/node_modules/**", "**/.DS_Store", "**/Thumbs.db", "**/*.map")
            }
            into(outputDir)
        }
    }
}

val webSourceDir = rootProject.layout.projectDirectory.dir("../web")

androidComponents {
    onVariants { variant: ApplicationVariant ->
        val cap = variant.name.replaceFirstChar { it.uppercase() }
        val copyTask = tasks.register<CopyWebAssetsTask>("copy${cap}WebAssets") {
            group = "neonhorde"
            description = "Copies ../web into assets/game for the ${variant.name} variant."
            webDir.set(webSourceDir)
        }
        variant.sources.assets?.addGeneratedSourceDirectory(copyTask, CopyWebAssetsTask::outputDir)
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.activity.ktx)
    implementation(libs.androidx.webkit)
    implementation(libs.play.services.ads)
    implementation(libs.ump)
    implementation(libs.billing.ktx)
}
