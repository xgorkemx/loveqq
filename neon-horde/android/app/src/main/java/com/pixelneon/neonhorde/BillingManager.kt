package com.pixelneon.neonhorde

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClient.BillingResponseCode
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import org.json.JSONObject

/**
 * Google Play Billing for the single one-time product "remove_ads".
 * Owned flag is cached in SharedPreferences so it works offline; it is refreshed
 * (restore) on start and on every resume. All public methods: UI thread.
 */
class BillingManager(private val activity: MainActivity) : PurchasesUpdatedListener {

    private val main = Handler(Looper.getMainLooper())
    private val prefs = activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    private val productId = BuildConfig.IAP_REMOVE_ADS

    @Volatile private var owned: Boolean = prefs.getBoolean(KEY_REMOVED, false)
    private var pendingPurchaseCb: ((String) -> Unit)? = null
    private var destroyed = false
    private var connectRetry = 0

    /** Invoked (UI thread) whenever the owned flag changes. */
    var onOwnedChanged: ((Boolean) -> Unit)? = null

    private val client: BillingClient = BillingClient.newBuilder(activity)
        .setListener(this)
        .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
        .enableAutoServiceReconnection()
        .build()

    fun isAdsRemoved(): Boolean = owned

    fun start() = connect()

    private fun connect() {
        if (destroyed || client.isReady) return
        client.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(result: BillingResult) {
                main.post {
                    if (result.responseCode == BillingResponseCode.OK) {
                        connectRetry = 0
                        queryOwned(null)
                    } else {
                        Log.w(TAG, "billing setup: ${result.responseCode} ${result.debugMessage}")
                        // BILLING_UNAVAILABLE etc. (e.g. no Play Store): retry slowly.
                        retryConnect()
                    }
                }
            }

            override fun onBillingServiceDisconnected() {
                // enableAutoServiceReconnection() re-establishes on the next call;
                // also schedule a manual retry as a fallback.
                main.post { retryConnect() }
            }
        })
    }

    private fun retryConnect() {
        if (destroyed) return
        val delay = (2_000L shl connectRetry.coerceAtMost(5)).coerceAtMost(60_000L)
        connectRetry++
        main.postDelayed({ connect() }, delay)
    }

    fun onResume() {
        if (client.isReady) queryOwned(null) else connect()
    }

    /** Restore: query owned purchases and report {ok, removed}. */
    fun restore(cb: (String) -> Unit) {
        queryOwned { ok -> cb(JSONObject().put("ok", ok).put("removed", owned).toString()) }
    }

    fun purchaseRemoveAds(cb: (String) -> Unit) {
        if (owned) {
            cb(result(true, "owned"))
            return
        }
        if (pendingPurchaseCb != null) {
            cb(result(false, "busy"))
            return
        }
        val params = QueryProductDetailsParams.newBuilder()
            .setProductList(
                listOf(
                    QueryProductDetailsParams.Product.newBuilder()
                        .setProductId(productId)
                        .setProductType(BillingClient.ProductType.INAPP)
                        .build()
                )
            ).build()
        client.queryProductDetailsAsync(params) { br, res ->
            main.post {
                val details = res.productDetailsList.firstOrNull { it.productId == productId }
                if (br.responseCode != BillingResponseCode.OK || details == null) {
                    Log.w(TAG, "product details: ${br.responseCode} ${br.debugMessage}")
                    cb(result(false, if (details == null && br.responseCode == BillingResponseCode.OK) "no_product" else "unavailable"))
                    return@post
                }
                val flow = BillingFlowParams.newBuilder()
                    .setProductDetailsParamsList(
                        listOf(BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(details).build())
                    ).build()
                pendingPurchaseCb = cb
                val launch = client.launchBillingFlow(activity, flow)
                when (launch.responseCode) {
                    BillingResponseCode.OK -> Unit // result arrives in onPurchasesUpdated
                    BillingResponseCode.ITEM_ALREADY_OWNED -> {
                        pendingPurchaseCb = null
                        setOwned(true)
                        queryOwned(null)
                        cb(result(true, "owned"))
                    }
                    else -> {
                        pendingPurchaseCb = null
                        cb(result(false, "launch_${launch.responseCode}"))
                    }
                }
            }
        }
    }

    override fun onPurchasesUpdated(br: BillingResult, purchases: MutableList<Purchase>?) {
        main.post {
            val cb = pendingPurchaseCb
            pendingPurchaseCb = null
            when (br.responseCode) {
                BillingResponseCode.OK -> {
                    var purchased = false
                    var pending = false
                    purchases?.forEach { p ->
                        if (productId in p.products) {
                            when (p.purchaseState) {
                                Purchase.PurchaseState.PURCHASED -> { handlePurchased(p); purchased = true }
                                Purchase.PurchaseState.PENDING -> pending = true
                                else -> Unit
                            }
                        }
                    }
                    cb?.invoke(
                        when {
                            purchased -> result(true, null)
                            pending -> result(false, "pending")
                            else -> result(false, "unknown")
                        }
                    )
                }
                BillingResponseCode.ITEM_ALREADY_OWNED -> {
                    setOwned(true)
                    queryOwned(null)
                    cb?.invoke(result(true, "owned"))
                }
                BillingResponseCode.USER_CANCELED -> cb?.invoke(result(false, "canceled"))
                else -> {
                    Log.w(TAG, "purchase update: ${br.responseCode} ${br.debugMessage}")
                    cb?.invoke(result(false, "error_${br.responseCode}"))
                }
            }
        }
    }

    /** Queries owned INAPP purchases; done(ok) on the UI thread. */
    private fun queryOwned(done: ((Boolean) -> Unit)?) {
        if (destroyed) { done?.invoke(false); return }
        val params = QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build()
        client.queryPurchasesAsync(params) { br, list ->
            main.post {
                if (br.responseCode != BillingResponseCode.OK) {
                    Log.w(TAG, "queryPurchases: ${br.responseCode} ${br.debugMessage}")
                    done?.invoke(false) // keep cached flag
                    return@post
                }
                val p = list.firstOrNull { productId in it.products && it.purchaseState == Purchase.PurchaseState.PURCHASED }
                if (p != null) handlePurchased(p) else setOwned(false) // refunded / revoked
                done?.invoke(true)
            }
        }
    }

    private fun handlePurchased(p: Purchase) {
        setOwned(true)
        if (!p.isAcknowledged) {
            val ack = AcknowledgePurchaseParams.newBuilder().setPurchaseToken(p.purchaseToken).build()
            client.acknowledgePurchase(ack) { br ->
                if (br.responseCode != BillingResponseCode.OK) {
                    // Will be retried on next start/resume via queryOwned().
                    Log.w(TAG, "acknowledge failed: ${br.responseCode} ${br.debugMessage}")
                }
            }
        }
    }

    private fun setOwned(value: Boolean) {
        if (owned == value) return
        owned = value
        prefs.edit().putBoolean(KEY_REMOVED, value).apply()
        onOwnedChanged?.invoke(value)
    }

    fun destroy() {
        destroyed = true
        main.removeCallbacksAndMessages(null)
        pendingPurchaseCb = null
        try { client.endConnection() } catch (_: Throwable) {}
    }

    private fun result(ok: Boolean, reason: String?): String {
        val o = JSONObject().put("ok", ok)
        if (reason != null) o.put("reason", reason)
        return o.toString()
    }

    companion object {
        private const val TAG = "NeonHorde.Billing"
        private const val PREFS = "neonhorde.billing"
        private const val KEY_REMOVED = "ads_removed"
    }
}
