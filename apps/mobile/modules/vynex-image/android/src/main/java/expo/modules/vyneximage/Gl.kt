package expo.modules.vyneximage

import android.opengl.GLES20
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer

private const val VERTEX = "attribute vec2 a;\nvarying vec2 v;\nvoid main() { v = a * 0.5 + 0.5; gl_Position = vec4(a, 0.0, 1.0); }"
private val QUAD: FloatBuffer = ByteBuffer.allocateDirect(32).order(ByteOrder.nativeOrder()).asFloatBuffer().apply { put(floatArrayOf(-1f, -1f, 1f, -1f, -1f, 1f, 1f, 1f)); position(0) }

/** Image de travail dans la puce graphique. */
internal class Target(private val smooth: Boolean = false) {
  var tex = 0
    private set
  var fb = 0
    private set
  var w = 0
    private set
  var h = 0
    private set

  fun size(width: Int, height: Int) {
    if (width == w && height == h && tex != 0) return
    if (tex == 0) {
      val t = IntArray(1)
      GLES20.glGenTextures(1, t, 0)
      tex = t[0]
      GLES20.glGenFramebuffers(1, t, 0)
      fb = t[0]
    }
    w = width
    h = height
    GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
    GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, tex)
    val f = if (smooth) GLES20.GL_LINEAR else GLES20.GL_NEAREST
    GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, f)
    GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, f)
    GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE)
    GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE)
    GLES20.glTexImage2D(GLES20.GL_TEXTURE_2D, 0, GLES20.GL_RGBA, w, h, 0, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, null)
    GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, fb)
    GLES20.glFramebufferTexture2D(GLES20.GL_FRAMEBUFFER, GLES20.GL_COLOR_ATTACHMENT0, GLES20.GL_TEXTURE_2D, tex, 0)
    if (GLES20.glCheckFramebufferStatus(GLES20.GL_FRAMEBUFFER) != GLES20.GL_FRAMEBUFFER_COMPLETE) throw IllegalStateException("image de travail refusée")
  }

  fun free() {
    if (tex == 0) return
    GLES20.glDeleteFramebuffers(1, intArrayOf(fb), 0)
    GLES20.glDeleteTextures(1, intArrayOf(tex), 0)
    tex = 0
    fb = 0
    w = 0
    h = 0
  }
}

/** Petit programme graphique appliqué à toute l'image. */
internal class Pass(source: String) {
  val id: Int = GLES20.glCreateProgram()
  private val px: Int
  private val inputs: IntArray

  init {
    val v = compile(GLES20.GL_VERTEX_SHADER, VERTEX)
    val f = compile(GLES20.GL_FRAGMENT_SHADER, source)
    GLES20.glAttachShader(id, v)
    GLES20.glAttachShader(id, f)
    GLES20.glBindAttribLocation(id, 0, "a")
    GLES20.glLinkProgram(id)
    GLES20.glDeleteShader(v)
    GLES20.glDeleteShader(f)
    val ok = IntArray(1)
    GLES20.glGetProgramiv(id, GLES20.GL_LINK_STATUS, ok, 0)
    if (ok[0] == 0) throw IllegalStateException("programme refusé : " + GLES20.glGetProgramInfoLog(id))
    px = at("px")
    inputs = IntArray(4) { at("t$it") }
  }

  private fun compile(type: Int, source: String): Int {
    val s = GLES20.glCreateShader(type)
    GLES20.glShaderSource(s, source)
    GLES20.glCompileShader(s)
    val ok = IntArray(1)
    GLES20.glGetShaderiv(s, GLES20.GL_COMPILE_STATUS, ok, 0)
    if (ok[0] == 0) throw IllegalStateException("texte graphique refusé : " + GLES20.glGetShaderInfoLog(s))
    return s
  }

  fun at(name: String) = GLES20.glGetUniformLocation(id, name)

  /** Le tampon de sortie et sa zone doivent déjà être choisis. */
  fun draw(from: List<Target>, more: (() -> Unit)? = null) {
    GLES20.glUseProgram(id)
    from.forEachIndexed { i, t ->
      GLES20.glActiveTexture(GLES20.GL_TEXTURE0 + i)
      GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, t.tex)
      GLES20.glUniform1i(inputs[i], i)
    }
    GLES20.glUniform2f(px, 1f / from[0].w, 1f / from[0].h)
    more?.invoke()
    GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, 0)
    GLES20.glEnableVertexAttribArray(0)
    GLES20.glVertexAttribPointer(0, 2, GLES20.GL_FLOAT, false, 0, QUAD)
    GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
    for (i in from.indices) {
      GLES20.glActiveTexture(GLES20.GL_TEXTURE0 + i)
      GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, 0)
    }
    GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
  }

  fun into(to: Target, from: List<Target>, more: (() -> Unit)? = null) {
    GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, to.fb)
    GLES20.glViewport(0, 0, to.w, to.h)
    draw(from, more)
  }

  fun free() = GLES20.glDeleteProgram(id)
}

/** Une erreur graphique passée ailleurs ne doit pas nous être attribuée. */
internal fun forgetErrors() { var n = 0; while (GLES20.glGetError() != GLES20.GL_NO_ERROR && n++ < 8) { /* suivante */ } }
internal fun failed() = GLES20.glGetError() != GLES20.GL_NO_ERROR
