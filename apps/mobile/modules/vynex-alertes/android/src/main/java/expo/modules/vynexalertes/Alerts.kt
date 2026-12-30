package expo.modules.vynexalertes

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Shader
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.Person
import androidx.core.app.RemoteInput
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import com.facebook.react.ReactApplication
import expo.modules.vynexcoffre.Appareil
import expo.modules.vynexcoffre.Coffres
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject

/** Alertes de Vynex : contenu lu directement sur le serveur, photo, boutons, sonnerie. Google ne reçoit jamais le texte. */
@SuppressLint("MissingPermission")
internal object Alerts {
  const val REPLY = "reponse"
  const val ACTION_REPLY = "com.vynex.app.REPONDRE"
  const val ACTION_DECLINE = "com.vynex.app.REFUSER"
  const val ACTION_HANGUP = "com.vynex.app.RACCROCHER"
  const val EXTRA = "vynex"
  private const val BLEU = 0xFF1F6BFF.toInt()

  /** Sons en plus de ceux de Vynex et du téléphone. Les fichiers s'appellent « son_goutte », « appel_douce »… */
  private val MSG_TONES = mapOf("goutte" to "Goutte", "cristal" to "Cristal", "eclat" to "Éclat")
  private val CALL_TONES = mapOf("carillon" to "Carillon", "classique" to "Classique", "douce" to "Douce")

  /** App à l'écran : elle montre elle-même le message ou l'appel. */
  @Volatile var visible = false
  @Volatile var listener: ((String) -> Unit)? = null

  fun prefs(c: Context): SharedPreferences = c.getSharedPreferences("vynex.alertes", Context.MODE_PRIVATE)

  /** Texte montré à la personne, dans la langue choisie dans Vynex. */
  private fun t(c: Context, s: String): String = Langue.tr(c, s)

  /** Prouve qu'une demande d'ouverture vient bien d'une alerte de Vynex, et pas d'une autre app. */
  @Synchronized
  fun secret(c: Context): String {
    val p = prefs(c)
    return p.getString("secret", null) ?: UUID.randomUUID().toString().also { p.edit().putString("secret", it).commit() }
  }

  // ── Serveur ──

  private fun post(c: Context, path: String, body: JSONObject, patience: Int): JSONObject? {
    val base = prefs(c).getString("url", null) ?: return null
    val key = prefs(c).getString("key", null) ?: return null
    var h: HttpURLConnection? = null
    return try {
      h = URL("$base/functions/v1/serveur/$path").openConnection() as HttpURLConnection
      h.requestMethod = "POST"
      h.connectTimeout = patience
      h.readTimeout = patience
      h.doOutput = true
      h.setRequestProperty("Authorization", "Bearer $key")
      h.setRequestProperty("apikey", key)
      h.setRequestProperty("Content-Type", "application/json")
      h.outputStream.use { it.write(body.toString().toByteArray()) }
      val code = h.responseCode
      if (code in 200..299) JSONObject(h.inputStream.bufferedReader().use { it.readText() }) else JSONObject().put("refus", code)
    } catch (e: Exception) {
      null
    } finally {
      h?.disconnect()
    }
  }

  // ── Réception ──

