package expo.modules.vyneximage

import android.opengl.GLES20
import android.os.SystemClock
import android.util.Log
import livekit.org.webrtc.GlRectDrawer
import livekit.org.webrtc.RendererCommon

/** Réglage et état de l'IA, partagés par toutes les vidéos affichées. */
internal object Ai {
  @Volatile var on = false
  /** attente, active, nette (déjà de bonne qualité), lent, refus */
  @Volatile var state = "attente"
  @Volatile var ms = 0
  @Volatile var width = 0
  @Volatile var height = 0

  fun set(value: Boolean) {
    if (value && !on) { state = "attente"; ms = 0 }
    on = value
  }
}

/**
 * Affiche une vidéo d'appel. Quand l'IA est active et que l'image reçue est petite, un réseau de neurones
 * retire les traces de compression et rend les détails plus nets avant l'agrandissement. Tout reste sur le téléphone.
 */
internal class Enhancer : RendererCommon.GlDrawer {
  private val plain = GlRectDrawer()
  private var pack: Pass? = null
  private var net: List<List<Pass>> = emptyList()
  private var merge: Pass? = null
  private var screen: Pass? = null
  private val source = Target()
  private val better = Target(smooth = true)
  private val a = listOf(Target(), Target())
  private val b = listOf(Target(), Target())
  private var broken = false
  private var frames = 0
  private var slow = 0

  override fun drawOes(id: Int, m: FloatArray, fw: Int, fh: Int, x: Int, y: Int, w: Int, h: Int) = show(fw, fh, x, y, w, h) { px, py, pw, ph -> plain.drawOes(id, m, fw, fh, px, py, pw, ph) }
  override fun drawRgb(id: Int, m: FloatArray, fw: Int, fh: Int, x: Int, y: Int, w: Int, h: Int) = show(fw, fh, x, y, w, h) { px, py, pw, ph -> plain.drawRgb(id, m, fw, fh, px, py, pw, ph) }
  override fun drawYuv(t: IntArray, m: FloatArray, fw: Int, fh: Int, x: Int, y: Int, w: Int, h: Int) = show(fw, fh, x, y, w, h) { px, py, pw, ph -> plain.drawYuv(t, m, fw, fh, px, py, pw, ph) }

  private fun show(fw: Int, fh: Int, x: Int, y: Int, w: Int, h: Int, draw: (Int, Int, Int, Int) -> Unit) {
    if (!Ai.on || broken || w < 1 || h < 1 || fw < 1 || fh < 1) return draw(x, y, w, h)
    val k = minOf(fw.toFloat() / w, fh.toFloat() / h)
    // Petite fenêtre : l'image est déjà réduite, il n'y a rien à améliorer
    if (k >= 1f) return draw(x, y, w, h)
    val sw = (w * k).toInt() / 2 * 2
    val sh = (h * k).toInt() / 2 * 2
    if (sw < 64 || sh < 64) return draw(x, y, w, h)
    if (sw * sh > MOST) {
      Ai.state = "nette"
      return draw(x, y, w, h)
    }
    val before = IntArray(1)
    GLES20.glGetIntegerv(GLES20.GL_FRAMEBUFFER_BINDING, before, 0)
    var done = false
    try {
      forgetErrors()
      val timed = ++frames > 30 && frames % 20 == 0
      if (timed) GLES20.glFinish()
      val t0 = SystemClock.elapsedRealtimeNanos()
      if (screen == null) build()
      source.size(sw, sh)
      better.size(sw, sh)
      (a + b).forEach { it.size(sw / 2, sh / 2) }
      GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, source.fb)
      draw(0, 0, sw, sh)
      pack!!.into(a[0], listOf(source))
      var from = listOf(a[0])
      net.forEachIndexed { i, layer ->
        val to = (if (i % 2 == 0) b else a).take(layer.size)
        layer.forEachIndexed { j, p -> p.into(to[j], from) }
        from = to
      }
      merge!!.into(better, listOf(source, from[0]))
      GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, before[0])
      GLES20.glViewport(x, y, w, h)
      screen!!.draw(listOf(better))
      if (timed) {
        GLES20.glFinish()
        val ms = ((SystemClock.elapsedRealtimeNanos() - t0) / 1_000_000).toInt()
        Ai.ms = ms
        slow = if (ms > SLOW) slow + 1 else 0
      }
      if (frames <= 30 && failed()) throw IllegalStateException("erreur graphique")
      done = true
      Ai.width = sw
      Ai.height = sh
      if (slow >= 4) {
        Ai.on = false
        Ai.state = "lent"
      } else if (frames > 3) Ai.state = "active"
    } catch (e: Exception) {
      Log.w("VynexImage", "IA arrêtée", e)
      broken = true
      Ai.on = false
      Ai.state = "refus"
    }
    if (!done) {
      GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, before[0])
      draw(x, y, w, h)
    }
  }

  private fun build() {
    pack = Pass(Shaders.PACK)
    net = Shaders.NET.map { l -> l.map { Pass(it) } }
    merge = Pass(Shaders.MERGE)
    screen = Pass(Shaders.SCREEN)
  }

  override fun release() {
    plain.release()
    (listOfNotNull(pack, merge, screen) + net.flatten()).forEach { it.free() }
    pack = null
    merge = null
    screen = null
    net = emptyList()
    (a + b + source + better).forEach { it.free() }
  }

  companion object {
    private const val MOST = 640 * 1000
    private const val SLOW = 24
  }
}
