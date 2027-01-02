package expo.modules.hushlibrary

import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Base64
import java.io.File
import java.util.concurrent.Executors

// One outstanding encrypted block at a time. No plaintext in cache or shared storage.
internal class BackupWriter(private val app: Context) {
  private val worker = Executors.newSingleThreadExecutor()
  private val main = Handler(Looper.getMainLooper())
  private var file: File? = null
  @Volatile private var closed = false

  private fun run(done: (Boolean) -> Unit, task: () -> Unit) {
    worker.execute {
      val ok = runCatching(task).isSuccess
      if (!ok) discard()
      main.post { if (!closed) done(ok) }
    }
  }

  private fun discard() { file?.delete(); file = null }

  fun block(data: String, first: Boolean, done: (Boolean) -> Unit) = run(done) {
    if (first) {
      discard()
      file = File.createTempFile("hush-", ".backup", app.cacheDir)
    }
    val out = checkNotNull(file)
    require(data.length in 1..400000)
    val bytes = Base64.decode(data, Base64.NO_WRAP)
    require(out.length() + bytes.size <= 512L * 1024 * 1024)
    out.appendBytes(bytes)
  }

  fun finish(uri: Uri?, done: (Boolean) -> Unit) = run(done) {
    try {
      if (uri != null) {
        val src = checkNotNull(file)
        require(src.length() > 36)
        checkNotNull(app.contentResolver.openOutputStream(uri,"wt")).use { output ->
          src.inputStream().use { check(it.copyTo(output) == src.length()) }
        }
      }
    } finally { discard() }
  }

  fun close() {
    closed = true
    worker.execute { discard() }
    worker.shutdown()
  }
}
