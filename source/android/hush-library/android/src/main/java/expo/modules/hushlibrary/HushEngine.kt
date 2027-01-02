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
import java.io.File

@androidx.media3.common.util.UnstableApi
internal class HushEngine(private val context: Context) {
  private var connection: ListenableFuture<MediaController>? = null
  data class Entry(val mediaItem: MediaItem, val revision: String, val album: Uri?)
  @Volatile var library = emptyMap<String, Entry>()

    private set

  fun controller(): MediaController? {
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

  private fun item(row: Map<String, Any>): MediaItem {
    val uri = row.getValue("uri").toString()
    val info = MediaMetadata.Builder()
      .setTitle(row["title"].toString())
      .setArtist(row["artist"].toString())
      .setAlbumTitle(row["album"].toString())
      .setAlbumArtist(row["albumArtist"] as? String)
      .setComposer(row["composer"] as? String)
      .setGenre(row["genre"] as? String)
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

  fun coverFile(uri: String): File? {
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

  fun close() {
    connection?.let { MediaController.releaseFuture(it) }
    connection = null
  }

  fun playerState(): Map<String,Any?>? {
      val connected = controller() ?: return null
      val recovery = PlaybackService.recovery
      val player: Player = recovery?.player ?: connected
      val snapshot = library
      if (snapshot.isNotEmpty()) recovery?.restore { snapshot[it]?.mediaItem }
      return mapOf(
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
    }

  fun scan(): Map<String,List<Any>> {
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
            // Some OEM providers reject optional columns. Keep the basic scan usable.
            val extra = if (Build.VERSION.SDK_INT >= 30)
              arrayOf(Audio.COMPOSER, Audio.ALBUM_ARTIST, Audio.GENRE, Audio.TRACK, Audio.DISC_NUMBER)
            else arrayOf(Audio.COMPOSER, Audio.TRACK)
            val cursor = try {
              context.contentResolver.query(collection, columns + extra, null, null, null)
            } catch (_: IllegalArgumentException) {
              context.contentResolver.query(collection, columns, null, null, null)
            }
            checkNotNull(cursor)
            cursor.use { c ->
              val composer = c.getColumnIndex(Audio.COMPOSER)
              val albumArtist = c.getColumnIndex("album_artist")
              val genre = c.getColumnIndex("genre")
              val track = c.getColumnIndex(Audio.TRACK)
              val disc = c.getColumnIndex("disc_number")
              fun tag(i: Int) = if (i < 0) "" else c.getString(i).orEmpty().trim().let { if (it == "<unknown>") "" else it }
              while (c.moveToNext()) {
                val number = tag(track).substringBefore('/').toIntOrNull() ?: 0
                val uri = ContentUris.withAppendedId(collection, c.getLong(0)).toString()
                val path = c.getString(9).orEmpty()
                val folder = if (Build.VERSION.SDK_INT >= 29) path.trimEnd('/') else path.substringBeforeLast('/', "")
                batch.add(mapOf(
                  "albumId" to c.getLong(12).toString(), "folder" to folder.ifBlank { "/" }, "volume" to volume,
                  "genre" to tag(genre), "albumArtist" to tag(albumArtist), "composer" to tag(composer),
                  "trackNumber" to number % 1000,
                  "disc" to (tag(disc).substringBefore('/').toIntOrNull() ?: number / 1000),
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
      android.util.Log.i("HushTiming", "Scan took " + (android.os.SystemClock.elapsedRealtime()-scanStart) + " ms, tracks=" + rows.size +
        ", genres=" + rows.count { !it["genre"]?.toString().isNullOrBlank() } + ", fallback=" + failures.size)
      return mapOf("tracks" to sorted,
        "unreadableVolumes" to failures)
    }
}

private val indexWriter = java.util.concurrent.Executors.newSingleThreadScheduledExecutor()
