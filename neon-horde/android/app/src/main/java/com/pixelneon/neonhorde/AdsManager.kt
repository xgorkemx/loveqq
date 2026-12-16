package com.pixelneon.neonhorde

import android.os.Handler
import android.os.Looper
import android.util.Log
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.interstitial.InterstitialAd
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback
import com.google.android.gms.ads.rewarded.RewardedAd
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback
import com.google.android.ump.ConsentInformation
import com.google.android.ump.ConsentRequestParameters
import com.google.android.ump.UserMessagingPlatform
import org.json.JSONObject
import java.util.concurrent.atomic.AtomicBoolean

/**
 * AdMob rewarded + interstitial with UMP consent. Ad unit ids come from BuildConfig
 * (defined in app/build.gradle.kts). All public methods must be called on the UI thread.
 * Every show*() call ALWAYS invokes its callback exactly once.
 */
class AdsManager(
    private val activity: MainActivity,
    private val isAdsRemoved: () -> Boolean,
) {
    private val main = Handler(Looper.getMainLooper())
    private val consent: ConsentInformation = UserMessagingPlatform.getConsentInformation(activity)
    private val initStarted = AtomicBoolean(false)
    @Volatile private var sdkReady = false
    private var destroyed = false

    private var rewarded: RewardedAd? = null
    private var rewardedLoading = false
    private var rewardedRetry = 0
    private var interstitial: InterstitialAd? = null
    private var interstitialLoading = false
    private var interstitialRetry = 0
    private var showing = false

    /** Gather consent (non-blocking for the game), then init the SDK off the main thread. */
    fun start() {
        val params = ConsentRequestParameters.Builder()
            .setTagForUnderAgeOfConsent(false)
            .build()
        consent.requestConsentInfoUpdate(
            activity, params,
            {
                UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity) { formError ->
                    if (formError != null) Log.w(TAG, "consent form: ${formError.errorCode} ${formError.message}")
                    if (consent.canRequestAds()) initSdk()
                }
            },
            { err ->
                Log.w(TAG, "consent update failed: ${err.errorCode} ${err.message}")
                if (consent.canRequestAds()) initSdk()
            }
        )
        // Consent from a previous session lets us start loading right away.
        if (consent.canRequestAds()) initSdk()
    }

    private fun initSdk() {
        if (!initStarted.compareAndSet(false, true)) return
        Thread({
            try {
                MobileAds.initialize(activity.applicationContext) {
                    main.post {
                        sdkReady = true
                        if (!destroyed) {
                            loadRewarded()
                            loadInterstitial()
                        }
                    }
                }
            } catch (t: Throwable) {
                Log.e(TAG, "MobileAds.initialize failed", t)
                initStarted.set(false)
            }
        }, "ads-init").start()
    }

    // ---------------------------------------------------------------- rewarded

    private fun loadRewarded() {
        if (!sdkReady || destroyed || rewarded != null || rewardedLoading) return
        rewardedLoading = true
        RewardedAd.load(activity, BuildConfig.ADMOB_REWARDED_ID, AdRequest.Builder().build(),
            object : RewardedAdLoadCallback() {
                override fun onAdLoaded(ad: RewardedAd) {
                    rewardedLoading = false
                    rewardedRetry = 0
                    rewarded = ad
                }

                override fun onAdFailedToLoad(error: LoadAdError) {
                    rewardedLoading = false
                    rewarded = null
                    Log.w(TAG, "rewarded load failed: ${error.code} ${error.message}")
                    main.postDelayed({ loadRewarded() }, backoff(++rewardedRetry))
                }
            })
    }

    fun showRewarded(placement: String, cb: (String) -> Unit) {
        val ad = rewarded
        if (ad == null || showing) {
            cb(result(false, "not_ready"))
            loadRewarded()
            return
        }
        rewarded = null
        showing = true
        var earned = false
        var done = false
        fun finish(reason: String?) {
            if (done) return
            done = true
            showing = false
            cb(if (earned) result(true, null) else result(false, reason ?: "not_earned"))
            loadRewarded()
        }
        ad.fullScreenContentCallback = object : FullScreenContentCallback() {
            override fun onAdDismissedFullScreenContent() = finish(null)
            override fun onAdFailedToShowFullScreenContent(error: AdError) {
                Log.w(TAG, "rewarded show failed [$placement]: ${error.code} ${error.message}")
                finish("show_failed")
            }
        }
        try {
            ad.show(activity) { earned = true }
        } catch (t: Throwable) {
            Log.e(TAG, "rewarded show threw", t)
            finish("show_failed")
        }
    }

    // ---------------------------------------------------------------- interstitial

    private fun loadInterstitial() {
        if (!sdkReady || destroyed || interstitial != null || interstitialLoading || isAdsRemoved()) return
        interstitialLoading = true
        InterstitialAd.load(activity, BuildConfig.ADMOB_INTERSTITIAL_ID, AdRequest.Builder().build(),
            object : InterstitialAdLoadCallback() {
                override fun onAdLoaded(ad: InterstitialAd) {
                    interstitialLoading = false
                    interstitialRetry = 0
                    interstitial = ad
                }

                override fun onAdFailedToLoad(error: LoadAdError) {
                    interstitialLoading = false
                    interstitial = null
                    Log.w(TAG, "interstitial load failed: ${error.code} ${error.message}")
                    main.postDelayed({ loadInterstitial() }, backoff(++interstitialRetry))
                }
            })
    }

    fun showInterstitial(cb: (String) -> Unit) {
        if (isAdsRemoved()) {
            interstitial = null
            cb(result(false, "removed"))
            return
        }
        val ad = interstitial
        if (ad == null || showing) {
            cb(result(false, "not_ready"))
            loadInterstitial()
            return
        }
        interstitial = null
        showing = true
        var done = false
        fun finish(ok: Boolean, reason: String?) {
            if (done) return
            done = true
            showing = false
            cb(result(ok, reason))
            loadInterstitial()
        }
        ad.fullScreenContentCallback = object : FullScreenContentCallback() {
            override fun onAdDismissedFullScreenContent() = finish(true, null)
            override fun onAdFailedToShowFullScreenContent(error: AdError) {
                Log.w(TAG, "interstitial show failed: ${error.code} ${error.message}")
                finish(false, "show_failed")
            }
        }
        try {
            ad.show(activity)
        } catch (t: Throwable) {
            Log.e(TAG, "interstitial show threw", t)
            finish(false, "show_failed")
        }
    }

    /** Called when remove_ads ownership changes. */
    fun onAdsRemovedChanged(removed: Boolean) {
        if (removed) interstitial = null else loadInterstitial()
    }

    fun destroy() {
        destroyed = true
        main.removeCallbacksAndMessages(null)
        rewarded = null
        interstitial = null
    }

    private fun backoff(attempt: Int): Long =
        (5_000L shl (attempt - 1).coerceIn(0, 5)).coerceAtMost(120_000L)

    private fun result(ok: Boolean, reason: String?): String {
        val o = JSONObject().put("ok", ok)
        if (reason != null) o.put("reason", reason)
        return o.toString()
    }

    companion object {
        private const val TAG = "NeonHorde.Ads"
    }
}
