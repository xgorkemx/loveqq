package com.pixelneon.neonhorde

import android.webkit.WebResourceResponse
import androidx.webkit.WebViewAssetLoader

/**
 * Wraps a PathHandler and forces correct MIME types by extension. ES modules
 * (<script type="module">) are rejected by Chromium unless served with a JavaScript
 * MIME type, so we never rely on the platform's guess.
 */
class MimeFixPathHandler(private val delegate: WebViewAssetLoader.PathHandler) : WebViewAssetLoader.PathHandler {

    override fun handle(path: String): WebResourceResponse? {
        val res = delegate.handle(path) ?: return null
        val mime = mimeFor(path)
        if (mime != null) {
            res.mimeType = mime
            if (mime.startsWith("text/") || mime == "application/json" || mime == "image/svg+xml") {
                res.encoding = "utf-8"
            }
        }
        return res
    }

    companion object {
        fun mimeFor(path: String): String? {
            val dot = path.lastIndexOf('.')
            if (dot < 0) return null
            return when (path.substring(dot + 1).lowercase()) {
                "js", "mjs" -> "text/javascript"
                "css" -> "text/css"
                "html", "htm" -> "text/html"
                "json", "map" -> "application/json"
                "svg" -> "image/svg+xml"
                "wasm" -> "application/wasm"
                "png" -> "image/png"
                "jpg", "jpeg" -> "image/jpeg"
                "webp" -> "image/webp"
                "gif" -> "image/gif"
                "ico" -> "image/x-icon"
                "mp3" -> "audio/mpeg"
                "ogg", "oga" -> "audio/ogg"
                "wav" -> "audio/wav"
                "m4a" -> "audio/mp4"
                "woff" -> "font/woff"
                "woff2" -> "font/woff2"
                "ttf" -> "font/ttf"
                "otf" -> "font/otf"
                "txt" -> "text/plain"
                else -> null
            }
        }
    }
}
