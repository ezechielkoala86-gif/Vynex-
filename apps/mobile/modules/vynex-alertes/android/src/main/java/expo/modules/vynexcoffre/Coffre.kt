package expo.modules.vynexcoffre

import java.io.File
import kotlin.io.encoding.Base64
import kotlin.io.encoding.ExperimentalEncodingApi

/** Là où le téléphone garde les clés. Sur Android : un fichier privé de l'app, chiffré (voir Tiroir.kt). */
internal interface Livre {
  fun get(k: String): String?
  /** Une valeur vide (null) retire la ligne. */
  fun put(m: Map<String, String?>)
  fun keys(start: String): List<String>
}

/** Appareil d'une personne : ses deux clés publiques. */
internal class Appareil(val id: String, val user: String, val box: String, val sign: String)

/**
 * Les règles du chiffrement de bout en bout de Vynex. Chaque appareil a ses clés ; chaque discussion a une clé, remplacée quand ses membres changent, confiée à chaque appareil séparément.
 * Le serveur transporte des boîtes fermées : il n'a jamais de quoi les ouvrir. Même contenu en JavaScript, pour les essais : src/core/coffre.web.ts.
 */
@OptIn(ExperimentalEncodingApi::class)
internal class Coffre(private val livre: Livre) {
  private fun b64(b: ByteArray) = Base64.encode(b)
  private fun un(s: String) = Base64.decode(s)
  private val zero = byteArrayOf(0)

  // ── Cet appareil ──

  class Identite(val id: String, val box: String, val sign: String, val proof: String)

  @Synchronized
  private fun mine(me: String): Array<String> {
    livre.get("moi.$me")?.let { return it.split("|").toTypedArray() }
    val a = Serrure.pair()
    val s = Serrure.pair()
    val l = arrayOf(uuid(), b64(a.priv), b64(a.pub), b64(s.priv), b64(s.pub))
    // « vu » pour soi-même : un autre appareil qui s'ajoute à mon compte est signalé, comme chez les autres
    livre.put(mapOf("moi.$me" to l.joinToString("|"), "vu.$me.$me" to "1"))
    return l
  }

  private fun uuid(): String {
    val b = Serrure.random(16)
    b[6] = ((b[6].toInt() and 0x0f) or 0x40).toByte()
    b[8] = ((b[8].toInt() and 0x3f) or 0x80).toByte()
    val h = b.joinToString("") { ((it.toInt() and 0xff) + 0x100).toString(16).substring(1) }
    return "${h.substring(0, 8)}-${h.substring(8, 12)}-${h.substring(12, 16)}-${h.substring(16, 20)}-${h.substring(20)}"
  }

  fun identity(me: String): Identite {
    val m = mine(me)
    return Identite(m[0], m[2], m[4], b64(Serrure.sign(un(m[3]), "vynex-appareil-1|$me|${m[0]}|${m[2]}".toByteArray())))
  }

  // ── Les appareils des autres : les clés vues la première fois sont retenues, et ne peuvent plus changer ──

  /** Retient ces appareils. Rend ceux qui viennent s'ajouter chez une personne déjà connue : son code de sécurité a changé. */
  @Synchronized
  fun trust(me: String, l: List<Appareil>): List<Appareil> {
    val fresh = ArrayList<Appareil>()
    val add = HashMap<String, String?>()
    val own = mine(me)[0]
    for (a in l) {
      if (a.id == own || livre.get("sur.$me.${a.id}") != null || a.id.contains('|') || a.user.contains('|')) continue
      if (livre.get("vu.$me.${a.user}") != null) fresh.add(a)
      add["sur.$me.${a.id}"] = "${a.user}|${a.box}|${a.sign}"
      add["vu.$me.${a.user}"] = "1"
    }
    if (add.isNotEmpty()) livre.put(add)
    return fresh
  }

  /** Vu par une alerte, app fermée : l'app le dira à sa prochaine ouverture. */
  fun later(me: String, l: List<Appareil>) = livre.put(l.associate { "change.$me.${it.user}" to "1" })
  fun changes(me: String): List<String> {
    val l = livre.keys("change.$me.")
    livre.put(l.associateWith { null })
    return l.map { it.removePrefix("change.$me.") }
  }

