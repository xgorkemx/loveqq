package com.pixelneon.neonhorde

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.util.Log
import android.webkit.JavascriptInterface

/**
 * Exposed to JS as window.AndroidBridge. Methods run on the WebView's JavaBridge
 * thread; anything touching UI/ads/billing hops to the UI thread.
 *
 * Async results: window.__nativeCallback(id, json)
 *   showRewarded      -> {ok:boolean, reason?:string}
 *   showInterstitial  -> {ok:boolean, reason?:string}   (always called back)
 *   purchaseRemoveAds -> {ok:boolean, reason?:string}
 *   restorePurchases  -> {ok:boolean, removed:boolean}
 */
class NativeBridge(private val activity: MainActivity) {

    @JavascriptInterface
    fun showRewarded(id: String, placement: String) {
        activity.runOnUiThread { activity.ads.showRewarded(placement) { json -> activity.sendCallback(id, json) } }
    }

    @JavascriptInterface
    fun showInterstitial(id: String) {
        activity.runOnUiThread { activity.ads.showInterstitial { json -> activity.sendCallback(id, json) } }
    }

    @JavascriptInterface
    fun purchaseRemoveAds(id: String) {
        activity.runOnUiThread { activity.billing.purchaseRemoveAds { json -> activity.sendCallback(id, json) } }
    }

    @JavascriptInterface
    fun restorePurchases(id: String) {
        activity.runOnUiThread { activity.billing.restore { json -> activity.sendCallback(id, json) } }
    }

    @JavascriptInterface
    fun isAdsRemoved(): Boolean = activity.billing.isAdsRemoved()

    @JavascriptInterface
    fun getSafeArea(): String = activity.safeAreaJson

    @JavascriptInterface
    fun vibrate(ms: Int) {
        val dur = ms.coerceIn(1, 1000).toLong()
        try {
            val vib: Vibrator? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                (activity.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                activity.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            }
            if (vib == null || !vib.hasVibrator()) return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vib.vibrate(VibrationEffect.createOneShot(dur, VibrationEffect.DEFAULT_AMPLITUDE))
            } else {
                @Suppress("DEPRECATION")
                vib.vibrate(dur)
            }
        } catch (t: Throwable) {
            Log.w(MainActivity.TAG, "vibrate failed", t)
        }
    }

    @JavascriptInterface
    fun exitApp() {
        activity.runOnUiThread { activity.moveTaskToBack(true) }
    }

    @JavascriptInterface
    fun log(msg: String) {
        Log.i(MainActivity.TAG, "[js] $msg")
    }
}
