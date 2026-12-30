package expo.modules.vynexalertes

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/** Reçoit les alertes de Firebase, même quand Vynex est fermé. Android laisse une vingtaine de secondes pour agir. */
class AlertService : FirebaseMessagingService() {
  override fun onMessageReceived(remote: RemoteMessage) {
    try {
      Alerts.receive(applicationContext, remote.data)
      Flash.finish()
    } catch (e: Exception) {
      android.util.Log.e("VynexAlertes", "Alerte non affichée", e)
    }
  }
}
