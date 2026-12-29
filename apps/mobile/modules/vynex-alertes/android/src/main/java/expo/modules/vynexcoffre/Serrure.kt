package expo.modules.vynexcoffre

import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.math.BigInteger
import java.security.GeneralSecurityException
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.MessageDigest
import java.security.PrivateKey
import java.security.PublicKey
import java.security.SecureRandom
import java.security.Signature
import java.security.interfaces.ECPrivateKey
import java.security.interfaces.ECPublicKey
import java.security.spec.ECGenParameterSpec
import java.security.spec.PKCS8EncodedKeySpec
import java.security.spec.X509EncodedKeySpec
import javax.crypto.Cipher
import javax.crypto.KeyAgreement
import javax.crypto.Mac
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * Les opérations de chiffrement de Vynex, faites seulement avec les fonctions de sécurité d'Android (BoringSSL).
 * Rien n'est inventé ici : HPKE (RFC 9180, P-256, HKDF-SHA256, AES-256-GCM) pour confier une clé à un appareil, AES-256-GCM pour les messages, ECDSA P-256 pour les signer.
 * Ce fichier n'utilise rien d'autre d'Android : il est essayé sur ordinateur avec les valeurs officielles et avec la version JavaScript (test/coffre).
 */
internal object Serrure {
  private val chance = SecureRandom()
  fun random(n: Int) = ByteArray(n).also { chance.nextBytes(it) }

  // ── HKDF-SHA256 (RFC 5869) ──

  private fun hmac(key: ByteArray, vararg data: ByteArray): ByteArray {
    val m = Mac.getInstance("HmacSHA256")
    m.init(SecretKeySpec(if (key.isEmpty()) ByteArray(32) else key, "HmacSHA256"))
    for (d in data) m.update(d)
    return m.doFinal()
  }

  fun extract(salt: ByteArray, ikm: ByteArray): ByteArray = hmac(salt, ikm)

  fun expand(prk: ByteArray, info: ByteArray, size: Int): ByteArray {
    val out = ByteArray(size)
    var t = ByteArray(0)
    var at = 0
    var i = 1
    while (at < size) {
      t = hmac(prk, t, info, byteArrayOf(i.toByte()))
      val n = minOf(t.size, size - at)
      t.copyInto(out, at, 0, n)
      at += n
      i++
    }
    return out
  }

  // ── Clés P-256 : 32 octets pour la clé privée, 65 pour la publique ──

  class Pair(val priv: ByteArray, val pub: ByteArray)

  private val SPKI = hex("3059301306072a8648ce3d020106082a8648ce3d030107034200")
  private val PKCS8 = hex("3041020100301306072a8648ce3d020106082a8648ce3d030107042730250201010420")

  fun hex(s: String) = ByteArray(s.length / 2) { s.substring(it * 2, it * 2 + 2).toInt(16).toByte() }

  private fun fixed(n: BigInteger): ByteArray {
    val b = n.toByteArray()
    val out = ByteArray(32)
    val from = maxOf(0, b.size - 32)
    b.copyInto(out, 32 - (b.size - from), from, b.size)
    return out
  }

  private fun publicKey(p: ByteArray): PublicKey {
    if (p.size != 65 || p[0] != 4.toByte()) throw GeneralSecurityException("clé publique invalide")
    return KeyFactory.getInstance("EC").generatePublic(X509EncodedKeySpec(SPKI + p))
  }

  private fun privateKey(p: ByteArray): PrivateKey {
    if (p.size != 32) throw GeneralSecurityException("clé privée invalide")
    return KeyFactory.getInstance("EC").generatePrivate(PKCS8EncodedKeySpec(PKCS8 + p))
  }

  fun pair(): Pair {
    val g = KeyPairGenerator.getInstance("EC")
    g.initialize(ECGenParameterSpec("secp256r1"), chance)
    val k = g.generateKeyPair()
    val w = (k.public as ECPublicKey).w
    return Pair(fixed((k.private as ECPrivateKey).s), byteArrayOf(4) + fixed(w.affineX) + fixed(w.affineY))
  }