  fun receive(c: Context, data: Map<String, String>) {
    val kind = data["kind"] ?: ""
    val key = data["cle"]
    when {
      kind == "message" && data["conv"] != null -> {
        val conv = data["conv"]!!
        if (!visible) Flash.start(c, false)
        var info = if (key != null) post(c, "alerte", JSONObject().put("cle", key), 4000) else null
        if (info?.optBoolean("fini") == true) return
        if (info == null || info.has("refus")) {
          // Réseau trop lent : on prévient d'abord, le contenu suit
          if (!visible) add(c, conv, JSONObject().put("id", data["tag"]).put("name", data["title"] ?: "Vynex").put("text", t(c, data["message"] ?: "Nouveau message")).put("cle", key ?: "").put("direct", false).put("reply", false), data["channelId"], false)
          info = if (key != null) post(c, "alerte", JSONObject().put("cle", key), 13_000) else null
          if (info == null || info.has("refus") || info.optBoolean("fini")) return
          unseal(c, info)
          remember(c, info)
          if (!visible) add(c, conv, entry(c, info, data, key), data["channelId"], true)
        } else {
          unseal(c, info)
          remember(c, info)
          if (!visible) add(c, conv, entry(c, info, data, key), data["channelId"], false)
        }
        if (visible) listener?.invoke(JSONObject().put("type", "message").put("conv", conv).toString())
      }
      kind == "appel" && data["call"] != null -> {
        val id = data["call"]!!
        if (visible) {
          listener?.invoke(JSONObject().put("type", "appel").put("call", id).toString())
          return
        }
        Flash.start(c, true)
        wake(c)
        val info = if (key != null) post(c, "alerte", JSONObject().put("cle", key), 2500) else null
        if (info?.optBoolean("fini") == true || prefs(c).getString("fin", "") == id) { Flash.stop(); return }
        call(c, id, key ?: "", data, info)
      }
      kind == "appel-fin" && data["call"] != null -> {
        prefs(c).edit().putString("fin", data["call"]).apply()
        Flash.stop()
        endCall(c, data["call"]!!)
        // App à l'écran : elle l'affiche elle-même
        if (data["manque"] == "1" && !visible) missed(c, data)
        listener?.invoke(JSONObject().put("type", "fin").put("call", data["call"]).toString())
      }
      !data["title"].isNullOrEmpty() && !visible -> { Flash.start(c, false); simple(c, data) }
    }
  }

  /** Pendant que ça sonne, l'app se prépare déjà sans s'afficher : décrocher l'ouvre bien plus vite. */
  private fun wake(c: Context) {
    Handler(Looper.getMainLooper()).post {
      try {
        (c.applicationContext as? ReactApplication)?.reactHost?.start()
      } catch (e: Throwable) {
        Log.w("VynexAlertes", "Préparation impossible", e)
      }
    }
  }

  /** Ce que l'alerte sait déjà de cet appel : qui appelle, et l'accès pour décrocher. */
  fun ready(c: Context, id: String): String? {
    val o = try { JSONObject(prefs(c).getString("appel", null) ?: return null) } catch (e: Exception) { return null }
    return if (o.optString("call") == id && System.currentTimeMillis() - o.optLong("at") < 90_000) o.toString() else null
  }

  /** Messages reçus app fermée : l'app les affiche dès l'ouverture, avant même de joindre le serveur. */
  @Synchronized
  private fun remember(c: Context, info: JSONObject) {
    val m = info.optJSONObject("message") ?: return
    val old = JSONArray(prefs(c).getString("recents", null) ?: "[]")
    val list = JSONArray()
    for (i in maxOf(0, old.length() - 29) until old.length()) list.put(old.get(i))
    prefs(c).edit().putString("recents", list.put(m).toString()).commit()
  }

  @Synchronized
  fun recents(c: Context): String {
    val s = prefs(c).getString("recents", "[]") ?: "[]"
    if (s != "[]") prefs(c).edit().remove("recents").commit()
    return s
  }

  /** Message d'une discussion chiffrée : ouvert ici, sur le téléphone, avec la clé arrivée dans sa propre boîte fermée. Impossible à ouvrir : l'alerte dit seulement « Nouveau message ». */
  private fun unseal(c: Context, info: JSONObject) {
    val m = info.optJSONObject("message") ?: return
    if (m.isNull("sealed")) return
    val sealed = m.optString("sealed")
    m.put("kind", "text").put("body", "")
    try {
      val box = Coffres.of(c) ?: return
      val me = info.optString("me")
      val conv = m.optString("conversation_id")
      val l = info.optJSONArray("appareils") ?: JSONArray()
      box.later(me, box.trust(me, List(l.length()) { i -> l.getJSONObject(i).let { Appareil(it.optString("id"), it.optString("user"), it.optString("box"), it.optString("sign")) } }))
      info.optJSONObject("boite")?.let { box.take(me, conv, it.optString("kid"), it.optString("from"), it.optString("box")) }
      val clear = box.open(me, conv, m.optString("id"), m.optString("sender_id"), "m", sealed).text ?: return
      val o = JSONObject(clear)
      m.put("kind", o.optString("k", "text")).put("body", o.optString("b"))
    } catch (e: Exception) {
      Log.w("VynexAlertes", "Message fermé", e)
    }
  }

