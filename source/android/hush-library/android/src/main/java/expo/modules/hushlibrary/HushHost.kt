package expo.modules.hushlibrary

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.media3.common.util.UnstableApi
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors

// Android can start the same packaged player without mounting a second UI
// toolkit just to forward a catalogue, permission results and a playback clock.
@UnstableApi
class HushHost(private val activity: Activity, private val root: FrameLayout, private val fallback: () -> Unit) {
  private val main = Handler(Looper.getMainLooper())
  private val worker = Executors.newSingleThreadExecutor()
  private val engine = HushEngine(activity.applicationContext)
  private var page: HushPage? = null
  private var pending: String? = null
  private var generation = 0
  private var closed = false
  private var visible = false
  private var loaded = false
  private var resumeScan = false
  private val permission = if (Build.VERSION.SDK_INT >= 33) Manifest.permission.READ_MEDIA_AUDIO
    else Manifest.permission.READ_EXTERNAL_STORAGE
  private fun granted() = activity.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED
  private fun mark(name: String) {
    android.util.Log.i("HushTiming", "$name at ${SystemClock.elapsedRealtime()-android.os.Process.getStartElapsedRealtime()} ms")
  }
  private val timeout = Runnable { if (!loaded && !closed) fallback() }

  fun start() {
    // Only load provider classes off-thread. All WebView operations stay on main.
    if (Build.VERSION.SDK_INT >= 28) Thread({
      runCatching { WebView.getWebViewClassLoader() }
    }, "HushWebProvider").start()
    main.postDelayed(timeout, 16000)
    root.postOnAnimation { root.post {
      if (closed) return@post
      mark("Page create")
      val view = HushPage(activity, { activity }, ::action)
      view.cover = engine::coverFile
      view.media = { engine.library[it]?.mediaItem }
      page = view
      root.addView(view, FrameLayout.LayoutParams(-1,-1))
      mark("Page attached")
      schedule(0)
    } }
  }

  private val refresh = Runnable { if (visible && !closed && granted()) scan() }
  private val changes = object : android.database.ContentObserver(main) {
    override fun onChange(selfChange: Boolean) {
      if (!visible || closed) return
      main.removeCallbacks(refresh)
      main.postDelayed(refresh, 950)
    }
  }
  private var observing = false
  private fun observeAudio() {
    if (observing || !granted() || !visible) return
    val volumes = mutableSetOf("external")
    if (Build.VERSION.SDK_INT >= 29) volumes.addAll(android.provider.MediaStore.getExternalVolumeNames(activity))
    for (volume in volumes) {
      try {
        val uri = android.provider.MediaStore.Audio.Media.getContentUri(volume)
        activity.contentResolver.registerContentObserver(uri, true, changes)
        observing = true
      } catch (_: SecurityException) { break }
    }
  }
  private fun stopObserving() {
    main.removeCallbacks(refresh)
    if (observing) activity.contentResolver.unregisterContentObserver(changes)
    observing = false
  }

  private fun scan() {
    observeAudio()
    val request = ++generation
    val access = granted()
    pending = null
    worker.execute {
      val result = runCatching {
        val scan = if (access) engine.scan() else emptyMap()
        val rows = scan["tracks"].orEmpty()
        val failed = scan["unreadableVolumes"].orEmpty().size
        val prefs = activity.getSharedPreferences("hush.player", Context.MODE_PRIVATE)
        val theme = prefs.getString("appearance","Print-light").orEmpty().split('-')
        val appearance = JSONObject().put("edition",theme.firstOrNull()?.takeIf { it in listOf("Original","Hybrid","Print") } ?: "Print")
          .put("mode",listOf("Light","Dark","AMOLED").firstOrNull { it.equals(theme.getOrNull(1),true) } ?: "Light")
          .put("adaptive",theme.getOrNull(2)!="fixed").put("tone",theme.getOrNull(3) ?: "Lime")
        val lists = runCatching { JSONArray(prefs.getString("lists","[]")) }.getOrDefault(JSONArray())
        JSONObject().put("access",if(access)"granted" else "request").put("appearance",appearance)
          .put("unreadable",failed).put("lists",lists).put("rawLabels",true).put("tracks",JSONArray(rows)).toString()
      }
      main.post {
        if (closed || request != generation) return@post
        if (access != granted()) { scan(); return@post }
        val json = result.getOrElse {
          if (!loaded) fallback() else android.widget.Toast.makeText(activity,"Could not refresh music. Try again.",0).show()
          return@post
        }
        mark("Catalogue encoded")
        pending = json
        schedule(0)
      }
    }
  }

  private fun schedule(delay: Long) {
    main.removeCallbacks(poll)
    if (visible && !closed) main.postDelayed(poll, delay)
  }
  private val poll = object : Runnable {
    override fun run() {
      if (!visible || closed) return
      val state = runCatching { engine.playerState() }.getOrNull()
      val view = page
      val data = pending
      if (data != null && view != null && (state != null || !granted())) {
        val cutout = if (Build.VERSION.SDK_INT >= 28) root.rootWindowInsets?.displayCutout?.safeInsetTop ?: 0 else 0
        val top = cutout / activity.resources.displayMetrics.density
        pending = null
        view.setCatalog(data.dropLast(1)+",\"top\":"+top+"}")
        mark("Catalogue handed off")
      }
      if (loaded && state != null) view?.state(JSONObject(state).toString())
      schedule(if (state == null) 60 else 500)
    }
  }

  private fun action(event: Map<String,Any>) {
    when(event["action"]) {
      "exit" -> activity.moveTaskToBack(true)
      "failure" -> fallback()
      "loaded" -> { loaded = true; main.removeCallbacks(timeout) }
      "scan" -> scan()
      "access" -> {
        val prefs = activity.getSharedPreferences("hush.player",Context.MODE_PRIVATE)
        if (granted()) scan()
        else if (prefs.getBoolean("askedAudio",false) && !activity.shouldShowRequestPermissionRationale(permission)) {
          activity.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:"+activity.packageName)))
        } else {
          prefs.edit().putBoolean("askedAudio",true).apply()
          activity.requestPermissions(arrayOf(permission), 901)
        }
      }
    }
  }

  fun resume() {
    visible = true
    observeAudio()
    if (generation == 0 || resumeScan) scan()
    resumeScan = false
    schedule(0)
  }
  fun pause() {
    visible = false
    stopObserving()
    resumeScan = true
    main.removeCallbacks(poll)
  }
  fun stopped() { resumeScan = true }
  fun permissionResult(code: Int) { if (code == 901) scan() }
  fun picked(code: Int, result: Int, data: Intent?) {
    if (code == HushSurface.ART_PICK) page?.picked(result,data)
  }
  fun back() { if (loaded) page?.back(1) else activity.finish() }
  fun close() {
    closed = true
    stopObserving()
    main.removeCallbacksAndMessages(null)
    worker.shutdownNow()
    page?.close()
    engine.close()
  }
}
