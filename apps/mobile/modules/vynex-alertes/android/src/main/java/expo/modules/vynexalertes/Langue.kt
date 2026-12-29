package expo.modules.vynexalertes

import android.content.Context
import com.facebook.react.modules.i18nmanager.I18nUtil
import java.util.Locale
import org.json.JSONObject

/** Langue des alertes : celle choisie dans Vynex. L'app confie ses textes à chaque ouverture ; un texte inconnu reste en français. */
internal object Langue {
  /** Langues écrites de droite à gauche. */
  private val INVERSE = setOf("ar")
  @Volatile private var kept: Pair<String, JSONObject>? = null

  /** Choix de la personne. Tout premier démarrage : la langue du téléphone. Un compte déjà ouvert avant ce choix garde le français. */
  @Synchronized
  fun current(c: Context): String {
    val p = Alerts.prefs(c)
    p.getString("lang", null)?.let { return it }
    val l = if (p.getString("url", null) != null) "fr" else Locale.getDefault().language.let { if (it == "in") "id" else it }.ifEmpty { "fr" }
    p.edit().putString("lang", l).commit()
    return l
  }

  /** Sens de l'écran : de droite à gauche seulement si la langue de Vynex s'écrit ainsi, quelle que soit celle du téléphone. */
  fun direction(c: Context) {
    val inverse = current(c) in INVERSE
    I18nUtil.instance.allowRTL(c, inverse)
    I18nUtil.instance.forceRTL(c, inverse)
  }

  private fun texts(c: Context): JSONObject {
    val s = Alerts.prefs(c).getString("textes", null) ?: "{}"
    kept?.let { if (it.first == s) return it.second }
    return (try { JSONObject(s) } catch (e: Exception) { JSONObject() }).also { kept = s to it }
  }

  fun tr(c: Context, s: String): String {
    val t = texts(c)
    if (t.length() == 0) return s
    if (t.has(s)) return t.getString(s)
    // Textes qui contiennent un nom : « vous a ajouté au groupe « {0} » »
    for (k in t.keys()) {
      val i = k.indexOf("{0}")
      if (i < 0) continue
      val a = k.substring(0, i)
      val b = k.substring(i + 3)
      if (s.length >= a.length + b.length && s.startsWith(a) && s.endsWith(b)) return t.getString(k).replace("{0}", s.substring(a.length, s.length - b.length))
    }
    return s
  }
}
