package expo.modules.hushlibrary

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.view.View
import android.net.Uri
import android.webkit.*
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView
import expo.modules.kotlin.viewevent.EventDispatcher
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

// A bundled, offline origin. Only the top frame receives the message port.
// Page commands can select indexed media IDs, never arbitrary file paths or URLs.
@UnstableApi
@SuppressLint("SetJavaScriptEnabled")
class HushSurface(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  override val shouldUseAndroidLayout = true
  private val onAction by EventDispatcher()
  companion object { const val ART_PICK = 4173 }
  var picking: (() -> Unit)? = null
  private var pending: ValueCallback<Array<Uri>>? = null
  fun picked(code: Int, data: Intent?) {
    val uri = data?.data
    val valid = code == android.app.Activity.RESULT_OK && uri?.scheme == "content" &&
      runCatching { context.contentResolver.getType(uri)?.startsWith("image/") == true }.getOrDefault(false)
    pending?.onReceiveValue(if (valid && uri != null) arrayOf(uri) else null)
    pending = null
  }

  private val browser = WebView(context)
  private val origin = "https://hush.invalid"
  private var port: WebMessagePort? = null
  private var catalog = ""
  private var ready = false
  private var disposed = false
  @Volatile var cover: ((String) -> File?)? = null
  var media: ((String) -> MediaItem?)? = null

  init {
    addView(browser, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    browser.setBackgroundColor(android.graphics.Color.rgb(20,20,20))
    browser.settings.apply {
      javaScriptEnabled = true
      domStorageEnabled = true
      allowFileAccess = false
      allowContentAccess = false
      blockNetworkLoads = true
      setSupportZoom(false)
      textZoom = 100
    }
    browser.webChromeClient = object : WebChromeClient() {
      override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
        if (params.acceptTypes.none { it.startsWith("image/") }) return false
        val activity = appContext.currentActivity ?: return false
        pending?.onReceiveValue(null)
        pending = callback
        picking?.invoke()
        val pick = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
          type = "image/*"
          addCategory(Intent.CATEGORY_OPENABLE)
          putExtra(Intent.EXTRA_LOCAL_ONLY, true)
        }
        runCatching { activity.startActivityForResult(pick, ART_PICK) }.onFailure { picked(0,null) }
        return true
      }
      override fun onConsoleMessage(m: ConsoleMessage): Boolean {
        if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
          android.util.Log.w("HushSurface", "Script line ${m.lineNumber()}: ${m.message().take(150)}")
        }
        return true
      }
    }
    browser.webViewClient = object : WebViewClient() {
      override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true
      override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
        val url = request.url
        if (url.scheme == "https" && url.host == "hush.invalid") {
          if (url.path == "/lyrics-search") return LyricsSearch.respond(url)
          if (url.path == "/art-search" || url.path == "/art-image") return ArtworkSearch.respond(url)
          if (url.path == "/index.html") return WebResourceResponse("text/html","UTF-8",context.assets.open("hush.html"))
          if (url.path == "/cover") {
            val file = runCatching { cover?.invoke(url.getQueryParameter("id").orEmpty()) }.getOrNull()
            if (file != null && file.exists()) return WebResourceResponse("image/jpeg",null,file.inputStream())
          }
        }
        return WebResourceResponse("text/plain","UTF-8",404,"Unavailable",emptyMap(),null)
      }
      override fun onPageFinished(view: WebView, url: String) {
        if (disposed || url != "$origin/index.html" || port != null) return
        val pair = view.createWebMessageChannel()
        port = pair[0]
        pair[0].setWebMessageCallback(object : WebMessagePort.WebMessageCallback() {
          override fun onMessage(channel: WebMessagePort, msg: WebMessage) {
            if (disposed) return
            runCatching { command(JSONObject(msg.data ?: return)) }
              .onFailure { send(JSONObject().put("type","error")) }
          }
        })
        view.postWebMessage(WebMessage("hush", arrayOf(pair[1])),Uri.parse(origin))
      }
    }
    browser.loadUrl("$origin/index.html")
  }

  private fun send(data: JSONObject) {
    if (!disposed) port?.postMessage(WebMessage(data.toString()))
  }
  fun setCatalog(value: String) {
    if (catalog == value) return
    catalog = value
    if (ready) publish()
  }
  fun state(value: String) {
    if (ready && catalog.isNotEmpty()) send(JSONObject(value).put("type","state"))
  }
  fun back(n: Int) {
    if (n > 0 && ready) send(JSONObject().put("type","back"))
  }
  private fun publish() {
    if (catalog.isEmpty()) return
    val message = JSONObject(catalog).put("type","catalog")
    val engine = PlaybackService.recovery
    if (engine != null) {
      val p = engine.player
      message.put("queue",JSONArray(engine.order(p.shuffleModeEnabled).map { p.getMediaItemAt(it).mediaId }))
      message.put("uri",p.currentMediaItem?.mediaId).put("position",p.currentPosition)
        .put("playing",p.isPlaying).put("repeat",p.repeatMode).put("shuffle",p.shuffleModeEnabled)
    }
    if (message.optString("access") == "granted") {
      val hidden = context.getSharedPreferences("hush.hidden",Context.MODE_PRIVATE).all
      message.put("legacy", JSONArray(hidden.map { (uri,label) -> JSONObject().put("uri",uri).put("label",label) }))
    }
    message.put("plays",JSONObject(context.getSharedPreferences("hush.plays",Context.MODE_PRIVATE).all))
    send(message)
  }

  private fun command(m: JSONObject) {
    when (val action = m.getString("action")) {
      "timing" -> {
        val key = m.optString("key")
        if (key in listOf("tab0","tab1","tab2","tab3","tab4","queue")) {
          val frame = m.optInt("frame")
          val total = m.optInt("total")
          android.util.Log.i("HushTiming", "$key $frame $total")
        }
        return
      }
      "ready" -> { ready = true; publish(); return }
      "restore" -> {
        val prefs = context.getSharedPreferences("hush.hidden",Context.MODE_PRIVATE)
        val uri = m.getString("uri")
        if (prefs.contains(uri)) {
          prefs.edit().remove(uri).apply()
          onAction(mapOf("action" to "scan"))
        }
        return
      }
      "loaded" -> {
        onAction(mapOf("action" to action))
        browser.postVisualStateCallback(1L, object : WebView.VisualStateCallback() {
          override fun onComplete(requestId: Long) {
            rootView.findViewWithTag<View>("hush.soundcheck")?.isActivated = true
          }
        })
        return
      }
      "exit","scan","access","failure" -> { onAction(mapOf("action" to action)); return }
      "theme" -> {
        onAction(mapOf("action" to action, "paper" to m.optString("paper"), "dark" to m.optBoolean("dark")))
        return
      }
    }
    val engine = checkNotNull(PlaybackService.recovery)
    val p = engine.player
    when (m.getString("action")) {
      "timer" -> engine.timer(m.getInt("minutes").coerceIn(0,180))
      "speed" -> p.setPlaybackSpeed(m.getDouble("rate").toFloat().coerceIn(.25f,3f))
      "seek" -> p.seekTo(m.getLong("pos").coerceAtLeast(0))
      "toggle" -> {
        if (m.getBoolean("run")) {
          if (p.playbackState == Player.STATE_ENDED) p.seekToDefaultPosition(0)
          if (p.playbackState == Player.STATE_IDLE) p.prepare()
          p.play()
        } else p.pause()
      }
      "repeat" -> p.repeatMode = m.getInt("value").coerceIn(0,2)
      "clear" -> p.clearMediaItems()
      "queue" -> {
        val ids = m.getJSONArray("ids")
        val items = (0 until ids.length()).mapNotNull { media?.invoke(ids.getString(it)) }
        val index = m.getInt("index")
        check(index in items.indices && items.size == ids.length())
        val unchanged = p.mediaItemCount == items.size && items.indices.all { p.getMediaItemAt(it).mediaId == items[it].mediaId }
        val pos = m.getLong("pos").coerceAtLeast(0)
        p.shuffleModeEnabled = false // The screen supplies the explicit, editable order.
        if (!unchanged) p.setMediaItems(items,index,pos)
        else if (p.currentMediaItemIndex != index || m.optBoolean("restart")) p.seekTo(index,pos)
        p.repeatMode = m.getInt("repeat").coerceIn(0,2)
        if (p.playbackState == Player.STATE_IDLE || p.playerError != null) p.prepare()
        p.playWhenReady = m.getBoolean("run")
      }
    }
  }

  fun close() {
    disposed = true
    pending?.onReceiveValue(null)
    pending = null
    rootView.findViewWithTag<View>("hush.soundcheck")?.isActivated = true
    port?.close()
    port = null
    removeView(browser)
    browser.destroy()
  }
}
