package expo.modules.hushlibrary

import android.net.Uri
import android.webkit.WebResourceResponse
import java.io.ByteArrayOutputStream
import java.net.URL
import javax.net.ssl.HttpsURLConnection
import org.json.JSONArray
import org.json.JSONObject

// Only artwork and display metadata cross this boundary. No audio or preview URLs.
internal object ArtworkSearch {
  private fun download(url: String, limit: Int, image: Boolean): ByteArray {
    val connection = URL(url).openConnection() as HttpsURLConnection
    try {
      connection.connectTimeout = 7000
      connection.readTimeout = 9000
      connection.instanceFollowRedirects = false
      connection.useCaches = false
      require(connection.responseCode == 200)
      if (image) require(connection.contentType?.startsWith("image/jpeg") == true)
      return connection.inputStream.use { input ->
        val out = ByteArrayOutputStream()
        val buffer = ByteArray(8192)
        while (true) {
          val count = input.read(buffer)
          if (count < 0) break
          require(out.size() + count <= limit)
          out.write(buffer, 0, count)
        }
        out.toByteArray()
      }
    } finally { connection.disconnect() }
  }

  private val allowed = Regex("""https://is[0-9]+(?:-ssl)?\.mzstatic\.com/image/thumb/[A-Za-z0-9_./%~-]+/100x100bb\.jpg""")
  fun respond(uri: Uri): WebResourceResponse = try {
    if (uri.path == "/art-search") {
      val words = uri.getQueryParameter("q").orEmpty().trim().take(180)
      require(words.isNotEmpty())
      val url = "https://itunes.apple.com/search?media=music&entity=song&limit=12&term=" + Uri.encode(words)
      val rows = JSONObject(String(download(url, 512000, false), Charsets.UTF_8)).getJSONArray("results")
      val matches = JSONArray()
      val seen = mutableSetOf<String>()
      for (i in 0 until rows.length()) {
        val row = rows.getJSONObject(i)
        val art = row.optString("artworkUrl100")
        if (!allowed.matches(art) || !seen.add(art)) continue
        val label = row.optString("artistName") + " · " + row.optString("collectionName")
        matches.put(JSONObject().put("label", label).put("url", art)
          .put("title", row.optString("trackName")).put("artist", row.optString("artistName"))
          .put("album", row.optString("collectionName")).put("ms", row.optLong("trackTimeMillis")))
        if (matches.length() == 6) break
      }
      WebResourceResponse("application/json", "UTF-8", matches.toString().byteInputStream())
    } else {
      val url = uri.getQueryParameter("url").orEmpty()
      require(allowed.matches(url))
      val large = uri.getQueryParameter("large") == "1"
      val image = if (large) url.replace("100x100bb.jpg","600x600bb.jpg") else url
      WebResourceResponse("image/jpeg", null, download(image, if (large) 2000000 else 150000, true).inputStream())
    }
  } catch (_: Exception) {
    WebResourceResponse("text/plain","UTF-8",502,"Unavailable",emptyMap(),null)
  }
}
