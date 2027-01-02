package app.hush.player

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.widget.FrameLayout
import expo.modules.hushlibrary.HushHost

class MainActivity : Activity() {
  private lateinit var host: HushHost
  private var switching = false

  override fun onCreate(savedInstanceState: Bundle?) {
    setTheme(R.style.AppTheme)
    super.onCreate(null)
    immersiveHush()
    val root = FrameLayout(this)
    setContentView(root)
    HushLaunch(this).show(this, preload = false)
    host = HushHost(this,root) {
      if (!switching && !isFinishing) {
        switching = true
        startActivity(Intent(this, ReactFallbackActivity::class.java))
        finish()
      }
    }
    host.start()
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) immersiveHush()
  }

  override fun onResume() { super.onResume(); host.resume() }
  override fun onPause() { host.pause(); super.onPause() }
  override fun onStop() { host.stopped(); super.onStop() }
  override fun onDestroy() { host.close(); super.onDestroy() }
  override fun onBackPressed() { host.back() }
  override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
    super.onActivityResult(requestCode,resultCode,data)
    host.picked(requestCode,resultCode,data)
  }
  override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
    super.onRequestPermissionsResult(requestCode,permissions,grantResults)
    host.permissionResult(requestCode)
  }
}
