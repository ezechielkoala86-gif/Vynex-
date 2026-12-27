package expo.modules.vynexalertes

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import android.os.Process
import android.os.SystemClock
import org.json.JSONArray
import org.json.JSONObject

/** Journal technique : pourquoi l'app s'est fermée, et en combien de temps elle s'ouvre. Aucun message ni contact. */
internal object Journal {
  private var watching = false

  /** Garde le détail d'une erreur avant de laisser Android fermer l'app comme d'habitude. */
  @Synchronized
  fun watch(c: Context) {
    if (watching) return
    watching = true
    val app = c.applicationContext
    val before = Thread.getDefaultUncaughtExceptionHandler()
    Thread.setDefaultUncaughtExceptionHandler { thread, error ->
      try {
        val o = JSONObject().put("at", System.currentTimeMillis()).put("text", error.stackTraceToString().take(1500))
        app.getSharedPreferences("vynex.journal", Context.MODE_PRIVATE).edit().putString("crash", o.toString()).commit()
      } catch (e: Throwable) {
        // Le journal ne doit jamais gêner la fermeture
      }
      before?.uncaughtException(thread, error)
    }
  }

  /** Temps écoulé depuis le lancement, en millisecondes. */
  fun age(): Double =
    if (Build.VERSION.SDK_INT >= 24) (SystemClock.elapsedRealtime() - Process.getStartElapsedRealtime()).toDouble() else -1.0

  /** Dernières fermetures notées par Android (Android 11 et plus), et dernière erreur gardée par l'app. */
  fun read(c: Context): String {
    val out = JSONArray()
    if (Build.VERSION.SDK_INT >= 30) {
      try {
        val am = c.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        for (x in am.getHistoricalProcessExitReasons(c.packageName, 0, 16)) {
          out.put(JSONObject().put("at", x.timestamp).put("reason", x.reason).put("status", x.status).put("front", x.importance <= 125)
            .put("ko", x.rss).put("text", (x.description ?: "").take(300)))
        }
      } catch (e: Exception) {
        // Refusé par ce téléphone : il reste l'erreur gardée par l'app
      }
    }
    val crash = c.getSharedPreferences("vynex.journal", Context.MODE_PRIVATE).getString("crash", null)
    if (crash != null) out.put(JSONObject(crash).put("reason", 100))
    return out.toString()
  }
}
