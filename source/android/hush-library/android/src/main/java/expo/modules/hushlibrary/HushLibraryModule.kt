package expo.modules.hushlibrary

import android.Manifest
import android.content.ContentUris
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.provider.MediaStore
import android.provider.MediaStore.Audio.Media as Audio
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class HushLibraryModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext).applicationContext

  override fun definition() = ModuleDefinition {
    Name("HushLibrary")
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
          Audio.ALBUM, Audio.DURATION, Audio.IS_MUSIC, Audio.SIZE)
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
                "size" to c.getLong(7).toDouble()))
            }
          }
        } catch (e: SecurityException) { throw e }
          catch (e: RuntimeException) { failures.add(volume) }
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