  private fun shared(priv: ByteArray, pub: ByteArray): ByteArray {
    val a = KeyAgreement.getInstance("ECDH")
    a.init(privateKey(priv))
    a.doPhase(publicKey(pub), true)
    val s = a.generateSecret()
    return if (s.size == 32) s else fixed(BigInteger(1, s))
  }

  // ── HPKE, mode de base : confier un secret à celui qui possède une clé publique ──

  private val V1 = "HPKE-v1".toByteArray()
  private val KEM = "KEM".toByteArray() + byteArrayOf(0, 0x10)
  private val SUITE = "HPKE".toByteArray() + byteArrayOf(0, 0x10, 0, 1, 0, 2)

  private fun lExtract(suite: ByteArray, salt: ByteArray, label: String, ikm: ByteArray) = extract(salt, V1 + suite + label.toByteArray() + ikm)
  private fun lExpand(suite: ByteArray, prk: ByteArray, label: String, info: ByteArray, size: Int) = expand(prk, byteArrayOf((size shr 8).toByte(), size.toByte()) + V1 + suite + label.toByteArray() + info, size)

  /** Clé et valeur unique tirées du secret partagé. */
  private fun schedule(dh: ByteArray, enc: ByteArray, to: ByteArray, info: ByteArray): kotlin.Pair<ByteArray, ByteArray> {
    val secret = lExpand(KEM, lExtract(KEM, ByteArray(0), "eae_prk", dh), "shared_secret", enc + to, 32)
    val context = byteArrayOf(0) + lExtract(SUITE, ByteArray(0), "psk_id_hash", ByteArray(0)) + lExtract(SUITE, ByteArray(0), "info_hash", info)
    val s = lExtract(SUITE, secret, "secret", ByteArray(0))
    return lExpand(SUITE, s, "key", context, 32) to lExpand(SUITE, s, "base_nonce", context, 12)
  }

  fun wrap(to: ByteArray, info: ByteArray, aad: ByteArray, clear: ByteArray, with: Pair = pair()): ByteArray {
    val (key, nonce) = schedule(shared(with.priv, to), with.pub, to, info)
    return with.pub + gcm(Cipher.ENCRYPT_MODE, key, nonce, aad, clear)
  }

  fun unwrap(mine: Pair, info: ByteArray, aad: ByteArray, box: ByteArray): ByteArray {
    if (box.size < 65 + 16) throw GeneralSecurityException("boîte trop courte")
    val enc = box.copyOfRange(0, 65)
    val (key, nonce) = schedule(shared(mine.priv, enc), enc, mine.pub, info)
    return gcm(Cipher.DECRYPT_MODE, key, nonce, aad, box.copyOfRange(65, box.size))
  }

  private fun gcm(mode: Int, key: ByteArray, nonce: ByteArray, aad: ByteArray, data: ByteArray): ByteArray {
    val c = Cipher.getInstance("AES/GCM/NoPadding")
    c.init(mode, SecretKeySpec(key, "AES"), GCMParameterSpec(128, nonce))
    if (aad.isNotEmpty()) c.updateAAD(aad)
    return c.doFinal(data)
  }

  // ── Signature, 64 octets (r puis s) ──

  fun sign(priv: ByteArray, data: ByteArray): ByteArray {
    val s = Signature.getInstance("SHA256withECDSA")
    s.initSign(privateKey(priv))
    s.update(data)
    val d = s.sign() // 30 len 02 len r 02 len s
    val r = 4 + d[3]
    return fixed(BigInteger(1, d.copyOfRange(4, r))) + fixed(BigInteger(1, d.copyOfRange(r + 2, r + 2 + d[r + 1])))
  }