  private fun entry(c: Context, info: JSONObject, data: Map<String, String>, key: String?): JSONObject {
    val m = info.optJSONObject("message") ?: JSONObject()
    val body = m.optString("body").take(500)
    val what = when (m.optString("kind")) {
      "image" -> "📷 Photo"
      "video" -> "🎬 " + t(c, "Vidéo")
      "voice" -> "🎤 " + t(c, "Message vocal")
      "file" -> "📄 " + t(c, "Document")
      "gif" -> "GIF"
      "location" -> "📍 " + t(c, "Position")
      "contact" -> "👤 " + t(c, "Contact")
      "poll" -> "📊 " + t(c, "Sondage")
      else -> ""
    }
    val text = if (!info.optBoolean("preview", true)) t(c, "Nouveau message") else listOf(what, body).filter { it.isNotBlank() }.joinToString(if (Langue.current(c) == "fr") " : " else ": ").ifBlank { t(c, "Nouveau message") }
    return JSONObject().put("id", m.optString("id", data["tag"] ?: "")).put("name", info.optString("name", data["title"] ?: "Vynex")).put("text", text).put("cle", key ?: "")
      .put("from", info.optString("from")).put("photo", photo(c, info)?.name ?: "").put("direct", info.optBoolean("direct")).put("title", if (info.isNull("title")) "" else info.optString("title")).put("reply", info.optBoolean("reply"))
      .put("me", info.optString("me")).put("kid", if (info.isNull("cleEnCours")) "" else info.optString("cleEnCours")).put("ferme", !m.isNull("sealed"))
  }

  // ── Photo ──

  private fun folder(c: Context) = File(c.cacheDir, "alertes").apply { mkdirs() }

