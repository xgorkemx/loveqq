# NEON HORDE R8 rules

# Keep every method exposed to JavaScript through addJavascriptInterface.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
-keep class com.pixelneon.neonhorde.NativeBridge { *; }

# Line numbers for crash reports.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# AdMob / UMP / Billing ship their own consumer rules.
