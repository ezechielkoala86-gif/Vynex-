package expo.modules.vynexalertes

import android.app.Activity
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.Ringtone
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.view.WindowManager
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject

/** Relie les alertes Android à l'app : réglages, messages déjà reçus, bouton touché. */
class VynexAlertesModule : Module() {
  private val context: Context get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()
  private var tone: Ringtone? = null
  private var waiting: String? = null
  private var dial: MediaPlayer? = null

  /** Consigne posée par une alerte de Vynex. Vide si l'ouverture vient d'ailleurs. */
  private fun take(i: Intent?): String? {
    val s = i?.getStringExtra(Alerts.EXTRA) ?: return null
    i.removeExtra(Alerts.EXTRA)
    return try {
      val o = JSONObject(s)
      if (o.optString("secret") != Alerts.secret(context)) return null
      o.remove("secret")
      o.toString()
    } catch (e: Exception) {
      null
    }
  }

  private fun over(on: Boolean) {
    val a: Activity = appContext.currentActivity ?: return
    a.runOnUiThread {
      if (Build.VERSION.SDK_INT >= 27) {
        a.setShowWhenLocked(on)
        a.setTurnScreenOn(on)
      } else {
        @Suppress("DEPRECATION")
        val f = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
        if (on) a.window.addFlags(f) else a.window.clearFlags(f)
      }
    }
  }

  private fun hush() {
    try { tone?.stop() } catch (e: Exception) { /* déjà arrêtée */ }
    tone = null
  }

  /** Tonalité entendue par celui qui appelle. Sur le canal des appels : le démarrage de l'appel ne la coupe pas. */
  private fun dialing(on: Boolean): Boolean {
    dial?.let { p -> try { p.release() } catch (e: Exception) { /* déjà arrêtée */ } }
    dial = null
    if (!on) return true
    val p = MediaPlayer()
    return try {
      p.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
      p.setDataSource(context, Uri.parse("android.resource://${context.packageName}/raw/tonalite"))
      p.isLooping = true
      p.prepare()
      p.start()
      dial = p
      true
    } catch (e: Exception) {
      p.release()
      false
    }
  }

  override fun definition() = ModuleDefinition {
    Name("VynexAlertes")

    Events("alerte", "ouvert", "reseau")

    OnCreate {
      Alerts.listener = { s -> sendEvent("alerte", mapOf("json" to s)) }
      Reseau.listener = { s -> sendEvent("reseau", mapOf("json" to s)) }
      Reseau.watch(context)
      Journal.watch(context)
    }

    OnActivityEntersForeground { Alerts.visible = true }

    OnActivityEntersBackground { Alerts.visible = false }

    OnNewIntent { i ->
      take(i)?.let {
        waiting = it
        sendEvent("ouvert", mapOf("json" to it))
      }
    }

    OnUserLeavesActivity { Pip.leave(appContext.currentActivity) }

    OnDestroy {
      Pip.wanted = false
      try { CallService.stop(context) } catch (e: Exception) { /* app déjà fermée */ }
      Alerts.visible = false
      Alerts.listener = null
      Reseau.listener = null
      hush()
      dialing(false)
    }

    // Adresse et clé publiques du projet, sons choisis
    Function("configure") { url: String, key: String, msgTone: String, callTone: String ->
      Alerts.prefs(context).edit().putString("url", url).putString("key", key).putString("msgTone", msgTone).putString("callTone", callTone).apply()
      Alerts.channels(context)
    }

    // Langue de l'app : lue au démarrage, avant le premier écran. Les alertes et leurs réglages la suivent
    Function("lang") { Langue.current(context) }

    Function("setLang") { l: String ->
      Alerts.prefs(context).edit().putString("lang", l).commit()
      Langue.direction(context)
    }

    // Textes des alertes dans cette langue
    Function("setTexts") { json: String ->
      if (Alerts.prefs(context).getString("textes", null) != json) {
        Alerts.prefs(context).edit().putString("textes", json).commit()
        Alerts.channels(context)
      }
    }

    // Autre sens de lecture : Android reconstruit tout l'écran, l'app se relance entièrement
    Function("restart") {
      context.packageManager.getLaunchIntentForPackage(context.packageName)?.component?.let {
        context.startActivity(Intent.makeRestartActivityTask(it))
        Runtime.getRuntime().exit(0)
      }
    }

    // Bouton d'alerte qui a ouvert l'app. Rendu une seule fois.
    Function("opened") {
      val s = waiting ?: take(appContext.currentActivity?.intent)
      waiting = null
      s
    }

    // L'app s'ouvre-t-elle pour un appel ? La consigne reste à prendre
    Function("calling") {
      if (waiting == null) waiting = take(appContext.currentActivity?.intent)
      waiting?.contains("\"type\":\"appel\"") ?: false
    }

    Function("ready") { id: String -> Alerts.ready(context, id) }

    // L'app confirme elle-même qu'elle est à l'écran : si l'événement Android est passé avant son démarrage, rien n'est manqué
    Function("onScreen") { on: Boolean -> Alerts.visible = on }

    Function("journal") { Journal.read(context) }

    Function("age") { Journal.age() }

    Function("recents") { Alerts.recents(context) }

    Function("clear") { conv: String -> Alerts.clear(context, conv) }

    Function("endCall") { id: String -> Alerts.endCall(context, id) }

    Function("forget") { Alerts.forget(context) }

    Function("overLock") { on: Boolean -> over(on) }

    // Appel en cours : gardé en vie quand l'app quitte l'écran. « since » : heure de la réponse, ou 0 pendant la sonnerie
    Function("ongoing") { name: String, video: Boolean, since: Double -> CallService.start(context, name, video, since.toLong()) }

    Function("ongoingEnd") { CallService.stop(context) }

    Function("pip") { on: Boolean -> Pip.set(appContext.currentActivity, on) }

    Function("locked") { (context.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager)?.isKeyguardLocked ?: false }

    // Son du téléphone, app ouverte
    Function("ring") { call: Boolean ->
      hush()
      val r = RingtoneManager.getRingtone(context, RingtoneManager.getDefaultUri(if (call) RingtoneManager.TYPE_RINGTONE else RingtoneManager.TYPE_NOTIFICATION))
      if (r != null) {
        r.audioAttributes = AudioAttributes.Builder().setUsage(if (call) AudioAttributes.USAGE_NOTIFICATION_RINGTONE else AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
        if (Build.VERSION.SDK_INT >= 28) r.isLooping = call
        r.play()
        tone = r
      }
    }

    Function("hush") { hush() }

    // Flash et écran : pendant qu'un appel sonne dans l'app, et le choix de la personne
    Function("flash") { on: Boolean -> if (on) Flash.start(context, true) else Flash.stop() }

    Function("flashPref") { on: Boolean -> Alerts.prefs(context).edit().putBoolean("flash", on).apply(); if (!on) Flash.stop() }

    // Réseau : à quoi le téléphone est relié, et repartir sur une liaison neuve
    Function("link") { Reseau.link(context) }

    Function("fresh") { hard: Boolean -> Reseau.fresh(hard) }

    // Messages encore à envoyer : Android finit le travail si l'app est quittée
    Function("later") { on: Boolean -> SendJob.later(context, on) }

    // Réponses écrites dans une alerte sans réseau
    Function("unsent") { Alerts.unsent(context) }

    // Vrai si la tonalité joue bien
    Function("dialing") { on: Boolean -> dialing(on) }
  }
}
