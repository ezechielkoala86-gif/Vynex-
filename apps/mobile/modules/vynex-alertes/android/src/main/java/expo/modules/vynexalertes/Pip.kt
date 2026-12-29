package expo.modules.vynexalertes

import android.app.Activity
import android.app.PictureInPictureParams
import android.os.Build
import android.util.Log
import android.util.Rational
import androidx.annotation.RequiresApi

/** Petite fenêtre d'Android : l'appel vidéo reste visible par-dessus les autres apps. */
internal object Pip {
  /** Appel vidéo en cours, à l'écran. */
  @Volatile var wanted = false

  @RequiresApi(26)
  private fun params(on: Boolean): PictureInPictureParams {
    val b = PictureInPictureParams.Builder().setAspectRatio(Rational(9, 16))
    // Android 12 et plus : la fenêtre s'ouvre toute seule, avec une transition fluide
    if (Build.VERSION.SDK_INT >= 31) b.setAutoEnterEnabled(on).setSeamlessResizeEnabled(true)
    return b.build()
  }

  fun set(a: Activity?, on: Boolean) {
    wanted = on
    if (a == null || Build.VERSION.SDK_INT < 31) return
    a.runOnUiThread { try { a.setPictureInPictureParams(params(on)) } catch (e: Exception) { Log.w("VynexAlertes", "Petite fenêtre indisponible", e) } }
  }

  /** Avant Android 12 : on l'ouvre nous-mêmes quand la personne quitte l'app. */
  fun leave(a: Activity?) {
    if (!wanted || a == null || Build.VERSION.SDK_INT < 26 || Build.VERSION.SDK_INT >= 31) return
    try { a.enterPictureInPictureMode(params(true)) } catch (e: Exception) { Log.w("VynexAlertes", "Petite fenêtre indisponible", e) }
  }
}
