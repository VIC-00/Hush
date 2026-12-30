package expo.modules.hushlibrary

import android.app.PendingIntent
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.Player
import androidx.media3.common.MediaItem
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService

@UnstableApi
class PlaybackService : MediaSessionService() {
  companion object {
    internal var recovery: QueueRecovery? = null
      private set
  }

  private lateinit var session: MediaSession

  override fun onCreate() {
    super.onCreate()
    val player = ExoPlayer.Builder(this)
      .setAudioAttributes(AudioAttributes.DEFAULT, true)
      .setHandleAudioBecomingNoisy(true)
      .setWakeMode(C.WAKE_MODE_LOCAL)
      .build()
    // Count actual playback starts, including background transitions, once per item.
    player.addListener(object : Player.Listener {
      private var counted = false
      override fun onMediaItemTransition(item: MediaItem?, reason: Int) { counted = false }
      override fun onEvents(player: Player, events: Player.Events) {
        val id = player.currentMediaItem?.mediaId ?: return
        if (!player.isPlaying || counted) return
        counted = true
        val stats = getSharedPreferences("hush.plays", MODE_PRIVATE)
        stats.edit().putInt(id, stats.getInt(id, 0) + 1)
          .putInt("revision", stats.getInt("revision", 0) + 1).apply()
      }
    })
    recovery = QueueRecovery(this, player)
    val builder = MediaSession.Builder(this, player)
    packageManager.getLaunchIntentForPackage(packageName)?.let { launch ->
      val flags = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
      builder.setSessionActivity(PendingIntent.getActivity(this, 0, launch, flags))
    }
    session = builder.build()
  }

  override fun onGetSession(controllerInfo: MediaSession.ControllerInfo) = session

  override fun onDestroy() {
    recovery?.close()
    recovery = null
    session.player.release()
    session.release()
    super.onDestroy()
  }
}
