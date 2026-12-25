package expo.modules.vynexvideo

import android.net.Uri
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
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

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

    AsyncFunction("progress") {
      val holder = ProgressHolder()
      transformer?.getProgress(holder)
      holder.progress
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("cancel") { stop() }.runOnQueue(Queues.MAIN)

    OnDestroy { transformer = null; pending = null }
  }
}