  /** Clés retenues d'un appareil, si c'est bien celui de cette personne. */
  private fun known(me: String, id: String, user: String?): List<String>? {
    val own = mine(me)
    if (id == own[0]) return if (user == null || user == me) listOf(me, own[2], own[4]) else null
    val v = livre.get("sur.$me.$id")?.split("|") ?: return null
    return if (user == null || v[0] == user) v else null
  }

  /**
   * Trente chiffres qui résument les appareils d'une personne. Deux téléphones qui voient les mêmes clés trouvent le même code.
   * Calculés avec les clés retenues ici, pas celles que le serveur vient de citer, et avec tout appareil à qui ce téléphone a confié la clé en service : si le serveur en cache un, les codes ne sont plus les mêmes.
   * Suivis du nombre d'appareils : un appareil ajouté par le serveur et montré aux deux donne des codes identiques, seul ce nombre le trahit.
   */
  fun code(me: String, conv: String, user: String, l: List<Appareil>): String {
    val given = livre.get("sert.$me.$conv")?.let { livre.get("pour.$me.$it") }?.split(",") ?: emptyList()
    val ids = (l.filter { it.user == user }.map { it.id } + given.filter { known(me, it, user) != null }).distinct().sorted()
    val h = Serrure.hash(("vynex-code-1|$user|" + ids.joinToString("|") { i -> known(me, i, user).let { "$i|${it?.get(1) ?: "?"}|${it?.get(2) ?: "?"}" } }).toByteArray())
    return (0 until 6).joinToString("") { g ->
      var n = 0L
      for (i in 0 until 5) n = (n shl 8) or (h[g * 5 + i].toLong() and 0xff)
      (n % 100_000).toString().padStart(5, '0')
    } + ":" + ids.size
  }

  // ── Clés des discussions ──

  private fun key(me: String, kid: String): ByteArray? = livre.get("cle.$me.$kid")?.let { un(it.substringAfter('|')) }
  fun has(me: String, kid: String) = livre.get("cle.$me.$kid") != null

  fun newKey(me: String, conv: String): String {
    val id = uuid()
    livre.put(mapOf("cle.$me.$id" to "$conv|${b64(Serrure.random(32))}"))
    return id
  }

  /**
   * La clé que le serveur dit en service pour cette discussion. Rend vrai si ce téléphone peut s'en servir pour écrire.
   * Une clé remplacée ne resservira jamais, même si le serveur la proposait de nouveau : un appareil retiré depuis pourrait l'avoir gardée.
   */
  @Synchronized
  fun serving(me: String, conv: String, kid: String?): Boolean {
    val old = livre.get("sert.$me.$conv")
    if (kid != null && livre.get("fini.$me.$kid") != null) return false
    if (old != kid) livre.put(mapOf("sert.$me.$conv" to kid) + (if (old != null) mapOf("fini.$me.$old" to "1") else emptyMap()))
    return kid != null && has(me, kid)
  }

  private fun about(conv: String, kid: String, from: String, to: String) = "vynex-cle-1|$conv|$kid|$from|$to".toByteArray()

  /** Une boîte par appareil : seul celui-ci peut l'ouvrir, et il peut vérifier de qui elle vient. */
  fun wrap(me: String, conv: String, kid: String, to: List<Appareil>): Map<String, String> {
    val k = livre.get("cle.$me.$kid")?.split("|") ?: throw IllegalStateException("clé absente")
    if (k[0] != conv) throw IllegalStateException("clé d'une autre discussion")
    val m = mine(me)
    val boxes = to.associate { a ->
      val pin = known(me, a.id, a.user) ?: throw IllegalStateException("appareil inconnu")
      val info = about(conv, kid, m[0], a.id)
      val box = Serrure.wrap(un(pin[1]), info, ByteArray(0), un(k[1]))
      a.id to b64(box + Serrure.sign(un(m[3]), info + zero + box))
    }
    // À qui cette clé a été confiée : le code de sécurité en tient compte
    if (boxes.isNotEmpty()) livre.put(mapOf("pour.$me.$kid" to ((livre.get("pour.$me.$kid")?.split(",") ?: emptyList()) + boxes.keys).distinct().joinToString(",")))
    return boxes
  }

