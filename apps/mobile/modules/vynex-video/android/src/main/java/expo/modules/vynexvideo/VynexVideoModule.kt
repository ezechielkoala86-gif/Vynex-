package expo.modules.vynexvideo

import android.graphics.Bitmap
import android.graphics.Color
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.util.Base64
import androidx.annotation.OptIn
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Allège une vidéo sur le téléphone avant l'envoi (H.264, AAC). Une seule à la fois. */
@OptIn(UnstableApi::class)
class VynexVideoModule : Module() {
  private var transformer: Transformer? = null
  private var pending: Promise? = null

  private fun stop() {
    transformer?.cancel()
    transformer = null
    pending?.reject("CANCELLED", "Annulé", null)
    pending = null
  }

  /** Clarté moyenne d'une image, de 0 (noir) à 255. */
  private fun light(b: Bitmap): Int {
    var sum = 0L
    for (i in 0 until 12) for (j in 0 until 12) {
      val p = b.getPixel(b.width * i / 12, b.height * j / 12)
      sum += (Color.red(p) * 3 + Color.green(p) * 6 + Color.blue(p)) / 10
    }
    return (sum / 144).toInt()
  }

  private fun shrink(b: Bitmap, size: Int): Bitmap {
    val k = size.toFloat() / maxOf(b.width, b.height)
    return if (k >= 1f) b else Bitmap.createScaledBitmap(b, maxOf(1, (b.width * k).toInt()), maxOf(1, (b.height * k).toInt()), true)
  }

  /** Une image de la vidéo, en JPEG. Beaucoup de vidéos commencent par du noir : on garde la plus claire de quelques instants. */
  private fun poster(input: String, size: Int): String? {
    val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
    val r = MediaMetadataRetriever()
    try {
      if (input.startsWith("http")) r.setDataSource(input, HashMap<String, String>()) else r.setDataSource(context, Uri.parse(input))
      val ms = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
      var best: Bitmap? = null
      var score = -1
      for (at in listOf(minOf(1000L, ms / 4), ms / 4, ms / 2, ms * 3 / 4)) {
        val frame = r.getFrameAtTime(at * 1000, MediaMetadataRetriever.OPTION_CLOSEST_SYNC) ?: continue
        val small = shrink(frame, size)
        val l = light(small)
        if (l > score) {
          best = small
          score = l
        }
        if (l >= 70) break
      }
      val out = ByteArrayOutputStream()
      if (best?.compress(Bitmap.CompressFormat.JPEG, 65, out) != true) return null
      return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    } finally {
      r.release()
    }
  }

  override fun definition() = ModuleDefinition {
    Name("VynexVideo")

    // width et height : taille affichée voulue, déjà calculée côté app
    AsyncFunction("compress") { input: String, output: String, width: Int, height: Int, bitrate: Int, promise: Promise ->
      stop()
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      pending = promise
      val encoder = DefaultEncoderFactory.Builder(context)
        .setRequestedVideoEncoderSettings(VideoEncoderSettings.Builder().setBitrate(bitrate).build())
        .build()
      val listener = object : Transformer.Listener {
        override fun onCompleted(composition: Composition, exportResult: ExportResult) {
          transformer = null
          pending?.resolve()
          pending = null
        }

        override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) {
          transformer = null
          pending?.reject("VIDEO", exportException.errorCodeName, exportException)
          pending = null
        }
      }
      val video = listOf<Effect>(Presentation.createForWidthAndHeight(width, height, Presentation.LAYOUT_SCALE_TO_FIT))
      val item = EditedMediaItem.Builder(MediaItem.fromUri(Uri.parse(input)))
        .setEffects(Effects(emptyList<AudioProcessor>(), video))
        .build()
      val t = Transformer.Builder(context)
        .setVideoMimeType(MimeTypes.VIDEO_H264)
        .setAudioMimeType(MimeTypes.AUDIO_AAC)
        .setEncoderFactory(encoder)
        .addListener(listener)
        .build()
      transformer = t
      t.start(item, output)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("poster") Coroutine { input: String, size: Int ->
      withContext(Dispatchers.IO) { poster(input, size) }
    }

    AsyncFunction("progress") {
      val holder = ProgressHolder()
      transformer?.getProgress(holder)
      holder.progress
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("cancel") { stop() }.runOnQueue(Queues.MAIN)

    OnDestroy { transformer = null; pending = null }
  }
}
