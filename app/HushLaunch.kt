package app.hush.player

import android.animation.ValueAnimator
import android.app.Activity
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Typeface
import android.os.Build
import android.os.SystemClock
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
internal class HushLaunch(activity: Activity) : View(activity) {
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.rgb(228,254,114)
    textAlign = Paint.Align.CENTER
    textSize = 38f
    typeface = Typeface.create("serif", Typeface.BOLD_ITALIC)
    letterSpacing = -.07f
  }
  private val mark = Path().apply {
    moveTo(16f,15f); lineTo(38f,15f); lineTo(38f,46f); lineTo(60f,29f)
    lineTo(81f,29f); lineTo(81f,84f); lineTo(59f,84f); lineTo(59f,51f)
    lineTo(38f,68f); lineTo(38f,84f); lineTo(16f,84f); close()
  }
  private val bars = intArrayOf(16,42,26,54,76,47,30,52,22)
  private val motion = Build.VERSION.SDK_INT < 26 || ValueAnimator.areAnimatorsEnabled()
  private var start = 0L
  private var closing = false
  private val timeout = Runnable { finishLaunch() }

  fun show(activity: Activity) {
    tag = "hush.soundcheck"
    contentDescription = "Hush"
    setBackgroundColor(Color.rgb(20,20,20))
    setOnClickListener { /* Consume touches until the first real page is drawn. */ }
    (activity.window.decorView as ViewGroup).addView(this, ViewGroup.LayoutParams(-1,-1))
    postDelayed(timeout, 18000)
  }

  override fun onDraw(canvas: Canvas) {
    val now = SystemClock.uptimeMillis()
    if (start == 0L) start = now
    val t = if (motion) (now - start).toFloat() else 1800f
    canvas.translate(width/2f,height/2f)
    val scale = resources.displayMetrics.density
    canvas.scale(scale,scale)
    if (t < 1020) {
      paint.alpha = 255
      bars.forEachIndexed { i, h ->
        val phase = ((t - i*35)/740f).coerceIn(0f,1f)
        val y = (Math.sin(Math.PI*phase)*h/2).toFloat()
        val x = (i-4)*11f
        canvas.drawRoundRect(x-3,-y,x+3,y,3f,3f,paint)
      }
    }
    val logo = ((t-840)/450).coerceIn(0f,1f)
    paint.alpha = (logo*255).toInt()
    canvas.save()
    canvas.translate(-50f,-72f+16*(1-logo))
    canvas.drawPath(mark,paint)
    canvas.restore()
    val word = ((t-1000)/420).coerceIn(0f,1f)
    paint.alpha = (word*255).toInt()
    canvas.drawText("hush.",0f,62f+16*(1-word),paint)
    if (t < 1450) postInvalidateOnAnimation()
  }

  override fun setActivated(active: Boolean) {
    super.setActivated(active)
    if (active) finishLaunch()
  }

  private fun finishLaunch() {
    if (closing || !isAttachedToWindow) return
    closing = true
    removeCallbacks(timeout)
    val wait = if (motion) (start+1750-SystemClock.uptimeMillis()).coerceAtLeast(0) else 0
    postDelayed({
      animate().alpha(0f).setDuration(if (motion) 140 else 0).withEndAction {
        (parent as? ViewGroup)?.removeView(this)
      }.start()
    },wait)
  }
}