  fun verify(pub: ByteArray, data: ByteArray, sig: ByteArray): Boolean = try {
    if (sig.size != 64) false else {
      val r = BigInteger(1, sig.copyOfRange(0, 32)).toByteArray()
      val t = BigInteger(1, sig.copyOfRange(32, 64)).toByteArray()
      val s = Signature.getInstance("SHA256withECDSA")
      s.initVerify(publicKey(pub))
      s.update(data)
      s.verify(byteArrayOf(0x30, (r.size + t.size + 4).toByte(), 2, r.size.toByte()) + r + byteArrayOf(2, t.size.toByte()) + t)
    }
  } catch (e: Exception) {
    false
  }

  fun hash(data: ByteArray): ByteArray = MessageDigest.getInstance("SHA-256").digest(data)

  // ── Messages : 16 octets au hasard donnent une clé neuve à chaque message ──

  private fun once(key: ByteArray, salt: ByteArray) = expand(extract(salt, key), "vynex-message-1".toByteArray(), 44)

  fun seal(key: ByteArray, aad: ByteArray, clear: ByteArray, salt: ByteArray = random(16)): ByteArray {
    val k = once(key, salt)
    return salt + gcm(Cipher.ENCRYPT_MODE, k.copyOfRange(0, 32), k.copyOfRange(32, 44), aad, clear)
  }

  fun open(key: ByteArray, aad: ByteArray, box: ByteArray): ByteArray {
    if (box.size < 32) throw GeneralSecurityException("message trop court")
    val k = once(key, box.copyOfRange(0, 16))
    return gcm(Cipher.DECRYPT_MODE, k.copyOfRange(0, 32), k.copyOfRange(32, 44), aad, box.copyOfRange(16, box.size))
  }

  // ── Fichiers : morceaux de 64 Ko, numérotés, le dernier marqué. Couper ou déplacer un morceau se voit ──

  private const val PIECE = 65_536
  private fun nonce(i: Long, last: Boolean): ByteArray {
    val n = ByteArray(12)
    for (k in 0 until 8) n[10 - k] = (i shr (8 * k)).toByte()
    n[11] = if (last) 1 else 0
    return n
  }

  /** Lit jusqu'à remplir le morceau, ou jusqu'à la fin. */
  private fun fill(i: InputStream, b: ByteArray): Int {
    var n = 0
    while (n < b.size) {
      val r = i.read(b, n, b.size - n)
      if (r < 0) break
      n += r
    }
    return n
  }

  private fun pieces(mode: Int, key: ByteArray, input: InputStream, output: OutputStream) {
    val size = if (mode == Cipher.ENCRYPT_MODE) PIECE else PIECE + 16
    var now = ByteArray(size)
    var next = ByteArray(size)
    var n = fill(input, now)
    var i = 0L
    while (true) {
      val m = if (n == size) fill(input, next) else 0
      val last = m == 0
      if (mode == Cipher.DECRYPT_MODE && n < 16) throw GeneralSecurityException("fichier coupé")
      output.write(gcm(mode, key, nonce(i++, last), ByteArray(0), if (n == size) now else now.copyOf(n)))
      if (last) break
      val t = now
      now = next
      next = t
      n = m
    }
  }

  fun sealFile(from: File, to: File): ByteArray {
    val key = random(32)
    work(Cipher.ENCRYPT_MODE, key, from, to)
    return key
  }

  fun openFile(key: ByteArray, from: File, to: File) = work(Cipher.DECRYPT_MODE, key, from, to)

  /** Écrit à côté, puis met en place : un fichier interrompu ne passe jamais pour un fichier complet. */
  private fun work(mode: Int, key: ByteArray, from: File, to: File) {
    val part = File(to.path + ".part")
    try {
      BufferedInputStream(from.inputStream(), PIECE).use { i -> BufferedOutputStream(part.outputStream(), PIECE).use { o -> pieces(mode, key, i, o) } }
      if (!part.renameTo(to)) { to.delete(); if (!part.renameTo(to)) throw java.io.IOException("écriture impossible") }
    } finally {
      part.delete()
    }
  }
}
