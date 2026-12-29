package expo.modules.vynexalertes

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.RemoteInput
import kotlin.concurrent.thread

/** Boutons d'une alerte qui n'ouvrent pas l'app : répondre par écrit, refuser un appel. */
class AlertReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val c = context.applicationContext
    val pending = goAsync()
    val text = RemoteInput.getResultsFromIntent(intent)?.getCharSequence(Alerts.REPLY)?.toString()?.trim()
    thread {
      try {
        when (intent.action) {
          Alerts.ACTION_HANGUP -> Alerts.listener?.invoke("{\"type\":\"raccrocher\"}") ?: CallService.stop(c)
          Alerts.ACTION_REPLY -> if (!text.isNullOrEmpty()) Alerts.reply(c, intent.getStringExtra("conv") ?: "", text)
          Alerts.ACTION_DECLINE -> Alerts.decline(c, intent.getStringExtra("call") ?: "", intent.getStringExtra("cle") ?: "")
        }
      } catch (e: Exception) {
        android.util.Log.e("VynexAlertes", "Action non terminée", e)
      } finally {
        pending.finish()
      }
    }
  }
}
