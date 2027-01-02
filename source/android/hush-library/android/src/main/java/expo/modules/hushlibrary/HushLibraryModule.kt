package expo.modules.hushlibrary

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.net.Uri
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

@androidx.media3.common.util.UnstableApi
class HushLibraryModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext).applicationContext

  private val engine = lazy { HushEngine(context) }
  private var chooser: HushSurface? = null
  private val library get() = engine.value.library
  private fun controller() = engine.value.controller()
  private fun coverFile(uri: String) = engine.value.coverFile(uri)

  private val palettes = android.util.LruCache<String, List<Int>>(128)

  // Weight hue bins by chroma, then keep distinct peaks in prominence order.
  private fun swatches(bitmap: Bitmap): List<Int> {
    val hsv = FloatArray(3)
    val bins = Array(72) { DoubleArray(4) }
    for (x in 0 until bitmap.width step maxOf(1, bitmap.width / 64)) {
      for (y in 0 until bitmap.height step maxOf(1, bitmap.height / 64)) {
        val color = bitmap.getPixel(x, y)
        Color.colorToHSV(color, hsv)
        val chroma = hsv[1] * hsv[2] * 255
        if (chroma < 7 || hsv[2] < .07f) continue
        val bin = bins[((hsv[0] + 2.5f) / 5).toInt() % 72]
        val weight = Math.pow(chroma.toDouble(), 1.28)
        bin[0] += weight
        bin[1] += Color.red(color) * weight
        bin[2] += Color.green(color) * weight
        bin[3] += Color.blue(color) * weight
      }
    }
    val scores = bins.indices.map { i ->
      bins[i][0] + .7 * (bins[(i+71)%72][0] + bins[(i+1)%72][0]) +
        .32 * (bins[(i+70)%72][0] + bins[(i+2)%72][0])
    }
    val chosen = mutableListOf<Int>()
    for (i in scores.indices.sortedByDescending { scores[it] }) {
      if (bins[i][0] == 0.0 || scores[i] < scores[chosen.firstOrNull() ?: i] * .035) continue
      if (chosen.any { kotlin.math.abs(it-i) !in 5..67 }) continue
      chosen.add(i)
      if (chosen.size == 6) break
    }
    return chosen.map { i ->
      val bin = bins[i]
      fun channel(n: Int) = (bin[n] / bin[0]).toInt().coerceIn(0, 255)
      Color.rgb(channel(1), channel(2), channel(3)) and 0xffffff
    }
  }

  override fun definition() = ModuleDefinition {
    Name("HushLibrary")
    View(HushSurface::class) {
      Events("onAction")
      Prop("catalog") { view: HushSurface, data: String ->
        view.page.picking = { chooser = view }
        view.page.cover = { uri -> coverFile(uri) }
        view.page.media = { uri -> library[uri]?.mediaItem }
        view.page.setCatalog(data)
      }
      Prop("snapshot") { view: HushSurface, data: String -> view.page.state(data) }
      Prop("backSignal") { view: HushSurface, n: Int -> view.page.back(n) }
      OnViewDestroys { view: HushSurface ->
        if (chooser === view) chooser = null
        view.page.close()
      }
    }
    OnActivityResult { _, result ->
      if (result.requestCode == HushSurface.ART_PICK) {
        chooser?.page?.picked(result.resultCode, result.data)
        chooser = null
      }
    }
    OnDestroy {
      if (engine.isInitialized()) engine.value.close()
    }

    Function("playlists") {
      context.getSharedPreferences("hush.player", Context.MODE_PRIVATE).getString("lists", "[]") ?: "[]"
    }
    Function("savePlaylists") { json: String ->
      context.getSharedPreferences("hush.player", Context.MODE_PRIVATE).edit().putString("lists", json).apply()
    }
    AsyncFunction("counts") {
      context.getSharedPreferences("hush.plays", Context.MODE_PRIVATE).all.filterKeys { it != "revision" }
    }
    Function("appearance") {
      context.getSharedPreferences("hush.player", Context.MODE_PRIVATE)
        .getString("appearance", "Print-light") ?: "Print-light"
    }
    Function("setAppearance") { value: String ->
      context.getSharedPreferences("hush.player", Context.MODE_PRIVATE)
        .edit().putString("appearance", value).apply()
    }

    AsyncFunction("playerState") { engine.value.playerState() }.runOnQueue(Queues.MAIN)

    AsyncFunction("playQueue") { uris: List<String>, start: String, ordered: Boolean ->
      val player = checkNotNull(controller()) { "Player is reconnecting" }
      val snapshot = library
      val items = uris.mapNotNull { snapshot[it]?.mediaItem }
      val index = items.indexOfFirst { it.mediaId == start }
      check(index >= 0) { "Track unavailable. Refresh your library." }
      if (ordered) {
        player.shuffleModeEnabled = false
        player.repeatMode = Player.REPEAT_MODE_OFF
      }
      player.setMediaItems(items, index, 0L)
      player.prepare()
      player.play()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("queue") {
      val recovery = checkNotNull(PlaybackService.recovery)
      val player = recovery.player
      recovery.order(player.shuffleModeEnabled).map { player.getMediaItemAt(it).mediaId }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("editQueue") { action: String, uri: String ->
      val player = checkNotNull(PlaybackService.recovery).player
      val index = (0 until player.mediaItemCount).first { player.getMediaItemAt(it).mediaId == uri }
      when (action) {
        "remove" -> player.removeMediaItem(index)
        "play" -> {
          player.seekToDefaultPosition(index)
          if (player.playbackState == Player.STATE_IDLE) player.prepare()
          player.play()
        }
      }
      Unit
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("control") { action: String, value: Double ->
      val player = checkNotNull(controller()) { "Player is reconnecting" }
      when (action) {
        "toggle" -> {
          if (player.playWhenReady && player.playerError == null && player.playbackState != Player.STATE_ENDED) {
            player.pause()
          } else {
            if (player.playbackState == Player.STATE_ENDED) player.seekToDefaultPosition(0)
            if (player.playbackState == Player.STATE_IDLE) player.prepare()
            player.play()
          }
        }
        "next" -> {
          if (player.hasNextMediaItem()) {
            val retry = player.playerError != null
            player.seekToNextMediaItem()
            if (retry) {
              player.prepare()
              player.play()
            }
          }
        }
        "previous" -> player.seekToPrevious()
        "seek" -> player.seekTo(value.toLong().coerceAtLeast(0))
        "shuffle" -> player.shuffleModeEnabled = !player.shuffleModeEnabled
        "repeat" -> player.repeatMode = (player.repeatMode + 1) % 3
        "timer" -> PlaybackService.recovery?.timer(value.toInt().coerceIn(0, 180))
        "stop" -> player.clearMediaItems()
      }
      Unit
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("artwork") { uri: String ->
      val target = coverFile(uri) ?: return@AsyncFunction null
      val colors = palettes.get(target.name) ?: run {
        val sample = BitmapFactory.decodeFile(target.path, BitmapFactory.Options().apply { inSampleSize = 8 })
          ?: return@AsyncFunction null
        try { swatches(sample).also { palettes.put(target.name, it) } }
        finally { sample.recycle() }
      }
      mapOf("uri" to Uri.fromFile(target).toString(), "colors" to colors)
    }

    AsyncFunction("scan") { engine.value.scan() }
    AsyncFunction("hide") { uri: String, label: String ->
      val prefs = context.getSharedPreferences("hush.hidden", Context.MODE_PRIVATE)
      check(prefs.edit().putString(uri, label).commit())
      android.os.Handler(android.os.Looper.getMainLooper()).post {
        controller()?.let { player ->
          for (i in player.mediaItemCount - 1 downTo 0) {
            if (player.getMediaItemAt(i).mediaId == uri) player.removeMediaItem(i)
          }
        }
      }
      true
    }
    AsyncFunction("restore") { uri: String ->
      context.getSharedPreferences("hush.hidden", Context.MODE_PRIVATE).edit().remove(uri).commit()
    }
    AsyncFunction("hidden") {
      context.getSharedPreferences("hush.hidden", Context.MODE_PRIVATE).all
        .map { (uri, label) -> mapOf("uri" to uri, "label" to label.toString()) }
    }
  }
}
