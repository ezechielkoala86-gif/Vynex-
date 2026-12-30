package expo.modules.vynexalertes

import android.app.NotificationManager
import android.content.Context
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.os.Build
import android.os.PowerManager

/** À l'arrivée d'une alerte : l'écran s'allume et le flash clignote. Rien en mode « Ne pas déranger » du téléphone. */
object Flash {
  @Volatile private var turn = 0
  @Volatile private var callUntil = 0L
  @Volatile private var blinking: Thread? = null

  @Synchronized
  fun start(c: Context, call: Boolean) {
    try {
      if (!Alerts.prefs(c).getBoolean("flash", true)) return
      if (!call && System.currentTimeMillis() < callUntil) return // un appel sonne : on ne le coupe pas
      if (Build.VERSION.SDK_INT >= 23) {
        val filter = c.getSystemService(NotificationManager::class.java)?.currentInterruptionFilter
        if (filter != null && filter != NotificationManager.INTERRUPTION_FILTER_ALL && filter != NotificationManager.INTERRUPTION_FILTER_UNKNOWN) return
      }
      wake(c)
      val length = if (call) 40_000L else 1_600L
      if (call) callUntil = System.currentTimeMillis() + length
      val mine = ++turn
      val camera = c.applicationContext.getSystemService(Context.CAMERA_SERVICE) as CameraManager
      blinking = Thread {
        try {
          val id = camera.cameraIdList.firstOrNull { camera.getCameraCharacteristics(it).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true } ?: return@Thread
          val end = System.currentTimeMillis() + length
          try {
            while (turn == mine && System.currentTimeMillis() < end) {
              camera.setTorchMode(id, true); Thread.sleep(250)
              camera.setTorchMode(id, false); Thread.sleep(300)
            }
          } finally { camera.setTorchMode(id, false) }
        } catch (e: Exception) { /* appareil photo occupé ou sans flash */ }
      }.apply { start() }
    } catch (e: Exception) { android.util.Log.w("VynexAlertes", "Flash impossible", e) }
  }

  @Synchronized
  fun stop() { turn++; callUntil = 0L }

  /** Laisse le clignotement d'un message finir avant qu'Android n'endorme l'app. */
  fun finish() { if (callUntil == 0L) try { blinking?.join(2000) } catch (e: InterruptedException) { /* tant pis */ } }

  @Suppress("DEPRECATION")
  private fun wake(c: Context) {
    val power = c.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
    if (power.isInteractive) return
    power.newWakeLock(PowerManager.SCREEN_BRIGHT_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP or PowerManager.ON_AFTER_RELEASE, "vynex:alerte").acquire(4000)
  }
}
