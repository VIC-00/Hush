package expo.modules.hushlibrary

import android.net.Uri
import android.webkit.WebResourceResponse
import java.io.ByteArrayOutputStream
import java.net.URL
import javax.net.ssl.HttpsURLConnection
import org.json.JSONArray

internal object LyricsSearch {
  private fun error(code: Int) = WebResourceResponse("text/plain", "UTF-8", code,
    "Search unavailable", mapOf("Cache-Control" to "no-store"), null)

  fun respond(request: Uri): WebResourceResponse {
    return try {
      val endpoint = Uri.parse("https://lrclib.net/api/search").buildUpon()
      val keys = request.queryParameterNames
      require(keys == setOf("q") || keys == setOf("track_name") || keys == setOf("track_name", "artist_name"))
      for (key in keys) {
        val text = request.getQueryParameter(key).orEmpty().trim()
        require(text.length in 1..512)
        endpoint.appendQueryParameter(key, text)
      }
      val http = URL(endpoint.build().toString()).openConnection() as HttpsURLConnection
      try {
        http.connectTimeout = 4000
        http.readTimeout = 5500
        http.instanceFollowRedirects = false
        http.useCaches = false
        http.setRequestProperty("User-Agent", "Hush Android (app.hush.player)")
        http.setRequestProperty("Accept", "application/json")
        if (http.responseCode != 200) return error(if (http.responseCode == 429) 429 else 502)
        val bytes = ByteArrayOutputStream()
        http.inputStream.use { input ->
          val buf = ByteArray(8192)
          while (true) {
            val n = input.read(buf)
            if (n < 0) break
            require(bytes.size() + n <= 2_000_000)
            bytes.write(buf, 0, n)
          }
        }
        val rows = JSONArray(bytes.toString("UTF-8"))
        WebResourceResponse("application/json", "UTF-8", 200, "OK",
          mapOf("Cache-Control" to "no-store"), rows.toString().byteInputStream())
      } finally { http.disconnect() }
    } catch (_: Exception) { error(502) }
  }
}
