package com.pixelneon.neonhorde

import android.annotation.SuppressLint
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.webkit.ConsoleMessage
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject

/**
 * Single full-screen activity hosting the HTML5 game in a WebView.
 * Game files are served from assets/game/ via WebViewAssetLoader at
 * https://appassets.androidplatform.net/assets/game/index.html (no file:// anywhere).
 */
class MainActivity : ComponentActivity() {

    companion object {
        const val TAG = "NeonHorde"
        const val ASSET_HOST = WebViewAssetLoader.DEFAULT_DOMAIN // appassets.androidplatform.net
        const val START_URL = "https://$ASSET_HOST/assets/game/index.html"
    }

    lateinit var webView: WebView
        private set
    lateinit var ads: AdsManager
        private set
    lateinit var billing: BillingManager
        private set

    private lateinit var assetLoader: WebViewAssetLoader

    /** JS strings queued while the WebView is paused; flushed on resume (keeps event order). */
    private val pendingJs = ArrayList<String>()
    private var webPaused = false
    private var destroyed = false

    /** Latest safe area as JSON {l,t,r,b} in CSS px. Read from the JS bridge thread. */
    @Volatile
    var safeAreaJson: String = "{\"l\":0,\"t\":0,\"r\":0,\"b\":0}"
        private set

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Edge-to-edge + notch + keep screen on.
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R)
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                else
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }

        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)

        val root = FrameLayout(this).apply { setBackgroundColor(Color.parseColor("#05040D")) }
        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#05040D"))
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
            )
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            overScrollMode = View.OVER_SCROLL_NEVER
            isHapticFeedbackEnabled = false
        }
        root.addView(webView)
        setContentView(root)

        hideSystemBars()

        // Safe area: cutout + system bars (ignoring visibility) so the HUD avoids the notch
        // and the area where transient bars appear.
        ViewCompat.setOnApplyWindowInsetsListener(root) { _, insets ->
            updateSafeArea(insets)
            insets
        }

        configureWebView()

        billing = BillingManager(this)
        ads = AdsManager(this) { billing.isAdsRemoved() }
        billing.onOwnedChanged = { removed ->
            ads.onAdsRemovedChanged(removed)
            sendEvent("ads", JSONObject().put("removed", removed).toString())
        }

        webView.addJavascriptInterface(NativeBridge(this), "AndroidBridge")

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // JS decides (close menu / pause / exitApp at root).
                sendEvent("back", "{}")
            }
        })

        // Always boot fresh: game state lives in localStorage, not in WebView history.
        webView.loadUrl(START_URL)

        billing.start()
        ads.start()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        assetLoader = WebViewAssetLoader.Builder()
            .setDomain(ASSET_HOST)
            .setHttpAllowed(false)
            .addPathHandler("/assets/", MimeFixPathHandler(WebViewAssetLoader.AssetsPathHandler(this)))
            .build()

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true // localStorage save
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
            @Suppress("DEPRECATION")
            allowFileAccessFromFileURLs = false
            @Suppress("DEPRECATION")
            allowUniversalAccessFromFileURLs = false
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            loadWithOverviewMode = false
            useWideViewPort = true
            setSupportMultipleWindows(false)
            javaScriptCanOpenWindowsAutomatically = false
            cacheMode = WebSettings.LOAD_DEFAULT
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            textZoom = 100
            @Suppress("DEPRECATION")
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) saveFormData = false
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                assetLoader.shouldInterceptRequest(request.url)

            @Deprecated("Deprecated in Java")
            override fun shouldInterceptRequest(view: WebView, url: String): WebResourceResponse? =
                assetLoader.shouldInterceptRequest(Uri.parse(url))

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                !isOwnOrigin(request.url)

            @Deprecated("Deprecated in Java")
            override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean =
                !isOwnOrigin(Uri.parse(url))

            override fun onPageFinished(view: WebView, url: String) {
                // Push current safe area / ads state once the page is up.
                sendEvent("insets", safeAreaJson)
                sendEvent("ads", JSONObject().put("removed", billing.isAdsRemoved()).toString())
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(msg: ConsoleMessage): Boolean {
                if (BuildConfig.DEBUG) {
                    Log.d(TAG, "[js] ${msg.message()} (${msg.sourceId()}:${msg.lineNumber()})")
                }
                return true
            }
        }
    }

    private fun isOwnOrigin(uri: Uri): Boolean =
        uri.scheme == "https" && uri.host == ASSET_HOST

    private fun hideSystemBars() {
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }

    private fun updateSafeArea(insets: WindowInsetsCompat) {
        val types = WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
        val i = insets.getInsetsIgnoringVisibility(types)
        val d = resources.displayMetrics.density.takeIf { it > 0f } ?: 1f
        val json = JSONObject()
            .put("l", Math.round(i.left / d))
            .put("t", Math.round(i.top / d))
            .put("r", Math.round(i.right / d))
            .put("b", Math.round(i.bottom / d))
            .toString()
        if (json != safeAreaJson) {
            safeAreaJson = json
            sendEvent("insets", json)
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    // ------------------------------------------------------------------ JS plumbing

    /** Must be called on the UI thread. */
    private fun runJs(js: String) {
        if (destroyed) return
        if (webPaused) {
            pendingJs.add(js)
            return
        }
        webView.evaluateJavascript(js, null)
    }

    /** window.__nativeCallback(id, json). Thread-safe. */
    fun sendCallback(id: String, json: String) {
        val js = "window.__nativeCallback && window.__nativeCallback(${JSONObject.quote(id)}, $json)"
        runOnUiThread { runJs(js) }
    }

    /** window.__nativeEvent(name, json). Thread-safe. */
    fun sendEvent(name: String, json: String) {
        val js = "window.__nativeEvent && window.__nativeEvent(${JSONObject.quote(name)}, $json)"
        runOnUiThread {
            if (destroyed) return@runOnUiThread
            // Lifecycle events go straight through (pause must reach JS before webView.onPause()).
            webView.evaluateJavascript(js, null)
        }
    }

    // ------------------------------------------------------------------ lifecycle

    override fun onPause() {
        // Notify JS first, then pause the WebView.
        if (!destroyed) webView.evaluateJavascript(
            "window.__nativeEvent && window.__nativeEvent('pause', {})", null
        )
        webPaused = true
        webView.onPause()
        webView.pauseTimers()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        hideSystemBars()
        webView.resumeTimers()
        webView.onResume()
        webPaused = false
        webView.evaluateJavascript("window.__nativeEvent && window.__nativeEvent('resume', {})", null)
        if (pendingJs.isNotEmpty()) {
            val copy = ArrayList(pendingJs)
            pendingJs.clear()
            for (js in copy) webView.evaluateJavascript(js, null)
        }
        billing.onResume()
    }

    override fun onDestroy() {
        destroyed = true
        pendingJs.clear()
        ads.destroy()
        billing.destroy()
        (webView.parent as? ViewGroup)?.removeView(webView)
        webView.removeJavascriptInterface("AndroidBridge")
        webView.stopLoading()
        webView.destroy()
        super.onDestroy()
    }
}
