package app.hush.player

import android.animation.ValueAnimator
import android.app.Activity
import android.webkit.*
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.drawable.AnimatedVectorDrawable
import android.widget.FrameLayout
import android.widget.ImageView
import android.view.Gravity
import android.graphics.Typeface
import android.os.Build

import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

internal fun Activity.immersiveHush() {
  WindowCompat.setDecorFitsSystemWindows(window, false)
  if (Build.VERSION.SDK_INT >= 28) {
    window.attributes = window.attributes.apply {
      layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
    }
  }
  WindowCompat.getInsetsController(window, window.decorView).apply {
    systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    hide(WindowInsetsCompat.Type.systemBars())
  }
}

// Cover the entire window, including the time before React and WebView initialise.
internal class HushLaunch(activity: Activity) : FrameLayout(activity) {
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.rgb(228,254,114)
    textAlign = Paint.Align.CENTER
    textSize = 38f
    typeface = Typeface.create("serif", Typeface.BOLD_ITALIC)
    letterSpacing = -.07f
  }
  private val motion = Build.VERSION.SDK_INT < 26 || ValueAnimator.areAnimatorsEnabled()

  private var closing = false
  private val timeout = Runnable { finishLaunch() }

  fun show(activity: Activity, preload: Boolean = true) {
    tag = "hush.soundcheck"
    contentDescription = "Hush"
    setBackgroundColor(Color.rgb(20,20,20))
    setOnClickListener { /* Consume touches until the first real page is drawn. */ }
    (activity.window.decorView as ViewGroup).addView(this, ViewGroup.LayoutParams(-1,-1))
    val intro = ImageView(activity).apply { setImageResource(R.drawable.hush_intro) }
    addView(intro, LayoutParams(-2,-2,Gravity.CENTER))
    val word = object : View(activity) {
      override fun onDraw(canvas: Canvas) {
        val density = resources.displayMetrics.density
        canvas.translate(width/2f,height/2f)
        canvas.scale(density,density)
        canvas.drawText("hush.",0f,62f,paint)
      }
    }
    val size = (200 * resources.displayMetrics.density).toInt()
    addView(word, LayoutParams(size,size,Gravity.CENTER))
    val vector = intro.drawable as AnimatedVectorDrawable
    vector.start()
    if (motion) {
      word.alpha = 0f
      word.translationY = 12f * resources.displayMetrics.density
      word.animate().alpha(1f).translationY(0f).setStartDelay(670).setDuration(230).start()
    } else vector.stop()
    postDelayed(timeout, 18000)
    if (!preload) return
    // Parse the bundled page in parallel with React startup and media recovery.
    postOnAnimation { post {
      if (!isAttachedToWindow || closing || isActivated) return@post
      val page = "https://hush.invalid/index.html"
      val web = WebView(activity)
      setTag(resources.getIdentifier("hush_preloaded_page","id",context.packageName), web)
      web.settings.apply {
        blockNetworkLoads = true
        allowFileAccess = false
        allowContentAccess = false
        domStorageEnabled = true
        javaScriptEnabled = true
        textZoom = 100
      }
      web.webViewClient = object : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
          if (request.url.toString() == page)
            return WebResourceResponse("text/html","UTF-8",activity.assets.open("hush.html"))
          return WebResourceResponse("text/plain","UTF-8",404,"Unavailable",emptyMap(),null)
        }
        override fun onPageFinished(view: WebView, url: String) {
          if (url == page) view.tag = "hush.parsed"
        }
      }
      web.loadUrl(page)
    } }
  }

  override fun onDetachedFromWindow() {
    (getTag(resources.getIdentifier("hush_preloaded_page","id",context.packageName)) as? WebView)?.destroy()
    super.onDetachedFromWindow()
  }

  override fun setActivated(active: Boolean) {
    super.setActivated(active)
    if (active) finishLaunch()
  }

  private fun finishLaunch() {
    if (closing || !isAttachedToWindow) return
    closing = true
    removeCallbacks(timeout)
    // Reveal the visually ready page without blending two full-screen layers.
    val root = parent as? ViewGroup ?: return
    if (isActivated && Build.VERSION.SDK_INT >= 29 && root.isHardwareAccelerated) {
      root.viewTreeObserver.registerFrameCommitCallback {
        val elapsed = android.os.SystemClock.elapsedRealtime() - android.os.Process.getStartElapsedRealtime()
        android.util.Log.i("HushTiming", "Home frame committed at $elapsed ms")
      }
    }
    root.removeView(this)
    root.invalidate()
  }
}
