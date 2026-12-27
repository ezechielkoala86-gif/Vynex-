package expo.modules.vyneximage

import android.graphics.Matrix
import android.opengl.GLES20
import android.os.SystemClock
import android.util.Log
import io.livekit.reactnative.webrtc.videoEffects.VideoFrameProcessor
import kotlin.math.cos
import kotlin.math.sin
import livekit.org.webrtc.GlRectDrawer
import livekit.org.webrtc.RendererCommon
import livekit.org.webrtc.SurfaceTextureHelper
import livekit.org.webrtc.TextureBufferImpl
import livekit.org.webrtc.VideoFrame
import livekit.org.webrtc.YuvConverter

/** Effet choisi pour sa propre caméra : les autres le voient aussi. */
internal class EffectProcessor : VideoFrameProcessor {
  private class Slot { val target = Target(smooth = true); @Volatile var busy = false }

  private val plain = GlRectDrawer()
  private val source = Target(smooth = true)
  private val slots = List(4) { Slot() }
  private var yuv: YuvConverter? = null
  private var name = ""
  private var pass: Pass? = null
  private val start = SystemClock.elapsedRealtime()

  private fun same(frame: VideoFrame): VideoFrame { frame.retain(); return frame }

  override fun process(frame: VideoFrame, helper: SurfaceTextureHelper): VideoFrame {
    val want = current
    val buffer = frame.buffer as? VideoFrame.TextureBuffer
    if (want.isEmpty() || buffer == null || problem) return same(frame)
    val text = Shaders.EFFECTS[want] ?: return same(frame)
    // Toutes les images sont encore utilisées par l'envoi : celle-ci passe sans effet
    val slot = slots.firstOrNull { !it.busy } ?: return same(frame)
    try {
      if (name != want) {
        forgetErrors()
        pass?.free()
        pass = null
        pass = Pass(text)
        name = want
      }
      val p = pass!!
      val w = buffer.width
      val h = buffer.height
      source.size(w, h)
      slot.target.size(w, h)
      GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, source.fb)
      val m = RendererCommon.convertMatrixFromAndroidGraphicsMatrix(buffer.transformMatrix)
      if (buffer.type == VideoFrame.TextureBuffer.Type.OES) plain.drawOes(buffer.textureId, m, w, h, 0, 0, w, h) else plain.drawRgb(buffer.textureId, m, w, h, 0, 0, w, h)
      val angle = Math.toRadians(frame.rotation.toDouble())
      val c = cos(angle).toFloat()
      val s = sin(angle).toFloat()
      p.into(slot.target, listOf(source)) {
        GLES20.glUniform1f(p.at("time"), ((SystemClock.elapsedRealtime() - start) % 600_000) / 1000f)
        GLES20.glUniform1f(p.at("ratio"), if (frame.rotation % 180 == 0) h.toFloat() / w else w.toFloat() / h)
        GLES20.glUniformMatrix2fv(p.at("down"), 1, false, floatArrayOf(c, s, -s, c), 0)
        GLES20.glUniformMatrix2fv(p.at("up"), 1, false, floatArrayOf(c, -s, s, c), 0)
      }
      GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0)
      // L'encodeur et l'affichage lisent l'image depuis un autre fil
      GLES20.glFinish()
      val converter = yuv ?: YuvConverter().also { yuv = it }
      slot.busy = true
      val out = TextureBufferImpl(w, h, VideoFrame.TextureBuffer.Type.RGB, slot.target.tex, Matrix(), helper.handler, converter) { slot.busy = false }
      return VideoFrame(out, frame.rotation, frame.timestampNs)
    } catch (e: Exception) {
      Log.w("VynexImage", "Effet arrêté", e)
      GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0)
      problem = true
      return same(frame)
    }
  }

  companion object {
    @Volatile var current = ""
    @Volatile var problem = false
  }
}
