package expo.modules.vynexcoffre

import android.content.Context
import android.net.Uri
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Donne le coffre à l'app. Aucune clé ne sort d'ici : ni clé privée, ni clé de discussion. */
class VynexCoffreModule : Module() {
  private val context: Context get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()
  private fun box() = Coffres.of(context) ?: throw IllegalStateException("Chiffrement indisponible sur ce téléphone.")
  private fun of(m: Map<String, String>) = Appareil(m["id"] ?: "", m["user"] ?: "", m["box"] ?: "", m["sign"] ?: "")
  private fun file(uri: String) = File(if (uri.startsWith("file:")) Uri.parse(uri).path!! else uri)

  override fun definition() = ModuleDefinition {
    Name("VynexCoffre")

    AsyncFunction("works") { Coffres.of(context) != null }
    AsyncFunction("identity") { me: String -> box().identity(me).let { mapOf("id" to it.id, "box" to it.box, "sign" to it.sign, "proof" to it.proof) } }
    AsyncFunction("trust") { me: String, l: List<Map<String, String>> -> box().trust(me, l.map { of(it) }).map { mapOf("id" to it.id, "user" to it.user, "box" to it.box, "sign" to it.sign) } }
    AsyncFunction("changes") { me: String -> box().changes(me) }
    AsyncFunction("code") { me: String, conv: String, user: String, l: List<Map<String, String>> -> box().code(me, conv, user, l.map { of(it) }) }
    AsyncFunction("has") { me: String, kids: List<String> -> box().let { b -> kids.filter { b.has(me, it) } } }
    AsyncFunction("serving") { me: String, conv: String, kid: String? -> box().serving(me, conv, kid) }
    AsyncFunction("newKey") { me: String, conv: String -> box().newKey(me, conv) }
    AsyncFunction("wrap") { me: String, conv: String, kid: String, to: List<Map<String, String>> -> box().wrap(me, conv, kid, to.map { of(it) }) }
    AsyncFunction("take") { me: String, l: List<Map<String, String>> -> box().let { b -> l.count { b.take(me, it["conv"] ?: "", it["kid"] ?: "", it["from"] ?: "", it["box"] ?: "") } } }
    AsyncFunction("seal") { me: String, conv: String, kid: String, id: String, part: String, clear: String -> box().seal(me, conv, kid, id, part, clear) }
    AsyncFunction("open") { me: String, l: List<Map<String, String>> ->
      box().let { b -> l.map { m -> b.open(me, m["conv"] ?: "", m["id"] ?: "", m["user"] ?: "", m["part"] ?: "m", m["sealed"] ?: "").let { if (it.text != null) mapOf("text" to it.text) else mapOf("bad" to (it.bad ?: "faux")) } } }
    }
    // Les fichiers sur une autre voie : un message ne les attend pas
    AsyncFunction("sealFile") Coroutine { from: String, to: String -> withContext(Dispatchers.IO) { box().sealFile(file(from), file(to)) } }
    AsyncFunction("openFile") Coroutine { from: String, key: String, to: String -> withContext(Dispatchers.IO) { box().openFile(key, file(from), file(to)) } }
    AsyncFunction("newCode") { box().newCode() }
    AsyncFunction("useCode") { me: String, code: String -> box().useCode(me, code) }
    AsyncFunction("hasCode") { me: String -> box().hasCode(me) }
    AsyncFunction("dropCode") { me: String -> box().dropCode(me) }
    AsyncFunction("copies") { me: String, most: Int -> box().copies(me, most) }
    AsyncFunction("copied") { me: String, kids: List<String> -> box().copied(me, kids) }
    AsyncFunction("restore") { me: String, code: String, sign: String, l: Map<String, String> -> box().restore(me, code, sign, l) }
    AsyncFunction("forget") { me: String -> box().forget(me) }
  }
}
