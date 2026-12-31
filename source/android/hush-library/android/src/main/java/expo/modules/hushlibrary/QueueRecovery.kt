package expo.modules.hushlibrary

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.ShuffleOrder
import org.json.JSONArray

@UnstableApi
internal class QueueRecovery(context: Context, val player: ExoPlayer) : Player.Listener {
  private var jumpIndex = -1
  private var jumpTime = 0L
  fun markJump(index: Int) {
    jumpIndex = index
    jumpTime = System.currentTimeMillis()
  }
  fun markAudio(index: Int, start: Long) {
    if (index != jumpIndex || start < jumpTime) return
    jumpIndex = -1
    val elapsed = start - jumpTime
    if (elapsed < 5000) android.util.Log.i("HushTiming", "jump to audio advancing $elapsed ms")
  }
  private val prefs = context.getSharedPreferences("hush.queue.v1", Context.MODE_PRIVATE)
  private val handler = Handler(Looper.getMainLooper())
  private var pending = prefs.contains("items")
  private var deadline = 0L
  private val sleep = Runnable {
    deadline = 0
    player.pause()
  }
  val remaining get() = (deadline - SystemClock.elapsedRealtime()).coerceAtLeast(0L).toDouble()

  fun timer(minutes: Int) {
    handler.removeCallbacks(sleep)
    deadline = 0
    if (minutes > 0) {
      deadline = SystemClock.elapsedRealtime() + minutes * 60000L
      handler.postDelayed(sleep, minutes * 60000L)
    }
  }

  private val checkpoint = object : Runnable {
    override fun run() {
      if (player.isPlaying) save(false)
      handler.postDelayed(this, 5000)
    }
  }

  init {
    player.addListener(this)
    handler.postDelayed(checkpoint, 5000)
  }

  fun order(shuffle: Boolean): List<Int> {
    val timeline = player.currentTimeline
    var i = timeline.getFirstWindowIndex(shuffle)
    return buildList {
      while (i >= 0 && size < timeline.windowCount) {
        add(i)
        i = timeline.getNextWindowIndex(i, Player.REPEAT_MODE_OFF, shuffle)
      }
    }
  }

  // Wait for a successful MediaStore scan before resolving saved URIs.
  fun restore(resolve: (String) -> MediaItem?) {
    if (!pending || player.mediaItemCount != 0) return
    val ids = runCatching { JSONArray(prefs.getString("items", "[]")) }.getOrNull() ?: return
    val available = (0 until ids.length()).mapNotNull { i ->
      resolve(ids.optString(i))?.let { i to it }
    }
    if (available.isEmpty()) return
    val saved = prefs.getInt("index", 0)
    val index = available.indexOfFirst { it.first >= saved }.let { if (it < 0) 0 else it }
    val position = if (available[index].first == saved) prefs.getLong("position", 0L) else 0L
    val mapping = available.mapIndexed { new, pair -> pair.first to new }.toMap()
    val permutation = runCatching {
      val raw = JSONArray(prefs.getString("order", "[]"))
      (0 until raw.length()).mapNotNull { mapping[raw.optInt(it, -1)] }
    }.getOrDefault(emptyList())
    player.removeListener(this)
    player.pause()
    player.setMediaItems(available.map { it.second }, index, position)
    if (permutation.size == available.size && permutation.distinct().size == available.size) {
      player.setShuffleOrder(ShuffleOrder.DefaultShuffleOrder(permutation.toIntArray(), System.nanoTime()))
    }
    player.shuffleModeEnabled = prefs.getBoolean("shuffle", false)
    player.repeatMode = prefs.getInt("repeat", 0).coerceIn(0, 2)
    pending = false
    player.addListener(this)
    player.prepare()
    save(available.size != ids.length())
  }

  private var playlistChanged = false
  override fun onTimelineChanged(timeline: androidx.media3.common.Timeline, reason: Int) {
    if (reason == Player.TIMELINE_CHANGE_REASON_PLAYLIST_CHANGED) playlistChanged = true
  }

  override fun onEvents(player: Player, events: Player.Events) {
    val changed = playlistChanged
    playlistChanged = false
    if (player.mediaItemCount > 0 && pending) {
      pending = false
      save(true)
    } else if (events.containsAny(Player.EVENT_TIMELINE_CHANGED, Player.EVENT_POSITION_DISCONTINUITY,
        Player.EVENT_MEDIA_ITEM_TRANSITION, Player.EVENT_PLAY_WHEN_READY_CHANGED,
        Player.EVENT_IS_PLAYING_CHANGED, Player.EVENT_REPEAT_MODE_CHANGED, Player.EVENT_SHUFFLE_MODE_ENABLED_CHANGED)) {
      save(changed)
    }
  }

  private fun save(queueChanged: Boolean) {
    if (pending) return
    if (player.mediaItemCount == 0) {
      timer(0)
      prefs.edit().clear().apply()
      return
    }
    val edit = prefs.edit()
    if (queueChanged) {
      edit.putString("items", JSONArray((0 until player.mediaItemCount).map { player.getMediaItemAt(it).mediaId }).toString())
      edit.putString("order", JSONArray(order(true)).toString())
    }
    edit.putInt("index", player.currentMediaItemIndex)
      .putLong("position", player.currentPosition.coerceAtLeast(0))
      .putBoolean("shuffle", player.shuffleModeEnabled)
      .putInt("repeat", player.repeatMode).apply()
  }

  fun close() {
    handler.removeCallbacksAndMessages(null)
    player.removeListener(this)
    save(false)
  }
}
