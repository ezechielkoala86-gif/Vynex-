package expo.modules.vynexalertes

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Log
import androidx.core.app.ServiceCompat
import com.facebook.react.ReactApplication
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext
import org.json.JSONObject

/**
 * Pendant un appel : garde le micro, la caméra et la liaison actifs quand Vynex n'est plus à l'écran.
 * Une notification permet de revenir à l'appel ou de raccrocher.
 */
class CallService : Service() {
  private var tasks: HeadlessJsTaskContext? = null
  private var task = -1

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent == null) {
      stopSelf()
      return START_NOT_STICKY
    }
    val video = intent.getBooleanExtra("video", false)
    try {
      val type = if (Build.VERSION.SDK_INT >= 30) ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE or (if (video) ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA else 0) else 0
      ServiceCompat.startForeground(this, ID, Alerts.ongoing(this, intent.getStringExtra("name") ?: "Vynex", video, intent.getLongExtra("since", 0L)), type)
      keepAlive()
    } catch (e: Exception) {
      // Autorisation retirée, ou app déjà derrière : l'appel continue comme avant, sans cette protection
      Log.w("VynexAlertes", "Appel non protégé", e)
      stopSelf()
    }
    return START_NOT_STICKY
  }

  /** Sans tâche en cours, les minuteries de l'app s'arrêtent dès qu'elle quitte l'écran, et l'appel finirait par tomber. */
  private fun keepAlive() {
    if (task >= 0) return
    val c = (application as? ReactApplication)?.reactHost?.currentReactContext ?: return
    Handler(Looper.getMainLooper()).post {
      if (task < 0) try {
        val t = HeadlessJsTaskContext.getInstance(c)
        tasks = t
        task = t.startTask(HeadlessJsTaskConfig("VynexAppel", Arguments.createMap(), 0L, true))
      } catch (e: Throwable) {
        Log.w("VynexAlertes", "Minuteries non gardées", e)
      }
    }
  }

  /** App retirée de la liste des apps ouvertes : on raccroche, comme le téléphone. */
  override fun onTaskRemoved(rootIntent: Intent?) {
    Alerts.listener?.invoke(JSONObject().put("type", "raccrocher").toString())
    Handler(Looper.getMainLooper()).postDelayed({ stopSelf() }, 1500)
  }

  override fun onDestroy() {
    val id = task
    if (id >= 0) try { tasks?.finishTask(id) } catch (e: Throwable) { Log.w("VynexAlertes", "Tâche déjà finie", e) }
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    super.onDestroy()
  }

  companion object {
    private const val ID = 7342

    /** Appelée à chaque étape de l'appel : la notification se met à jour. L'app doit être à l'écran, comme Android l'exige. */
    fun start(c: Context, name: String, video: Boolean, since: Long) {
      try {
        c.startService(Intent(c, CallService::class.java).putExtra("name", name).putExtra("video", video).putExtra("since", since))
      } catch (e: Exception) {
        Log.w("VynexAlertes", "Appel non protégé", e)
      }
    }

    fun stop(c: Context) {
      try { c.stopService(Intent(c, CallService::class.java)) } catch (e: Exception) { Log.w("VynexAlertes", "Service déjà arrêté", e) }
    }
  }
}
