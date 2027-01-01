package expo.modules.hushlibrary

import android.Manifest
import android.content.ComponentName
import android.content.ContentUris
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.provider.MediaStore.Audio.Media as Audio
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

@androidx.media3.common.util.UnstableApi
class HushLibraryModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext).applicationContext

  private var connection: ListenableFuture<MediaController>? = null
  private data class Entry(val mediaItem: MediaItem, val revision: String, val album: Uri?)
  private var chooser: HushSurface? = null
  @Volatile private var library = emptyMap<String, Entry>()

  private fun controller(): MediaController? {
    val existing = connection
    if (existing == null || existing.isCancelled) {
      val token = SessionToken(context, ComponentName(context, PlaybackService::class.java))
      connection = MediaController.Builder(context, token).buildAsync()
      return null
    }
    if (!existing.isDone) return null
    val player = try {
      existing.get()
    } catch (error: Exception) {
      connection = null
      throw error
    }
    if (player.isConnected) return player
    MediaController.releaseFuture(existing)
    connection = null
    return null
  }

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

  private fun item(row: Map<String, Any>): MediaItem {
    val uri = row.getValue("uri").toString()
    val info = MediaMetadata.Builder()
      .setTitle(row["title"].toString())
      .setArtist(row["artist"].toString())
      .setAlbumTitle(row["album"].toString())
      .build()
    return MediaItem.Builder().setUri(uri).setMediaId(uri).setMediaMetadata(info).build()
  }

  private fun embeddedCover(uri: Uri): Bitmap? {
    val reader = MediaMetadataRetriever()
    return try {
      reader.setDataSource(context, uri)
      val bytes = reader.embeddedPicture ?: return null
      val options = BitmapFactory.Options().apply { inJustDecodeBounds = true; inSampleSize = 1 }
      BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
      while (maxOf(options.outWidth, options.outHeight) / options.inSampleSize > 960) {
        options.inSampleSize *= 2
      }
      options.inJustDecodeBounds = false
      BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
    } catch (_: Exception) {
      null
    } finally {
      runCatching { reader.release() }
    }
  }

  private fun thumbnail(uri: Uri): Bitmap? {
    if (Build.VERSION.SDK_INT < 29) return null
    return runCatching {
      context.contentResolver.loadThumbnail(uri, android.util.Size(720,720), null)
    }.getOrNull()
  }

  private fun albumCover(album: Uri): Bitmap? {
    thumbnail(album)?.let { return it }
    val id = album.lastPathSegment?.toLongOrNull() ?: return null
    val art = ContentUris.withAppendedId(Uri.parse("content://media/external/audio/albumart"), id)
    return runCatching {
      context.contentResolver.openInputStream(art)?.use { BitmapFactory.decodeStream(it) }
    }.getOrNull()
  }

  private fun coverFile(uri: String): File? {
    val entry = library[uri] ?: return null
    val source = Uri.parse(uri)
    val key = source.pathSegments.joinToString("-")
    val target = File(context.cacheDir, "cover-$key-${entry.revision}.jpg")
    if (target.length() > 0) return target
    val picture = embeddedCover(source) ?: thumbnail(source) ?: entry.album?.let { albumCover(it) } ?: return null
    val tmp = File.createTempFile("sleeve", ".jpg", context.cacheDir)
    try {
      tmp.outputStream().use { check(picture.compress(Bitmap.CompressFormat.JPEG, 88, it)) }
      check(tmp.renameTo(target))
      return target
    } finally {
      picture.recycle()
      tmp.delete()
    }
  }

  override fun definition() = ModuleDefinition {
    Name("HushLibrary")
    View(HushSurface::class) {
      Events("onAction")
      Prop("catalog") { view: HushSurface, data: String ->
        view.picking = { chooser = view }
        view.cover = { uri -> coverFile(uri) }
        view.media = { uri -> library[uri]?.mediaItem }
        view.setCatalog(data)
      }
      Prop("snapshot") { view: HushSurface, data: String -> view.state(data) }
      Prop("backSignal") { view: HushSurface, n: Int -> view.back(n) }
      OnViewDestroys { view: HushSurface ->
        if (chooser === view) chooser = null
        view.close()
      }
    }
    OnActivityResult { _, result ->
      if (result.requestCode == HushSurface.ART_PICK) {
        chooser?.picked(result.resultCode, result.data)
        chooser = null
      }
    }
    OnDestroy {
      connection?.let { MediaController.releaseFuture(it) }
      connection = null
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

    AsyncFunction("playerState") {
      val connected = controller() ?: return@AsyncFunction null
      val recovery = PlaybackService.recovery
      val player: Player = recovery?.player ?: connected
      val snapshot = library
      if (snapshot.isNotEmpty()) recovery?.restore { snapshot[it]?.mediaItem }
      mapOf(
        "revision" to context.getSharedPreferences("hush.plays", Context.MODE_PRIVATE).getInt("revision", 0),
        "sleepMs" to (recovery?.remaining ?: 0.0),
        "count" to player.mediaItemCount,
        "queueIndex" to player.currentMediaItemIndex,
        "uri" to player.currentMediaItem?.mediaId,
        "playing" to player.isPlaying,
        "buffering" to (player.playbackState == Player.STATE_BUFFERING),
        "ready" to (player.playWhenReady && player.playbackState != Player.STATE_ENDED),
        "shuffle" to player.shuffleModeEnabled,
        "repeat" to player.repeatMode,
        "sampledAt" to System.currentTimeMillis().toDouble(),
        "playbackRate" to player.playbackParameters.speed.toDouble(),
        "position" to player.currentPosition.coerceAtLeast(0).toDouble(),
        "duration" to player.duration.coerceAtLeast(0).toDouble(),
        "error" to player.playerError?.errorCodeName
      )
    }.runOnQueue(Queues.MAIN)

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

    AsyncFunction("scan") {
      val scanStart = android.os.SystemClock.elapsedRealtime()
      val permission = if (Build.VERSION.SDK_INT >= 33) Manifest.permission.READ_MEDIA_AUDIO
        else Manifest.permission.READ_EXTERNAL_STORAGE
      check(context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED) {
        "Music access is required"
      }
      val hidden = context.getSharedPreferences("hush.hidden", Context.MODE_PRIVATE).all.keys
      val volumes = if (Build.VERSION.SDK_INT >= 29) MediaStore.getExternalVolumeNames(context)
        else setOf("external")
      val rows = mutableListOf<Map<String, Any>>()
      val failures = mutableListOf<String>()
      LibraryIndex(context).use { index ->
        for (volume in volumes) {
          val collection = Audio.getContentUri(volume)
          val columns = arrayOf(Audio._ID, Audio.DISPLAY_NAME, Audio.TITLE, Audio.ARTIST,
            Audio.ALBUM, Audio.DURATION, Audio.IS_MUSIC, Audio.SIZE, Audio.DATE_MODIFIED,
            if (Build.VERSION.SDK_INT >= 29) Audio.RELATIVE_PATH else Audio.DATA, Audio.YEAR, Audio.DATE_ADDED, Audio.ALBUM_ID)
          val batch = mutableListOf<Map<String, Any>>()
          try {
            val cursor = context.contentResolver.query(collection, columns, null, null, null)
            checkNotNull(cursor)
            cursor.use { c ->
              while (c.moveToNext()) {
                val uri = ContentUris.withAppendedId(collection, c.getLong(0)).toString()
                val path = c.getString(9).orEmpty()
                val folder = if (Build.VERSION.SDK_INT >= 29) path.trimEnd('/') else path.substringBeforeLast('/', "")
                batch.add(mapOf(
                  "albumId" to c.getLong(12).toString(), "folder" to folder.ifBlank { "/" }, "volume" to volume,
                  "year" to c.getInt(10), "added" to c.getLong(11).toDouble(),
                  "uri" to uri, "filename" to c.getString(1).orEmpty(),
                  "title" to (c.getString(2)?.takeIf { it.isNotBlank() } ?: c.getString(1).orEmpty()),
                  "artist" to c.getString(3).orEmpty(), "album" to c.getString(4).orEmpty(),
                  "durationMs" to c.getLong(5).toDouble(), "music" to (c.getInt(6) != 0),
                  "size" to c.getLong(7).toDouble(), "modified" to c.getLong(8).toDouble()))
              }
            }
          } catch (e: SecurityException) { throw e }
            catch (e: RuntimeException) {
              failures.add(volume)
              rows.addAll(index.cached(volume))
              continue
            }
          val app = context
          indexWriter.schedule({
            runCatching { LibraryIndex(app).use { it.replace(volume, batch) } }
              .onFailure { android.util.Log.w("HushIndex", "Unable to update fallback index") }
          }, 3, java.util.concurrent.TimeUnit.SECONDS)
          rows.addAll(batch)
        }
      }
      rows.removeAll { it["uri"] in hidden }
      library = rows.associate { row ->
        val media = item(row)
        val albumId = row["albumId"]?.toString()?.toLongOrNull() ?: 0
        val album = if (albumId > 0 && row["album"] !in listOf(null, "", "<unknown>")) {
          ContentUris.withAppendedId(MediaStore.Audio.Albums.getContentUri(row["volume"].toString()), albumId)
        } else null
        media.mediaId to Entry(media, "${row["size"]}-${row["modified"]}-$albumId", album)
      }
      // Compute the sort key once per file instead of twice per comparison.
      val sorted = rows.map { it["title"].toString().lowercase() to it }.sortedBy { it.first }.map { it.second }
      android.util.Log.i("HushTiming", "Scan took " + (android.os.SystemClock.elapsedRealtime()-scanStart) + " ms")
      mapOf("tracks" to sorted,
        "unreadableVolumes" to failures)
    }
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

private val indexWriter = java.util.concurrent.Executors.newSingleThreadScheduledExecutor()
