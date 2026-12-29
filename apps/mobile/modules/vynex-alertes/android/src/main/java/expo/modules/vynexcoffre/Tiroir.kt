package expo.modules.vynexcoffre

import android.content.Context
import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Log
import java.security.KeyStore
import java.util.concurrent.ConcurrentHashMap
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import kotlin.io.encoding.Base64
import kotlin.io.encoding.ExperimentalEncodingApi

/**
 * Les clés sur le téléphone : un fichier privé de Vynex dont chaque ligne est chiffrée. La clé de ce fichier est elle-même fermée par la partie protégée d'Android, d'où elle ne sort jamais.
 * Certains téléphones n'ont pas de partie protégée qui marche : le fichier reste alors privé à Vynex, comme ses autres données.
 */
@OptIn(ExperimentalEncodingApi::class)
internal class Tiroir(c: Context) : Livre {
  private val prefs: SharedPreferences = c.getSharedPreferences("vynex.coffre", Context.MODE_PRIVATE)
  private val seen = ConcurrentHashMap<String, String>()
  private val key: ByteArray = unlock()

  private fun chip(): SecretKey {
    val s = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    (s.getKey(NAME, null) as? SecretKey)?.let { return it }
    val g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
    g.init(KeyGenParameterSpec.Builder(NAME, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build())
    return g.generateKey()
  }

  private fun shut(k: ByteArray): String {
    val c = Cipher.getInstance("AES/GCM/NoPadding")
    c.init(Cipher.ENCRYPT_MODE, chip())
    return "k:" + Base64.encode(c.iv + c.doFinal(k))
  }

  private fun read(s: String): ByteArray {
    val b = Base64.decode(s.substring(2))
    if (s.startsWith("p:")) return b
    val c = Cipher.getInstance("AES/GCM/NoPadding")
    c.init(Cipher.DECRYPT_MODE, chip(), GCMParameterSpec(128, b.copyOfRange(0, 12)))
    return c.doFinal(b.copyOfRange(12, b.size))
  }

  private fun unlock(): ByteArray {
    val s = prefs.getString("maitre", null)
    if (s != null) {
      for (go in 0 until 3) try {
        val k = read(s)
        if (prefs.contains("rates")) prefs.edit().remove("rates").commit()
        return k
      } catch (e: Exception) {
        Log.w("VynexCoffre", "Partie protégée indisponible", e)
        Thread.sleep(60)
      }
      // Souvent passager : on réessaie aux prochaines ouvertures. Après cinq échecs, la clé est perdue pour de bon : ce téléphone repart comme un nouveau
      val n = prefs.getInt("rates", 0) + 1
      if (n < 5) {
        prefs.edit().putInt("rates", n).commit()
        throw IllegalStateException("clés indisponibles")
      }
      prefs.edit().clear().commit()
    }
    val k = Serrure.random(32)
    val kept = try { shut(k).also { if (!read(it).contentEquals(k)) throw IllegalStateException("relecture") } } catch (e: Exception) { "p:" + Base64.encode(k) }
    prefs.edit().putString("maitre", kept).commit()
    return k
  }

  override fun get(k: String): String? {
    seen[k]?.let { return it }
    val s = prefs.getString(k, null) ?: return null
    return try { String(Serrure.open(key, k.toByteArray(), Base64.decode(s))).also { seen[k] = it } } catch (e: Exception) { null }
  }

  @Synchronized
  override fun put(m: Map<String, String?>) {
    if (m.isEmpty()) return
    val e = prefs.edit()
    for ((k, v) in m) if (v == null) e.remove(k) else e.putString(k, Base64.encode(Serrure.seal(key, k.toByteArray(), v.toByteArray())))
    if (!e.commit()) throw IllegalStateException("clé non enregistrée")
    for ((k, v) in m) if (v == null) seen.remove(k) else seen[k] = v
  }

  override fun keys(start: String): List<String> = prefs.all.keys.filter { it.startsWith(start) }

  private companion object {
    const val NAME = "vynex.coffre"
  }
}

/** Le coffre de ce téléphone, partagé par l'app et ses alertes. Vide si les essais échouent : le chiffrement n'est alors jamais activé ici. */
internal object Coffres {
  @Volatile private var one: Coffre? = null
  @Volatile private var bad = false

  @Synchronized
  fun of(c: Context): Coffre? {
    one?.let { return it }
    if (bad) return null
    return try {
      if (!Coffre.works()) throw IllegalStateException("essais ratés")
      Coffre(Tiroir(c.applicationContext)).also { one = it }
    } catch (e: Throwable) {
      Log.w("VynexCoffre", "Chiffrement indisponible", e)
      bad = true
      null
    }
  }
}