  /** Reçoit une clé. « from » : l'appareil qui l'envoie, dont la signature est vérifiée. */
  fun take(me: String, conv: String, kid: String, from: String, box: String): Boolean {
    if (has(me, kid)) return true
    val who = known(me, from, null) ?: return false
    val m = mine(me)
    return try {
      val b = un(box)
      val body = b.copyOfRange(0, b.size - 64)
      val info = about(conv, kid, from, m[0])
      if (!Serrure.verify(un(who[2]), info + zero + body, b.copyOfRange(b.size - 64, b.size))) return false
      val k = Serrure.unwrap(Serrure.Pair(un(m[1]), un(m[2])), info, ByteArray(0), body)
      if (k.size != 32) return false
      livre.put(mapOf("cle.$me.$kid" to "$conv|${b64(k)}"))
      true
    } catch (e: Exception) {
      false
    }
  }

  // ── Messages ──

  private fun place(conv: String, id: String, user: String, dev: String, kid: String, part: String) = "vynex-message-1|$conv|$id|$user|$dev|$kid|$part".toByteArray()

  /** « part » : m pour le message, t pour son aperçu (une image en base64). */
  fun seal(me: String, conv: String, kid: String, id: String, part: String, text: String): String {
    val k = livre.get("cle.$me.$kid")?.split("|") ?: throw IllegalStateException("clé absente")
    if (k[0] != conv) throw IllegalStateException("clé d'une autre discussion")
    val m = mine(me)
    val aad = place(conv, id, me, m[0], kid, part)
    val box = Serrure.seal(un(k[1]), aad, if (part == "t") un(text) else text.toByteArray())
    return "1.$kid.${m[0]}.${b64(box + Serrure.sign(un(m[3]), aad + zero + box))}"
  }

  class Lu(val text: String?, val bad: String?)

  /** Rend le texte, ou pourquoi il est illisible : « cle » (clé absente), « appareil » (appareil inconnu), « faux » (modifié, ou pas de cette personne). */
  fun open(me: String, conv: String, id: String, user: String, part: String, sealed: String): Lu {
    val p = sealed.split(".")
    if (p.size != 4 || p[0] != "1") return Lu(null, "version")
    val k = livre.get("cle.$me.${p[1]}")?.split("|") ?: return Lu(null, "cle")
    if (k[0] != conv) return Lu(null, "faux")
    if (known(me, p[2], null) == null) return Lu(null, "appareil")
    val who = known(me, p[2], user) ?: return Lu(null, "faux")
    return try {
      val b = un(p[3])
      val body = b.copyOfRange(0, b.size - 64)
      val aad = place(conv, id, user, p[2], p[1], part)
      if (!Serrure.verify(un(who[2]), aad + zero + body, b.copyOfRange(b.size - 64, b.size))) return Lu(null, "faux")
      val clear = Serrure.open(un(k[1]), aad, body)
      Lu(if (part == "t") b64(clear) else String(clear), null)
    } catch (e: Exception) {
      Lu(null, "faux")
    }
  }

  // ── Fichiers ──

  fun sealFile(from: File, to: File): String = b64(Serrure.sealFile(from, to))
  fun openFile(key: String, from: File, to: File) = Serrure.openFile(un(key), from, to)

  // ── Code de récupération : il ouvre une copie des clés, gardée fermée sur le serveur ──

  private val LETTRES = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

  /** 24 signes, 120 bits au hasard. Sans I, L, O ni U : ils se confondent quand on recopie. */
  fun newCode(): String {
    val b = Serrure.random(24)
    return b.joinToString("") { LETTRES[it.toInt() and 31].toString() }.chunked(4).joinToString("-")
  }

  private fun clean(code: String) = code.uppercase().map { when (it) { 'O' -> '0'; 'I', 'L' -> '1'; 'U' -> 'V'; else -> it } }.filter { it in LETTRES }.joinToString("")
  private fun safe(me: String, code: String) = Serrure.expand(Serrure.extract("vynex-secours-1|$me".toByteArray(), clean(code).toByteArray()), "cle".toByteArray(), 32)
  private fun check(k: ByteArray) = b64(Serrure.expand(k, "verification".toByteArray(), 12))

