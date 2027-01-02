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
  internal val page = HushPage(context, { appContext.currentActivity }) { onAction(it) }
  init { addView(page, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)) }
}

@UnstableApi
@SuppressLint("SetJavaScriptEnabled")
internal class HushPage(context: Context, private val activityProvider: () -> android.app.Activity?,
  private val onAction: (Map<String, Any>) -> Unit) : android.widget.FrameLayout(context) {
  private val ART_PICK = HushSurface.ART_PICK
  var picking: (() -> Unit)? = null
  private var pending: ValueCallback<Array<Uri>>? = null
  private var imageOnly = true
  private val archive = BackupWriter(context.applicationContext)
  private var savingArchive = false
  private fun archiveReply(id: Int, ok: Boolean) {
    send(JSONObject().put("type","archive").put("id",id).put("ok",ok))
  }
  private var exportText: String? = null
  private fun notice(text: String) {
    android.widget.Toast.makeText(context, text, android.widget.Toast.LENGTH_SHORT).show()
  }
  private fun exportSettings(m: JSONObject) {
    if (exportText != null || pending != null) return notice("Finish the current file request first")
    val activity = activityProvider() ?: return
    val name = m.getString("name")
    if (name !in setOf("Hush-Settings.json", "Hush-Theme.json", "Hush-library.json", "Hush-Almanac.json", "Hush-Almanac.hush")) return
    val text = m.getString("text")
    if (text.length > 48*1024*1024) return
    exportText = text
    picking?.invoke()
    val save = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
      type = if (name.endsWith(".hush")) "application/octet-stream" else "application/json"
      addCategory(Intent.CATEGORY_OPENABLE)
      putExtra(Intent.EXTRA_TITLE, name)
      putExtra(Intent.EXTRA_LOCAL_ONLY, true)
    }
    runCatching { activity.startActivityForResult(save, ART_PICK) }.onFailure {
      exportText = null
      notice("Unable to open the document picker")
    }
  }
  fun picked(code: Int, data: Intent?) {
    val uri = data?.data
    if (savingArchive) {
      savingArchive = false
      val destination = uri?.takeIf { code == android.app.Activity.RESULT_OK && it.scheme == "content" }
      archive.finish(destination) { ok ->
        val message = if (destination == null) "Backup cancelled" else if (ok) "Backup saved" else "Save failed. Discard the incomplete file."
        notice(message)
        send(JSONObject().put("type","archiveResult").put("message",message))
      }
      return
    }
    val text = exportText
    exportText = null
    if (text != null) {
      if (code == android.app.Activity.RESULT_OK && uri != null && uri.scheme == "content") {
        val app = context.applicationContext
        Thread {
          val ok = runCatching {
            checkNotNull(app.contentResolver.openOutputStream(uri, "wt")).bufferedWriter().use { it.write(text) }
          }.isSuccess
          post { if (!disposed) notice(if (ok) "File saved" else "Could not save file") }
        }.start()
      } else notice("Export cancelled")
      return
    }
    val valid = code == android.app.Activity.RESULT_OK && uri?.scheme == "content" &&
      (!imageOnly || runCatching { context.contentResolver.getType(uri)?.startsWith("image/") == true }.getOrDefault(false))
    pending?.onReceiveValue(if (valid && uri != null) arrayOf(uri) else null)
    pending = null
  }

  private val warmPage = activityProvider()?.window?.decorView
    ?.findViewWithTag<View>("hush.soundcheck")?.let { launch ->
      val page = launch.getTag(R.id.hush_preloaded_page) as? WebView
      launch.setTag(R.id.hush_preloaded_page, null)
      page
    }
  private val browser = warmPage ?: WebView(context)
  private val origin = "https://hush.invalid"
  private var port: WebMessagePort? = null
  private var catalog = ""
  private var ready = false
  private var disposed = false
  @Volatile var cover: ((String) -> File?)? = null
  var media: ((String) -> MediaItem?)? = null

  init {
    addView(browser, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    browser.overScrollMode = View.OVER_SCROLL_NEVER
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
        if (savingArchive || exportText != null) return false
        val types = params.acceptTypes.flatMap { it.split(",") }.map { it.trim().lowercase() }
        imageOnly = types.any { it.startsWith("image/") }
        // File providers often identify fonts and LRC files as binary. The
        // originating settings/import form validates the user-selected content.
        if (!imageOnly && types.none { it in setOf(".hush","application/octet-stream",".json","application/json",".ttf",".otf",".woff",".woff2",".txt",".lrc","text/plain") || it.startsWith("font/") }) return false
        val activity = activityProvider() ?: return false
        pending?.onReceiveValue(null)
        pending = callback
        picking?.invoke()
        val pick = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
          type = if (imageOnly) "image/*" else "*/*"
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
    if (warmPage == null) browser.loadUrl("$origin/index.html")
    else if (browser.tag == "hush.parsed") browser.webViewClient.onPageFinished(browser,"$origin/index.html")
  }

  private fun send(data: JSONObject) {
    if (!disposed) port?.postMessage(WebMessage(data.toString()))
  }
  fun setCatalog(value: String) {
    if (catalog == value) {
      if (ready) send(JSONObject().put("type","unchanged"))
      return
    }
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
    val message = JSONObject().put("type","catalog")
    val engine = PlaybackService.recovery
    if (engine != null) {
      val p = engine.player
      message.put("queue",JSONArray(engine.order(p.shuffleModeEnabled).map { p.getMediaItemAt(it).mediaId }))
      message.put("queueIndex",p.currentMediaItemIndex)
      message.put("uri",p.currentMediaItem?.mediaId).put("position",p.currentPosition)
        .put("playing",p.isPlaying).put("repeat",p.repeatMode).put("shuffle",p.shuffleModeEnabled)
    }
    val granted = android.util.JsonReader(catalog.reader()).use { reader ->
      reader.beginObject()
      while (reader.hasNext()) {
        if (reader.nextName() == "access") return@use reader.nextString() == "granted"
        reader.skipValue()
      }
      false
    }
    if (granted) {
      val hidden = context.getSharedPreferences("hush.hidden",Context.MODE_PRIVATE).all
      message.put("legacy", JSONArray(hidden.map { (uri,label) -> JSONObject().put("uri",uri).put("label",label) }))
    }
    message.put("plays",JSONObject(context.getSharedPreferences("hush.plays",Context.MODE_PRIVATE).all))
    // Both pieces are serialized JSON objects. Keep the large track list out of the UI-thread parser.
    if (!disposed) port?.postMessage(WebMessage(catalog.dropLast(1) + "," + message.toString().drop(1)))
  }

  private fun command(m: JSONObject) {
    when (val action = m.getString("action")) {
      "archiveBlock" -> {
        val id = m.getInt("id")
        if (savingArchive) archiveReply(id,false)
        else archive.block(m.getString("data"),m.optBoolean("first")) { archiveReply(id,it) }
        return
      }
      "archiveCancel" -> { if (!savingArchive) archive.finish(null) {}; return }
      "archiveSave" -> {
        if (savingArchive || exportText != null || pending != null) return
        savingArchive = true
        picking?.invoke()
        val save = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
          type = "application/octet-stream"
          addCategory(Intent.CATEGORY_OPENABLE)
          putExtra(Intent.EXTRA_TITLE,"Hush-full.hush")
          putExtra(Intent.EXTRA_LOCAL_ONLY,true)
        }
        runCatching { checkNotNull(activityProvider()).startActivityForResult(save,ART_PICK) }
          .onFailure { picked(0,null) }
        return
      }
      "archiveReload" -> { activityProvider()?.recreate(); return }
      "settingsExport" -> { exportSettings(m); return }
      "timing" -> {
        val key = m.optString("key")
        if (key in listOf("tab0","tab1","tab2","tab3","tab4","queue","track")) {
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
            android.util.Log.i("HushTiming","Home ready at "+android.os.SystemClock.elapsedRealtime().minus(android.os.Process.getStartElapsedRealtime())+" ms")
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
      "jump" -> {
        val index = m.getInt("index")
        if (p.shuffleModeEnabled || p.mediaItemCount != m.getInt("count") ||
            index !in 0 until p.mediaItemCount || p.getMediaItemAt(index).mediaId != m.getString("uri")) {
          send(JSONObject().put("type","resync"))
          return
        }
        engine.markJump(index)
        p.seekTo(index,m.getLong("pos").coerceAtLeast(0))
        p.repeatMode = m.getInt("repeat").coerceIn(0,2)
        if (p.playbackState == Player.STATE_IDLE || p.playerError != null) p.prepare()
        p.playWhenReady = m.getBoolean("run")
      }
      "upcoming" -> {
        val index = m.getInt("index")
        // The player can advance between a tap and delivery of the command.
        // Keep that transition instead of seeking back to the previous song.
        if (p.currentMediaItemIndex != index || p.currentMediaItem?.mediaId != m.getString("uri")) {
          publish()
          return
        }
        val ids = m.getJSONArray("ids")
        val next = (0 until ids.length()).map { media?.invoke(ids.getString(it)) }
        if (next.any { it == null }) {
          publish()
          send(JSONObject().put("type","error"))
          return
        }
        val start = index + 1
        if (p.shuffleModeEnabled) p.shuffleModeEnabled = false
        val before = p.currentPosition
        p.replaceMediaItems(start, p.mediaItemCount, next.filterNotNull())
        android.util.Log.i("HushTiming", "Upcoming replaced: playing=${p.isPlaying}, state=${p.playbackState}, positionDelta=${p.currentPosition-before} ms")
      }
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
    archive.close()
    exportText = null
    pending?.onReceiveValue(null)
    pending = null
    rootView.findViewWithTag<View>("hush.soundcheck")?.isActivated = true
    port?.close()
    port = null
    removeView(browser)
    browser.destroy()
  }
}
