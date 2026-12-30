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

class HushLibraryModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext).applicationContext

  private var connection: ListenableFuture<MediaController>? = null
  private data class Entry(val mediaItem: MediaItem, val revision: String)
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

  private fun accent(bitmap: Bitmap): Int {
    val hsv = FloatArray(3)
    var best = 0x809BC0
    var bestScore = 0f
    for (x in 0 until bitmap.width step maxOf(1, bitmap.width / 12)) {
      for (y in 0 until bitmap.height step maxOf(1, bitmap.height / 12)) {
        val color = bitmap.getPixel(x, y)
        Color.colorToHSV(color, hsv)
        val score = hsv[1] * hsv[2]
        if (score > bestScore) {
          best = color and 0xffffff
          bestScore = score
        }
      }
    }
    return best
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

  override fun definition() = ModuleDefinition {
    Name("HushLibrary")
    OnDestroy {
      connection?.let { MediaController.releaseFuture(it) }
      connection = null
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
      val player = controller() ?: return@AsyncFunction null
      mapOf(
        "uri" to player.currentMediaItem?.mediaId,
        "playing" to player.isPlaying,
        "ready" to (player.playWhenReady && player.playbackState != Player.STATE_ENDED),
        "shuffle" to player.shuffleModeEnabled,
        "repeat" to player.repeatMode,
        "position" to player.currentPosition.coerceAtLeast(0).toDouble(),
        "duration" to player.duration.coerceAtLeast(0).toDouble(),
        "error" to player.playerError?.errorCodeName
      )
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("playQueue") { uris: List<String>, start: String ->
      val player = checkNotNull(controller()) { "Player is reconnecting" }
      val snapshot = library
      val items = uris.mapNotNull { snapshot[it]?.mediaItem }
      val index = items.indexOfFirst { it.mediaId == start }
      check(index >= 0) { "Track unavailable. Refresh your library." }
      player.setMediaItems(items, index, 0L)
      player.prepare()
      player.play()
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
        "stop" -> player.clearMediaItems()
      }
      Unit
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("artwork") { uri: String ->
      val entry = library[uri] ?: return@AsyncFunction null
      val key = Uri.parse(uri).pathSegments.joinToString("-")
      val target = File(context.cacheDir, "cover-$key-${entry.revision}.jpg")
      if (!target.exists()) {
        val retriever = MediaMetadataRetriever()
        try {
          retriever.setDataSource(context, Uri.parse(uri))
          val bytes = retriever.embeddedPicture ?: return@AsyncFunction null
          val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
          BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
          while (maxOf(options.outWidth, options.outHeight) / options.inSampleSize > 960) {
            options.inSampleSize *= 2
          }
          options.inJustDecodeBounds = false
          val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options) ?: return@AsyncFunction null
          val tmp = File.createTempFile("sleeve", ".jpg", context.cacheDir)
          try {
            tmp.outputStream().use { check(bitmap.compress(Bitmap.CompressFormat.JPEG, 88, it)) }
            check(tmp.renameTo(target))
          } finally {
            bitmap.recycle()
            tmp.delete()
          }
        } catch (_: Exception) {
          return@AsyncFunction null
        } finally {
          retriever.release()
        }
      }
      val sample = BitmapFactory.decodeFile(target.path, BitmapFactory.Options().apply { inSampleSize = 8 })
        ?: return@AsyncFunction null
      val color = accent(sample)
      sample.recycle()
      mapOf("uri" to Uri.fromFile(target).toString(), "color" to color)
    }

    AsyncFunction("scan") {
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
      for (volume in volumes) {
        val collection = Audio.getContentUri(volume)
        val columns = arrayOf(Audio._ID, Audio.DISPLAY_NAME, Audio.TITLE, Audio.ARTIST,
          Audio.ALBUM, Audio.DURATION, Audio.IS_MUSIC, Audio.SIZE, Audio.DATE_MODIFIED)
        try {
          val cursor = context.contentResolver.query(collection, columns, null, null, null)
          if (cursor == null) { failures.add(volume); continue }
          cursor.use { c ->
            while (c.moveToNext()) {
              val uri = ContentUris.withAppendedId(collection, c.getLong(0)).toString()
              if (uri in hidden) continue
              rows.add(mapOf(
                "uri" to uri, "filename" to c.getString(1).orEmpty(),
                "title" to (c.getString(2)?.takeIf { it.isNotBlank() } ?: c.getString(1).orEmpty()),
                "artist" to c.getString(3).orEmpty(), "album" to c.getString(4).orEmpty(),
                "durationMs" to c.getLong(5).toDouble(), "music" to (c.getInt(6) != 0),
                "size" to c.getLong(7).toDouble(), "modified" to c.getLong(8).toDouble()))
            }
          }
        } catch (e: SecurityException) { throw e }
          catch (e: RuntimeException) { failures.add(volume) }
      }
      library = rows.associate { row ->
        val media = item(row)
        media.mediaId to Entry(media, "${row["size"]}-${row["modified"]}")
      }
      mapOf("tracks" to rows.sortedBy { it["title"].toString().lowercase() },
        "unreadableVolumes" to failures)
    }
    AsyncFunction("hide") { uri: String, label: String ->
      val prefs = context.getSharedPreferences("hush.hidden", Context.MODE_PRIVATE)
      prefs.edit().putString(uri, label).commit()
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