  /** Garde de quoi fermer les copies. Rend une valeur qui permet de reconnaître le bon code, sans l'apprendre. */
  fun useCode(me: String, code: String): String {
    val k = safe(me, code)
    livre.put(mapOf("secours.$me" to b64(k)) + livre.keys("copie.$me.").associateWith { null })
    return check(k)
  }

  fun hasCode(me: String): String? = livre.get("secours.$me")?.let { check(un(it)) }
  fun dropCode(me: String) = livre.put(mapOf<String, String?>("secours.$me" to null) + livre.keys("copie.$me.").associateWith { null })

  /** Clés pas encore copiées, fermées avec le code. */
  fun copies(me: String, most: Int): Map<String, String> {
    val k = un(livre.get("secours.$me") ?: return emptyMap())
    return livre.keys("cle.$me.").map { it.removePrefix("cle.$me.") }.filter { livre.get("copie.$me.$it") == null }.take(most)
      .associateWith { b64(Serrure.seal(k, "vynex-secours-1|$me|$it".toByteArray(), livre.get("cle.$me.$it")!!.toByteArray())) }
  }

  fun copied(me: String, kids: List<String>) = livre.put(kids.associate { "copie.$me.$it" to "1" })

  /** Rouvre les copies sur un nouveau téléphone. Rend le nombre de clés retrouvées, ou -1 si le code n'est pas le bon. */
  fun restore(me: String, code: String, sign: String, l: Map<String, String>): Int {
    val k = safe(me, code)
    if (check(k) != sign) return -1
    val add = HashMap<String, String?>()
    var n = 0
    for ((kid, box) in l) try {
      val v = String(Serrure.open(k, "vynex-secours-1|$me|$kid".toByteArray(), un(box)))
      if (v.split("|").size != 2) continue
      if (!has(me, kid)) { add["cle.$me.$kid"] = v; n++ }
      add["copie.$me.$kid"] = "1"
    } catch (e: Exception) { /* cette copie est abîmée : les autres servent quand même */ }
    livre.put(add + mapOf("secours.$me" to b64(k)))
    return n
  }

  /** Compte supprimé : plus aucune clé. */
  fun forget(me: String) = livre.put((livre.keys("moi.$me") + livre.keys("cle.$me.") + livre.keys("sur.$me.") + livre.keys("vu.$me.") + livre.keys("change.$me.") + livre.keys("sert.$me.") + livre.keys("fini.$me.") + livre.keys("pour.$me.") + livre.keys("copie.$me.") + livre.keys("secours.$me")).associateWith { null })

  companion object {
    /** Valeur officielle (RFC 9180) et aller-retour complet : un téléphone qui échoue ici n'active jamais le chiffrement. */
    fun works(): Boolean = try {
      val x = Serrure::hex
      val v = Essais
      val sure = Serrure.unwrap(Serrure.Pair(x(v.PRIV), x(v.PUB)), x(v.INFO), x(v.AAD), x(v.BOX)).contentEquals(x(v.CLAIR))
      val m = HashMap<String, String>()
      val c = Coffre(object : Livre {
        override fun get(k: String) = m[k]
        override fun put(l: Map<String, String?>) { for ((k, y) in l) if (y == null) m.remove(k) else m[k] = y }
        override fun keys(start: String) = m.keys.filter { it.startsWith(start) }
      })
      val a = c.identity("a")
      val b = c.identity("b")
      c.trust("a", listOf(Appareil(b.id, "b", b.box, b.sign)))
      c.trust("b", listOf(Appareil(a.id, "a", a.box, a.sign)))
      val k = c.newKey("a", "d")
      val box = c.wrap("a", "d", k, listOf(Appareil(b.id, "b", b.box, b.sign))).values.first()
      val t = "Vynex, essai é 🔒"
      val s = c.seal("a", "d", k, "1", "m", t)
      sure && c.take("b", "d", k, a.id, box) && c.open("b", "d", "1", "a", "m", s).text == t && c.open("b", "d", "2", "a", "m", s).bad == "faux"
    } catch (e: Throwable) {
      false
    }
  }
}