  /** Photo de profil ronde, gardée sur le téléphone : elle n'est téléchargée qu'une fois. */
  private fun photo(c: Context, info: JSONObject): File? {
    val url = if (info.isNull("photoUrl")) null else info.optString("photoUrl")
    if (url.isNullOrEmpty()) return null
    val f = File(folder(c), "p" + info.optString("photo").hashCode() + ".png")
    if (f.exists() && f.length() > 0) return f
    return try {
      val h = URL(url).openConnection() as HttpURLConnection
      h.connectTimeout = 3000
      h.readTimeout = 4000
      val bytes = h.inputStream.use { it.readBytes() }
      val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeByteArray(bytes, 0, bytes.size, size)
      var k = 1
      while (minOf(size.outWidth, size.outHeight) / (k * 2) >= 192) k *= 2
      val b = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = k }) ?: return null
      FileOutputStream(f).use { round(b).compress(Bitmap.CompressFormat.PNG, 100, it) }
      f
    } catch (e: Exception) {
      f.delete()
      null
    }
  }

  private fun round(b: Bitmap): Bitmap {
    val n = 192
    val out = Bitmap.createBitmap(n, n, Bitmap.Config.ARGB_8888)
    val k = n.toFloat() / minOf(b.width, b.height)
    val shader = BitmapShader(b, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
    shader.setLocalMatrix(Matrix().apply { setScale(k, k); postTranslate((n - b.width * k) / 2, (n - b.height * k) / 2) })
    Canvas(out).drawCircle(n / 2f, n / 2f, n / 2f, Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply { this.shader = shader })
    return out
  }

  /** Sans photo : l'initiale sur fond bleu, comme dans l'app. */
  private fun face(c: Context, file: String, name: String): Bitmap {
    if (file.isNotEmpty()) BitmapFactory.decodeFile(File(folder(c), file).path)?.let { return it }
    val n = 192
    val out = Bitmap.createBitmap(n, n, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(out)
    canvas.drawCircle(n / 2f, n / 2f, n / 2f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF1F6BFF.toInt() })
    val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; textSize = 92f; textAlign = Paint.Align.CENTER; isFakeBoldText = true }
    canvas.drawText(name.trim().take(1).uppercase().ifEmpty { "V" }, n / 2f, n / 2f - (p.descent() + p.ascent()) / 2, p)
    return out
  }

  // ── Canaux : un par son, car Android garde pour toujours le son d'un canal ──

  private fun raw(c: Context, name: String): Uri = Uri.parse(ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + c.packageName + "/raw/" + name)

  fun channels(c: Context) {
    if (Build.VERSION.SDK_INT < 26) return
    val nm = c.getSystemService(NotificationManager::class.java) ?: return
    fun make(id: String, name: String, level: Int, sound: Uri?, usage: Int, buzz: LongArray?, public: Boolean = false) {
      val ch = NotificationChannel(id, t(c, name), level)
      ch.setSound(sound, if (sound == null) null else AudioAttributes.Builder().setUsage(usage).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
      ch.enableVibration(buzz != null)
      if (buzz != null) ch.vibrationPattern = buzz
      ch.enableLights(true)
      ch.lightColor = BLEU
      if (public) ch.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      nm.createNotificationChannel(ch)
    }
    val soft = longArrayOf(0, 250, 150, 250)
    val ring = longArrayOf(0, 700, 500, 700, 500, 700, 900)
    val note = AudioAttributes.USAGE_NOTIFICATION
    val phone = AudioAttributes.USAGE_NOTIFICATION_RINGTONE
    make("msg-vynex", "Messages", NotificationManager.IMPORTANCE_HIGH, raw(c, "message"), note, soft)
    make("msg-tel", "Messages, son du téléphone", NotificationManager.IMPORTANCE_HIGH, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), note, soft)
    make("msg-vibre", "Messages, vibration seule", NotificationManager.IMPORTANCE_HIGH, null, note, soft)
    make("msg-muet", "Messages sans son", NotificationManager.IMPORTANCE_DEFAULT, null, note, null)
    make("appel-audio", "Appels audio", NotificationManager.IMPORTANCE_HIGH, raw(c, "sonnerie"), phone, ring, true)
    make("appel-video", "Appels vidéo", NotificationManager.IMPORTANCE_HIGH, raw(c, "sonnerie_video"), phone, ring, true)
    make("appel-manque", "Appels manqués", NotificationManager.IMPORTANCE_HIGH, raw(c, "message"), note, soft)
    // Un canal par son choisi, créé seulement quand on le choisit
    val msg = prefs(c).getString("msgTone", "") ?: ""
    MSG_TONES[msg]?.let { make("msg-$msg", "${t(c, "Messages")}, ${t(c, it)}", NotificationManager.IMPORTANCE_HIGH, raw(c, "son_$msg"), note, soft) }
    val tone = prefs(c).getString("callTone", "") ?: ""
    CALL_TONES[tone]?.let { make("appel-$tone", "${t(c, "Appels")}, ${t(c, it)}", NotificationManager.IMPORTANCE_HIGH, raw(c, "appel_$tone"), phone, ring, true) }
    make("appel-cours", "Appel en cours", NotificationManager.IMPORTANCE_LOW, null, note, null, true)
    make("appel-tel", "Appels, sonnerie du téléphone", NotificationManager.IMPORTANCE_HIGH, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE), phone, ring, true)
  }

  private fun channel(c: Context, asked: String?): String = when (asked) {
    "msg-vibre" -> "msg-vibre"
    "msg-muet" -> "msg-muet"
    else -> prefs(c).getString("msgTone", "").let { if (it == "tel" || it in MSG_TONES) "msg-$it" else "msg-vynex" }
  }

  private fun icon(c: Context): Int = c.resources.getIdentifier("notification_icon", "drawable", c.packageName).takeIf { it != 0 } ?: c.applicationInfo.icon

  // ── Boutons ──

  /** Ouvre l'app avec une consigne : discussion à montrer, appel à prendre ou à lancer. */
  private fun open(c: Context, what: JSONObject): Intent {
    val i = c.packageManager.getLaunchIntentForPackage(c.packageName) ?: Intent()
    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return i.putExtra(EXTRA, what.put("secret", secret(c)).toString())
  }

  private fun opening(c: Context, what: JSONObject): PendingIntent =
    PendingIntent.getActivity(c, what.toString().hashCode(), open(c, what), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

  // ── Messages ──

  @Synchronized
  private fun history(c: Context, conv: String, change: (MutableList<JSONObject>) -> Unit): List<JSONObject> {
    val a = JSONArray(prefs(c).getString("h.$conv", null) ?: "[]")
    val l = MutableList(a.length()) { a.getJSONObject(it) }
    change(l)
    val last = l.takeLast(7)
    prefs(c).edit().putString("h.$conv", JSONArray(last).toString()).commit()
    return last
  }

  private fun add(c: Context, conv: String, e: JSONObject, asked: String?, quiet: Boolean) {
    e.put("at", System.currentTimeMillis())
    var known = false
    val l = history(c, conv) { list ->
      val i = list.indexOfFirst { it.optString("id") == e.optString("id") }
      if (i >= 0) { known = true; e.put("at", list[i].optLong("at")); list[i] = e } else list.add(e)
    }
    show(c, conv, l, channel(c, asked), quiet || known)
  }

  private fun show(c: Context, conv: String, l: List<JSONObject>, channelId: String, quiet: Boolean) {
    channels(c)
    val last = l.lastOrNull { !it.optBoolean("mine") } ?: return
    val name = last.optString("name", "Vynex")
    val direct = last.optBoolean("direct")
    val title = last.optString("title").ifEmpty { name }
    val people = HashMap<String, Person>()
    fun person(e: JSONObject): Person = people.getOrPut(e.optString("from") + e.optString("photo") + e.optString("name")) {
      Person.Builder().setName(e.optString("name", "Vynex")).setKey(e.optString("from").ifEmpty { null }).setIcon(IconCompat.createWithBitmap(face(c, e.optString("photo"), e.optString("name")))).build()
    }
    val style = NotificationCompat.MessagingStyle(Person.Builder().setName(t(c, "Vous")).build())
    if (!direct && last.optString("title").isNotEmpty()) style.setConversationTitle(title).setGroupConversation(true)
    for (e in l) style.addMessage(e.optString("text"), e.optLong("at"), if (e.optBoolean("mine")) null else person(e))
    val tap = JSONObject().put("type", "discussion").put("conv", conv)
    val b = NotificationCompat.Builder(c, channelId)
      .setSmallIcon(icon(c)).setColor(BLEU).setStyle(style).setContentTitle(title).setContentText(last.optString("text"))
      .setLargeIcon(face(c, last.optString("photo"), name)).setContentIntent(opening(c, tap)).setAutoCancel(true)
      .setCategory(NotificationCompat.CATEGORY_MESSAGE).setPriority(NotificationCompat.PRIORITY_HIGH).setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setOnlyAlertOnce(quiet).setSilent(quiet).setWhen(last.optLong("at")).setShowWhen(true)
    if (last.optBoolean("reply")) {
      val input = RemoteInput.Builder(REPLY).setLabel(t(c, "Votre réponse")).build()
      val send = Intent(c, AlertReceiver::class.java).setAction(ACTION_REPLY).putExtra("conv", conv).addFlags(Intent.FLAG_RECEIVER_FOREGROUND)
      val mutable = if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
      b.addAction(
        NotificationCompat.Action.Builder(0, t(c, "Répondre"), PendingIntent.getBroadcast(c, ("r$conv").hashCode(), send, PendingIntent.FLAG_UPDATE_CURRENT or mutable))
          .addRemoteInput(input).setAllowGeneratedReplies(true).setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_REPLY).setShowsUserInterface(false).build()
      )
    }
    if (direct && last.optString("from").isNotEmpty()) {
      for ((label, video) in listOf("Audio" to false, "Vidéo" to true)) {
        val go = JSONObject().put("type", "appeler").put("user", last.optString("from")).put("video", video).put("conv", conv)
        b.addAction(NotificationCompat.Action.Builder(0, t(c, label), opening(c, go)).setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_CALL).build())
      }
    }
    try {
      // Android 11 et plus : la photo remplace l'icône de l'app quand la discussion a son raccourci
      val s = ShortcutInfoCompat.Builder(c, "conv-$conv").setShortLabel(title.take(40)).setLongLived(true).setIntent(open(c, tap).setAction(Intent.ACTION_VIEW))
        .setIcon(IconCompat.createWithBitmap(face(c, last.optString("photo"), name))).setPerson(person(last)).build()
      ShortcutManagerCompat.pushDynamicShortcut(c, s)
      b.setShortcutId("conv-$conv")
    } catch (e: Exception) {
      android.util.Log.w("VynexAlertes", "Raccourci refusé", e)
    }
    NotificationManagerCompat.from(c).notify("msg", conv.hashCode(), b.build())
  }

  /** Réponse écrite dans l'alerte : elle s'affiche tout de suite, puis part au serveur. */
  fun reply(c: Context, conv: String, text: String) {
    val id = UUID.randomUUID().toString()
    val now = System.currentTimeMillis()
    var key = ""
    var from: JSONObject? = null
    val l = history(c, conv) { list ->
      from = list.lastOrNull { it.optString("cle").isNotEmpty() }
      key = from?.optString("cle") ?: ""
      list.add(JSONObject().put("id", id).put("text", text).put("mine", true).put("at", now))
    }
    show(c, conv, l, "msg-muet", true)
    var ok = false
    // Discussion chiffrée : la réponse est fermée avant de quitter le téléphone. Sans la bonne clé, elle attend l'app, qui la fermera elle-même
    val secret = from?.optBoolean("ferme") == true
    val sealed = if (secret) shut(c, from!!, conv, id, text) else null
    for (go in 0 until if (secret && sealed == null) 0 else 2) {
      val r = post(c, "alerte/repondre", JSONObject().put("cle", key).put("id", id).apply { if (sealed != null) put("scelle", sealed) else put("text", text) }, 4000)
      if (r != null) { ok = !r.has("refus"); break }
      Thread.sleep(700)
    }
    if (ok) return
    // Pas de réseau, ou alerte trop ancienne : la réponse est gardée et part avec les messages en attente de l'app, sous le même identifiant
    keep(c, JSONObject().put("id", id).put("conv", conv).put("text", text).put("at", now))
    SendJob.later(c, true)
    show(c, conv, history(c, conv) { list -> list.firstOrNull { it.optString("id") == id }?.put("text", "🕓 $text") }, "msg-muet", true)
  }

  private fun shut(c: Context, from: JSONObject, conv: String, id: String, text: String): String? = try {
    val box = Coffres.of(c)
    val me = from.optString("me")
    val kid = from.optString("kid")
    if (box == null || kid.isEmpty() || !box.serving(me, conv, kid)) null else box.seal(me, conv, kid, id, "m", JSONObject().put("k", "text").put("b", text).put("p", JSONObject()).toString())
  } catch (e: Exception) {
    null
  }

  @Synchronized
  private fun keep(c: Context, o: JSONObject) {
    val l = JSONArray(prefs(c).getString("reponses", null) ?: "[]").put(o)
    prefs(c).edit().putString("reponses", l.toString()).commit()
  }

  /** Réponses à envoyer, rendues une seule fois à l'app. */
  @Synchronized
  fun unsent(c: Context): String {
    val s = prefs(c).getString("reponses", "[]") ?: "[]"
    if (s != "[]") prefs(c).edit().remove("reponses").commit()
    return s
  }

  fun clear(c: Context, conv: String) {
    prefs(c).edit().remove("h.$conv").apply()
    NotificationManagerCompat.from(c).cancel("msg", conv.hashCode())
    val nm = c.getSystemService(NotificationManager::class.java) ?: return
    for (n in nm.activeNotifications) if (n.tag == "manque" && n.notification.extras.getString("conv") == conv) nm.cancel(n.tag, n.id)
  }

  // ── Appels ──

  private fun call(c: Context, id: String, key: String, data: Map<String, String>, info: JSONObject?) {
    channels(c)
    val video = data["video"] == "1"
    val name = data["title"]?.ifEmpty { null } ?: "Vynex"
    val shot = info?.let { photo(c, it)?.name } ?: ""
    prefs(c).edit().putString("photoAppel", "$id|$shot").apply()
    if (info != null && !info.has("refus")) {
      val o = JSONObject().put("call", id).put("video", video).put("group", info.optBoolean("group")).put("name", name).put("from", info.optString("from")).put("at", System.currentTimeMillis())
      if (shot.isNotEmpty()) o.put("photo", Uri.fromFile(File(folder(c), shot)).toString())
      info.optJSONObject("acces")?.let { o.put("acces", it) }
      prefs(c).edit().putString("appel", o.toString()).commit()
    }
    val pic = face(c, shot, name)
    val who = Person.Builder().setName(name).setIcon(IconCompat.createWithBitmap(pic)).setImportant(true).build()
    val see = opening(c, JSONObject().put("type", "appel").put("call", id))
    val take = opening(c, JSONObject().put("type", "appel").put("call", id).put("accept", true))
    val no = PendingIntent.getBroadcast(
      c, ("d$id").hashCode(), Intent(c, AlertReceiver::class.java).setAction(ACTION_DECLINE).putExtra("call", id).putExtra("cle", key).addFlags(Intent.FLAG_RECEIVER_FOREGROUND),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val tone = prefs(c).getString("callTone", "")
    val channelId = if (tone == "tel" || tone in CALL_TONES) "appel-$tone" else if (video) "appel-video" else "appel-audio"
    fun base() = NotificationCompat.Builder(c, channelId)
      .setSmallIcon(icon(c)).setColor(BLEU).setContentTitle(name).setContentText(t(c, if (video) "Appel vidéo entrant" else "Appel audio entrant")).setLargeIcon(pic)
      .setCategory(NotificationCompat.CATEGORY_CALL).setPriority(NotificationCompat.PRIORITY_MAX).setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setOngoing(true).setAutoCancel(false).setTimeoutAfter(40_000).setContentIntent(see).setFullScreenIntent(see, true)
    // La sonnerie tourne en boucle jusqu'à la réponse, le refus ou la fin de l'appel
    fun ring(b: NotificationCompat.Builder) = NotificationManagerCompat.from(c).notify("appel", id.hashCode(), b.build().apply { flags = flags or Notification.FLAG_INSISTENT })
    try {
      ring(base().setStyle(NotificationCompat.CallStyle.forIncomingCall(who, no, take).setIsVideo(video)))
    } catch (e: Exception) {
      ring(base().addAction(0, t(c, "Refuser"), no).addAction(0, t(c, "Accepter"), take))
    }
  }

  /** Appel resté sans réponse : on le voit, avec de quoi rappeler. */
  private fun missed(c: Context, data: Map<String, String>) {
    channels(c)
    val id = data["call"]!!
    val conv = data["conv"] ?: ""
    val who = data["qui"] ?: ""
    val video = data["video"] == "1"
    val name = data["title"]?.ifEmpty { null } ?: "Vynex"
    val seen = (prefs(c).getString("photoAppel", "") ?: "").split("|")
    val b = NotificationCompat.Builder(c, "appel-manque").setSmallIcon(icon(c)).setColor(BLEU).setContentTitle(name).setContentText(t(c, if (video) "Appel vidéo manqué" else "Appel audio manqué"))
      .setLargeIcon(face(c, if (seen.size == 2 && seen[0] == id) seen[1] else "", name)).setCategory(NotificationCompat.CATEGORY_MISSED_CALL).setPriority(NotificationCompat.PRIORITY_HIGH)
      .setAutoCancel(true).setShowWhen(true).setExtras(Bundle().apply { putString("conv", conv) })
      .setContentIntent(opening(c, if (conv.isEmpty()) JSONObject().put("type", "autre").put("person", who) else JSONObject().put("type", "discussion").put("conv", conv)))
    if (who.isNotEmpty()) b.addAction(0, t(c, "Rappeler"), opening(c, JSONObject().put("type", "appeler").put("user", who).put("video", video).put("conv", conv)))
    if (conv.isNotEmpty()) b.addAction(0, t(c, "Message"), opening(c, JSONObject().put("type", "discussion").put("conv", conv).put("depuis", "manque")))
    NotificationManagerCompat.from(c).notify("manque", id.hashCode(), b.build())
  }

  fun decline(c: Context, id: String, key: String) {
    Flash.stop()
    endCall(c, id)
    for (go in 0 until 2) if (post(c, "alerte/refuser", JSONObject().put("cle", key), 4000) != null) break
  }

  fun endCall(c: Context, id: String) = NotificationManagerCompat.from(c).cancel("appel", id.hashCode())

  /** Notification présente pendant tout l'appel : revenir, ou raccrocher. */
  fun ongoing(c: Context, name: String, video: Boolean, since: Long): Notification {
    channels(c)
    val end = PendingIntent.getBroadcast(c, 7342, Intent(c, AlertReceiver::class.java).setAction(ACTION_HANGUP).addFlags(Intent.FLAG_RECEIVER_FOREGROUND), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    fun base(): NotificationCompat.Builder {
      val b = NotificationCompat.Builder(c, "appel-cours").setSmallIcon(icon(c)).setColor(BLEU).setContentTitle(name).setContentText(t(c, if (video) "Appel vidéo en cours" else "Appel audio en cours"))
        .setCategory(NotificationCompat.CATEGORY_CALL).setOngoing(true).setSilent(true).setVisibility(NotificationCompat.VISIBILITY_PUBLIC).setContentIntent(opening(c, JSONObject().put("type", "retour")))
      if (since > 0) b.setUsesChronometer(true).setWhen(since).setShowWhen(true)
      return b
    }
    return try {
      base().setStyle(NotificationCompat.CallStyle.forOngoingCall(Person.Builder().setName(name).setImportant(true).build(), end)).build()
    } catch (e: Exception) {
      base().addAction(0, t(c, "Raccrocher"), end).build()
    }
  }

  // ── Le reste : amis, stories, groupes, sécurité du compte, essai ──

  private fun simple(c: Context, data: Map<String, String>) {
    channels(c)
    val body = try { JSONObject(data["body"] ?: "{}") } catch (e: Exception) { JSONObject() }
    val conv = body.optString("conv")
    val what = if (conv.isNotEmpty()) JSONObject().put("type", "discussion").put("conv", conv) else JSONObject().put("type", "autre")
    for (k in listOf("person", "page")) if (body.has(k)) what.put(k, body.optString(k))
    val b = NotificationCompat.Builder(c, channel(c, data["channelId"])).setSmallIcon(icon(c)).setColor(BLEU).setContentTitle(t(c, data["title"] ?: "Vynex")).setContentText(t(c, data["message"] ?: ""))
      .setContentIntent(opening(c, what)).setAutoCancel(true).setPriority(NotificationCompat.PRIORITY_HIGH)
    NotificationManagerCompat.from(c).notify("autre", (data["tag"] ?: "x").hashCode(), b.build())
  }

  /** À la déconnexion : aucun message, aucune photo ne reste. */
  fun forget(c: Context) {
    val p = prefs(c)
    val e = p.edit()
    for (k in p.all.keys) if (k.startsWith("h.") || k == "recents" || k == "fin" || k == "photoAppel" || k == "appel" || k == "reponses") e.remove(k)
    e.commit()
    folder(c).deleteRecursively()
    NotificationManagerCompat.from(c).cancelAll()
    try { ShortcutManagerCompat.removeAllDynamicShortcuts(c) } catch (x: Exception) { /* rien */ }
  }
}
