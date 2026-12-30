package expo.modules.hushlibrary

import android.content.Context
import android.database.sqlite.SQLiteOpenHelper
import android.database.sqlite.SQLiteDatabase
import org.json.JSONObject

/** Only replace a volume after its cursor has been read completely. */
internal class LibraryIndex(context: Context) : SQLiteOpenHelper(context, "library.db", null, 1) {
  override fun onCreate(db: SQLiteDatabase) {
    db.execSQL("CREATE TABLE tracks(uri TEXT PRIMARY KEY, volume TEXT NOT NULL, metadata TEXT NOT NULL)")
    db.execSQL("CREATE INDEX by_volume ON tracks(volume)")
  }

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
    error("Unsupported library migration $oldVersion to $newVersion")
  }

  fun replace(volume: String, rows: List<Map<String, Any>>) {
    val db = writableDatabase
    db.beginTransaction()
    try {
      db.delete("tracks", "volume=?", arrayOf(volume))
      db.compileStatement("INSERT INTO tracks VALUES (?, ?, ?)").use { insert ->
        for (row in rows) {
          insert.bindString(1, row.getValue("uri").toString())
          insert.bindString(2, volume)
          insert.bindString(3, JSONObject(row).toString())
          insert.executeInsert()
        }
      }
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
  }

  fun cached(volume: String): List<Map<String, Any>> = buildList {
    readableDatabase.rawQuery("SELECT metadata FROM tracks WHERE volume=?", arrayOf(volume)).use { cursor ->
      while (cursor.moveToNext()) {
        val row = JSONObject(cursor.getString(0))
        add(row.keys().asSequence().associateWith { row.get(it) })
      }
    }
  }
}
